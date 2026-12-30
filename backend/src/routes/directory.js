// =============================================================================
// directory.js — the patients' "Physiotherapists" page (logged-in PATIENTS).
// Shows VERIFIED physios only, who chose to be listed and filled in their
// profile (data/directory.js isPublic). Linking still goes through
// PUT /api/patient/physio (the "physio is full" check lives there).
//
//   GET    /api/directory/physios?region=&lang=&specialty=&minRating=&homeVisits=1&q=&sort=
//   GET    /api/directory/physios/:publicId            -> full profile + first notes
//   GET    /api/directory/physios/:publicId/notes?page= -> public notes, 10 per page
//   POST   /api/directory/notes/:id/report             { reason }
//   GET    /api/directory/ratings/mine                 -> physios I can rate, my ratings
//   PUT    /api/directory/ratings/:publicId            { stars, note, showName, allowFeature, lang }
//   DELETE /api/directory/ratings/:publicId
// =============================================================================

import { Router } from 'express'
import mongoose from 'mongoose'
import User from '../models/User.js'
import Rating from '../models/Rating.js'
import Session from '../models/Session.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { REGIONS } from '../data/pricing.js'
import { isPaused, maxPatients } from '../data/physioStatus.js'
import {
  LIMITS, PROMPT_AFTER_SESSIONS, SORTS, SPECIALTIES, canRate, fold, isPublic, shortName, sortDirectory, validateRating,
} from '../data/directory.js'
import {
  PUBLIC_FIELDS, activeFeaturings, completedSessions, featuredNotes, recomputeRating, sweepFeaturing, toCard, toNote, toProfile,
} from '../data/directoryStore.js'
import { sendRatingEmail } from '../config/directoryMail.js'

const router = Router()
router.use(requireAuth, requireRole('patient'))

const LANGS = ['ar', 'en', 'fr', 'hy', 'es', 'de', 'it', 'tr'] // languages a physio speaks
const APP_LANGS = ['en', 'fr', 'ar', 'hyw', 'es', 'de', 'it', 'tr'] // languages a note can be written in
const PUBLIC_ID_RE = /^PT-[A-HJ-NP-Z2-9]{6}$/
const NOTES_PER_PAGE = 10
const MAX_RESULTS = 300
const MAX_COUNTED = 5000

// Database filter for listed physios with the profile basics (verification is re-checked in JS)
export function directoryFilter(query = {}) {
  const filter = {
    role: 'physio', listed: true,
    region: { $in: Object.keys(REGIONS) },
    'profile.years': { $type: 'number' },
    'verification.status': { $in: ['approved', 'pending'] }, // "pending" here = yearly renewal of an approved physio
    'verification.verifiedUntil': { $exists: true },
    'banned.at': { $exists: false }, // banned by the review team: hidden from patients
  }
  const { region, lang, specialty, minRating, homeVisits } = query
  if (typeof region === 'string' && Object.hasOwn(REGIONS, region)) filter.region = region
  if (typeof lang === 'string' && LANGS.includes(lang)) filter.languages = lang
  if (typeof specialty === 'string' && SPECIALTIES.includes(specialty)) filter['profile.specialties'] = specialty
  if (homeVisits === '1' || homeVisits === 'true') filter['profile.homeVisits'] = true
  const min = Number(minRating)
  if (Number.isInteger(min) && min >= 1 && min <= 5) {
    filter['rating.count'] = { $gte: 3 } // the average is only shown from 3 ratings
    filter['rating.avg'] = { $gte: min }
  }
  return filter
}

const findPublic = async (publicId) => {
  const id = typeof publicId === 'string' ? publicId.trim().toUpperCase() : ''
  if (!PUBLIC_ID_RE.test(id)) return null
  const p = await User.findOne({ publicId: id, role: 'physio' })
  return p && isPublic(p) ? p : null
}

router.get('/physios', async (req, res, next) => {
  try {
    sweepFeaturing().catch((e) => console.error('Featuring sweep failed:', e.message))
    const now = new Date()
    const region = typeof req.query.region === 'string' && Object.hasOwn(REGIONS, req.query.region) ? req.query.region : null
    const sort = SORTS.includes(req.query.sort) ? req.query.sort : 'best'
    const q = typeof req.query.q === 'string' ? fold(req.query.q).slice(0, 60) : ''

    // Every region at once: the map shows how many match the other filters in each one
    const everywhere = (await User.find(directoryFilter({ ...req.query, region: undefined })).select(PUBLIC_FIELDS).limit(MAX_COUNTED).lean())
      .filter((p) => isPublic(p, now))
      .filter((p) => !q || [p.name, p.clinic, p.profile?.area, p.profile?.title].some((s) => fold(s).includes(q)))
    const regionCounts = Object.fromEntries(Object.keys(REGIONS).map((r) => [r, 0]))
    for (const p of everywhere) regionCounts[p.region] += 1
    const list = (region ? everywhere.filter((p) => p.region === region) : everywhere).slice(0, MAX_RESULTS)

    // Featured first (a paid placement in the physio's own region, always labelled):
    // with a region chosen, that region's featured physios; with "All regions", every
    // region's, so patients who haven't picked a region still see them.
    const featured = new Set((await activeFeaturings(region, now)).map((f) => `${f.physio}:${f.region}`))
    const sorted = sortDirectory(
      list.map((p) => ({ p, featured: featured.has(`${p._id}:${p.region}`), rating: p.rating, years: p.profile?.years, name: p.name })),
      { sort },
    )
    res.json({ physios: sorted.map((x) => toCard(x.p, { featured: x.featured })), featuredRegion: region, regionCounts })
  } catch (e) {
    next(e)
  }
})

async function notesPage(physioId, page) {
  const filter = { physio: physioId, hidden: false, note: { $ne: null } }
  const [total, notes] = await Promise.all([
    Rating.countDocuments(filter),
    Rating.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * NOTES_PER_PAGE).limit(NOTES_PER_PAGE).lean(),
  ])
  return { notes: notes.map(toNote), page, pages: Math.max(1, Math.ceil(total / NOTES_PER_PAGE)), total }
}

router.get('/physios/:publicId', async (req, res, next) => {
  try {
    const p = await findPublic(req.params.publicId)
    if (!p) return res.status(404).json({ error: 'Not found' })
    const [featuredNow, notes, chosen, patientCount] = await Promise.all([
      activeFeaturings(null).then((list) => list.filter((f) => f.physio.equals(p._id)).map((f) => f.region)),
      notesPage(p._id, 1),
      featuredNotes(p),
      User.countDocuments({ role: 'patient', physio: p._id }),
    ])
    const mine = req.user.physio?.equals(p._id) ?? false
    res.json({
      physio: { ...toProfile(p, { featured: featuredNow.length > 0, notes: chosen }), featuredIn: featuredNow },
      notes,
      isMyPhysio: mine,
      // same rule as PUT /api/patient/physio: plan cap, or subscription paused
      full: !mine && (patientCount >= maxPatients(p) || isPaused(p)),
    })
  } catch (e) {
    next(e)
  }
})

router.get('/physios/:publicId/notes', async (req, res, next) => {
  try {
    const p = await findPublic(req.params.publicId)
    if (!p) return res.status(404).json({ error: 'Not found' })
    const page = Math.max(1, Math.min(1000, Number.parseInt(req.query.page, 10) || 1))
    res.json(await notesPage(p._id, page))
  } catch (e) {
    next(e)
  }
})

router.post('/notes/:id/report', async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(404).json({ error: 'Not found' })
    const rating = await Rating.findOne({ _id: req.params.id, hidden: false, note: { $ne: null } })
    if (!rating) return res.status(404).json({ error: 'Not found' })
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : ''
    if (reason.length > LIMITS.report) return res.status(400).json({ error: 'Reasons can be up to 300 characters' })
    if (rating.reportState === 'open' && rating.reports.some((r) => r.by.equals(req.user._id))) {
      return res.status(409).json({ error: 'You already reported this note' })
    }
    rating.reports.push({ by: req.user._id, role: 'patient', reason: reason || null })
    rating.reportState = 'open'
    await rating.save()
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

// --- Ratings --------------------------------------------------------------------

const myRating = (r) => r && {
  stars: r.stars, note: r.note, showName: r.showName, allowFeature: r.allowFeature,
  hidden: r.hidden, createdAt: r.createdAt, updatedAt: r.updatedAt,
}

// Physios this patient can rate: anyone they did a completed session with
// (current or past physio), plus their current physio (rateable after a session).
router.get('/ratings/mine', async (req, res, next) => {
  try {
    const me = req.user
    const counts = await Session.aggregate([
      { $match: { patient: me._id, physio: { $ne: null }, totalReps: { $gt: 0 } } },
      { $group: { _id: '$physio', n: { $sum: 1 } } },
    ])
    const ids = new Map(counts.map((c) => [String(c._id), c.n]))
    if (me.physio && !ids.has(String(me.physio))) ids.set(String(me.physio), 0)
    const [physios, ratings] = await Promise.all([
      User.find({ _id: { $in: [...ids.keys()] }, role: 'physio' }, 'name publicId profile.photoKey profile.title').lean(),
      Rating.find({ patient: me._id }).lean(),
    ])
    const byPhysio = new Map(ratings.map((r) => [String(r.physio), r]))
    const items = physios.map((p) => {
      const sessions = ids.get(String(p._id)) ?? 0
      return {
        physio: { name: p.name, publicId: p.publicId, photoKey: p.profile?.photoKey ?? null, title: p.profile?.title ?? null },
        current: me.physio?.equals(p._id) ?? false,
        sessions,
        canRate: canRate(sessions),
        rating: myRating(byPhysio.get(String(p._id))) ?? null,
      }
    }).sort((a, b) => Number(b.current) - Number(a.current))
    res.json({ items, promptAfter: PROMPT_AFTER_SESSIONS })
  } catch (e) {
    next(e)
  }
})

router.put('/ratings/:publicId', async (req, res, next) => {
  try {
    const id = typeof req.params.publicId === 'string' ? req.params.publicId.trim().toUpperCase() : ''
    if (!PUBLIC_ID_RE.test(id)) return res.status(400).json({ error: 'IDs look like PT-ABC234' })
    const physio = await User.findOne({ publicId: id, role: 'physio' })
    if (!physio) return res.status(404).json({ error: 'No physiotherapist found with that ID' })
    const { rating: clean, error } = validateRating(req.body ?? {})
    if (error) return res.status(400).json({ error })
    const me = req.user
    if (!canRate(await completedSessions(me._id, physio._id))) {
      return res.status(403).json({ error: 'You can rate a physiotherapist after a session with them' })
    }

    const existing = await Rating.findOne({ physio: physio._id, patient: me._id })
    const changed = !!existing && (existing.stars !== clean.stars || (existing.note ?? null) !== clean.note)
    const fields = {
      ...clean,
      authorName: clean.showName ? shortName(me.name) : null,
      noteLang: clean.note && APP_LANGS.includes(req.body.lang) ? req.body.lang : null,
    }
    let rating
    if (existing) {
      // a new text gets a fresh look: a note hidden by a reviewer shows again once rewritten
      if ((existing.note ?? null) !== clean.note) { fields.hidden = false; if (existing.reportState === 'hidden') fields.reportState = 'none' }
      Object.assign(existing, fields)
      rating = await existing.save()
    } else {
      try {
        rating = await Rating.create({ physio: physio._id, patient: me._id, ...fields })
      } catch (e) {
        if (e.code === 11000) return res.status(409).json({ error: 'You already rated this physiotherapist' }) // two tabs at once
        throw e
      }
    }
    const summary = await recomputeRating(physio._id)
    // Email the physio, in their own app language, for a new rating or a real change
    if (!existing || changed) sendRatingEmail(physio, rating, { changed: !!existing })
    res.json({ rating: myRating(rating), summary })
  } catch (e) {
    next(e)
  }
})

// A patient can always remove their own rating, even after unlinking
router.delete('/ratings/:publicId', async (req, res, next) => {
  try {
    const id = typeof req.params.publicId === 'string' ? req.params.publicId.trim().toUpperCase() : ''
    const physio = PUBLIC_ID_RE.test(id) ? await User.findOne({ publicId: id, role: 'physio' }, '_id') : null
    if (!physio) return res.status(404).json({ error: 'Not found' })
    const r = await Rating.findOneAndDelete({ physio: physio._id, patient: req.user._id })
    if (!r) return res.status(404).json({ error: 'Not found' })
    await recomputeRating(physio._id)
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

export default router

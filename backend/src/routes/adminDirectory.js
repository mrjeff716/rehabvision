// =============================================================================
// adminDirectory.js — the review team's tools for the Physiotherapists page,
// on the admin page (/admin). Mounted inside routes/admin.js, after requireAdmin.
//   GET  /api/admin/featuring                 -> settings, pending payments, placements, eligible physios
//   POST /api/admin/featuring/:id             { decision: 'confirm'|'reject' } a pending payment
//   POST /api/admin/featuring/grant           { physioId, region, days } free / sponsored placement
//   POST /api/admin/featuring/:id/extend      { days }
//   POST /api/admin/featuring/:id/cancel
//   PUT  /api/admin/featuring/settings        { pricePerDay, slotsPerRegion }
//   GET  /api/admin/reports                   -> reported notes
//   POST /api/admin/ratings/:id               { action: 'keep'|'hide'|'remove', note, notify }
//   GET  /api/admin/photos                    -> profile photos, newest first
//   POST /api/admin/photos/:physioId/remove   { note } -> remove a photo, email the physio
// =============================================================================

import { Router } from 'express'
import mongoose from 'mongoose'
import User from '../models/User.js'
import Rating from '../models/Rating.js'
import Featuring from '../models/Featuring.js'
import Photo from '../models/Photo.js'
import Setting, { featuringSettings } from '../models/Setting.js'
import { REGIONS } from '../data/pricing.js'
import {
  MAX_GRANT_DAYS, MAX_PRICE_PER_DAY, MAX_SLOTS, daysLeft, featureState, isPublic, nextFreeStart,
} from '../data/directory.js'
import { PUBLIC_FIELDS, recomputeRating, sweepFeaturing } from '../data/directoryStore.js'
import { sendFeaturingEmail, sendPhotoRemovedEmail, sendReportReplyEmail } from '../config/directoryMail.js'
import { removePhoto } from './physioProfile.js'

const router = Router()
const DAY = 24 * 3600 * 1000
const NOTE_MAX = 500
const cleanNote = (note) => (typeof note === 'string' ? note.trim().slice(0, NOTE_MAX) : '')
const validId = (id) => mongoose.isObjectIdOrHexString(id)

// When a placement for this physio in this region can start: after any of their
// own placements there (no double slot), and when a slot is free.
async function startFor(physioId, region, days, now = new Date()) {
  const { slotsPerRegion } = await featuringSettings()
  const taken = await Featuring.find({ region, status: 'active', endsAt: { $gt: now } }, 'physio startsAt endsAt').lean()
  const ownEnd = taken.filter((f) => f.physio.equals(physioId)).reduce((t, f) => Math.max(t, new Date(f.endsAt).getTime()), now.getTime())
  return nextFreeStart({ taken, slots: slotsPerRegion, days, now: new Date(ownEnd) })
}

// Activate a placement from `start` for f.days days, and email the physio
async function activate(f, start, { by, granted = false }) {
  const now = new Date()
  f.status = 'active'
  f.startsAt = start
  f.endsAt = new Date(start.getTime() + f.days * DAY)
  f.grantedBy = by
  f.mailed = { started: start <= now, endingSoon: false, ended: false }
  await f.save()
  const physio = await User.findById(f.physio, 'name email lang')
  if (physio) sendFeaturingEmail(physio, f, start > now ? 'scheduled' : granted ? 'granted' : 'started')
}

router.get('/featuring', async (_req, res, next) => {
  try {
    await sweepFeaturing()
    const now = new Date()
    const [settings, pending, running, physios] = await Promise.all([
      featuringSettings(),
      Featuring.find({ status: 'pending' }).sort({ createdAt: 1 }).populate('physio', 'name email publicId region').lean(),
      Featuring.find({ status: 'active', endsAt: { $gt: now } }).sort({ startsAt: 1 }).populate('physio', 'name publicId region').lean(),
      User.find({ role: 'physio', listed: true }).select(PUBLIC_FIELDS).sort({ name: 1 }).lean(),
    ])
    const pendingOut = await Promise.all(pending.map(async (f) => ({
      ...f, nextFree: await startFor(f.physio._id, f.region, f.days, now),
    })))
    res.json({
      settings,
      pending: pendingOut,
      placements: running.map((f) => ({ ...f, state: featureState(f, now), daysLeft: daysLeft(f, now) })),
      eligible: physios.filter((p) => isPublic(p, now)).map((p) => ({ _id: p._id, name: p.name, publicId: p.publicId, region: p.region })),
    })
  } catch (e) {
    next(e)
  }
})

router.put('/featuring/settings', async (req, res, next) => {
  try {
    const pricePerDay = Number(req.body?.pricePerDay)
    const slotsPerRegion = Number(req.body?.slotsPerRegion)
    if (!Number.isFinite(pricePerDay) || pricePerDay < 0 || pricePerDay > MAX_PRICE_PER_DAY || Math.round(pricePerDay * 100) !== pricePerDay * 100) {
      return res.status(400).json({ error: 'Price per day must be from 0 to 100 dollars' })
    }
    if (!Number.isInteger(slotsPerRegion) || slotsPerRegion < 1 || slotsPerRegion > MAX_SLOTS) {
      return res.status(400).json({ error: 'Slots per region must be a whole number from 1 to 10' })
    }
    await Setting.updateOne(
      { key: 'featuring' },
      { $set: { value: { pricePerDay, slotsPerRegion }, updatedBy: req.admin.name } },
      { upsert: true },
    )
    res.json({ settings: { pricePerDay, slotsPerRegion } })
  } catch (e) {
    next(e)
  }
})

router.post('/featuring/grant', async (req, res, next) => {
  try {
    const { physioId, region } = req.body ?? {}
    const days = Number(req.body?.days)
    if (!validId(physioId)) return res.status(404).json({ error: 'Not found' })
    if (typeof region !== 'string' || !Object.hasOwn(REGIONS, region)) return res.status(400).json({ error: 'Unknown region' })
    if (!Number.isInteger(days) || days < 1 || days > MAX_GRANT_DAYS) return res.status(400).json({ error: 'Days must be a whole number from 1 to 90' })
    const physio = await User.findOne({ _id: physioId, role: 'physio' })
    if (!physio) return res.status(404).json({ error: 'Not found' })
    if (!isPublic(physio)) return res.status(409).json({ error: 'This physiotherapist is not visible to patients yet' })
    const f = new Featuring({ physio: physio._id, region, days, status: 'pending', free: true, amount: 0 })
    await activate(f, await startFor(physio._id, region, days), { by: req.admin.name, granted: true })
    res.status(201).json({ featuring: f })
  } catch (e) {
    next(e)
  }
})

router.post('/featuring/:id/extend', async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(404).json({ error: 'Not found' })
    const days = Number(req.body?.days)
    if (!Number.isInteger(days) || days < 1 || days > MAX_GRANT_DAYS) return res.status(400).json({ error: 'Days must be a whole number from 1 to 90' })
    const f = await Featuring.findOne({ _id: req.params.id, status: 'active' })
    if (!f) return res.status(404).json({ error: 'Not found' })
    if (featureState(f) === 'ended') return res.status(409).json({ error: 'This placement has already ended' })
    f.days += days
    f.endsAt = new Date(f.endsAt.getTime() + days * DAY)
    f.mailed.endingSoon = false // the new end date gets its own reminders
    f.mailed.ended = false
    await f.save()
    res.json({ featuring: f })
  } catch (e) {
    next(e)
  }
})

router.post('/featuring/:id/cancel', async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(404).json({ error: 'Not found' })
    const f = await Featuring.findOne({ _id: req.params.id, status: 'active' })
    if (!f || featureState(f) === 'ended') return res.status(404).json({ error: 'Not found' })
    f.status = 'cancelled'
    f.grantedBy = req.admin.name
    await f.save()
    const physio = await User.findById(f.physio, 'name email lang')
    if (physio) sendFeaturingEmail(physio, f, 'cancelled')
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

// A pending Whish/OMT payment: confirmed -> the placement starts now, or when a slot frees up
router.post('/featuring/:id', async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(404).json({ error: 'Not found' })
    const { decision } = req.body ?? {}
    if (!['confirm', 'reject'].includes(decision)) return res.status(400).json({ error: 'Invalid decision' })
    const f = await Featuring.findOne({ _id: req.params.id, status: 'pending' })
    if (!f) return res.status(409).json({ error: 'Nothing to review' })
    if (decision === 'reject') {
      f.status = 'rejected'
      f.grantedBy = req.admin.name
      await f.save()
      const physio = await User.findById(f.physio, 'name email lang')
      if (physio) sendFeaturingEmail(physio, f, 'rejected')
      return res.json({ ok: true })
    }
    await activate(f, await startFor(f.physio, f.region, f.days), { by: req.admin.name })
    res.json({ ok: true, startsAt: f.startsAt })
  } catch (e) {
    next(e)
  }
})

// --- Ratings moderation ----------------------------------------------------------

router.get('/reports', async (_req, res, next) => {
  try {
    const ratings = await Rating.find({ reportState: 'open' }).sort({ updatedAt: 1 }).limit(100)
      .populate('physio', 'name publicId').populate('reports.by', 'name role').lean()
    res.json({
      reports: ratings.map((r) => ({
        _id: r._id, stars: r.stars, note: r.note, lang: r.noteLang, author: r.showName ? r.authorName : null,
        hidden: r.hidden, physio: r.physio, createdAt: r.createdAt, updatedAt: r.updatedAt,
        reports: r.reports.map((x) => ({ name: x.by?.name ?? null, role: x.role, reason: x.reason, at: x.at })),
      })),
    })
  } catch (e) {
    next(e)
  }
})

router.post('/ratings/:id', async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(404).json({ error: 'Not found' })
    const { action, notify } = req.body ?? {}
    if (!['keep', 'hide', 'remove'].includes(action)) return res.status(400).json({ error: 'Invalid decision' })
    const rating = await Rating.findById(req.params.id)
    if (!rating) return res.status(404).json({ error: 'Not found' })
    const reporterIds = [...new Set(rating.reports.map((r) => String(r.by)))]

    if (action === 'remove') {
      // abuse: the whole rating goes, and stops counting in the average
      await Rating.deleteOne({ _id: rating._id })
      await User.updateOne({ _id: rating.physio }, { $pull: { 'profile.featuredNoteIds': rating._id } })
      await recomputeRating(rating.physio)
    } else {
      rating.hidden = action === 'hide'
      rating.reportState = action === 'hide' ? 'hidden' : 'kept'
      await rating.save()
    }

    if (notify !== false && reporterIds.length) {
      const reporters = await User.find({ _id: { $in: reporterIds } }, 'name email lang')
      const decision = { keep: 'kept', hide: 'hidden', remove: 'removed' }[action]
      for (const r of reporters) sendReportReplyEmail(r, decision, cleanNote(req.body?.note))
    }
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

// --- Profile photos ----------------------------------------------------------------

router.get('/photos', async (_req, res, next) => {
  try {
    const photos = await Photo.find().sort({ createdAt: -1 }).limit(60).populate('owner', 'name publicId profile.photoKey').lean()
    res.json({
      photos: photos
        .filter((p) => p.owner && p.owner.profile?.photoKey === p.key) // the photo in use
        .map((p) => ({ key: p.key, createdAt: p.createdAt, physio: { _id: p.owner._id, name: p.owner.name, publicId: p.owner.publicId } })),
    })
  } catch (e) {
    next(e)
  }
})

router.post('/photos/:physioId/remove', async (req, res, next) => {
  try {
    if (!validId(req.params.physioId)) return res.status(404).json({ error: 'Not found' })
    const physio = await User.findOne({ _id: req.params.physioId, role: 'physio' })
    if (!physio?.profile?.photoKey) return res.status(404).json({ error: 'Not found' })
    await removePhoto(physio)
    sendPhotoRemovedEmail(physio, cleanNote(req.body?.note))
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

export default router

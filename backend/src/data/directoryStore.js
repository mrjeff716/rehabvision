// =============================================================================
// directoryStore.js — the database side of the Physiotherapists page, shared
// by the patient, physio and admin routes: rating averages, completed
// sessions, current featured placements, featuring emails, and the shape of
// a physio card / profile as patients see it. The rules themselves are in
// directory.js (pure, tested).
// =============================================================================

import User from '../models/User.js'
import Rating from '../models/Rating.js'
import Session from '../models/Session.js'
import Featuring from '../models/Featuring.js'
import { featuringSettings } from '../models/Setting.js'
import { isVerified } from './physioStatus.js'
import {
  MAX_FEATURED_NOTES, REMIND_DAYS_BEFORE, averageOf, daysLeft, featureState, isActiveFeature, isPublic, nextFreeStart, ratingSummary,
} from './directory.js'
import { sendFeaturingEmail } from '../config/directoryMail.js'

const DAY = 24 * 3600 * 1000

// The fields of a physio needed for cards and profiles (never email, never documents)
export const PUBLIC_FIELDS = 'name publicId region clinic languages listed verification profile rating phone billing.plan billing.paidUntil createdAt banned' // banned / paused: physioStatus.js

// Recompute a physio's average after a rating changes (hidden notes still count)
export async function recomputeRating(physioId) {
  const stars = await Rating.find({ physio: physioId }, 'stars').lean()
  const { avg, count } = averageOf(stars.map((r) => r.stars))
  await User.updateOne({ _id: physioId }, count ? { $set: { 'rating.avg': avg, 'rating.count': count } } : { $unset: { rating: '' } })
  return { avg, count }
}

// Sessions with at least one rep that this patient did while linked to this physio
export const completedSessions = (patientId, physioId) =>
  Session.countDocuments({ patient: patientId, physio: physioId, totalReps: { $gt: 0 } })

// Placements running right now, optionally in one region
export async function activeFeaturings(region, now = new Date()) {
  const filter = { status: 'active', startsAt: { $lte: now }, endsAt: { $gt: now } }
  if (region) filter.region = region
  return Featuring.find(filter).lean()
}

// When a new placement of `days` days could start in a region (now if a slot is free)
export async function nextFreeDate(region, days, now = new Date()) {
  const { slotsPerRegion } = await featuringSettings()
  const taken = await Featuring.find({ region, status: 'active', endsAt: { $gt: now } }, 'startsAt endsAt').lean()
  return nextFreeStart({ taken, slots: slotsPerRegion, days, now })
}

// --- Featuring emails without a timer --------------------------------------------
// Expiry is decided by date whenever data is read. The "started", "ends in 2
// days" and "ended" emails are sent by this sweep, which runs on ordinary
// requests (directory, dashboards, admin) at most once every 10 minutes.
// Each flag is set atomically, so an email goes out only once.
let lastSweep = 0
const SWEEP_EVERY = 10 * 60 * 1000

export async function sweepFeaturing(now = new Date(), { force = false } = {}) {
  if (!force && now.getTime() - lastSweep < SWEEP_EVERY) return
  lastSweep = now.getTime()
  const jobs = [
    // a placement booked for later (region was full) has now started
    ['started', { status: 'active', startsAt: { $lte: now }, endsAt: { $gt: now }, 'mailed.started': false }],
    // ends within 2 days (only for placements longer than that)
    ['endingSoon', { status: 'active', startsAt: { $lte: now }, endsAt: { $gt: now, $lte: new Date(now.getTime() + REMIND_DAYS_BEFORE * DAY) }, days: { $gt: REMIND_DAYS_BEFORE }, 'mailed.endingSoon': false }],
    ['ended', { status: 'active', endsAt: { $lte: now }, 'mailed.ended': false }],
  ]
  for (const [kind, filter] of jobs) {
    for (;;) {
      const f = await Featuring.findOneAndUpdate(filter, { $set: { [`mailed.${kind}`]: true } }, { new: true }).lean()
      if (!f) break
      const physio = await User.findById(f.physio, 'name email lang')
      if (physio) sendFeaturingEmail(physio, f, kind)
    }
  }
}

// --- What patients see -----------------------------------------------------------

export function toCard(p, { featured = false } = {}) {
  const prof = p.profile ?? {}
  return {
    publicId: p.publicId,
    name: p.name,
    title: prof.title ?? null,
    photoKey: prof.photoKey ?? null,
    region: p.region,
    area: prof.area ?? null,
    clinic: p.clinic ?? null,
    years: prof.years ?? null,
    languages: p.languages ?? [],
    specialties: prof.specialties ?? [],
    homeVisits: !!prof.homeVisits,
    online: !!prof.online,
    specialist: !!p.verification?.specialist,
    verified: true,
    rating: ratingSummary(p.rating),
    featured,
  }
}

// A patient's note as everyone sees it (never the patient's email or id)
export const toNote = (r) => ({
  _id: r._id,
  stars: r.stars,
  note: r.note,
  lang: r.noteLang ?? null,
  author: r.showName ? r.authorName : null, // null -> "Anonymous"
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
  edited: r.updatedAt && r.createdAt && new Date(r.updatedAt) - new Date(r.createdAt) > 60 * 1000,
})

// The physio's chosen notes that may still be featured (consent given, not hidden, still a note)
export async function featuredNotes(physio) {
  const ids = (physio.profile?.featuredNoteIds ?? []).slice(0, MAX_FEATURED_NOTES)
  if (!ids.length) return []
  const notes = await Rating.find({ _id: { $in: ids }, physio: physio._id, hidden: false, allowFeature: true, note: { $ne: null } }).lean()
  const byId = new Map(notes.map((n) => [String(n._id), n]))
  return ids.map((id) => byId.get(String(id))).filter(Boolean)
}

export function toProfile(p, { featured = false, notes = [] } = {}) {
  const prof = p.profile ?? {}
  return {
    ...toCard(p, { featured }),
    bio: prof.bio ?? null,
    bioLang: prof.bioLang ?? null,
    clinicAddress: prof.clinicAddress ?? null,
    mapUrl: prof.mapUrl ?? null,
    // WhatsApp only if the physio opted in, with their own practice phone number
    whatsapp: prof.whatsapp && p.phone ? p.phone.replace(/[^0-9]/g, '') : null,
    featuredNotes: notes.map(toNote),
  }
}

// Is this physio visible to patients? Re-exported for the routes.
export { isPublic, isVerified, isActiveFeature, featureState, daysLeft }

// A physio's own placements, newest first, with their state as of now
export async function physioFeaturings(physioId, now = new Date()) {
  const list = await Featuring.find({ physio: physioId }).sort({ createdAt: -1 }).limit(20).lean()
  return list.map((f) => ({ ...f, state: featureState(f, now), daysLeft: f.endsAt ? daysLeft(f, now) : null }))
}

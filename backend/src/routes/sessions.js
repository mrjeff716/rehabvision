// =============================================================================
// sessions.js — exercise sessions, for logged-in PATIENTS.
//   POST /api/sessions       -> save a finished session
//   GET  /api/sessions/mine  -> my recent sessions
// (Physios see sessions through /api/physio/...)
// =============================================================================

import { Router } from 'express'
import mongoose from 'mongoose'
import Session from '../models/Session.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { isValidExerciseId, SIDES } from '../data/exercises.js'
import CustomExercise from '../models/CustomExercise.js'
import { isCustomId, objectIdOf } from '../data/customExercises.js'

const router = Router()
router.use(requireAuth, requireRole('patient'))

const MAX_REPS_PER_SESSION = 1000
const isAngle = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 180

// POST /api/sessions
// Body: { exerciseId, side, plan: {startAngle, targetAngle, permittedMin, permittedMax, reps},
//         reps: [{ peakAngle, reachedTarget, t }], painScore?, incident?, performedAt? }
// The patient is taken from the login token, never from the body, so nobody
// can save sessions for someone else.
router.post('/', async (req, res, next) => {
  try {
    const { exerciseId, side, plan, reps, painScore, incident, performedAt } = req.body ?? {}

    // Built-in exercise, or a custom one that still exists (sessions saved offline may arrive later)
    const known = isValidExerciseId(exerciseId) ||
      (isCustomId(exerciseId) && await CustomExercise.exists({ _id: objectIdOf(exerciseId) }))
    if (!known) return res.status(400).json({ error: 'Unknown exercise' })
    if (!SIDES.includes(side)) return res.status(400).json({ error: 'side must be left or right' })

    if (!plan || typeof plan !== 'object' ||
        !['startAngle', 'targetAngle', 'permittedMin', 'permittedMax'].every((k) => isAngle(plan[k])) ||
        !Number.isInteger(plan.reps) || plan.reps < 1 || plan.reps > 100) {
      return res.status(400).json({ error: 'Invalid plan' })
    }

    if (!Array.isArray(reps) || reps.length > MAX_REPS_PER_SESSION) {
      return res.status(400).json({ error: 'Invalid reps' })
    }
    // An empty session would show the physio a session that never happened
    if (reps.length === 0) return res.status(400).json({ error: 'A session needs at least one rep' })
    for (const r of reps) {
      if (!r || !isAngle(r.peakAngle) || typeof r.reachedTarget !== 'boolean' ||
          typeof r.t !== 'number' || !Number.isFinite(r.t)) {
        return res.status(400).json({ error: 'Invalid reps' })
      }
    }

    if (painScore !== undefined && painScore !== null &&
        (!Number.isInteger(painScore) || painScore < 0 || painScore > 10)) {
      return res.status(400).json({ error: 'painScore must be a whole number from 0 to 10' })
    }
    if (incident !== undefined && incident !== null && (typeof incident !== 'string' || incident.length > 500)) {
      return res.status(400).json({ error: 'Invalid incident report' })
    }

    // Sessions saved offline are sent later, so keep the time they were really
    // done — but not in the future (allow 5 minutes for clock differences).
    let when = new Date()
    if (performedAt !== undefined) {
      const d = new Date(performedAt)
      if (Number.isNaN(d.getTime()) || d.getTime() > Date.now() + 5 * 60 * 1000) {
        return res.status(400).json({ error: 'Invalid performedAt' })
      }
      when = d
    }

    const cleanReps = reps.map((r) => ({ peakAngle: r.peakAngle, reachedTarget: r.reachedTarget, t: r.t }))
    const session = await Session.create({
      patient: req.user._id,
      physio: req.user.physio ?? null,
      exerciseId,
      side,
      plan: {
        startAngle: plan.startAngle,
        targetAngle: plan.targetAngle,
        permittedMin: plan.permittedMin,
        permittedMax: plan.permittedMax,
        reps: plan.reps,
      },
      reps: cleanReps,
      // Totals are calculated here rather than trusted from the browser
      totalReps: cleanReps.length,
      goodReps: cleanReps.filter((r) => r.reachedTarget).length,
      painScore: painScore ?? undefined,
      incident: incident?.trim() || undefined,
      performedAt: when,
    })
    res.status(201).json({ session })
  } catch (e) {
    next(e)
  }
})

// PATCH /api/sessions/:id/report { painScore, incident } — asked right after
// the session is saved, so a session is never lost if the app is closed then
router.patch('/:id/report', async (req, res, next) => {
  try {
    const { painScore, incident } = req.body ?? {}
    if (painScore !== undefined && (!Number.isInteger(painScore) || painScore < 0 || painScore > 10)) {
      return res.status(400).json({ error: 'painScore must be a whole number from 0 to 10' })
    }
    if (incident !== undefined && (typeof incident !== 'string' || incident.length > 500)) {
      return res.status(400).json({ error: 'Invalid incident report' })
    }
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(404).json({ error: 'Not found' })
    const session = await Session.findOne({ _id: req.params.id, patient: req.user._id })
    if (!session) return res.status(404).json({ error: 'Not found' })
    if (painScore !== undefined) session.painScore = painScore
    if (incident?.trim()) session.incident = incident.trim()
    await session.save()
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

// GET /api/sessions/mine?before=<ISO date>&limit=<1-50>
// The patient's history, newest first, a page at a time: `before` is the
// performedAt of the last session already shown. `more` says if older ones exist.
export const HISTORY_PAGE = 20
export function parseHistoryQuery(query = {}) {
  const { before, limit } = query
  let pageSize = HISTORY_PAGE
  if (limit !== undefined) {
    const n = typeof limit === 'string' && /^\d{1,2}$/.test(limit) ? Number(limit) : NaN
    if (!(n >= 1 && n <= 50)) return { error: 'Invalid history page' }
    pageSize = n
  }
  let beforeDate = null
  if (before !== undefined) {
    const d = typeof before === 'string' && before.length <= 40 ? new Date(before) : null
    if (!d || Number.isNaN(d.getTime())) return { error: 'Invalid history page' }
    beforeDate = d
  }
  return { pageSize, before: beforeDate }
}

router.get('/mine', async (req, res, next) => {
  try {
    const q = parseHistoryQuery(req.query)
    if (q.error) return res.status(400).json({ error: q.error })
    const filter = { patient: req.user._id }
    if (q.before) filter.performedAt = { $lt: q.before }
    // One extra tells us whether there is another page
    const found = await Session.find(filter)
      .sort({ performedAt: -1 })
      .limit(q.pageSize + 1)
      .select('exerciseId side plan reps totalReps goodReps painScore incident performedAt')
      .lean()
    const body = { sessions: found.slice(0, q.pageSize), more: found.length > q.pageSize }
    // First page: totals over ALL the patient's sessions, for the overview tiles
    if (!q.before) {
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      const [totals] = await Session.aggregate([
        { $match: { patient: req.user._id } },
        { $group: {
          _id: null,
          sessions: { $sum: 1 },
          goodReps: { $sum: '$goodReps' },
          totalReps: { $sum: '$totalReps' },
          thisWeek: { $sum: { $cond: [{ $gte: ['$performedAt', weekAgo] }, 1, 0] } },
        } },
      ])
      body.totals = { sessions: 0, goodReps: 0, totalReps: 0, thisWeek: 0, ...totals, _id: undefined }
    }
    res.json(body)
  } catch (e) {
    next(e)
  }
})

export default router

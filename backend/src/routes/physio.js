// =============================================================================
// physio.js — things only a logged-in PHYSIOTHERAPIST can do.
//   GET    /api/physio/patients                    -> my linked patients + their exercises
//   PUT    /api/physio/patients/:id/exercises      -> set a patient's exercises (plan limit: 3, 6 or none)
//   DELETE /api/physio/patients/:id                -> remove a patient from my list
//   GET    /api/physio/patients/:id/sessions       -> a patient's recent sessions
//   GET    /api/physio/flags                       -> my patients who need attention
//   GET    /api/physio/invites                     -> my invites (open, used, expired, revoked)
//   POST   /api/physio/invites  { label }          -> a new one-time invite for a patient
//   DELETE /api/physio/invites/:id                 -> cancel an unused invite
// A physio can only ever see or change patients linked to them.
// =============================================================================

import { Router } from 'express'
import mongoose from 'mongoose'
import User from '../models/User.js'
import Session from '../models/Session.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { isValidExerciseId, SIDES, MAX_EXERCISES_PER_PATIENT } from '../data/exercises.js'
import { maxExercises, isPaused, isVerified } from '../data/physioStatus.js'
import CustomExercise from '../models/CustomExercise.js'
import { customId } from '../data/customExercises.js'
import { FLAG_DAYS, flagPatients, weeklyStatsPipeline } from '../data/flags.js'
import Invite from '../models/Invite.js'
import { INVITE_DAYS, MAX_OPEN_INVITES, inviteState, makeInviteCode } from '../data/invites.js'

const router = Router()
router.use(requireAuth, requireRole('physio'))

// A rep needs some movement to be countable, so start and target must differ by this much
const MIN_RANGE_DEG = 10

// Finds a patient linked to the logged-in physio, or sends a 404
async function findMyPatient(req, res) {
  // Strict check: a real 24-character id (isValidObjectId also accepts any 12-char string)
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    res.status(404).json({ error: 'Patient not found' })
    return null
  }
  const patient = await User.findOne({ _id: req.params.id, role: 'patient', physio: req.user._id })
  if (!patient) res.status(404).json({ error: 'Patient not found' })
  return patient
}

const isAngle = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 180

// Checks the exercise list a physio sends. Returns { error } or { exercises }.
// Every rule here protects the patient, so nothing is silently "fixed" —
// a bad value is rejected with a message saying which exercise and why.
// planLimit: the physio's plan limit (null = none); the technical ceiling always applies.
// customIds: ids of this physio's own custom exercises ("custom:<id>"), also allowed.
export function validateAssignments(input, planLimit = null, customIds = new Set()) {
  if (!Array.isArray(input)) return { error: 'exercises must be a list' }
  const limit = Math.min(planLimit ?? Infinity, MAX_EXERCISES_PER_PATIENT)
  if (input.length > limit) {
    return { error: `A patient can have at most ${limit} exercises` }
  }

  const seen = new Set()
  const exercises = []
  for (const [i, a] of input.entries()) {
    const where = `Exercise ${i + 1}`
    if (!a || typeof a !== 'object') return { error: `${where}: invalid` }
    if (!isValidExerciseId(a.exerciseId) && !customIds.has(a.exerciseId)) return { error: `${where}: unknown exercise` }
    if (!SIDES.includes(a.side)) return { error: `${where}: side must be left or right` }

    const key = `${a.exerciseId}:${a.side}`
    if (seen.has(key)) return { error: `${where}: this exercise and side is already in the list` }
    seen.add(key)

    for (const field of ['startAngle', 'targetAngle', 'permittedMin', 'permittedMax']) {
      if (!isAngle(a[field])) return { error: `${where}: ${field} must be a number from 0 to 180` }
    }
    if (a.permittedMin >= a.permittedMax) {
      return { error: `${where}: the permitted minimum must be lower than the maximum` }
    }
    if (a.startAngle < a.permittedMin || a.startAngle > a.permittedMax) {
      return { error: `${where}: the start angle must be inside the permitted range` }
    }
    if (a.targetAngle < a.permittedMin || a.targetAngle > a.permittedMax) {
      return { error: `${where}: the target angle must be inside the permitted range` }
    }
    if (Math.abs(a.targetAngle - a.startAngle) < MIN_RANGE_DEG) {
      return { error: `${where}: start and target must be at least ${MIN_RANGE_DEG}° apart` }
    }
    if (!Number.isInteger(a.reps) || a.reps < 1 || a.reps > 100) {
      return { error: `${where}: repetitions must be a whole number from 1 to 100` }
    }
    if (typeof a.stopCriteria !== 'string' || !a.stopCriteria.trim() || a.stopCriteria.length > 500) {
      return { error: `${where}: please write when the patient should stop (max 500 characters)` }
    }
    if (a.clinicalClearance !== true) {
      return { error: `${where}: confirm clinical clearance before assigning` }
    }

    exercises.push({
      exerciseId: a.exerciseId,
      side: a.side,
      startAngle: a.startAngle,
      targetAngle: a.targetAngle,
      permittedMin: a.permittedMin,
      permittedMax: a.permittedMax,
      reps: a.reps,
      stopCriteria: a.stopCriteria.trim(),
      clinicalClearance: true,
    })
  }
  return { exercises }
}

router.get('/patients', async (req, res, next) => {
  try {
    const patients = await User.find({ role: 'patient', physio: req.user._id })
      .select('name email exercises createdAt')
      .sort({ name: 1 })
    res.json({ patients, maxExercises: maxExercises(req.user) }) // the editor shows the plan's limit
  } catch (e) {
    next(e)
  }
})

router.put('/patients/:id/exercises', async (req, res, next) => {
  try {
    const patient = await findMyPatient(req, res)
    if (!patient) return

    const mine = await CustomExercise.find({ owner: req.user._id }).select('_id')
    const customIds = new Set(mine.map(customId))
    if (isPaused(req.user)) return res.status(402).json({ error: 'Your subscription has ended. Renew it in the Billing tab to make changes.' })
    const { error, exercises } = validateAssignments(req.body?.exercises, maxExercises(req.user), customIds)
    if (error) return res.status(400).json({ error })

    patient.exercises = exercises
    await patient.save()
    res.json({ patient: { _id: patient._id, name: patient.name, email: patient.email, exercises: patient.exercises } })
  } catch (e) {
    next(e)
  }
})

router.delete('/patients/:id', async (req, res, next) => {
  try {
    const patient = await findMyPatient(req, res)
    if (!patient) return
    patient.physio = null
    patient.exercises = []
    await patient.save()
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

router.get('/patients/:id/sessions', async (req, res, next) => {
  try {
    const patient = await findMyPatient(req, res)
    if (!patient) return
    const sessions = await Session.find({ patient: patient._id })
      .sort({ performedAt: -1 })
      .limit(50)
    res.json({ sessions })
  } catch (e) {
    next(e)
  }
})

// Patients who need attention in the last 7 days (rules in data/flags.js).
// The database adds up each patient's week, so the server never loads the
// sessions themselves (load test, Nov 2026: this was the slowest request).
router.get('/flags', async (req, res, next) => {
  try {
    const since = new Date(Date.now() - FLAG_DAYS * 24 * 3600 * 1000)
    const patients = await User.find({ role: 'patient', physio: req.user._id }).select('name').lean()
    const stats = await Session.aggregate(weeklyStatsPipeline(patients.map((p) => p._id), since))
    res.json({ flagged: flagPatients(patients, stats) })
  } catch (e) {
    next(e)
  }
})

// ---- Invites: the only way a patient can link to me ----------------------------
const toInvite = (inv, now) => ({
  _id: inv._id, code: inv.code, label: inv.label, state: inviteState(inv, now),
  expiresAt: inv.expiresAt, createdAt: inv.createdAt, usedAt: inv.usedAt, usedBy: inv.usedBy?.name ?? null,
})

router.get('/invites', async (req, res, next) => {
  try {
    const now = new Date()
    const list = await Invite.find({ physio: req.user._id }).sort({ createdAt: -1 }).limit(100).populate('usedBy', 'name')
    res.json({ invites: list.map((i) => toInvite(i, now)) })
  } catch (e) {
    next(e)
  }
})

router.post('/invites', async (req, res, next) => {
  try {
    const me = req.user
    if (!isVerified(me)) return res.status(403).json({ error: 'Get verified to invite patients' })
    const label = typeof req.body?.label === 'string' ? req.body.label.trim().slice(0, 60) : ''
    const now = new Date()
    const open = await Invite.countDocuments({ physio: me._id, usedBy: null, revokedAt: null, expiresAt: { $gt: now } })
    if (open >= MAX_OPEN_INVITES) return res.status(409).json({ error: 'Too many unused invites: cancel some first' })
    const expiresAt = new Date(now.getTime() + INVITE_DAYS * 24 * 3600 * 1000)
    for (let i = 0; i < 5; i++) { // a clash between random codes is very unlikely; just pick again
      try {
        const inv = await Invite.create({ code: makeInviteCode(), physio: me._id, label, expiresAt })
        return res.status(201).json({ invite: toInvite(inv, now) })
      } catch (e) {
        if (e.code !== 11000) throw e
      }
    }
    throw new Error('Could not create a unique invite code')
  } catch (e) {
    next(e)
  }
})

router.delete('/invites/:id', async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(404).json({ error: 'Not found' })
    const inv = await Invite.findOneAndUpdate(
      { _id: req.params.id, physio: req.user._id, usedBy: null, revokedAt: null },
      { $set: { revokedAt: new Date() } }, { new: true },
    )
    if (!inv) return res.status(404).json({ error: 'Not found' })
    res.json({ invite: toInvite(inv, new Date()) })
  } catch (e) {
    next(e)
  }
})

export default router

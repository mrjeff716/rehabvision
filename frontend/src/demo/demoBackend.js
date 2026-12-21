// =============================================================================
// demoBackend.js — the pretend server behind /demo. While the demo is open,
// api.js hands every request to handleDemoRequest() instead of the network,
// so the real pages (patients, exercise editor, invites, My exercises) run
// unchanged on sample patients. Nothing is sent to the server or saved there:
// the sample data lives in this browser only (localStorage, per physio).
//
// A few read-only requests still go to the real server: who am I, the app
// language, the exercise catalog, and the demo status itself. Anything else
// that would touch real data (payments, documents, uploads...) is refused with
// DEMO_BLOCKED, so the demo can never change the physio's real account.
// =============================================================================

import { samplePatients, sampleSessions } from './sampleData.js'

export const DEMO_BLOCKED = 'Not available in the demo'
const PASS_THROUGH = [
  ['GET', /^\/auth\/me$/],
  ['PUT', /^\/auth\/lang$/],
  ['GET', /^\/exercises$/],
  ['GET', /^\/demo$/],
]

// Same values as the server (routes/physio.js, data/customExercises.js, data/movements.js)
const MIN_RANGE_DEG = 10
const MAX_EXERCISES = 50
const MOVEMENT_JOINT = { elbow_flexion: 'elbow', shoulder_elevation: 'shoulder', hip_flexion_extension: 'hip', hip_abduction: 'hip', knee_flexion: 'knee' }
const MOVEMENT_IDS = {
  elbow_flexion: { left: [11, 13, 15], right: [12, 14, 16] },
  shoulder_elevation: { left: [23, 11, 13], right: [24, 12, 14] },
  hip_flexion_extension: { left: [11, 23, 25], right: [12, 24, 26] },
  hip_abduction: { left: [11, 23, 25, 24], right: [12, 24, 26, 23] },
  knee_flexion: { left: [23, 25, 27], right: [24, 26, 28] },
}
const POSITIONS = ['standing', 'sitting', 'lying_back', 'lying_front', 'lying_side']
const APP_LANGS = ['en', 'fr', 'ar', 'hyw', 'es', 'de', 'it', 'tr']

export class DemoError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}
const fail = (status, message) => { throw new DemoError(message, status) }

const randomHex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n / 2)), (b) => b.toString(16).padStart(2, '0')).join('')
const clone = (v) => JSON.parse(JSON.stringify(v))

// ---- State: one sandbox per physio, kept on this device ----------------------
const key = (userId) => `demoState:${userId}`

export function freshState(catalog) {
  return { v: 1, patients: samplePatients(catalog), sessions: sampleSessions(), invites: [], custom: [] }
}

export function loadState(userId, catalog) {
  try {
    const saved = JSON.parse(localStorage.getItem(key(userId)) || 'null')
    if (saved?.v === 1 && Array.isArray(saved.patients)) return saved
  } catch { /* storage blocked or broken: start again */ }
  return freshState(catalog)
}

export function saveState(userId, state) {
  try { localStorage.setItem(key(userId), JSON.stringify(state)) } catch { /* ignore */ }
}

export function clearState(userId) {
  try { localStorage.removeItem(key(userId)) } catch { /* ignore */ }
}

// ---- The same checks as the server, so the demo behaves like the real app ----
const isAngle = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 180

export function validateAssignments(input, knownIds) {
  if (!Array.isArray(input)) return { error: 'exercises must be a list' }
  if (input.length > MAX_EXERCISES) return { error: `A patient can have at most ${MAX_EXERCISES} exercises` }
  const seen = new Set()
  const exercises = []
  for (const [i, a] of input.entries()) {
    const where = `Exercise ${i + 1}`
    if (!a || typeof a !== 'object') return { error: `${where}: invalid` }
    if (!knownIds.has(a.exerciseId)) return { error: `${where}: unknown exercise` }
    if (!['left', 'right'].includes(a.side)) return { error: `${where}: side must be left or right` }
    const k = `${a.exerciseId}:${a.side}`
    if (seen.has(k)) return { error: `${where}: this exercise and side is already in the list` }
    seen.add(k)
    for (const field of ['startAngle', 'targetAngle', 'permittedMin', 'permittedMax']) {
      if (!isAngle(a[field])) return { error: `${where}: ${field} must be a number from 0 to 180` }
    }
    if (a.permittedMin >= a.permittedMax) return { error: `${where}: the permitted minimum must be lower than the maximum` }
    if (a.startAngle < a.permittedMin || a.startAngle > a.permittedMax) return { error: `${where}: the start angle must be inside the permitted range` }
    if (a.targetAngle < a.permittedMin || a.targetAngle > a.permittedMax) return { error: `${where}: the target angle must be inside the permitted range` }
    if (Math.abs(a.targetAngle - a.startAngle) < MIN_RANGE_DEG) return { error: `${where}: start and target must be at least ${MIN_RANGE_DEG}° apart` }
    if (!Number.isInteger(a.reps) || a.reps < 1 || a.reps > 100) return { error: `${where}: repetitions must be a whole number from 1 to 100` }
    if (typeof a.stopCriteria !== 'string' || !a.stopCriteria.trim() || a.stopCriteria.length > 500) {
      return { error: `${where}: please write when the patient should stop (max 500 characters)` }
    }
    if (a.clinicalClearance !== true) return { error: `${where}: confirm clinical clearance before assigning` }
    exercises.push({
      _id: randomHex(24), exerciseId: a.exerciseId, side: a.side, startAngle: a.startAngle, targetAngle: a.targetAngle,
      permittedMin: a.permittedMin, permittedMax: a.permittedMax, reps: a.reps, stopCriteria: a.stopCriteria.trim(), clinicalClearance: true,
    })
  }
  return { exercises }
}

const text = (v, max, required = true) => typeof v === 'string' && v.trim().length <= max && (!required || v.trim().length > 0)
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi

export function validateCustom(b) {
  if (!b || typeof b !== 'object') return { error: 'Invalid exercise details' }
  if (!text(b.name, 80)) return { error: 'Exercise name is required (max 80 characters)' }
  if (!Object.hasOwn(MOVEMENT_JOINT, b.movement)) return { error: 'Unknown movement' }
  if (!['template', 'mannequin'].includes(b.source) || !POSITIONS.includes(b.position) || !['left', 'right'].includes(b.side)) {
    return { error: 'Invalid exercise details' }
  }
  if (!isAngle(b.startAngle) || !isAngle(b.endAngle) || Math.abs(b.endAngle - b.startAngle) < MIN_RANGE_DEG) {
    return { error: 'Angles must be numbers from 0 to 180, at least 10° apart' }
  }
  if (!text(b.setup, 400)) return { error: 'The starting position is required (max 400 characters)' }
  if (!Array.isArray(b.steps) || b.steps.length < 1 || b.steps.length > 8 || !b.steps.every((s) => text(s, 200))) {
    return { error: 'Add 1 to 8 steps (max 200 characters each)' }
  }
  if (!text(b.camera ?? '', 200, false) || !text(b.equipment ?? '', 100, false)) return { error: 'Invalid exercise details' }
  if (!int(b.holdSeconds ?? 0, 0, 60) || !int(b.defaultReps ?? 10, 1, 100) || !APP_LANGS.includes(b.lang)) return { error: 'Invalid exercise details' }
  return { value: b }
}

function toCatalogEntry(id, b, catalogRequest = 'none') {
  return {
    id, custom: true, name: b.name.trim(), lang: b.lang, movement: b.movement, position: b.position, source: b.source, side: b.side,
    setup: b.setup.trim(), ideal_form: b.steps.map((s) => s.trim()), equipment: (b.equipment ?? '').trim() || null,
    hold_seconds: b.holdSeconds ?? 0, default_reps: b.defaultReps ?? 10,
    illustrative_motion_deg: { start: b.startAngle, end: b.endAngle, label: 'set by the physiotherapist who created this exercise' },
    measurement: { joint: MOVEMENT_JOINT[b.movement], mediapipe_ids: MOVEMENT_IDS[b.movement], preferred_camera_view: (b.camera ?? '').trim() || null },
    pose: b.pose ?? null,
    catalogRequest,
  }
}

// ---- Flags: same rules as backend/src/data/flags.js -------------------------
export function demoFlags(state, now = Date.now()) {
  const since = now - 7 * 24 * 3600 * 1000
  const flagged = []
  for (const p of state.patients) {
    const week = state.sessions.filter((s) => s.patient === p._id && new Date(s.performedAt).getTime() >= since)
    const sessions = week.length
    const total = week.reduce((n, s) => n + s.totalReps, 0)
    const good = week.reduce((n, s) => n + s.goodReps, 0)
    const quality = total > 0 ? good / total : 0
    const maxPain = Math.max(0, ...week.map((s) => s.painScore ?? 0))
    const incidents = week.map((s) => s.incident).filter(Boolean)
    const lastSeen = week.length ? week.map((s) => s.performedAt).sort().at(-1) : null
    if (sessions < 3 || (total > 0 && quality < 0.5) || (sessions > 0 && total === 0) || maxPain >= 7 || incidents.length) {
      flagged.push({ patientId: p._id, name: p.name, sessions, total, good, quality, lastSeen, maxPain, incidents })
    }
  }
  return flagged.sort((a, b) => (b.incidents.length > 0) - (a.incidents.length > 0) || b.maxPain - a.maxPain || a.quality - b.quality)
}

// A finished try-out (Patient view) becomes a session, like POST /api/sessions
export function addDemoSession(state, patientId, summary, report = {}) {
  const reps = summary.reps ?? []
  state.sessions.push({
    _id: randomHex(24), patient: patientId, exerciseId: summary.exerciseId, side: summary.side, plan: summary.plan, reps,
    totalReps: reps.length, goodReps: reps.filter((r) => r.reachedTarget).length,
    painScore: report.painScore, incident: report.incident, performedAt: summary.performedAt ?? new Date().toISOString(),
  })
}

// ---- The pretend server -----------------------------------------------------
// ctx: { state, save(), catalogIds: Set, passThrough(path, opts) }
export async function handleDemoRequest(path, { method = 'GET', body } = {}, ctx) {
  const route = path.split('?')[0]
  if (PASS_THROUGH.some(([m, re]) => m === method && re.test(route))) return ctx.passThrough(path, { method, body })
  const { state } = ctx
  const done = (value) => { ctx.save(); return clone(value) }

  // Patients and their exercises
  if (method === 'GET' && route === '/physio/patients') {
    return clone({ patients: state.patients, maxExercises: null })
  }
  if (method === 'GET' && route === '/physio/flags') return clone({ flagged: demoFlags(state) })
  let m = route.match(/^\/physio\/patients\/([0-9a-f]{24})(\/exercises|\/sessions)?$/)
  if (m) {
    const patient = state.patients.find((p) => p._id === m[1])
    if (!patient) fail(404, 'Patient not found')
    if (method === 'GET' && m[2] === '/sessions') {
      const sessions = state.sessions.filter((s) => s.patient === patient._id)
        .sort((a, b) => new Date(b.performedAt) - new Date(a.performedAt)).slice(0, 50)
      return clone({ sessions })
    }
    if (method === 'PUT' && m[2] === '/exercises') {
      const known = new Set([...ctx.catalogIds, ...state.custom.map((c) => c.id)])
      const { error, exercises } = validateAssignments(body?.exercises, known)
      if (error) fail(400, error)
      patient.exercises = exercises
      return done({ patient })
    }
    if (method === 'DELETE' && !m[2]) {
      state.patients = state.patients.filter((p) => p._id !== patient._id)
      state.sessions = state.sessions.filter((s) => s.patient !== patient._id)
      return done({ ok: true })
    }
  }

  // Invites (a sample code: nobody can join a demo)
  if (method === 'GET' && route === '/physio/invites') return clone({ invites: state.invites })
  if (method === 'POST' && route === '/physio/invites') {
    const label = typeof body?.label === 'string' ? body.label.trim().slice(0, 60) : ''
    const code = `${randomHex(4)}-${randomHex(4)}`.toUpperCase()
    const now = new Date()
    const invite = { _id: randomHex(24), code, label, state: 'open', createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + 14 * 86400000).toISOString(), usedAt: null, usedBy: null }
    state.invites.unshift(invite)
    return done({ invite })
  }
  m = route.match(/^\/physio\/invites\/([0-9a-f]{24})$/)
  if (m && method === 'DELETE') {
    const invite = state.invites.find((i) => i._id === m[1] && i.state === 'open')
    if (!invite) fail(404, 'Not found')
    invite.state = 'revoked'
    return done({ invite })
  }

  // My exercises (physio-made)
  if (method === 'GET' && route === '/custom-exercises') return clone({ exercises: state.custom })
  if (method === 'POST' && route === '/custom-exercises') {
    const { error } = validateCustom(body)
    if (error) fail(400, error)
    if (state.custom.length >= 100) fail(400, 'You can create at most 100 exercises')
    const entry = toCatalogEntry(`custom:${randomHex(24)}`, body)
    state.custom.unshift(entry)
    return done({ exercise: entry })
  }
  m = route.match(/^\/custom-exercises\/([0-9a-f]{24})(\/request)?$/)
  if (m) {
    const id = `custom:${m[1]}`
    const i = state.custom.findIndex((c) => c.id === id)
    if (i < 0) fail(404, 'Not found')
    if (method === 'PUT' && !m[2]) {
      const { error } = validateCustom(body)
      if (error) fail(400, error)
      state.custom[i] = toCatalogEntry(id, body, state.custom[i].catalogRequest)
      return done({ exercise: state.custom[i] })
    }
    if (method === 'DELETE' && !m[2]) {
      if (state.patients.some((p) => p.exercises?.some((a) => a.exerciseId === id))) {
        fail(400, 'This exercise is assigned to a patient. Remove it from their plan first.')
      }
      state.custom.splice(i, 1)
      return done({ ok: true })
    }
    if (method === 'POST' && m[2]) {
      if (state.custom[i].catalogRequest === 'pending') fail(400, 'Already sent for review')
      // The review team never sees demo suggestions; the status shows how it works
      state.custom[i].catalogRequest = 'pending'
      return done({ ok: true })
    }
  }

  // Exercise videos, photos and links: none in the demo (uploads would reach the real server)
  if (method === 'GET' && (route === '/resources/mine' || route === '/resources/for-me')) return { resources: [] }

  fail(403, DEMO_BLOCKED)
}

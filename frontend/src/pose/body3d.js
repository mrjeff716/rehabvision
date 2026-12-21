// =============================================================================
// body3d.js — the 3D body model physios pose (and the home page's demo reel).
// No React. It uses the same pose as mannequin.js (joint angles in degrees,
// 0 = hanging straight down / straight), so recordings, detectMovement() and
// the server's format are unchanged; only the drawing is now 3D.
//
// Body frame: x = the person's left, y = up, z = forward (where they face).
//   limb direction for out-to-side angle a and forward angle f:
//     (σ·sin a·cos f, −cos a·cos f, sin f), σ = +1 left, −1 right
//   forearm: f + elbow bend; shank: f − knee bend; trunk lean turns the whole
//   body forward around x. The lowest point is then put on the floor (y = 0).
// A camera (yaw, pitch) projects points to the screen with a mild
// perspective; dragging a handle is solved back to joint angles by a small
// grid search that stays close to the current pose.
// =============================================================================

import { LIMITS } from './mannequin.js'

export const SEG = { UA: 62, FA: 58, TH: 92, SH: 92, TRUNK: 116, SHOULDER: 32, HIP: 18, NECK: 16, HEAD: 42, HEAD_R: 21, FOOT: 20 }

const rad = (d) => (d * Math.PI) / 180
const p0 = (pose, k) => pose[k] ?? 0
const dir = (a, f, s) => [s * Math.sin(rad(a)) * Math.cos(rad(f)), -Math.cos(rad(a)) * Math.cos(rad(f)), Math.sin(rad(f))]
const along = (p, d, len) => [p[0] + d[0] * len, p[1] + d[1] * len, p[2] + d[2] * len]

// Every point of the body for one pose: { pelvis, chest, neck, head, rShoulder, rElbow, rWrist, rHip, rKnee, rAnkle, rToe, (l...), rEye, lEye }
export function skeleton(pose) {
  const { UA, FA, TH, SH, TRUNK, SHOULDER, HIP, NECK, HEAD, FOOT } = SEG
  const p = { pelvis: [0, 0, 0], chest: [0, TRUNK, 0], neck: [0, TRUNK + NECK, 0], head: [0, TRUNK + HEAD, 0] }
  for (const [s, σ] of [['r', -1], ['l', 1]]) {
    const a = p0(pose, `${s}ShoulderAbd`), f = p0(pose, `${s}Shoulder`)
    p[`${s}Shoulder`] = [σ * SHOULDER, TRUNK, 0]
    p[`${s}Elbow`] = along(p[`${s}Shoulder`], dir(a, f, σ), UA)
    p[`${s}Wrist`] = along(p[`${s}Elbow`], dir(a, f + p0(pose, `${s}Elbow`), σ), FA)
    const ha = p0(pose, `${s}HipAbd`), h = p0(pose, `${s}Hip`), shank = h - p0(pose, `${s}Knee`)
    p[`${s}Hip`] = [σ * HIP, 0, 0]
    p[`${s}Knee`] = along(p[`${s}Hip`], dir(ha, h, σ), TH)
    p[`${s}Ankle`] = along(p[`${s}Knee`], dir(ha, shank, σ), SH)
    p[`${s}Toe`] = along(p[`${s}Ankle`], dir(ha, shank + 90, σ), FOOT)
    p[`${s}Eye`] = [σ * 7, TRUNK + HEAD + 4, 18]
  }
  // trunk lean: the whole body turns forward around the hips
  // (then stand, or lie, on the floor: the lowest point at y = 0)
  const T = rad(p0(pose, 'trunk')), c = Math.cos(T), sn = Math.sin(T)
  const keys = Object.keys(p)
  let floor = Infinity
  for (const k of keys) {
    const [x, y, z] = p[k]
    const v = [x, y * c - z * sn, y * sn + z * c]
    p[k] = v
    if (k === 'head') floor = Math.min(floor, v[1] - SEG.HEAD_R)
    else if (!k.endsWith('Eye')) floor = Math.min(floor, v[1])
  }
  for (const k of keys) p[k][1] -= floor
  return p
}

// ---- Camera ------------------------------------------------------------------
// yaw 0 = in front of the person, −90 = at their right side, +90 = their left;
// pitch = how far above (degrees). Screen: x right, y down, centred on `center`.
export function camera(yaw, pitch, { distance = 900, center = [0, 185, 0] } = {}) {
  const ψ = rad(yaw), φ = rad(pitch)
  return {
    yaw, pitch, distance, center,
    c: [Math.sin(ψ) * Math.cos(φ), Math.sin(φ), Math.cos(ψ) * Math.cos(φ)], // towards the camera
    r: [Math.cos(ψ), 0, -Math.sin(ψ)],                                       // screen right
    u: [-Math.sin(ψ) * Math.sin(φ), Math.cos(φ), -Math.cos(ψ) * Math.sin(φ)], // screen up
  }
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

// A body point on screen: x, y, depth z (larger = nearer) and the perspective scale k
export function project(cam, p) {
  const q = [p[0] - cam.center[0], p[1] - cam.center[1], p[2] - cam.center[2]]
  const z = dot(q, cam.c)
  const k = cam.distance / (cam.distance - z)
  return { x: dot(q, cam.r) * k, y: -dot(q, cam.u) * k, z, k }
}

// Upper arm, forearm, thigh and shank of both sides (point names)
export const LIMB_PAIRS = ['r', 'l'].flatMap((s) => [[`${s}Shoulder`, `${s}Elbow`], [`${s}Elbow`, `${s}Wrist`], [`${s}Hip`, `${s}Knee`], [`${s}Knee`, `${s}Ankle`]])

// Every body point of a pose, on screen
export function projectAll(cam, pose) {
  const sk = skeleton(pose)
  const out = {}
  for (const k of Object.keys(sk)) out[k] = project(cam, sk[k])
  return out
}

export const wrapYaw = (d) => ((((d + 180) % 360) + 360) % 360) - 180

// The saved recording keeps the nearest plain view: front, or side (right/left)
export function classifyView(yaw) {
  const y = wrapYaw(yaw)
  if (Math.abs(y) <= 45 || Math.abs(y) >= 135) return { view: 'front', side: null }
  return { view: 'side', side: y < 0 ? 'r' : 'l' }
}

// Starting camera for a saved recording: a three-quarter view, so it reads as 3D
export function startCamera(view, side) {
  if (view === 'side') return { yaw: side === 'l' ? 65 : -65, pitch: 10 }
  return { yaw: -22, pitch: 10 }
}

// ---- Handles: drag a point, move the joint above it -------------------------
export const HANDLES = [
  ...['r', 'l'].flatMap((s) => [
    { id: `${s}Shoulder`, point: `${s}Elbow`, keys: [`${s}Shoulder`, `${s}ShoulderAbd`] },
    { id: `${s}Elbow`, point: `${s}Wrist`, keys: [`${s}Elbow`] },
    { id: `${s}Hip`, point: `${s}Knee`, keys: [`${s}Hip`, `${s}HipAbd`] },
    { id: `${s}Knee`, point: `${s}Ankle`, keys: [`${s}Knee`] },
  ]),
  { id: 'trunk', point: 'head', keys: ['trunk'] },
]

const limitsOf = (key) => LIMITS[key === 'trunk' ? 'trunk' : key.slice(1)]
const clampTo = (key, v) => {
  const [lo, hi] = limitsOf(key)
  return Math.round(Math.min(hi, Math.max(lo, v))) || 0
}

// The joint angles that put the handle's point under the pointer (screen point
// `target`), preferring the smallest change from the current pose.
export function solveDrag(pose, handle, cam, target, { lambda = 0.02 } = {}) {
  const keys = handle.keys
  const cost = (vals) => {
    const next = { ...pose }
    keys.forEach((k, i) => { next[k] = vals[i] })
    const s = project(cam, skeleton(next)[handle.point])
    let c = (s.x - target.x) ** 2 + (s.y - target.y) ** 2
    keys.forEach((k, i) => { c += lambda * (vals[i] - p0(pose, k)) ** 2 })
    return c
  }
  let best = keys.map((k) => clampTo(k, p0(pose, k)))
  let bestCost = cost(best)
  const scan = (ranges) => {
    const grid = (i, vals) => {
      if (i === keys.length) {
        const c = cost(vals)
        if (c < bestCost) { bestCost = c; best = vals }
        return
      }
      for (const v of ranges[i]) grid(i + 1, [...vals, v])
    }
    grid(0, [])
  }
  const steps = (k, from, to, step) => {
    const [lo, hi] = limitsOf(k)
    const out = []
    for (let v = Math.max(lo, from); v <= Math.min(hi, to); v += step) out.push(Math.round(v))
    return out
  }
  scan(keys.map((k) => { const [lo, hi] = limitsOf(k); return steps(k, lo, hi, keys.length > 1 ? 8 : 4) }))
  scan(keys.map((k, i) => steps(k, best[i] - 8, best[i] + 8, 2)))
  scan(keys.map((k, i) => steps(k, best[i] - 2, best[i] + 2, 1)))
  return Object.fromEntries(keys.map((k, i) => [k, best[i] || 0]))
}

// Arrow keys on a focused handle: up/down move the main joint, left/right the
// out-to-side one (shoulder, hip); one-axis joints use all four.
export function keyPatch(pose, handle, key, step = 5) {
  const [main, side] = handle.keys
  const d = { ArrowUp: step, ArrowDown: -step, ArrowRight: step, ArrowLeft: -step }[key]
  if (d === undefined) return null
  const k = (key === 'ArrowLeft' || key === 'ArrowRight') && side ? side : main
  return { [k]: clampTo(k, p0(pose, k) + d) }
}

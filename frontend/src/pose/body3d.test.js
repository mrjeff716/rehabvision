// The 3D body points the same way as the flat body model, seen from the front
// or the side.   cd frontend && node --test src/pose/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { skeleton3d } from './body3d.js'
import { NEUTRAL, figure } from './mannequin.js'

// unit direction of a segment, in screen terms (x right, y down)
const dir2 = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy); return l < 1e-6 ? null : [dx / l, dy / l] }
const same = (a, b, msg) => {
  if (!a || !b) return assert.equal(a, b, msg)
  assert.ok(Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6, `${msg}: ${a} vs ${b}`)
}
const front = (p) => ({ x: p.x, y: -p.y }) // seen from the front: their left on screen right
const side = (p) => ({ x: p.z, y: -p.y })  // seen from their right side, facing right

const poses = [
  NEUTRAL,
  { ...NEUTRAL, rShoulderAbd: 70, rShoulder: 30, rElbow: 60, lHipAbd: 25, lHip: 40, lKnee: 50 },
  { ...NEUTRAL, lShoulder: 150, rHip: 90, rKnee: 90, rShoulderAbd: -20 },
]

test('seen from the front, arms and legs point where the flat figure draws them', () => {
  for (const pose of poses) {
    const j = skeleton3d(pose).joints, f = figure(pose, 'front').limbs
    for (const s of ['r', 'l']) {
      const arm = f[`${s}Arm`], leg = f[`${s}Leg`]
      same(dir2(front(j[`${s}Shoulder`]), front(j[`${s}Elbow`])), dir2(arm[0], arm[1]), `${s} upper arm`)
      same(dir2(front(j[`${s}Elbow`]), front(j[`${s}Wrist`])), dir2(arm[1], arm[2]), `${s} forearm`)
      same(dir2(front(j[`${s}Hip`]), front(j[`${s}Knee`])), dir2(leg[0], leg[1]), `${s} thigh`)
      same(dir2(front(j[`${s}Knee`]), front(j[`${s}Ankle`])), dir2(leg[1], leg[2]), `${s} shin`)
    }
  }
})

test('seen from the side (with trunk lean and ankle), it matches the side figure too', () => {
  for (const pose of [...poses, { ...NEUTRAL, trunk: 35, rShoulder: 80, rElbow: 40, rAnkle: 20, rHip: 30, rKnee: 60 }]) {
    const j = skeleton3d(pose).joints, f = figure(pose, 'side', 'r').limbs
    same(dir2(side(j.rShoulder), side(j.rElbow)), dir2(f.arm[0], f.arm[1]), 'upper arm')
    same(dir2(side(j.rElbow), side(j.rWrist)), dir2(f.arm[1], f.arm[2]), 'forearm')
    same(dir2(side(j.rHip), side(j.rKnee)), dir2(f.leg[0], f.leg[1]), 'thigh')
    same(dir2(side(j.rKnee), side(j.rAnkle)), dir2(f.leg[1], f.leg[2]), 'shin')
    same(dir2(side(j.rAnkle), side(j.rToes)), dir2(f.leg[2], f.leg[3]), 'foot')
  }
})

test('standing on the floor; a fist brings the fingertips back towards the palm', () => {
  const open = skeleton3d(NEUTRAL), fist = skeleton3d({ ...NEUTRAL, rFingers: 90 })
  assert.ok(Math.abs(Math.min(open.joints.rToes.y, open.joints.rHeel.y)) < 1e-9)
  const tips = (b) => b.bones.filter(([, to, r]) => r === 1.6 && to.x < 0).map(([, to]) => to) // right-hand finger bones
  const reach = (b) => Math.min(...tips(b).map((p) => p.y)) // hanging arm: fingertips are the lowest points
  assert.ok(reach(fist) > reach(open) + 10, 'a fist is shorter than an open hand')
})

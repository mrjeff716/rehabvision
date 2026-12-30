// The 3D body points the same way as the flat body model, seen from the front
// or the side.   cd frontend && node --test src/pose/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GRABBABLE, SIZE, drag, grab, skeleton3d } from './body3d.js'
import { LIMITS, NEUTRAL, figure } from './mannequin.js'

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
  for (const pose of [NEUTRAL, ...poses]) {
    const { joints } = skeleton3d(pose)
    assert.ok(Math.abs(Math.min(...['rSoleToes', 'rSoleHeel', 'lSoleToes', 'lSoleHeel'].map((k) => joints[k].y))) < 1e-9)
  }
  // hanging arm: fingertips are the lowest points of the hand
  assert.ok(fist.joints.rTips.y > open.joints.rTips.y + 0.05, 'a fist is shorter than an open hand')
})

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
test('real sizes: 1.75 m tall, and no pose stretches a bone', () => {
  const { joints } = skeleton3d(NEUTRAL)
  const top = joints.head.y + 0.115
  assert.ok(Math.abs(top - 1.75) < 0.03, `${top} m`)
  for (const pose of poses) {
    const { parts, joints: j } = skeleton3d(pose)
    assert.ok(Math.abs(dist(j.rShoulder, j.rElbow) - SIZE.upperArm) < 1e-9)
    assert.ok(Math.abs(dist(j.lKnee, j.lAnkle) - SIZE.shin) < 1e-9)
    for (const p of parts) { // every part's front is a unit vector at right angles to it: no skewed meshes
      const d = { x: p.to.x - p.at.x, y: p.to.y - p.at.y, z: p.to.z - p.at.z }
      assert.ok(Math.abs(d.x * p.front.x + d.y * p.front.y + d.z * p.front.z) < 1e-9, `${p.name} front`)
      assert.ok(Math.abs(Math.hypot(p.front.x, p.front.y, p.front.z) - 1) < 1e-9, `${p.name} unit`)
    }
  }
})

// Dragging, as the locked cameras see it (pixels: 300 to a metre)
const FRONT = (p) => ({ x: p.x * 300, y: -p.y * 300 }), SIDE = (p) => ({ x: p.z * 300, y: -p.y * 300 })
const pull = (pose, name, project, dx, dy) => {
  const g = grab(pose, name, project), p = project(skeleton3d(pose).joints[name])
  return [drag(pose, g, { x: p.x + dx, y: p.y + dy }, project), g]
}
const changed = (a, b) => Object.keys(b).filter((k) => (a[k] ?? 0) !== (b[k] ?? 0)).sort()

test('dragging a limb changes only the joint it hangs from', () => {
  const [arm] = pull(NEUTRAL, 'rElbow', FRONT, -0.326 * 300, -0.326 * 300) // out to the side, shoulder height
  assert.deepEqual(changed(NEUTRAL, arm), ['rShoulderAbd'])
  assert.ok(Math.abs(arm.rShoulderAbd - 90) <= 1, `${arm.rShoulderAbd}`)
  const [curl] = pull(NEUTRAL, 'lWrist', SIDE, 0.256 * 300, -0.256 * 300) // forearm level, seen from the side
  assert.deepEqual(changed(NEUTRAL, curl), ['lElbow'])
  assert.ok(Math.abs(curl.lElbow - 90) <= 1, `${curl.lElbow}`)
  const [knee] = pull(NEUTRAL, 'rAnkle', SIDE, -0.431 * 300, -0.431 * 300)
  assert.deepEqual(changed(NEUTRAL, knee), ['rKnee'])
  const [bow] = pull(NEUTRAL, 'head', SIDE, 200, 60)
  assert.deepEqual(changed(NEUTRAL, bow), ['trunk'])
  assert.ok(bow.trunk > 10)
})

test('from the front an elbow cannot bend on screen, so the whole arm follows', () => {
  const [out, g] = pull(NEUTRAL, 'rWrist', FRONT, -120, -40)
  assert.deepEqual(g.keys, ['rShoulderAbd', 'rShoulder'])
  assert.ok(out.rShoulderAbd > 15)
})

test('a sideways pull seen by a real camera (a little above, with perspective) does not move the limb forward', () => {
  const camera = (p) => { const d = 5.7 - p.z - (p.y - 1.1) * 0.044; return { x: (p.x / d) * 1370, y: -((p.y - 1.1 - p.z * 0.044) / d) * 1370 } }
  for (const [name, dx] of [['rElbow', -80], ['lWrist', 100], ['rAnkle', -60], ['lKnee', 40]]) {
    const [p] = pull(NEUTRAL, name, camera, dx, -20)
    assert.deepEqual(changed(NEUTRAL, p).map((k) => k.slice(-3)), ['Abd'], name)
  }
})

test('in a close-up only the hand or foot moves', () => {
  assert.deepEqual(grab(NEUTRAL, 'rTips', FRONT, true).keys, ['rFingers'])
  assert.deepEqual(grab(NEUTRAL, 'lToes', FRONT, true).keys, ['lAnkle'])
  const p = skeleton3d(NEUTRAL).joints.rTips, q = SIDE(p)
  const fist = drag(NEUTRAL, grab(NEUTRAL, 'rTips', SIDE, true), { x: q.x + 20, y: q.y - 25 }, SIDE)
  assert.ok(fist.rFingers > 40, `${fist.rFingers}`)
})

test('any limb pulled anywhere stays within what a body can do', () => {
  for (const name of GRABBABLE) for (const project of [FRONT, SIDE]) for (const [dx, dy] of [[900, 0], [-900, 50], [0, -900], [3, 900]]) {
    const [p] = pull(poses[1], name, project, dx, dy)
    for (const [k, a] of Object.entries(p)) {
      const [lo, hi] = LIMITS[k === 'trunk' ? k : k.slice(1)]
      assert.ok(Number.isInteger(a) && a >= lo && a <= hi, `${name}: ${k} = ${a}`)
    }
  }
})

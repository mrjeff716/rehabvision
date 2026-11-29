// Body model: dragging round trips, multi-position detection, old recordings.
//   cd frontend && node --test src/pose/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NEUTRAL, angleFromDrag, detectMovement, figure, handles, upgradeRecording } from './mannequin.js'

const dragTo = (pose, view, side, key, target) => {
  const h = handles(view, side).find((x) => x.key === key)
  const want = figure({ ...pose, [key]: target }, view, side).limbs[h.limb][h.tip]
  const pivot = figure(pose, view, side).limbs[h.limb][h.pivot]
  return angleFromDrag(pose, h, pivot, want)
}

test('dragging a handle to where the joint would be gives that angle', () => {
  assert.equal(dragTo(NEUTRAL, 'front', 'r', 'rShoulderAbd', 90), 90)
  assert.equal(dragTo(NEUTRAL, 'front', 'r', 'lHipAbd', -20), -20)
  const lean = { ...NEUTRAL, trunk: 30, rShoulder: 40 }
  assert.equal(dragTo(lean, 'side', 'r', 'rShoulder', 120), 120)
  assert.equal(dragTo(lean, 'side', 'r', 'rElbow', 90), 90)
  assert.equal(dragTo({ ...lean, rHip: 90 }, 'side', 'r', 'rKnee', 110), 110)
})

test('several positions: the end is the position furthest from the start', () => {
  const frames = [NEUTRAL, { ...NEUTRAL, lKnee: 60 }, { ...NEUTRAL, lKnee: 120 }, { ...NEUTRAL, lKnee: 20 }]
  assert.deepEqual(detectMovement({ view: 'side', side: 'l', frames }), { movement: 'knee_flexion', side: 'left', startAngle: 0, endAngle: 120 })
  assert.equal(detectMovement({ view: 'side', frames: [NEUTRAL] }), null)
})

test('a front-view raise and a side-view raise both count as shoulder elevation', () => {
  assert.equal(detectMovement({ frames: [NEUTRAL, { ...NEUTRAL, rShoulderAbd: 90 }] }).movement, 'shoulder_elevation')
  assert.equal(detectMovement({ frames: [NEUTRAL, { ...NEUTRAL, rShoulder: 150 }] }).endAngle, 150)
})

test('old front-view recordings still mean "out to the side"', () => {
  const rec = upgradeRecording({ view: 'front', start: { rShoulder: 0, rHip: 0 }, end: { rShoulder: 0, rHip: 30 } })
  assert.equal(rec.frames[1].rHipAbd, 30)
  assert.equal(rec.frames[1].rHip, 0)
  assert.equal(detectMovement(rec).movement, 'hip_abduction')
})

test('top view: an arm at shoulder height swings from the side to the front', async () => {
  const { dragPatch, handles: hs, figure: fig } = await import('./mannequin.js')
  const pose = { ...NEUTRAL, rShoulderAbd: 90 }
  const h = hs('top').find((x) => x.key === 'rShoulderAbd')
  const S = fig(pose, 'top').limbs.rArm[0]
  const p = dragPatch(pose, h, S, { x: S.x, y: S.y + 50 }) // drag straight forward
  assert.equal(p.rShoulder, 90)
  assert.equal(p.rShoulderAbd, 0)
  assert.equal(detectMovement({ frames: [pose, { ...pose, ...p }] }), null) // still at shoulder height: elevation unchanged
})

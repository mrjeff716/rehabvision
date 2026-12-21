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

test('ankle: dragging the toes gives the angle, and an ankle move is detected', () => {
  assert.equal(dragTo(NEUTRAL, 'side', 'r', 'rAnkle', 20), 20)
  assert.equal(dragTo({ ...NEUTRAL, rHip: 60, rKnee: 70 }, 'side', 'r', 'rAnkle', -40), -40)
  assert.deepEqual(detectMovement({ view: 'side', side: 'r', frames: [NEUTRAL, { ...NEUTRAL, rAnkle: 20 }] }),
    { movement: 'ankle_dorsiflexion', side: 'right', startAngle: 0, endAngle: 20 })
  assert.equal(detectMovement({ frames: [NEUTRAL, { ...NEUTRAL, lAnkle: -40 }] }).movement, 'ankle_plantarflexion')
})

test('standing on pointed toes: the toes stay on the floor and the heel lifts', async () => {
  const { FLOOR_Y } = await import('./mannequin.js')
  const leg = figure({ ...NEUTRAL, rAnkle: -40 }, 'side', 'r').limbs.leg
  assert.ok(Math.abs(leg[3].y - FLOOR_Y) < 0.01)
  assert.ok(leg[2].y < FLOOR_Y - 10)
})

test('a pose built from choices is detected back as the same movement and angles', async () => {
  const { recordingFor } = await import('./mannequin.js')
  const cases = [
    ['sitting', 'knee_flexion', 'right', 90, 0],
    ['standing', 'elbow_flexion', 'left', 0, 130],
    ['standing', 'shoulder_elevation', 'right', 0, 150],
    ['standing', 'hip_abduction', 'left', 0, 30],
    ['standing', 'hip_flexion_extension', 'right', 0, 90],
    ['sitting', 'ankle_dorsiflexion', 'right', 0, 20],
    ['standing', 'ankle_plantarflexion', 'left', 0, 40],
  ]
  for (const [position, movement, side, startAngle, endAngle] of cases) {
    const got = detectMovement(recordingFor({ position, movement, side, startAngle, endAngle }))
    assert.deepEqual(got, { movement, side, startAngle, endAngle }, movement)
  }
  assert.deepEqual(recordingFor({ position: 'sitting', movement: 'finger_flexion', side: 'left', startAngle: 0, endAngle: 80 }).frames, [])
  // heel raise poses like pointed toes; the physio's choice of movement is kept by the editor
  assert.equal(detectMovement(recordingFor({ position: 'standing', movement: 'heel_raise', side: 'right', startAngle: 0, endAngle: 30 })).movement, 'ankle_plantarflexion')
})

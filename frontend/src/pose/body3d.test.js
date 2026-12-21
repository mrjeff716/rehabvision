import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HANDLES, camera, classifyView, keyPatch, project, skeleton, solveDrag, startCamera } from './body3d.js'
import { NEUTRAL, detectMovement } from './mannequin.js'

const near = (a, b, tol = 0.5) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`)
const handle = (id) => HANDLES.find((h) => h.id === id)

test('neutral: standing on the floor, head on top, right side at −x', () => {
  const p = skeleton(NEUTRAL)
  near(Math.min(p.rAnkle[1], p.lAnkle[1], p.rToe[1]), 0)
  assert.ok(p.head[1] > p.chest[1] && p.chest[1] > p.pelvis[1])
  assert.ok(p.rShoulder[0] < 0 && p.lShoulder[0] > 0)
  assert.ok(p.rToe[2] > p.rAnkle[2]) // feet point forward
})

test('shoulder: forward raise goes forward, out to the side goes sideways', () => {
  const fwd = skeleton({ ...NEUTRAL, rShoulder: 90 })
  near(fwd.rElbow[2] - fwd.rShoulder[2], 62)
  near(fwd.rElbow[1], fwd.rShoulder[1])
  const out = skeleton({ ...NEUTRAL, rShoulderAbd: 90, lShoulderAbd: 90 })
  near(out.rElbow[0] - out.rShoulder[0], -62)
  near(out.lElbow[0] - out.lShoulder[0], 62)
  const up = skeleton({ ...NEUTRAL, rShoulder: 180 })
  near(up.rElbow[1] - up.rShoulder[1], 62)
})

test('knee and elbow bends, trunk lean', () => {
  const k = skeleton({ ...NEUTRAL, rHip: 90, rKnee: 90 })
  near(k.rKnee[2] - k.rHip[2], 92)       // thigh forward
  near(k.rKnee[1] - k.rAnkle[1], 92)     // shank straight down
  const e = skeleton({ ...NEUTRAL, rElbow: 90 })
  near(e.rWrist[2] - e.rElbow[2], 58)    // forearm forward
  const lean = skeleton({ ...NEUTRAL, trunk: 30 })
  assert.ok(lean.head[2] > lean.pelvis[2] + 50)
})

test('camera: front view mirrors (their right on your left), side view faces right', () => {
  const p = skeleton(NEUTRAL)
  const front = camera(0, 0)
  assert.ok(project(front, p.rShoulder).x < project(front, p.lShoulder).x)
  assert.ok(project(front, p.head).y < project(front, p.pelvis).y) // screen y grows downward
  const side = camera(-90, 0)
  const raised = skeleton({ ...NEUTRAL, rShoulder: 90 })
  assert.ok(project(side, raised.rWrist).x > project(side, p.rWrist).x + 50)
  assert.ok(project(side, p.rShoulder).z > project(side, p.lShoulder).z) // right side nearer
})

test('classifyView / startCamera agree', () => {
  assert.deepEqual(classifyView(0), { view: 'front', side: null })
  assert.deepEqual(classifyView(-90), { view: 'side', side: 'r' })
  assert.deepEqual(classifyView(90), { view: 'side', side: 'l' })
  assert.deepEqual(classifyView(170), { view: 'front', side: null })
  for (const [v, s] of [['front', 'r'], ['side', 'r'], ['side', 'l']]) {
    const c = classifyView(startCamera(v, s).yaw)
    assert.equal(c.view, v)
    if (v === 'side') assert.equal(c.side, s)
  }
})

test('dragging a handle recovers the joint angle', () => {
  const cases = [
    ['rShoulder', { rShoulder: 60 }, camera(-90, 5)],
    ['lShoulder', { lShoulderAbd: 70 }, camera(0, 5)],
    ['rElbow', { rElbow: 100 }, camera(-90, 5)],
    ['rKnee', { rKnee: 80 }, camera(-90, 5)],
    ['rHip', { rHip: 45 }, camera(-90, 5)],
    ['trunk', { trunk: 30 }, camera(-90, 5)],
  ]
  for (const [id, want, cam] of cases) {
    const h = handle(id)
    const goal = project(cam, skeleton({ ...NEUTRAL, ...want })[h.point])
    const got = solveDrag(NEUTRAL, h, cam, goal)
    for (const [k, v] of Object.entries(want)) near(got[k], v, 3)
  }
})

test('oblique views: the dragged point lands under the pointer', () => {
  const cam = camera(-55, 20)
  for (const [id, want] of [['rHip', { rHip: 45, rHipAbd: 10 }], ['lShoulder', { lShoulder: 40, lShoulderAbd: 50 }]]) {
    const h = handle(id)
    const goal = project(cam, skeleton({ ...NEUTRAL, ...want })[h.point])
    const got = project(cam, skeleton({ ...NEUTRAL, ...solveDrag(NEUTRAL, h, cam, goal) })[h.point])
    assert.ok(Math.hypot(got.x - goal.x, got.y - goal.y) < 2, id)
  }
})

test('solveDrag stays inside the joint limits', () => {
  const h = handle('rElbow')
  const got = solveDrag(NEUTRAL, h, camera(-90, 0), { x: 5000, y: -5000 })
  assert.ok(got.rElbow >= 0 && got.rElbow <= 160)
})

test('arrow keys: up/down main joint, left/right out to the side', () => {
  assert.deepEqual(keyPatch(NEUTRAL, handle('rShoulder'), 'ArrowUp'), { rShoulder: 5 })
  assert.deepEqual(keyPatch(NEUTRAL, handle('rShoulder'), 'ArrowRight'), { rShoulderAbd: 5 })
  assert.deepEqual(keyPatch(NEUTRAL, handle('rKnee'), 'ArrowLeft'), { rKnee: 0 })
  assert.equal(keyPatch(NEUTRAL, handle('rKnee'), 'Enter'), null)
})

test('a recording posed in 3D is still detected as a movement', () => {
  const frames = [NEUTRAL, { ...NEUTRAL, rShoulderAbd: 90 }]
  assert.deepEqual(detectMovement({ view: 'front', side: 'r', frames }), { movement: 'shoulder_elevation', side: 'right', startAngle: 0, endAngle: 90 })
})

// Physio-made exercises: checking, conversion to the catalog shape, the
// catalog brief (option D), and custom ids in assignments. Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateCustom, toCatalogEntry, catalogBrief, isCustomId, customId } from './customExercises.js'
import { MOVEMENTS } from './movements.js'
import { validateAssignments } from '../routes/physio.js'

const good = {
  name: 'Wall slide', movement: 'shoulder_elevation', source: 'mannequin', position: 'standing', side: 'right',
  startAngle: 0, endAngle: 120, setup: 'Stand facing a wall.', steps: ['Slide your hands up the wall.', 'Slide back down slowly.'],
  camera: 'Front view', equipment: '', holdSeconds: 3, defaultReps: 10, lang: 'fr',
  pose: { view: 'front', start: { rShoulder: 0, rElbow: 0, lShoulder: 0, lElbow: 0, rHip: 0, rKnee: 0, lHip: 0, lKnee: 0 }, end: { rShoulder: 120, rElbow: 0, lShoulder: 0, lElbow: 0, rHip: 0, rKnee: 0, lHip: 0, lKnee: 0 } },
}

test('a complete exercise passes and is cleaned', () => {
  const { value, error } = validateCustom({ ...good, name: '  Wall slide  ', extra: 'ignored' })
  assert.equal(error, undefined)
  assert.equal(value.name, 'Wall slide')
  assert.equal(value.extra, undefined)
})

test('bad input is rejected with a clear message', () => {
  assert.match(validateCustom({ ...good, name: '' }).error, /name is required/)
  assert.equal(validateCustom({ ...good, movement: 'neck_rotation' }).error, 'Unknown movement')
  assert.equal(validateCustom({ ...good, movement: 'constructor' }).error, 'Unknown movement')
  assert.match(validateCustom({ ...good, endAngle: 5 }).error, /at least 10° apart/)
  assert.match(validateCustom({ ...good, endAngle: 200 }).error, /0 to 180/)
  assert.match(validateCustom({ ...good, steps: [] }).error, /1 to 8 steps/)
  assert.match(validateCustom({ ...good, steps: Array(9).fill('x') }).error, /1 to 8 steps/)
  assert.equal(validateCustom({ ...good, lang: 'xx' }).error, 'Invalid exercise details')
  assert.equal(validateCustom({ ...good, pose: { view: 'top' } }).error, 'Invalid exercise details')
  assert.equal(validateCustom({ ...good, pose: { ...good.pose, end: { ...good.pose.end, hack: 1 } } }).error, 'Invalid exercise details')
})

test('catalog-shaped entry carries the movement landmarks and the physio’s text', () => {
  const doc = { _id: 'a'.repeat(24), ...validateCustom(good).value }
  const e = toCatalogEntry(doc)
  assert.equal(e.id, 'custom:' + 'a'.repeat(24))
  assert.ok(isCustomId(e.id))
  assert.deepEqual(e.measurement.mediapipe_ids, MOVEMENTS.shoulder_elevation.ids)
  assert.deepEqual(e.illustrative_motion_deg.start, 0)
  assert.deepEqual(e.ideal_form, good.steps)
  assert.equal(e.lang, 'fr')
})

test('catalog brief: valid JSON entry, angles.js line and an 8-language checklist', () => {
  const b = catalogBrief({ _id: 'b'.repeat(24), ...validateCustom({ ...good, movement: 'hip_abduction' }).value })
  assert.equal(b.id, 'wall_slide')
  assert.deepEqual(b.entry.measurement.mediapipe_ids, MOVEMENTS.hip_abduction.ids)
  assert.deepEqual(b.entry.measurement.mediapipe_landmarks_per_side.left, ['left_shoulder', 'left_hip', 'left_knee', 'right_hip'])
  assert.match(b.anglesCode, /hipAbductionAngle\(shoulder, hip, knee, otherHip\)/)
  assert.ok(b.checklist.some((c) => /all 8 languages/.test(c)))
  JSON.parse(JSON.stringify(b.entry))
})

test('assignments accept only this physio’s own custom ids', () => {
  const mine = customId({ _id: 'c'.repeat(24) })
  const other = customId({ _id: 'd'.repeat(24) })
  const a = { side: 'left', startAngle: 0, targetAngle: 90, permittedMin: 0, permittedMax: 90, reps: 10, stopCriteria: 'pain', clinicalClearance: true }
  assert.ok(validateAssignments([{ ...a, exerciseId: mine }], 3, new Set([mine])).exercises)
  assert.equal(validateAssignments([{ ...a, exerciseId: other }], 3, new Set([mine])).error, 'Exercise 1: unknown exercise')
})

test('recordings: trunk lean and the other-side setting are accepted, unknown fields are not', () => {
  const pose = { ...good.pose, view: 'side', otherSide: 'same', start: { ...good.pose.start, trunk: 30 } }
  assert.ok(validateCustom({ ...good, pose }).value)
  assert.ok(validateCustom(good).value) // older recordings without trunk / otherSide
  assert.equal(validateCustom({ ...good, pose: { ...pose, otherSide: 'flying' } }).error, 'Invalid exercise details')
  assert.equal(validateCustom({ ...good, pose: { ...pose, extra: 1 } }).error, 'Invalid exercise details')
  assert.equal(validateCustom({ ...good, pose: { ...pose, start: { ...pose.start, trunk: 500 } } }).error, 'Invalid exercise details')
})

// Plan limits for exercises per patient: Starter 3, Growth 6, Practice none
// (only the technical ceiling). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateAssignments } from './physio.js'
import { PLANS } from '../data/pricing.js'
import { CATALOG, MAX_EXERCISES_PER_PATIENT } from '../data/exercises.js'

// n valid, distinct assignments (exercise × side pairs from the catalog)
const make = (n) => CATALOG.exercises.flatMap((ex) => ['left', 'right'].map((side) => ({
  exerciseId: ex.id, side, startAngle: 10, targetAngle: 60, permittedMin: 0, permittedMax: 90,
  reps: 10, stopCriteria: 'sharp pain', clinicalClearance: true,
}))).slice(0, n)

test('Starter allows 3 exercises, not 4', () => {
  assert.ok(validateAssignments(make(3), PLANS.starter.maxExercises).exercises)
  assert.equal(validateAssignments(make(4), PLANS.starter.maxExercises).error, 'A patient can have at most 3 exercises')
})

test('Growth allows 6 exercises, not 7', () => {
  assert.ok(validateAssignments(make(6), PLANS.growth.maxExercises).exercises)
  assert.equal(validateAssignments(make(7), PLANS.growth.maxExercises).error, 'A patient can have at most 6 exercises')
})

test('Practice has no plan limit', () => {
  assert.equal(PLANS.practice.maxExercises, null)
  const all = make(MAX_EXERCISES_PER_PATIENT)
  assert.ok(validateAssignments(all, PLANS.practice.maxExercises).exercises)
})

test('the technical ceiling still applies with no plan limit', () => {
  const tooMany = Array.from({ length: MAX_EXERCISES_PER_PATIENT + 1 }, () => ({}))
  assert.equal(validateAssignments(tooMany, null).error, `A patient can have at most ${MAX_EXERCISES_PER_PATIENT} exercises`)
})

// Every exercise's recommended angles (the defaults in the physio's exercise
// editor) must be a plan the server accepts as they are.
test('recommended angles of every catalog exercise pass the assignment checks', () => {
  for (const ex of CATALOG.exercises) {
    const r = ex.recommended_angles_deg
    assert.ok(r, `${ex.id}: no recommended_angles_deg`)
    const { error } = validateAssignments([{
      exerciseId: ex.id, side: 'right', startAngle: r.start, targetAngle: r.target,
      permittedMin: r.permitted_min, permittedMax: r.permitted_max,
      reps: 10, stopCriteria: 'sharp pain', clinicalClearance: true,
    }])
    assert.equal(error, undefined, `${ex.id}: ${error}`)
  }
})

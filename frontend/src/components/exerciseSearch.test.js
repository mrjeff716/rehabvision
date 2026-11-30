// Tests for the exercise picker's search. Run: cd frontend && node --test "src/**/*.test.js"
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fold, jointOf, searchExercises } from './exerciseSearch.js'

const items = [
  { id: 'heel', name: 'Glissement du talon', alt: ['Supine heel slide'], joint: 'knee', jointName: 'genou' },
  { id: 'sq', name: 'Mini squat', alt: ['Mini squat'], joint: 'knee', jointName: 'genou' },
  { id: 'abd', name: 'Abduction de l’épaule', alt: ['Standing shoulder abduction'], joint: 'shoulder', jointName: 'épaule' },
  { id: 'curl', name: 'Flexion du coude', alt: ['Standing bicep curl'], joint: 'elbow', jointName: 'coude' },
  { id: 'custom:1', name: 'Élévation latérale', alt: [], joint: 'shoulder', jointName: 'épaule' },
]
const ids = (list) => list.map((x) => x.id)

test('empty search lists everything in catalog order', () => {
  assert.deepEqual(ids(searchExercises(items, '')), ids(items))
  assert.deepEqual(ids(searchExercises(items, '   ')), ids(items))
})

test('ignores case and accents', () => {
  assert.deepEqual(ids(searchExercises(items, 'ELEVATION')), ['custom:1'])
  assert.deepEqual(ids(searchExercises(items, 'epaule')), ['abd', 'custom:1'])
})

test('finds the English catalog name while the app is in another language', () => {
  assert.deepEqual(ids(searchExercises(items, 'bicep')), ['curl'])
  assert.deepEqual(ids(searchExercises(items, 'heel slide')), ['heel'])
})

test('finds exercises by joint, in the app language or English', () => {
  assert.deepEqual(ids(searchExercises(items, 'genou')), ['heel', 'sq'])
  assert.deepEqual(ids(searchExercises(items, 'knee')), ['heel', 'sq'])
})

test('every word must match, in any order', () => {
  assert.deepEqual(ids(searchExercises(items, 'squat mini')), ['sq'])
  assert.deepEqual(ids(searchExercises(items, 'squat shoulder')), [])
})

test('names that start with the search come first', () => {
  // "flexion" is inside two names, but only one starts with it
  const list = [...items, { id: 'kf', name: 'Genou: flexion assise', alt: [], joint: 'knee', jointName: 'genou' }]
  assert.deepEqual(ids(searchExercises(list, 'flex')), ['curl', 'kf'])
})

test('the joint filter narrows the list, with or without a search', () => {
  assert.deepEqual(ids(searchExercises(items, '', 'shoulder')), ['abd', 'custom:1'])
  assert.deepEqual(ids(searchExercises(items, 'abduction', 'knee')), [])
})

test('Arabic: hamza forms, taa marbuta and vowel marks are ignored', () => {
  assert.equal(fold('إِطالة الرُّكبة'), fold('اطاله الركبه'))
  const ar = [{ id: 'a', name: 'انزلاق الكعب', alt: [], joint: 'knee', jointName: 'الركبة' }]
  assert.deepEqual(ids(searchExercises(ar, 'الركبه')), ['a'])
})

test('Armenian: the ligature և matches եւ', () => {
  assert.equal(fold('Ուս և արմունկ'), fold('ուս եւ արմունկ'))
})

test('jointOf reads built-in and physio-made exercises', () => {
  assert.equal(jointOf({ primary_joint: 'hip' }), 'hip')
  assert.equal(jointOf({ custom: true, measurement: { joint: 'elbow' } }), 'elbow')
  assert.equal(jointOf({}), null)
})

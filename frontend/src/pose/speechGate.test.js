// Run: cd frontend && node --test src/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeSpeechGate } from './speechGate.js'

// Calls the gate every frame (~30 fps) for `ms` and returns the times it spoke
const run = (gate, key, from, ms) => {
  const spoke = []
  for (let now = from; now < from + ms; now += 33) if (gate(key, now)) spoke.push(now)
  return spoke
}

test('a warning that lasts 20 s is said 3 times, 7.5 s apart', () => {
  const spoke = run(makeSpeechGate(), 'notVisible', 0, 20000)
  assert.equal(spoke.length, 3)
  for (let i = 1; i < spoke.length; i++) assert.ok(spoke[i] - spoke[i - 1] >= 7500)
})

test('the same warning coming back soon after is not repeated before 7.5 s', () => {
  const gate = makeSpeechGate()
  assert.equal(gate('tooFar', 0), true)
  assert.equal(gate('tooFar', 3000), false) // came back after 3 s: stays quiet
  assert.equal(gate('tooFar', 7000), false) // 7 s: still quiet
  assert.equal(gate('tooFar', 7500), true)
})

test('different messages keep a 2.5 s gap between them', () => {
  const gate = makeSpeechGate()
  assert.equal(gate('notVisible', 0), true)
  assert.equal(gate('good', 1000), false)
  assert.equal(gate('good', 2600), true)
  assert.equal(gate('tooFar', 5200), true) // first time for this warning, and 2.5 s since "good"
})

test('rep feedback is not held to the 7.5 s warning limit', () => {
  const gate = makeSpeechGate()
  assert.equal(gate('good', 0), true)
  assert.equal(gate('good', 2600), true)
})

test('force always speaks (e.g. all reps done)', () => {
  const gate = makeSpeechGate()
  assert.equal(gate('notVisible', 0), true)
  assert.equal(gate('done', 100, true), true)
})

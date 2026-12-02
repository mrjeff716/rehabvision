// Run: cd frontend && node --test src/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sessionStats, qualityTone, formatDuration } from './sessionStats.js'

const rep = (peakAngle, reachedTarget, t) => ({ peakAngle, reachedTarget, t })

test('bending exercise: best angle is the biggest peak', () => {
  const s = sessionStats({
    plan: { startAngle: 0, targetAngle: 90, reps: 10 },
    reps: [rep(70, false, 1000), rep(92, true, 5000), rep(85, true, 76000)],
  })
  assert.equal(s.total, 3)
  assert.equal(s.good, 2)
  assert.equal(s.planned, 10)
  assert.equal(s.bestAngle, 92)
  assert.equal(s.averageAngle, 82)
  assert.ok(Math.abs(s.bestProgress - 92 / 90) < 1e-9)
  assert.equal(s.durationSec, 75)
  assert.deepEqual(s.peaks, [70, 92, 85])
})

test('straightening exercise: best angle is the smallest peak', () => {
  const s = sessionStats({
    plan: { startAngle: 90, targetAngle: 10, reps: 5 },
    reps: [rep(30, false, 0), rep(12, true, 2000)],
  })
  assert.equal(s.bestAngle, 12)
  assert.ok(Math.abs(s.bestProgress - 78 / 80) < 1e-9)
})

test('no reps: nothing to show, no crash', () => {
  const s = sessionStats({ plan: { startAngle: 0, targetAngle: 90, reps: 10 }, reps: [] })
  assert.equal(s.total, 0)
  assert.equal(s.bestAngle, null)
  assert.equal(s.averageAngle, null)
  assert.equal(s.bestProgress, null)
  assert.equal(s.durationSec, null)
})

test('one rep: no duration; missing plan is tolerated', () => {
  assert.equal(sessionStats({ plan: { startAngle: 0, targetAngle: 90 }, reps: [rep(50, false, 9)] }).durationSec, null)
  assert.equal(sessionStats({ reps: [rep(50, false, 9)] }).bestAngle, 50)
  assert.equal(sessionStats(null).total, 0)
})

test('quality tone uses the physio table thresholds', () => {
  assert.equal(qualityTone(8, 10), 'good')
  assert.equal(qualityTone(5, 10), 'mixed')
  assert.equal(qualityTone(4, 10), 'low')
  assert.equal(qualityTone(0, 0), 'low')
})

test('duration format', () => {
  assert.equal(formatDuration(75), '1:15')
  assert.equal(formatDuration(5), '0:05')
  assert.equal(formatDuration(null), null)
})

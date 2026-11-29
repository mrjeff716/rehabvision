import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isPaused } from './physioStatus.js'

test('soft pause: free first month, then paid-until, each with 7 grace days', () => {
  const now = new Date('2026-06-01')
  assert.equal(isPaused({ createdAt: new Date('2026-05-01') }, now), false)          // in the free month
  assert.equal(isPaused({ createdAt: new Date('2026-04-28') }, now), false)          // free month over, in grace
  assert.equal(isPaused({ createdAt: new Date('2026-04-01') }, now), true)           // never paid
  assert.equal(isPaused({ createdAt: new Date('2025-01-01'), billing: { paidUntil: new Date('2026-05-28') } }, now), false)
  assert.equal(isPaused({ createdAt: new Date('2025-01-01'), billing: { paidUntil: new Date('2026-05-20') } }, now), true)
})

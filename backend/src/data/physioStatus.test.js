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

test('a cancelled subscription pauses when the paid time ends, with no grace days', () => {
  const now = new Date('2026-06-01')
  const billing = { paidUntil: new Date('2026-05-28'), cancelledAt: new Date('2026-05-01') }
  assert.equal(isPaused({ createdAt: new Date('2025-01-01'), billing }, now), true)
  assert.equal(isPaused({ createdAt: new Date('2025-01-01'), billing: { ...billing, paidUntil: new Date('2026-06-10') } }, now), false)
})

test('the Whish number is only given to verified physios', async () => {
  const { whishNumberFor } = await import('./physioStatus.js')
  const now = new Date('2026-06-01')
  const verified = { verification: { status: 'approved', verifiedUntil: new Date('2027-01-01') } }
  assert.equal(whishNumberFor(verified, now, {}), '+961 03 746 421')
  assert.equal(whishNumberFor({ verification: { status: 'pending' } }, now, {}), null)
  assert.equal(whishNumberFor({}, now, {}), null)
  assert.equal(whishNumberFor(verified, now, { WHISH_NUMBER: '+961 1 111 111' }), '+961 1 111 111')
})

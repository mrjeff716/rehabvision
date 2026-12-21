// Demo access rules (data/demo.js). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decide, demoStatus, demoView, requestProblem } from './demo.js'

const physio = (demo) => ({ demo })

test('a physio with no request can ask; pending or approved cannot ask again', () => {
  assert.equal(demoStatus(physio(undefined)), 'none')
  assert.equal(requestProblem(physio(undefined)), null)
  assert.equal(requestProblem(physio({ status: 'rejected' })), null)
  assert.match(requestProblem(physio({ status: 'pending' })), /already waiting/)
  assert.match(requestProblem(physio({ status: 'approved' })), /already have/)
})

test('the review team approves or rejects a pending request, with a note', () => {
  const requestedAt = new Date('2026-12-01')
  const ok = decide(physio({ status: 'pending', requestedAt }), 'approve', '  welcome  ', 'Admin')
  assert.equal(ok.demo.status, 'approved')
  assert.equal(ok.demo.note, 'welcome')
  assert.equal(ok.demo.reviewedBy, 'Admin')
  assert.equal(ok.demo.requestedAt, requestedAt)
  assert.equal(decide(physio({ status: 'pending', requestedAt }), 'reject', '', 'A').demo.status, 'rejected')
})

test('only pending requests can be decided, only approved access revoked', () => {
  assert.equal(decide(physio(undefined), 'approve').error, 'Nothing to review')
  assert.equal(decide(physio({ status: 'approved' }), 'reject').error, 'Nothing to review')
  assert.equal(decide(physio({ status: 'pending' }), 'delete').error, 'Invalid decision')
  assert.equal(decide(physio({ status: 'pending' }), 'revoke').error, 'Nothing to revoke')
  assert.equal(decide(physio({ status: 'approved' }), 'revoke').demo.status, 'none')
})

test('notes are capped and non-strings ignored; the view never leaks other fields', () => {
  const long = decide(physio({ status: 'pending' }), 'reject', 'x'.repeat(900), 'A')
  assert.equal(long.demo.note.length, 500)
  assert.equal(decide(physio({ status: 'pending' }), 'reject', { $gt: '' }, 'A').demo.note, undefined)
  assert.deepEqual(Object.keys(demoView(physio({ status: 'approved', reviewedBy: 'A' }))).sort(), ['note', 'requestedAt', 'reviewedAt', 'status'])
})

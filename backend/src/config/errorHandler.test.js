// Client mistakes get a clean 4xx; real errors become a generic 500 with no
// internals. Run: cd backend && node --test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { errorHandler } from './errorHandler.js'

const fakeRes = () => {
  const res = { statusCode: 0, body: null }
  res.status = (c) => { res.statusCode = c; return res }
  res.json = (b) => { res.body = b; return res }
  return res
}
const handle = (err) => { const res = fakeRes(); errorHandler(err, {}, res, () => {}); return res }

test('bad JSON -> 400, not 500', () => {
  const r = handle({ type: 'entity.parse.failed' })
  assert.equal(r.statusCode, 400)
  assert.equal(r.body.error, 'Invalid JSON')
})

test('a body over the size cap -> 413, not 500', () => {
  const r = handle({ type: 'entity.too.large', status: 413, expose: true })
  assert.equal(r.statusCode, 413)
})

test('other exposed 4xx body errors pass their status through', () => {
  assert.equal(handle({ status: 415, expose: true }).statusCode, 415)
})

test('an unexpected error -> generic 500, no internals leaked', () => {
  const r = handle(Object.assign(new Error('secret db string at 10.0.0.5'), { stack: 'deep stack' }))
  assert.equal(r.statusCode, 500)
  assert.equal(r.body.error, 'Something went wrong on the server')
  assert.ok(!JSON.stringify(r.body).includes('secret'))
})

test('a server error dressed up with a 4xx status (no expose) is still a 500', () => {
  assert.equal(handle({ status: 404 }).statusCode, 500) // only expose:true 4xx are trusted
})

// Security headers: the strict policy is on every response, files are inert,
// and Express doesn't announce itself. Run: cd backend && node --test
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { securityHeaders, lockDownFileResponse } from './security.js'

let base, server
before(async () => {
  const app = express()
  app.use(securityHeaders)
  app.get('/x', (_req, res) => res.json({ ok: true }))
  await new Promise((r) => { server = app.listen(0, r) })
  base = `http://localhost:${server.address().port}`
})
after(() => server?.close())

test('every response carries a strict, no-frame policy', async () => {
  const r = await fetch(`${base}/x`)
  const csp = r.headers.get('content-security-policy')
  assert.match(csp, /default-src 'none'/)
  assert.match(csp, /frame-ancestors 'none'/)
  assert.equal(r.headers.get('x-frame-options'), 'DENY')
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(r.headers.get('referrer-policy'), 'no-referrer')
})

test('HSTS is set, so the browser sticks to HTTPS', async () => {
  const r = await fetch(`${base}/x`)
  assert.match(r.headers.get('strict-transport-security') ?? '', /max-age=\d+/)
})

test('the server does not advertise Express', async () => {
  const r = await fetch(`${base}/x`)
  assert.equal(r.headers.get('x-powered-by'), null)
})

test('a streamed file is served inert: sandboxed, un-framable, no sniffing', () => {
  const set = {}
  lockDownFileResponse({ set: (h) => Object.assign(set, h) })
  assert.match(set['Content-Security-Policy'], /default-src 'none'; sandbox/)
  assert.equal(set['X-Frame-Options'], 'DENY')
  assert.equal(set['X-Content-Type-Options'], 'nosniff')
  assert.equal(set['Content-Disposition'], 'inline')
})

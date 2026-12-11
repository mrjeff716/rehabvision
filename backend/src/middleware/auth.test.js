// Admin page sign-in: credentials, the admin token, and that it stays separate
// from normal user logins. Run: npm test
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import bcrypt from 'bcryptjs'
import { checkAdminLogin, signAdminToken, requireAdmin, requireAuth, requireLogin, requireUserOrAdmin, signToken } from './auth.js'
import User from '../models/User.js'

const USER = 'R37@bV151oN'
const PASS = 'correct horse battery staple'
let hash

beforeEach(() => {
  process.env.JWT_SECRET = 'test-secret-only-for-tests'
  process.env.ADMIN_USERNAME = USER
  process.env.ADMIN_PASSWORD_HASH = hash ??= bcrypt.hashSync(PASS, 4)
  process.env.ADMIN_EMAILS = ''
})

// Runs a middleware with a fake request; resolves with what happened
function run(mw, token) {
  return new Promise((resolve) => {
    const req = { get: (h) => (h === 'authorization' && token ? `Bearer ${token}` : '') }
    const res = { status: (code) => ({ json: (body) => resolve({ code, body, req }) }) }
    mw(req, res, () => resolve({ code: 'next', req }))
  })
}

test('the shared admin account signs in with the right username and password only', async () => {
  assert.deepEqual(await checkAdminLogin(USER, PASS), { id: 'admin', name: 'Admin' })
  assert.deepEqual(await checkAdminLogin(`  ${USER} `, PASS), { id: 'admin', name: 'Admin' })
  assert.equal(await checkAdminLogin(USER, 'wrong'), null)
  assert.equal(await checkAdminLogin(USER.toLowerCase(), PASS), null) // username is exact
  assert.equal(await checkAdminLogin('someone@else.com', PASS), null)
  assert.equal(await checkAdminLogin({ $ne: 1 }, PASS), null)
  assert.equal(await checkAdminLogin(USER, undefined), null)
})

test('no admin account is configured -> nobody gets in with any password', async () => {
  delete process.env.ADMIN_PASSWORD_HASH
  assert.equal(await checkAdminLogin(USER, PASS), null)
})

test('an admin token opens the admin routes and says who is signed in', async () => {
  const r = await run(requireAdmin, signAdminToken({ id: 'admin', name: 'Admin' }))
  assert.equal(r.code, 'next')
  assert.deepEqual(r.req.admin, { id: 'admin', name: 'Admin' })
})

test('changing the admin password ends existing admin sessions', async () => {
  const token = signAdminToken({ id: 'admin', name: 'Admin' })
  process.env.ADMIN_PASSWORD_HASH = bcrypt.hashSync('a new password', 4)
  assert.equal((await run(requireAdmin, token)).code, 401)
})

test('no token, a forged token, or an admin token used as a user login are all refused', async () => {
  assert.equal((await run(requireAdmin, null)).code, 401)
  assert.equal((await run(requireAdmin, 'not.a.token')).code, 401)
  assert.equal((await run(requireAuth, signAdminToken({ id: 'admin', name: 'Admin' }))).code, 401)
})

test('shared routes (documents) accept an admin token without a user', async () => {
  const r = await run(requireUserOrAdmin, signAdminToken({ id: 'admin', name: 'Admin' }))
  assert.equal(r.code, 'next')
  assert.equal(r.req.user, null)
  assert.equal(r.req.admin.id, 'admin')
})

test('settings pasted with quotes/spaces and a password pasted with a newline still work', async () => {
  process.env.ADMIN_USERNAME = `  "${USER}" `
  process.env.ADMIN_PASSWORD_HASH = ` '${hash}'\n`
  assert.deepEqual(await checkAdminLogin(USER, `${PASS}\n`), { id: 'admin', name: 'Admin' })
  assert.equal(await checkAdminLogin(USER, 'wrong'), null)
})

test('startup check explains wrong admin settings in plain words', async () => {
  const { adminSettingsProblems } = await import('./auth.js')
  assert.deepEqual(adminSettingsProblems({ ADMIN_USERNAME: USER, ADMIN_PASSWORD_HASH: hash }), [])
  assert.match(adminSettingsProblems({ ADMIN_USERNAME: USER, ADMIN_PASSWORD_HASH: 'myPlainPassword' })[0], /not a bcrypt hash/)
  assert.match(adminSettingsProblems({ ADMIN_USERNAME: USER })[0], /ADMIN_PASSWORD_HASH is empty/)
  assert.match(adminSettingsProblems({})[0], /not set/)
})

test('a new account must confirm its email before using the app; older accounts are not asked', async () => {
  const accounts = {
    '000000000000000000000001': { _id: '1', emailVerified: false }, // signed up, not confirmed
    '000000000000000000000002': { _id: '2', emailVerified: true },
    '000000000000000000000003': { _id: '3' },                       // made before the email check
  }
  const original = User.findById
  User.findById = async (id) => accounts[id] ?? null
  try {
    const token = (id) => signToken({ id, role: 'patient' })
    const unconfirmed = await run(requireAuth, token('000000000000000000000001'))
    assert.deepEqual([unconfirmed.code, unconfirmed.body], [403, { error: 'Please confirm your email address first' }])
    assert.equal((await run(requireLogin, token('000000000000000000000001'))).code, 'next') // the check-your-inbox screen still works
    assert.equal((await run(requireAuth, token('000000000000000000000002'))).code, 'next')
    assert.equal((await run(requireAuth, token('000000000000000000000003'))).code, 'next')
    assert.equal((await run(requireUserOrAdmin, token('000000000000000000000001'))).code, 403)
  } finally {
    User.findById = original
  }
})

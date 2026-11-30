// Password hashing: the native library is used, and old hashes keep working.
// Run: cd backend && node --test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import bcryptjs from 'bcryptjs'
import { compare, hash, hashSync, usingNative } from './passwords.js'

test('uses the native bcrypt library', () => {
  assert.equal(usingNative, true)
})

test('passwords saved by the old library (bcryptjs) still log in', async () => {
  const old = bcryptjs.hashSync('correct horse', 4)
  assert.equal(await compare('correct horse', old), true)
  assert.equal(await compare('wrong horse', old), false)
})

test('new hashes are standard bcrypt, readable by bcryptjs too', async () => {
  const h = await hash('s3cret pass', 4)
  assert.match(h, /^\$2[ab]\$04\$.{53}$/)
  assert.equal(bcryptjs.compareSync('s3cret pass', h), true)
  assert.equal(await compare('s3cret pass', hashSync('s3cret pass', 4)), true)
})

test('a broken stored hash is a wrong password, not a crash', async () => {
  assert.equal(await compare('anything', 'not-a-hash'), false)
  assert.equal(await compare('anything', ''), false)
})

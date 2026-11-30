// Which website addresses may call the API (CORS), and the address used in emails.
// Run: cd backend && node --test
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { clientOrigins, clientUrl } from './deploy.js'

const saved = process.env.CLIENT_ORIGIN
afterEach(() => {
  if (saved === undefined) delete process.env.CLIENT_ORIGIN
  else process.env.CLIENT_ORIGIN = saved
})
const withOrigin = (value) => {
  if (value === undefined) delete process.env.CLIENT_ORIGIN
  else process.env.CLIENT_ORIGIN = value
  return clientOrigins()
}

test('a bare domain also allows its www address (the host redirects to it)', () => {
  assert.deepEqual(withOrigin('https://rehabvision.org'), ['https://rehabvision.org', 'https://www.rehabvision.org'])
})

test('a www address also allows the bare domain', () => {
  assert.deepEqual(withOrigin('https://www.rehabvision.org'), ['https://www.rehabvision.org', 'https://rehabvision.org'])
})

test('emails keep linking to the first address listed', () => {
  withOrigin('https://rehabvision.org')
  assert.equal(clientUrl(), 'https://rehabvision.org')
})

test('trailing slashes, paths and capitals are tidied like a browser origin', () => {
  assert.deepEqual(withOrigin(' https://RehabVision.org/ '), ['https://rehabvision.org', 'https://www.rehabvision.org'])
  assert.deepEqual(withOrigin('https://www.rehabvision.org/login'), ['https://www.rehabvision.org', 'https://rehabvision.org'])
})

test('several addresses, without duplicates', () => {
  assert.deepEqual(
    withOrigin('https://rehabvision.org,https://www.rehabvision.org,https://rehabvision.vercel.app'),
    ['https://rehabvision.org', 'https://www.rehabvision.org', 'https://rehabvision.vercel.app'],
  )
})

test('no www twin for hosting subdomains, localhost or IP addresses', () => {
  assert.deepEqual(withOrigin('https://rehabvision.vercel.app'), ['https://rehabvision.vercel.app'])
  assert.deepEqual(withOrigin('http://localhost:5173'), ['http://localhost:5173'])
  assert.deepEqual(withOrigin('http://127.0.0.1:5173'), ['http://127.0.0.1:5173'])
})

test('nothing set: the local development site', () => {
  assert.deepEqual(withOrigin(undefined), ['http://localhost:5173'])
  assert.deepEqual(withOrigin(' , '), ['http://localhost:5173'])
})

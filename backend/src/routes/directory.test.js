// The database filter behind the patients' Physiotherapists page: listed,
// verified physios with a complete profile, plus the patient's filters.
// Anything odd in the query string is ignored. Run: cd backend && node --test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { directoryFilter } from './directory.js'

test('always: listed physios with a region, years of experience and a verification on record', () => {
  const f = directoryFilter({})
  assert.equal(f.role, 'physio')
  assert.equal(f.listed, true)
  assert.deepEqual(f['profile.years'], { $type: 'number' })
  assert.ok(Array.isArray(f.region.$in) && f.region.$in.includes('beirut'))
  // first-time "pending" physios have no verifiedUntil, so they are excluded here
  assert.deepEqual(f['verification.verifiedUntil'], { $exists: true })
  // banned by the review team: never listed
  assert.deepEqual(f['banned.at'], { $exists: false })
})

test('region, language, specialty and home visits filters', () => {
  const f = directoryFilter({ region: 'akkar', lang: 'fr', specialty: 'sports', homeVisits: '1' })
  assert.equal(f.region, 'akkar')
  assert.equal(f.languages, 'fr')
  assert.equal(f['profile.specialties'], 'sports')
  assert.equal(f['profile.homeVisits'], true)
})

test('minimum rating only matches physios whose average is shown (3+ ratings)', () => {
  const f = directoryFilter({ minRating: '4' })
  assert.deepEqual(f['rating.avg'], { $gte: 4 })
  assert.deepEqual(f['rating.count'], { $gte: 3 })
})

test('unknown or injected values are ignored', () => {
  const f = directoryFilter({ region: '__proto__', lang: { $ne: 'x' }, specialty: 'astrology', minRating: '9', homeVisits: 'maybe' })
  assert.ok(f.region.$in) // still "any known region"
  assert.equal(f.languages, undefined)
  assert.equal(f['profile.specialties'], undefined)
  assert.equal(f['rating.avg'], undefined)
  assert.equal(f['profile.homeVisits'], undefined)
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INVITE_RE, inviteState, makeInviteCode, normalizeInvite } from './invites.js'

test('invite codes are readable and without look-alike characters', () => {
  for (let i = 0; i < 200; i++) assert.match(makeInviteCode(), INVITE_RE)
  assert.equal(normalizeInvite(' k7qm 29xh '), 'K7QM-29XH')
  assert.equal(normalizeInvite('K7QM29XH'), 'K7QM-29XH')
  assert.equal(normalizeInvite('K7QM-29X'), null)
  assert.equal(normalizeInvite('O0IL-1234'), null) // 0, O, I, L, 1 are never used
  assert.equal(normalizeInvite(42), null)
})

test('an invite works once, until it expires or is cancelled', () => {
  const now = new Date('2026-06-01')
  const base = { expiresAt: new Date('2026-06-10'), usedBy: null }
  assert.equal(inviteState(base, now), 'open')
  assert.equal(inviteState({ ...base, usedBy: 'p1' }, now), 'used')
  assert.equal(inviteState({ ...base, revokedAt: now }, now), 'revoked')
  assert.equal(inviteState({ ...base, expiresAt: new Date('2026-05-31') }, now), 'expired')
})

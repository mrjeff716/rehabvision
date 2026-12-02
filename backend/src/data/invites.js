// =============================================================================
// invites.js — rules for physio invites (models/Invite.js).
// A patient links to a physio only with a one-time invite code from that
// physio: no unwanted patients. Codes skip look-alike characters (0/O, 1/I/L).
// =============================================================================

import { randomInt } from 'node:crypto'

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const INVITE_DAYS = 14         // an unused invite expires after this
export const MAX_OPEN_INVITES = 50    // unused, unexpired invites per physio
export const INVITE_RE = /^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/

export function makeInviteCode() {
  const pick = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
  return `${pick()}-${pick()}`
}

// " k7qm 29xh " / "K7QM29XH" -> "K7QM-29XH" (or null if it can't be a code)
export function normalizeInvite(value) {
  if (typeof value !== 'string') return null
  const s = value.toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (s.length !== 8) return null
  const code = `${s.slice(0, 4)}-${s.slice(4)}`
  return INVITE_RE.test(code) ? code : null
}

// 'open' | 'used' | 'expired' | 'revoked'
export function inviteState(inv, now = new Date()) {
  if (inv.usedBy) return 'used'
  if (inv.revokedAt) return 'revoked'
  if (new Date(inv.expiresAt) <= now) return 'expired'
  return 'open'
}

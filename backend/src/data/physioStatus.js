// =============================================================================
// physioStatus.js — answers about one physio, used by several routes:
// are they verified, what do they pay, how many patients may they have.
// =============================================================================

import { PLANS, quote } from './pricing.js'

const DAY = 24 * 3600 * 1000
export const GRACE_DAYS = 30 // re-verification grace period (slide 9)

export const addMonths = (date, n) => {
  const d = new Date(date)
  d.setMonth(d.getMonth() + n)
  return d
}
export const addDays = (date, n) => new Date(new Date(date).getTime() + n * DAY)

// Approved, and the yearly re-check isn't more than 30 days overdue. A yearly
// renewal under review (pending, with an earlier approval) still counts.
export function isVerified(physio, now = new Date()) {
  if (physio?.banned?.at) return false // banned: invisible to patients
  const v = physio?.verification
  return ['approved', 'pending'].includes(v?.status) && !!v.verifiedUntil && addDays(v.verifiedUntil, GRACE_DAYS) > now
}

export function activeAid(physio, now = new Date()) {
  const a = physio?.aid
  if (a?.status !== 'approved' || !a.validUntil || a.validUntil <= now) return { aidPct: 0, sponsorPct: 0 }
  return { aidPct: a.approvedPct ?? 0, sponsorPct: a.sponsorPct ?? 0 }
}

export function planOf(physio) {
  return PLANS[physio?.billing?.plan] ? physio.billing.plan : 'starter'
}

export function currentQuote(physio, now = new Date()) {
  return quote({
    plan: planOf(physio),
    region: physio.region,
    ...activeAid(physio, now),
    pilot: !!physio.billing?.pilotUntil && physio.billing.pilotUntil > now,
    annual: !!physio.billing?.annual,
  })
}

// Soft pause: when the subscription has ended (plus a grace period), the physio
// can still log in and their patients keep exercising, but they can't take new
// patients or change exercise plans until they pay. New accounts get a free
// first month (no payment yet = covered for TRIAL_DAYS after sign-up).
export const TRIAL_DAYS = 30
export const PAY_GRACE_DAYS = 7
export const coveredUntil = (physio) => physio?.billing?.paidUntil ?? addDays(physio?.createdAt ?? new Date(), TRIAL_DAYS)
// A cancelled subscription gets no grace period: it pauses the day the paid time ends
export const isCancelled = (physio) => !!physio?.billing?.cancelledAt
export const pausedFrom = (physio) => addDays(coveredUntil(physio), isCancelled(physio) ? 0 : PAY_GRACE_DAYS)
export const isPaused = (physio, now = new Date()) => pausedFrom(physio) <= now

export const maxPatients = (physio) => PLANS[planOf(physio)].maxPatients
// Exercises one patient can have at once on this physio's plan (null = no plan limit)
export const maxExercises = (physio) => PLANS[planOf(physio)].maxExercises

// RehabVision's Whish number, given only to verified physios (who are the only
// ones allowed to pay). WHISH_NUMBER in the environment overrides it.
export const WHISH_NUMBER = '+961 03 746 421'
export const whishNumberFor = (physio, now = new Date(), env = process.env) =>
  isVerified(physio, now) ? env.WHISH_NUMBER?.trim() || WHISH_NUMBER : null

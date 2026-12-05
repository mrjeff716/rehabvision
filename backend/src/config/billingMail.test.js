import { test } from 'node:test'
import assert from 'node:assert/strict'
import { composeBillingEmail } from './billingMail.js'
import { BILLING_EMAIL_LANGS, billingEmailText } from './billingEmailText.js'

const physio = (lang) => ({ name: 'Rita <b>', email: 'rita@example.com', lang })
const info = { amount: 12.5, months: 1, reference: 'WH-1234', until: new Date('2026-12-17') }

test('every billing email exists in every language, to the physio', () => {
  for (const l of BILLING_EMAIL_LANGS) {
    for (const kind of ['confirmed', 'rejected', 'cancelled']) {
      const m = composeBillingEmail(physio(l), kind, info)
      assert.equal(m.to, 'rita@example.com')
      assert.ok(m.subject && m.text && m.html, `${l} ${kind}`)
      assert.match(m.text, /\?tab=billing/)
    }
    assert.ok(composeBillingEmail(physio(l), 'rejected', info).text.includes('WH-1234'))
  }
})

test('amount, months and dates are written out; names are escaped in HTML', () => {
  const m = composeBillingEmail(physio('en'), 'confirmed', info)
  assert.match(m.text, /\$12\.50 for 1 month/)
  assert.match(m.text, /17 December 2026/)
  assert.match(composeBillingEmail(physio('en'), 'confirmed', { ...info, months: 12, amount: 100 }).text, /\$100 for 12 months/)
  assert.match(composeBillingEmail(physio('fr'), 'cancelled', info).text, /17 décembre 2026/)
  assert.doesNotMatch(m.html, /<b>/)
  assert.throws(() => composeBillingEmail(physio('en'), 'nope', info))
})

test('unknown languages fall back to English', () => {
  assert.equal(billingEmailText('constructor'), billingEmailText('en'))
  assert.equal(composeBillingEmail(physio('xx'), 'cancelled', info).subject, 'Your RehabVision subscription is cancelled')
})

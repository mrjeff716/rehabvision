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

const invoice = {
  number: 'RV-2026-0007', issuedAt: new Date('2026-12-05'), plan: 'growth', months: 1,
  periodFrom: new Date('2026-12-05'), periodTo: new Date('2027-01-05'),
  list: 35, discountPct: 30, monthly: 24.5, total: 24.5, method: 'whish', reference: 'WH-1234',
  billedTo: { name: 'Rita <b>', email: 'rita@example.com', publicId: 'PT-ABC234', clinic: 'Rita Physio' },
}

test('a confirmed payment with an invoice: number in the subject, every detail in the body', () => {
  for (const l of BILLING_EMAIL_LANGS) {
    const m = composeBillingEmail(physio(l), 'confirmed', { ...info, invoice })
    assert.ok(m.subject.includes('RV-2026-0007'), l)
    for (const part of ['RV-2026-0007', 'WH-1234', 'PT-ABC234', 'rehabvisionofficial@gmail.com', 'Rita Physio']) {
      assert.ok(m.text.includes(part) && m.html.includes(part), `${l}: ${part}`)
    }
  }
  const en = composeBillingEmail(physio('en'), 'confirmed', { ...info, invoice })
  assert.match(en.text, /RehabVision Growth plan, 1 month/)
  assert.match(en.text, /Period: 5 December 2026 – 5 January 2027/)
  assert.match(en.text, /Plan price \$35\/month, discount 30%: \$24\.50\/month/)
  assert.match(en.text, /Total paid: \$24\.50/)
  assert.doesNotMatch(en.html, /<b>/)
  // older payments without the price breakdown still get an invoice
  const bare = composeBillingEmail(physio('en'), 'confirmed', { ...info, invoice: { ...invoice, list: undefined, monthly: undefined } })
  assert.doesNotMatch(bare.text, /Plan price/)
  assert.match(bare.text, /Total paid: \$24\.50/)
  // no invoice (it could not be issued): the plain receipt
  assert.equal(composeBillingEmail(physio('en'), 'confirmed', info).subject, 'Your RehabVision payment was confirmed')
})

test('invoice numbers run per year with 4 digits', async () => {
  const { formatInvoiceNumber } = await import('../models/Invoice.js')
  assert.equal(formatInvoiceNumber(2026, 7), 'RV-2026-0007')
  assert.equal(formatInvoiceNumber(2027, 12345), 'RV-2027-12345')
})

test('verification emails exist in every language and link to the Verification tab', () => {
  for (const l of BILLING_EMAIL_LANGS) {
    for (const kind of ['verificationSent', 'verificationApproved', 'verificationRejected']) {
      const m = composeBillingEmail(physio(l), kind, { until: info.until, note: 'Selfie is blurry' })
      assert.ok(m.subject && m.text && m.html, `${l} ${kind}`)
      assert.match(m.text, /\?tab=verification/)
      assert.doesNotMatch(m.text, /\?tab=billing/)
    }
    // the reviewer's note goes only in the "not approved" email
    assert.ok(composeBillingEmail(physio(l), 'verificationRejected', { note: 'Selfie is blurry' }).text.includes('Selfie is blurry'), l)
    assert.ok(!composeBillingEmail(physio(l), 'verificationApproved', { until: info.until, note: 'Selfie is blurry' }).text.includes('Selfie is blurry'), l)
  }
  assert.match(composeBillingEmail(physio('en'), 'verificationApproved', { until: info.until }).text, /verified until 17 December 2026/)
  assert.match(composeBillingEmail(physio('en'), 'verificationRejected', { note: '<script>' }).html, /&#60;script&#62;/)
  assert.doesNotMatch(composeBillingEmail(physio('en'), 'verificationRejected', {}).text, /Note from the review team/)
})

test('payment received: amount, months and reference, and says the invoice follows', () => {
  for (const l of BILLING_EMAIL_LANGS) {
    const m = composeBillingEmail(physio(l), 'paymentReceived', info)
    assert.ok(m.text.includes('WH-1234') && m.text.includes('12.50'), l)
    assert.match(m.text, /\?tab=billing/)
  }
  assert.match(composeBillingEmail(physio('en'), 'paymentReceived', info).text, /\$12\.50 for 1 month, reference WH-1234.*invoice/)
})

test('each email needs only its own details (no date needed for the dateless ones)', () => {
  for (const kind of ['verificationSent', 'verificationRejected']) assert.ok(composeBillingEmail(physio('en'), kind).subject)
  assert.ok(composeBillingEmail(physio('en'), 'rejected', { reference: 'WH-1234' }).text.includes('WH-1234'))
  assert.ok(composeBillingEmail(physio('en'), 'paymentReceived', { amount: 20, months: 1, reference: 'WH-1' }).subject)
})

test('unknown languages fall back to English', () => {
  assert.equal(billingEmailText('constructor').confirmedSubject, billingEmailText('en').confirmedSubject)
  assert.equal(billingEmailText('__proto__').invoice.title, 'Invoice')
  assert.equal(composeBillingEmail(physio('xx'), 'cancelled', info).subject, 'Your RehabVision subscription is cancelled')
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { composeVerifyEmail } from './verifyMail.js'
import { VERIFY_EMAIL_LANGS } from './verifyEmailText.js'
import { APP_LANGS } from '../routes/auth.js'

const link = 'https://rehabvision.org/verify-email?token=' + 'a'.repeat(64)
const user = (lang) => ({ name: 'Rita <b>', email: 'rita@example.com', lang })

test('the confirmation email exists in every app language', () => {
  assert.deepEqual([...VERIFY_EMAIL_LANGS].sort(), [...APP_LANGS].sort())
  for (const l of VERIFY_EMAIL_LANGS) {
    const m = composeVerifyEmail(user(l), link, 48)
    assert.equal(m.to, 'rita@example.com')
    assert.ok(m.subject && m.text.includes(link) && m.html.includes(link), l)
    assert.match(m.text, /48/, l)
    assert.doesNotMatch(m.text + m.html, /undefined/, l)
  }
})

test('names are escaped in HTML, Arabic is right-to-left, unknown language is English', () => {
  const m = composeVerifyEmail(user('en'), link, 48)
  assert.doesNotMatch(m.html, /<b>/)
  assert.match(m.html, /Rita &#60;b&#62;/)
  assert.match(composeVerifyEmail(user('ar'), link, 48).html, /dir="rtl"/)
  assert.equal(composeVerifyEmail(user('xx'), link, 48).subject, 'Confirm your email for RehabVision')
})

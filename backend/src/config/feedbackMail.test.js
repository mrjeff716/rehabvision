// The team is emailed about every Feedback message. Run: cd backend && node --test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TEAM_EMAIL, composeFeedbackEmail, feedbackRecipients } from './feedbackMail.js'

const sender = { name: 'Maria Haddad', email: 'maria@example.com', publicId: null }
const fb = { kind: 'issue', role: 'patient', message: 'The camera <b>freezes</b>\nafter 3 reps', createdAt: new Date('2026-12-01T10:00:00Z') }

test('recipients: FEEDBACK_EMAIL, else ADMIN_EMAILS, else the team address', () => {
  assert.deepEqual(feedbackRecipients({ FEEDBACK_EMAIL: 'a@x.org, b@x.org', ADMIN_EMAILS: 'c@x.org' }), ['a@x.org', 'b@x.org'])
  assert.deepEqual(feedbackRecipients({ ADMIN_EMAILS: 'c@x.org,not-an-email' }), ['c@x.org'])
  assert.deepEqual(feedbackRecipients({}), [TEAM_EMAIL])
})

test('the email quotes the message, names the sender and replies to them', () => {
  const m = composeFeedbackEmail(fb, sender, { FEEDBACK_EMAIL: 'team@x.org' })
  assert.equal(m.to, 'team@x.org')
  assert.equal(m.replyTo, 'maria@example.com')
  assert.match(m.subject, /Issue from Maria Haddad \(Patient\)/)
  assert.match(m.text, /The camera <b>freezes<\/b>\nafter 3 reps/)
  assert.match(m.html, /&#60;b&#62;freezes/) // escaped in HTML
  assert.doesNotMatch(m.html, /<b>freezes/)
})

test('a name cannot break the subject line', () => {
  const m = composeFeedbackEmail(fb, { ...sender, name: 'Eve\r\nBcc: x@y.z' }, {})
  assert.doesNotMatch(m.subject, /[\r\n]/)
})

test('messages passed on by the assistant say so', () => {
  const m = composeFeedbackEmail({ ...fb, kind: 'help', fromAssistant: true }, sender, {})
  assert.match(m.text, /passed on by the AI assistant/)
})

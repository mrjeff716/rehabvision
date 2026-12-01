// =============================================================================
// feedbackMail.js — tells the RehabVision team by email when a patient or
// physio sends a message from the Feedback area (an issue, feedback, an idea,
// a request for help, or a conversation the AI assistant couldn't solve).
//
// Who gets it: FEEDBACK_EMAIL (comma-separated), else the reviewers in
// ADMIN_EMAILS, else the team's public address. The email goes to the team,
// not to the sender, so it is written in English (the team's working
// language); the sender's own message is quoted exactly as written.
// "Reply" in the mail app answers the sender directly (Reply-To).
//
// composeFeedbackEmail only builds { to, replyTo, subject, text, html } (tested in
// feedbackMail.test.js); sendFeedbackEmail sends it in the background and
// never fails the request that triggered it.
// =============================================================================

import { sendMail } from './mailer.js'
import { clientUrl } from './deploy.js'

export const TEAM_EMAIL = 'rehabvisionofficial@gmail.com' // frontend/src/legal/business.jsx

const KIND_LABELS = { issue: 'Issue', feedback: 'Feedback', idea: 'Idea', help: 'Help request' }
const ROLE_LABELS = { patient: 'Patient', physio: 'Physiotherapist' }

const list = (v) => (v || '').split(',').map((e) => e.trim()).filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))

// The team's inbox(es) for feedback, from .env
export function feedbackRecipients(env = process.env) {
  const own = list(env.FEEDBACK_EMAIL)
  if (own.length) return own
  const admins = list(env.ADMIN_EMAILS)
  return admins.length ? admins : [TEAM_EMAIL]
}

// Escape text before putting it in an HTML email
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
// Keep header-bound text on one line (no header injection through a name)
const oneLine = (s, max = 80) => String(s ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max)

// fb: { kind, message, role, createdAt, fromAssistant }; sender: { name, email, publicId }
export function composeFeedbackEmail(fb, sender, env = process.env) {
  const kind = KIND_LABELS[fb.kind] ?? 'Message'
  const role = ROLE_LABELS[fb.role] ?? fb.role
  const who = oneLine(sender.name) || 'Someone'
  const subject = `[RehabVision] ${kind} from ${who} (${role})`
  const adminLink = `${clientUrl()}/admin`
  const when = new Date(fb.createdAt ?? Date.now()).toISOString().replace('T', ' ').slice(0, 16) + ' UTC'
  const details = [
    `From: ${who} <${sender.email}>`,
    `Account: ${role}${sender.publicId ? ` · ${sender.publicId}` : ''}`,
    `Type: ${kind}${fb.fromAssistant ? ' · passed on by the AI assistant' : ''}`,
    `Sent: ${when}`,
  ]
  const text = [
    'A new message arrived in the Feedback area.', '',
    ...details, '',
    'Message:', fb.message, '',
    `Answer it in the admin page (Feedback tab), so the reply shows in the app: ${adminLink}`,
    'Or reply to this email to write to the sender directly.',
  ].join('\n')
  const html = `
    <div style="font-family:system-ui,sans-serif;max-width:560px;color:#14323A">
      <h2 style="margin:0 0 12px">${esc(kind)} from ${esc(who)}</h2>
      <p style="margin:0 0 16px;color:#4D6870;font-size:14px;line-height:1.6">${details.map(esc).join('<br>')}</p>
      <blockquote dir="auto" style="margin:0 0 20px;padding:14px 16px;background:#E8F0EF;border-radius:12px;white-space:pre-line">${esc(fb.message)}</blockquote>
      <p style="margin:24px 0">
        <a href="${esc(adminLink)}" style="background:#0F7B6C;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">Open the admin page</a>
      </p>
      <p style="font-size:13px;color:#4D6870">Answer it in the Feedback tab so the reply shows in the app, or reply to this email to write to the sender directly.</p>
    </div>`
  return { to: feedbackRecipients(env).join(', '), replyTo: sender.email, subject, text, html }
}

export function sendFeedbackEmail(fb, sender) {
  Promise.resolve()
    .then(() => sendMail(composeFeedbackEmail(fb, sender)))
    .catch((e) => console.error('Feedback email failed:', e.message))
}

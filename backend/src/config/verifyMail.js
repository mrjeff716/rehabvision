// =============================================================================
// verifyMail.js — the "confirm your email" message sent at sign-up (and when
// the person asks for a new link), in their app language.
// composeVerifyEmail only builds { to, subject, text, html } (tested in
// verifyMail.test.js); sendVerifyEmail sends it in the background and never
// fails the request that triggered it.
// The HTML is table-based with inline styles: that is what email apps
// (Gmail, Outlook, Apple Mail) display reliably.
// =============================================================================

import { sendMail } from './mailer.js'
import { SITE_URL } from './deploy.js'
import { verifyEmailText } from './verifyEmailText.js'

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

// Brand colours (frontend/src/index.css)
const INK = '#14323A'
const MUTED = '#4D6870'
const ACCENT = '#0F7B6C'
const TINT = '#E3F4EF'
const PAGE = '#F4F8F7'
const LINE = '#DCE7E5'

export function composeVerifyEmail(user, link, hours) {
  const T = verifyEmailText(user.lang)
  const text = [T.hi(user.name), '', T.welcome, '', link, '', T.expires(hours), '', T.ignore, '', T.footer].join('\n')
  const html = `<!DOCTYPE html>
<html lang="${esc(user.lang || 'en')}" dir="${T.dir}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(T.subject)}</title></head>
<body style="margin:0;padding:0;background:${PAGE}">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(T.preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAGE}">
    <tr><td align="center" style="padding:32px 16px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:${INK}" dir="${T.dir}">
        <tr><td align="center" style="padding-bottom:20px">
          <a href="${SITE_URL}" style="text-decoration:none;color:${INK};font-size:20px;font-weight:700" dir="ltr">
            <img src="${SITE_URL}/logo-mark.png" width="40" height="40" alt="" style="vertical-align:middle;border:0;margin-inline-end:8px">RehabVision
          </a>
        </td></tr>
        <tr><td style="background:#ffffff;border:1px solid ${LINE};border-radius:20px;padding:36px 32px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            <tr><td align="center" style="padding-bottom:20px">
              <div style="width:64px;height:64px;line-height:64px;border-radius:999px;background:${TINT};color:${ACCENT};font-size:30px;text-align:center">&#9993;</div>
            </td></tr>
            <tr><td align="center" style="font-size:24px;font-weight:700;line-height:1.3;padding-bottom:16px">${esc(T.subject)}</td></tr>
            <tr><td style="font-size:16px;line-height:1.6;padding-bottom:8px">${esc(T.hi(user.name))}</td></tr>
            <tr><td style="font-size:16px;line-height:1.6;padding-bottom:28px">${esc(T.welcome)}</td></tr>
            <tr><td align="center" style="padding-bottom:28px">
              <a href="${esc(link)}" style="display:inline-block;background:${ACCENT};color:#ffffff;font-size:16px;font-weight:700;text-decoration:none;padding:14px 32px;border-radius:999px">${esc(T.button)}</a>
            </td></tr>
            <tr><td style="font-size:14px;line-height:1.6;color:${MUTED};padding-bottom:16px">${esc(T.expires(hours))}</td></tr>
            <tr><td style="font-size:13px;line-height:1.6;color:${MUTED};border-top:1px solid ${LINE};padding-top:16px">
              ${esc(T.paste)}<br><a href="${esc(link)}" style="color:${ACCENT};word-break:break-all" dir="ltr">${esc(link)}</a>
            </td></tr>
          </table>
        </td></tr>
        <tr><td align="center" style="font-size:12px;line-height:1.6;color:${MUTED};padding:20px 16px 0">${esc(T.ignore)}<br>${esc(T.footer)}</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`
  return { to: user.email, subject: T.subject, text, html }
}

export const sendVerifyEmail = (user, link, hours) =>
  Promise.resolve()
    .then(() => sendMail(composeVerifyEmail(user, link, hours)))
    .catch((e) => console.error('Could not send email verification:', e.message))

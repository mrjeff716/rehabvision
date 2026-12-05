// =============================================================================
// billingMail.js — subscription emails to the physio, in their own app
// language (User.lang, unknown -> English):
//   confirmed  the review team confirmed a Whish payment
//   rejected   the transfer could not be found
//   cancelled  the physio cancelled their subscription
//
// composeBillingEmail only builds { to, subject, text, html } (tested in
// billingMail.test.js); sendBillingEmail sends it in the background and never
// fails the request that triggered it.
// =============================================================================

import { sendMail } from './mailer.js'
import { clientUrl } from './deploy.js'
import { billingEmailText } from './billingEmailText.js'

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const amount = (n) => (Number.isInteger(Number(n)) ? String(n) : Number(n).toFixed(2))

// The physio's dashboard tab where they pay and manage their subscription
export const billingLink = () => `${clientUrl()}/?tab=billing`

// info: { amount, months, reference, until }
export function composeBillingEmail(physio, kind, info = {}) {
  const T = billingEmailText(physio.lang)
  const date = (d) => new Intl.DateTimeFormat(T.locale, { dateStyle: 'long' }).format(new Date(d))
  const content = {
    confirmed: [T.confirmedSubject, T.confirmedBody(amount(info.amount), info.months, date(info.until))],
    rejected: [T.rejectedSubject, T.rejectedBody(info.reference ?? '')],
    cancelled: [T.cancelledSubject, T.cancelledBody(date(info.until))],
  }[kind]
  if (!content) throw new Error(`Unknown billing email: ${kind}`)
  const [subject, body] = content
  const link = billingLink()
  const text = [T.hi(physio.name), '', body, '', link, '', T.footer].join('\n')
  const html = `
    <div dir="${T.dir}" style="font-family:system-ui,sans-serif;max-width:520px;color:#14323A">
      <h2 style="margin:0 0 16px">${esc(subject)}</h2>
      <p>${esc(T.hi(physio.name))}</p>
      <p>${esc(body)}</p>
      <p style="margin:24px 0">
        <a href="${esc(link)}" style="background:#0F7B6C;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">${esc(T.button)}</a>
      </p>
      <p style="font-size:13px;color:#4D6870">${esc(T.paste)}<br><span dir="ltr">${esc(link)}</span></p>
      <p style="font-size:13px;color:#4D6870">${esc(T.footer)}</p>
    </div>`
  return { to: physio.email, subject, text, html }
}

export const sendBillingEmail = (physio, kind, info) =>
  Promise.resolve()
    .then(() => sendMail(composeBillingEmail(physio, kind, info)))
    .catch((e) => console.error(`Could not send billing (${kind}) email:`, e.message))

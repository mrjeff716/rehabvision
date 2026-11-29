// =============================================================================
// directoryMail.js — emails of the Physiotherapists page: ratings, featuring,
// photo removal and report replies. Each is written in the RECIPIENT's own app
// language (User.lang, unknown -> English).
//
// compose* functions only build { to, subject, text, html } (tested in
// directoryMail.test.js); send* functions send them in the background and
// never fail the request that triggered them.
// =============================================================================

import { sendMail } from './mailer.js'
import { clientUrl } from './deploy.js'
import { ratingEmailText } from './ratingEmailText.js'
import { directoryEmailText } from './directoryEmailText.js'

// Escape text before putting it in an HTML email
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

// The physio's dashboard tab where they manage their public profile
export const profileLink = () => `${clientUrl()}/?tab=profile`

const button = (link, label) => `
      <p style="margin:24px 0">
        <a href="${esc(link)}" style="background:#0F7B6C;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">${esc(label)}</a>
      </p>`

function wrap(T, title, inner, link, pasteLabel) {
  return `
    <div dir="${T.dir}" style="font-family:system-ui,sans-serif;max-width:520px;color:#14323A">
      <h2 style="margin:0 0 16px">${esc(title)}</h2>
      ${inner}
      ${link ? `<p style="font-size:13px;color:#4D6870">${esc(pasteLabel)}<br><span dir="ltr">${esc(link)}</span></p>` : ''}
    </div>`
}

// --- Rating ------------------------------------------------------------------

// rating: { stars, note, showName, authorName, allowFeature }; changed: an edit, not a new rating
export function composeRatingEmail(physio, rating, { changed = false } = {}) {
  const T = ratingEmailText(physio.lang)
  const link = profileLink()
  const who = rating.showName && rating.authorName ? rating.authorName : T.anonymous
  const subject = changed ? T.subjectChanged(rating.stars) : T.subjectNew(rating.stars)
  const stars = '★'.repeat(rating.stars) + '☆'.repeat(5 - rating.stars)
  const lines = [
    T.hi(physio.name), '',
    changed ? T.bodyChanged : T.bodyNew,
    `${stars} (${T.starsLine(rating.stars)})`,
    rating.note ? `${T.noteLabel}\n"${rating.note}"` : T.noNote,
    T.shownAs(who),
    ...(rating.allowFeature && rating.note ? [T.mayFeature] : []),
    '', link, '', T.footer,
  ]
  const inner = `
      <p>${esc(T.hi(physio.name))}</p>
      <p>${esc(changed ? T.bodyChanged : T.bodyNew)}</p>
      <p style="font-size:24px;color:#F2B33D;margin:8px 0" aria-label="${esc(T.starsLine(rating.stars))}"><span dir="ltr">${stars}</span></p>
      <p style="margin:0 0 12px;font-weight:600">${esc(T.starsLine(rating.stars))}</p>
      ${rating.note
        ? `<p style="margin:0 0 4px;color:#4D6870">${esc(T.noteLabel)}</p><blockquote dir="auto" style="margin:0 0 12px;padding:12px 16px;background:#E8F0EF;border-radius:12px">${esc(rating.note)}</blockquote>`
        : `<p style="color:#4D6870">${esc(T.noNote)}</p>`}
      <p>${esc(T.shownAs(who))}</p>
      ${rating.allowFeature && rating.note ? `<p>${esc(T.mayFeature)}</p>` : ''}
      ${button(link, T.button)}
      <p style="font-size:13px;color:#4D6870">${esc(T.footer)}</p>`
  return { to: physio.email, subject, text: lines.join('\n'), html: wrap(T, subject, inner, link, T.paste) }
}

// --- Featuring ---------------------------------------------------------------

// kind: started | scheduled | granted | rejected | endingSoon | ended | cancelled
export function composeFeaturingEmail(physio, featuring, kind) {
  const T = directoryEmailText(physio.lang)
  const date = (d) => new Intl.DateTimeFormat(T.locale, { dateStyle: 'long' }).format(new Date(d))
  const r = T.regions[featuring.region] ?? featuring.region
  // A placement granted by the team was never paid for: don't say "your payment was confirmed"
  const free = !!featuring.free
  const content = {
    started: free
      ? [T.grantedSubject(r), T.grantedBody(r, date(featuring.endsAt))]
      : [T.startedSubject(r), T.startedBody(r, date(featuring.endsAt))],
    scheduled: free
      ? [T.scheduledSubject(r), T.grantedLaterBody(r, date(featuring.startsAt), date(featuring.endsAt))]
      : [T.scheduledSubject(r), T.scheduledBody(r, date(featuring.startsAt), date(featuring.endsAt))],
    granted: [T.grantedSubject(r), T.grantedBody(r, date(featuring.endsAt))],
    rejected: [T.rejectedSubject, T.rejectedBody(featuring.reference ?? '')],
    endingSoon: [T.soonSubject(r), T.soonBody(r, date(featuring.endsAt))],
    ended: [T.endedSubject(r), T.endedBody(r)],
    cancelled: [T.cancelledSubject(r), T.cancelledBody(r)],
  }[kind]
  if (!content) throw new Error(`Unknown featuring email: ${kind}`)
  const [subject, body] = content
  const link = profileLink()
  const label = ['endingSoon', 'ended'].includes(kind) ? T.renew : T.openProfile
  const text = [T.hi(physio.name), '', body, '', link].join('\n')
  const inner = `<p>${esc(T.hi(physio.name))}</p><p>${esc(body)}</p>${button(link, label)}`
  return { to: physio.email, subject, text, html: wrap(T, subject, inner, link, T.paste) }
}

// --- Photo removed / report reply ----------------------------------------------

export function composePhotoRemovedEmail(physio, note) {
  const T = directoryEmailText(physio.lang)
  const link = profileLink()
  const text = [T.hi(physio.name), '', T.photoBody, ...(note ? ['', `${T.noteLabel} ${note}`] : []), '', link].join('\n')
  const inner = `<p>${esc(T.hi(physio.name))}</p><p>${esc(T.photoBody)}</p>${note ? `<p><b>${esc(T.noteLabel)}</b> <span dir="auto">${esc(note)}</span></p>` : ''}${button(link, T.openProfile)}`
  return { to: physio.email, subject: T.photoSubject, text, html: wrap(T, T.photoSubject, inner, link, T.paste) }
}

// decision: kept | hidden | removed
export function composeReportReplyEmail(reporter, decision, note) {
  const T = directoryEmailText(reporter.lang)
  const body = T.reportBody[decision] ?? T.reportBody.kept
  const text = [T.hi(reporter.name), '', body, ...(note ? ['', `${T.noteLabel} ${note}`] : [])].join('\n')
  const inner = `<p>${esc(T.hi(reporter.name))}</p><p>${esc(body)}</p>${note ? `<p><b>${esc(T.noteLabel)}</b> <span dir="auto">${esc(note)}</span></p>` : ''}`
  return { to: reporter.email, subject: T.reportSubject, text, html: wrap(T, T.reportSubject, inner) }
}

// --- Sending (background, never throws) -------------------------------------------

const quietly = (mail, what) => sendMail(mail).catch((e) => console.error(`Could not send ${what} email:`, e.message))

export const sendRatingEmail = (physio, rating, opts) => quietly(composeRatingEmail(physio, rating, opts), 'rating')
export const sendFeaturingEmail = (physio, featuring, kind) => quietly(composeFeaturingEmail(physio, featuring, kind), `featuring (${kind})`)
export const sendPhotoRemovedEmail = (physio, note) => quietly(composePhotoRemovedEmail(physio, note), 'photo removed')
export const sendReportReplyEmail = (reporter, decision, note) => quietly(composeReportReplyEmail(reporter, decision, note), 'report reply')

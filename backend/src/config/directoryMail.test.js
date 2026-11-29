// Emails of the Physiotherapists page: written in the recipient's own app
// language (unknown -> English), every language has every text, and the
// patient's email never appears. Run: cd backend && node --test
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { RATING_EMAIL_LANGS, ratingEmailText } from './ratingEmailText.js'
import { DIRECTORY_EMAIL_LANGS, directoryEmailText } from './directoryEmailText.js'
import { composeFeaturingEmail, composePhotoRemovedEmail, composeRatingEmail, composeReportReplyEmail } from './directoryMail.js'
import { REGIONS } from '../data/pricing.js'

const LANGS = ['en', 'fr', 'ar', 'hyw', 'es', 'de', 'it', 'tr'] // frontend/src/i18n/AppLanguage.jsx

// Every key (deeply) of the English table, with the type of each value
const shape = (obj, prefix = '') => Object.entries(obj).flatMap(([k, v]) =>
  v && typeof v === 'object' ? shape(v, `${prefix}${k}.`) : [`${prefix}${k}:${typeof v}`]).sort()

const physio = (lang) => ({ name: 'Rania Khoury', email: 'rania@example.com', lang })
const rating = { stars: 4, note: 'Very patient <b>and</b> clear', showName: true, authorName: 'Maria H.', allowFeature: true }

describe('8 languages', () => {
  test('rating email: every language has every text', () => {
    assert.deepEqual(RATING_EMAIL_LANGS.sort(), [...LANGS].sort())
    const en = shape(ratingEmailText('en'))
    for (const l of LANGS) assert.deepEqual(shape(ratingEmailText(l)), en, `rating email: ${l}`)
  })

  test('featuring / photo / report emails: every language has every text, and every region', () => {
    assert.deepEqual(DIRECTORY_EMAIL_LANGS.sort(), [...LANGS].sort())
    const en = shape(directoryEmailText('en'))
    for (const l of LANGS) {
      assert.deepEqual(shape(directoryEmailText(l)), en, `directory email: ${l}`)
      assert.deepEqual(Object.keys(directoryEmailText(l).regions).sort(), Object.keys(REGIONS).sort())
    }
  })

  test('unknown or odd languages fall back to English', () => {
    for (const odd of [undefined, null, 'xx', '__proto__', 'constructor', 42]) {
      assert.equal(ratingEmailText(odd), ratingEmailText('en'))
      assert.equal(directoryEmailText(odd), directoryEmailText('en'))
    }
  })
})

describe('rating email', () => {
  test('goes to the physio, in the physio’s language', () => {
    const fr = composeRatingEmail(physio('fr'), rating)
    assert.equal(fr.to, 'rania@example.com')
    assert.equal(fr.subject, ratingEmailText('fr').subjectNew(4))
    assert.match(fr.text, /Bonjour Rania Khoury/)
    const ar = composeRatingEmail(physio('ar'), rating)
    assert.match(ar.html, /dir="rtl"/)
    assert.equal(ar.subject, ratingEmailText('ar').subjectNew(4))
  })

  test('says new or changed', () => {
    assert.equal(composeRatingEmail(physio('en'), rating, { changed: true }).subject, 'A rating was changed: 4★ out of 5')
    assert.equal(composeRatingEmail(physio('en'), rating).subject, 'New rating: 4★ out of 5')
  })

  test('has the stars, the note (escaped in HTML), the display choice and the profile link', () => {
    const m = composeRatingEmail(physio('en'), rating)
    assert.match(m.text, /★★★★☆/)
    assert.match(m.text, /Very patient <b>and<\/b> clear/)
    assert.match(m.html, /Very patient &#60;b&#62;and&#60;\/b&#62; clear/)
    assert.doesNotMatch(m.html, /<b>and<\/b>/)
    assert.match(m.text, /Shown on your profile as: Maria H\./)
    assert.match(m.text, /may feature this note/)
    assert.match(m.text, /\/\?tab=profile/)
  })

  test('anonymous ratings never show a name, and never the patient’s email', () => {
    const m = composeRatingEmail(physio('en'), { stars: 2, note: null, showName: false, authorName: 'Maria H.', allowFeature: false })
    assert.match(m.text, /Shown on your profile as: Anonymous/)
    assert.doesNotMatch(m.text + m.html, /Maria/)
    assert.doesNotMatch(m.text + m.html, /patient@|@example\.org/)
    assert.match(m.text, /They did not write a note\./)
    assert.doesNotMatch(m.text, /may feature/)
  })
})

describe('featuring emails', () => {
  const f = { region: 'akkar', startsAt: new Date('2026-12-10T10:00:00Z'), endsAt: new Date('2026-12-17T10:00:00Z'), reference: 'WH-1234' }

  test('every kind, in every language, names the region in that language', () => {
    for (const l of LANGS) {
      for (const kind of ['started', 'scheduled', 'granted', 'endingSoon', 'ended', 'cancelled']) {
        const m = composeFeaturingEmail(physio(l), f, kind)
        assert.ok(m.subject.length > 0)
        assert.ok(m.text.includes(directoryEmailText(l).regions.akkar), `${l} ${kind}`)
      }
      assert.ok(composeFeaturingEmail(physio(l), f, 'rejected').text.includes('WH-1234'))
    }
  })

  test('dates are written in the physio’s language', () => {
    assert.match(composeFeaturingEmail(physio('en'), f, 'started').text, /17 December 2026/)
    assert.match(composeFeaturingEmail(physio('fr'), f, 'started').text, /17 décembre 2026/)
  })

  test('free placements never mention a payment, in any language', () => {
    for (const l of LANGS) {
      const T = directoryEmailText(l)
      const later = composeFeaturingEmail(physio(l), { ...f, free: true }, 'scheduled')
      const paid = composeFeaturingEmail(physio(l), f, 'scheduled')
      assert.notEqual(later.text, paid.text, `${l} scheduled free uses its own text`)
      assert.ok(later.text.includes(T.grantedLaterBody(T.regions.akkar, '', '').slice(0, 15)), `${l} scheduled free`)
      const started = composeFeaturingEmail(physio(l), { ...f, free: true }, 'started')
      assert.equal(started.subject, T.grantedSubject(T.regions.akkar), `${l} started free`)
    }
    assert.doesNotMatch(composeFeaturingEmail(physio('en'), { ...f, free: true }, 'scheduled').text, /payment/i)
    assert.doesNotMatch(composeFeaturingEmail(physio('en'), { ...f, free: true }, 'started').text, /payment/i)
    assert.match(composeFeaturingEmail(physio('en'), f, 'started').text, /payment was confirmed/)
  })

  test('the "ends soon" and "ended" emails offer to renew', () => {
    assert.match(composeFeaturingEmail(physio('en'), f, 'ended').html, /Renew featuring/)
    assert.match(composeFeaturingEmail(physio('en'), f, 'endingSoon').html, /Renew featuring/)
    assert.throws(() => composeFeaturingEmail(physio('en'), f, 'nope'))
  })
})

describe('moderation emails', () => {
  test('photo removed, with the reviewer note', () => {
    const m = composePhotoRemovedEmail(physio('de'), 'Bitte ein Porträt')
    assert.equal(m.subject, directoryEmailText('de').photoSubject)
    assert.match(m.text, /Bitte ein Porträt/)
  })

  test('reply to a reporter, per decision', () => {
    const reporter = { name: 'Sami', email: 's@example.com', lang: 'tr' }
    assert.equal(composeReportReplyEmail(reporter, 'hidden').text.includes(directoryEmailText('tr').reportBody.hidden), true)
    assert.equal(composeReportReplyEmail(reporter, 'removed', 'ok').text.includes('ok'), true)
  })
})

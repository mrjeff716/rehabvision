// =============================================================================
// SessionHistory.jsx — "My session history" on the patient's home page:
// totals (all sessions, this week, share of good reps), then every saved
// session newest first, with its rep statistics from the pose model. Older
// sessions load a page at a time (GET /api/sessions/mine?before=...).
// A Show/Hide button folds the section away; the choice is remembered on this
// device ("sessionHistoryHidden", listed in the cookies policy).
// =============================================================================

import { useCallback, useEffect, useState } from 'react'
import { Eye, EyeOff, LoaderCircle } from 'lucide-react'
import { api } from '../api'
import { useAuth } from '../auth/authContext'
import { useLang } from '../i18n/AppLanguage'
import { sessionStats, qualityTone, formatDuration, TONE_CLASS } from '../pose/sessionStats'
import RepChart from './RepChart'
import { Stat } from './SessionSummary'

const HIDDEN_KEY = 'sessionHistoryHidden'
const loadHidden = () => {
  try { return localStorage.getItem(HIDDEN_KEY) === '1' } catch { return false }
}
const saveHidden = (hidden) => {
  try {
    if (hidden) localStorage.setItem(HIDDEN_KEY, '1')
    else localStorage.removeItem(HIDDEN_KEY)
  } catch { /* storage blocked: the choice lasts until the page is reloaded */ }
}

// refreshKey: bump it to reload (e.g. after a new session); nameOf(id) -> exercise name
export default function SessionHistory({ refreshKey, nameOf }) {
  const { t, tr, locale } = useLang()
  const { logout } = useAuth()
  const [sessions, setSessions] = useState(null) // null = loading the first page
  const [totals, setTotals] = useState(null)
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [hidden, setHidden] = useState(loadHidden)

  const toggle = () => {
    saveHidden(!hidden)
    setHidden(!hidden)
  }

  const load = useCallback(async (before) => {
    setBusy(true)
    setError('')
    try {
      const data = await api(`/sessions/mine${before ? `?before=${encodeURIComponent(before)}` : ''}`)
      setSessions((old) => (before ? [...(old ?? []), ...data.sessions] : data.sessions))
      if (data.totals) setTotals(data.totals)
      setMore(data.more)
    } catch (e) {
      if (e.status === 401) logout()
      else setError(e.message)
    } finally {
      setBusy(false)
    }
  }, [logout])

  // Loaded only while shown; showing it again fetches the latest sessions
  useEffect(() => { if (!hidden) load() }, [load, refreshKey, hidden])

  const goodShare = totals?.totalReps ? Math.round((totals.goodReps / totals.totalReps) * 100) : null

  return (
    <section aria-labelledby="history-title" aria-busy={busy}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 [&>h2]:mb-0">
        <h2 id="history-title" className="section-title">{t.histTitle}</h2>
        <button type="button" className="btn-secondary" onClick={toggle} aria-expanded={!hidden} aria-controls="history-body">
          {hidden ? <Eye aria-hidden /> : <EyeOff aria-hidden />} {hidden ? t.histShow : t.histHide}
        </button>
      </div>

      {hidden ? (
        <p className="mt-3 text-sm text-muted">{t.histHidden}</p>
      ) : (
        <div id="history-body" className="mt-3 animate-fade-in">
          <p className="mb-4 text-sm text-muted">{t.histIntro}</p>

          {error && (
            <div role="alert" className="alert-error mb-4 flex-wrap items-center">
              <span className="me-auto">{t.histLoadError} {tr(error)}</span>
              <button className="btn-secondary" onClick={() => load(sessions?.length ? sessions.at(-1).performedAt : undefined)}>{t.histRetry}</button>
            </div>
          )}

          {sessions === null ? (
            !error && <div className="skeleton h-32" aria-label={t.loading} />
          ) : sessions.length === 0 ? (
            <p className="card border-dashed px-5 py-8 text-center text-sm text-muted">{t.histEmpty}</p>
          ) : (
            <>
              {totals && (
                <dl className="mb-4 grid grid-cols-3 gap-3">
                  <Stat label={t.histSessions} value={totals.sessions} />
                  <Stat label={t.histThisWeek} value={totals.thisWeek} />
                  <Stat label={t.histGoodShare} value={goodShare == null ? '–' : `${goodShare}%`}
                    tone={goodShare == null ? undefined : TONE_CLASS[qualityTone(totals.goodReps, totals.totalReps)]} />
                </dl>
              )}
              <ul className="flex flex-col gap-3">
                {sessions.map((s) => <HistoryItem key={s._id} session={s} name={nameOf(s.exerciseId)} t={t} locale={locale} />)}
              </ul>
              {more && (
                <button className="btn-secondary mt-4" onClick={() => load(sessions.at(-1).performedAt)} disabled={busy}>
                  {busy && <LoaderCircle aria-hidden className="animate-spin" />} {t.histMore}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </section>
  )
}

function HistoryItem({ session, name, t, locale }) {
  const st = sessionStats(session)
  const when = new Date(session.performedAt)
  const time = formatDuration(st.durationSec)
  const painHigh = session.painScore >= 7

  return (
    <li className="card animate-fade-up p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <h3 className="font-bold leading-snug text-ink">{name}</h3>
        <time dateTime={session.performedAt} className="text-xs font-medium text-muted">
          {when.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}
        </time>
      </div>
      <div className="mt-2 flex flex-wrap gap-2 text-sm">
        <span className="chip bg-accent-tint text-accent-hover">{t[session.side] ?? session.side}</span>
        <span className={`chip font-semibold ${TONE_CLASS[qualityTone(st.good, st.total)]}`}>
          {t.sumGoodReps}: <bdi dir="ltr">{st.good}/{st.total}</bdi>
        </span>
        {st.bestAngle != null && (
          <span className="chip">{t.sumBestAngle}: <bdi dir="ltr">{st.bestAngle}° / {session.plan?.targetAngle}°</bdi></span>
        )}
        {session.painScore != null && (
          <span className={`chip ${painHigh ? 'bg-danger-tint font-semibold text-danger' : ''}`}>{t.histPain(session.painScore)}</span>
        )}
      </div>
      {session.incident && (
        <p className="mt-2 text-sm text-danger"><span className="font-semibold">{t.histNote}</span> <bdi>{session.incident}</bdi></p>
      )}
      {st.peaks.length > 0 && (
        <details className="mt-3 rounded-2xl bg-mist px-3 py-2 text-sm [&[open]>summary]:mb-3">
          <summary className="cursor-pointer font-semibold text-accent-hover">{t.histDetails}</summary>
          <dl className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            <div className="flex gap-1.5"><dt className="text-muted">{t.sumAverage}:</dt><dd className="font-semibold"><bdi dir="ltr">{st.averageAngle}°</bdi></dd></div>
            {time && <div className="flex gap-1.5"><dt className="text-muted">{t.sumTime}:</dt><dd className="font-semibold"><bdi dir="ltr">{time}</bdi></dd></div>}
          </dl>
          {st.planned && <p className="-mt-2 mb-3 text-muted">{t.sumPlanned(st.total, st.planned)}</p>}
          <RepChart peaks={st.peaks} reps={session.reps} plan={session.plan} />
        </details>
      )}
    </li>
  )
}

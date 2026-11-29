// =============================================================================
// AdminPage.jsx — /admin: the review team's own page.
// Sign in with the shared admin account (ADMIN_USERNAME on the server) or a
// reviewer's own email + password (ADMIN_EMAILS). The admin session is
// separate from any physio/patient login on this device and lasts 8 hours.
// Inside: what is waiting, then every review tool (verification, aid,
// payments, free months, pilot, catalog suggestions) from ReviewPanel.
// =============================================================================

import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { BadgeCheck, ClipboardList, CreditCard, Dumbbell, Flag, Gift, HandHeart, LoaderCircle, LogOut, Megaphone, ShieldCheck } from 'lucide-react'
import AuthLayout from '../components/AuthLayout'
import PasswordField from '../components/PasswordField'
import ReviewPanel from './physio/ReviewPanel'
import DirectoryAdmin from './admin/DirectoryAdmin'
import { api, getAdminToken, setAdminMode, setAdminToken } from '../api'
import { LanguagePicker, useLang } from '../i18n/AppLanguage'

function AdminLogin({ onSignedIn }) {
  const { t, tr } = useLang()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const { token } = await api('/admin/login', { method: 'POST', body: { username, password } })
      setAdminToken(token)
      onSignedIn()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <AuthLayout>
      <main className="auth-card">
        <ShieldCheck aria-hidden className="mb-3 h-9 w-9 text-accent" />
        <h1 className="mb-2 text-3xl font-semibold">{t.adminLoginTitle}</h1>
        <p className="mb-6 text-sm text-muted">{t.adminLoginIntro}</p>
        {/* invalid fields show the translated hints below instead of the browser's popup */}
        <form onSubmit={submit} onInvalidCapture={(e) => { e.preventDefault(); e.currentTarget.querySelector(':invalid')?.focus() }} className="flex flex-col gap-3.5">
          <label className="form-label" htmlFor="admin-user">{t.adminUser}</label>
          {/* placeholder " ": the empty-field hint below needs :placeholder-shown */}
          <input id="admin-user" className="field" placeholder=" " autoComplete="username" spellCheck={false} autoCapitalize="off" dir="ltr"
            value={username} onChange={(e) => setUsername(e.target.value)} required />
          <p className="field-hint hint-empty">{t.hintAdminUserEmpty}</p>
          <label className="form-label" htmlFor="admin-password">{t.password}</label>
          <PasswordField id="admin-password" placeholder={t.passwordPlaceholder} autoComplete="current-password"
            value={password} onChange={(e) => setPassword(e.target.value)} required />
          <p className="field-hint hint-empty">{t.hintLoginPasswordEmpty}</p>
          {error && <p role="alert" className="alert-error">{tr(error)}</p>}
          <button className="btn-primary btn-lg mt-2 w-full" disabled={busy}>
            {busy ? <><LoaderCircle aria-hidden className="animate-spin" /> {t.adminSigningIn}</> : t.adminSignIn}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-muted"><Link className="link" to="/">{t.backToApp}</Link></p>
      </main>
    </AuthLayout>
  )
}

const TILES = [
  ['verifications', BadgeCheck, 'sumVerifications'],
  ['aid', HandHeart, 'sumAid'],
  ['payments', CreditCard, 'sumPayments'],
  ['freeMonths', Gift, 'sumFreeMonths'],
  ['catalog', Dumbbell, 'sumCatalog'],
  ['featuring', Megaphone, 'sumFeaturing'], // Physiotherapists page: payments to confirm
  ['reports', Flag, 'sumReports'],          // and reported patient notes
]

export default function AdminPage() {
  const { t, tr } = useLang()
  const [signedIn, setSignedIn] = useState(() => !!getAdminToken())
  const [summary, setSummary] = useState(null)
  const [error, setError] = useState('')

  // While this page is open, requests use the admin token (not a physio/patient login)
  useEffect(() => {
    setAdminMode(true)
    return () => setAdminMode(false)
  }, [])

  const signOut = useCallback(() => {
    setAdminToken(null)
    setSummary(null)
    setSignedIn(false)
  }, [])

  const load = useCallback(async () => {
    setError('')
    try {
      setSummary(await api('/admin/summary'))
    } catch (err) {
      if (err.status === 401 || err.status === 403) signOut() // expired, or no longer on the team
      else setError(err.message)
    }
  }, [signOut])
  useEffect(() => { if (signedIn) load() }, [signedIn, load])

  if (!signedIn) return <AdminLogin onSignedIn={() => setSignedIn(true)} />

  const total = summary ? Object.values(summary.waiting).reduce((a, b) => a + b, 0) : null

  return (
    <>
      <header className="border-b border-ink/10 bg-white/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <span className="flex items-center gap-2.5 font-semibold tracking-tight">
            <img src="/logo-mark.png" alt="" className="h-8 w-8" />
            <span dir="ltr">RehabVision</span>
            <span className="pill-ok text-xs"><ShieldCheck aria-hidden /> {t.adminTitle}</span>
          </span>
          <span className="flex flex-wrap items-center gap-3">
            {summary && <span className="text-sm text-muted">{t.adminSignedInAs(summary.name)}</span>}
            <LanguagePicker />
            <button className="btn-secondary" onClick={signOut}><LogOut aria-hidden className="rtl:-scale-x-100" /> {t.adminSignOut}</button>
          </span>
        </div>
      </header>

      <main id="content" className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6">
        <section className="flex flex-col gap-4">
          <h1 className="flex items-center gap-3 text-3xl font-semibold sm:text-4xl">
            <ClipboardList aria-hidden className="h-8 w-8 text-accent" /> {t.adminWaitingTitle}
          </h1>
          {error && <p role="alert" className="alert-error">{tr(error)}</p>}
          {!summary ? (
            <div className="skeleton h-24" aria-busy="true" aria-label={t.loading} />
          ) : (
            <>
              <ul className="stagger grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
                {TILES.map(([key, Icon, label]) => (
                  <li key={key} className={`card flex flex-col gap-1 p-4 ${summary.waiting[key] ? 'ring-2 ring-accent/40' : ''}`}>
                    <Icon aria-hidden className={`h-5 w-5 ${summary.waiting[key] ? 'text-accent' : 'text-muted'}`} />
                    <span className="text-3xl font-semibold tabular-nums">{summary.waiting[key]}</span>
                    <span className="text-sm text-muted">{t[label]}</span>
                  </li>
                ))}
              </ul>
              {total === 0 && <p className="text-sm text-muted">{t.adminAllClear}</p>}
            </>
          )}
        </section>

        {/* Every review tool, unchanged: verification, aid, payments, free months, pilot, catalog suggestions */}
        <ReviewPanel onChanged={load} />

        {/* Physiotherapists page: featuring (by region), reported notes, profile photos */}
        <DirectoryAdmin onChanged={load} />
      </main>
    </>
  )
}

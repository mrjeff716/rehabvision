// =============================================================================
// LoginPage.jsx — log in with email and password.
// =============================================================================

import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { LoaderCircle } from 'lucide-react'
import { useAuth } from '../auth/authContext'
import PasswordField from '../components/PasswordField'
import AuthLayout from '../components/AuthLayout'
import { useLang } from '../i18n/AppLanguage'

const LoginPage = () => {
  const { login } = useAuth()
  const { t, tr } = useLang()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // Came from a demo link: say what to do, and keep the way back to the demo through sign-up
  const forDemo = useSearchParams()[0].get('next') === 'demo'

  const submit = async (e) => {
    e.preventDefault() // don't reload the page
    setError('')
    setBusy(true)
    try {
      await login(email, password) // App.jsx then sends the user to "/" (or the demo)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <AuthLayout>
      <main className="auth-card">
        <h1 className="mb-7 text-3xl font-semibold">{t.logIn}</h1>
        {forDemo && <p role="note" className="-mt-3 mb-6 rounded-2xl bg-amber-tint px-4 py-3 text-sm text-amber-ink">{t.demoLoginNote}</p>}
        <form onSubmit={submit} onInvalidCapture={(e) => { e.preventDefault(); e.currentTarget.querySelector(':invalid')?.focus() }} className="stagger flex flex-col gap-3.5">
          {/* invalid fields show the styled hints below instead of the browser's popup */}
          <label className="form-label" htmlFor="login-email">{t.email}</label>
          <input id="login-email" className="field" type="email" placeholder="name@example.com" autoComplete="email"
            value={email} onChange={(e) => setEmail(e.target.value)} required />
          <p className="field-hint hint-empty">{t.hintLoginEmailEmpty}</p>
          <p className="field-hint hint-format">{t.hintEmailFormat}</p>
          <label className="form-label" htmlFor="login-password">{t.password}</label>
          <PasswordField id="login-password" placeholder={t.passwordPlaceholder} autoComplete="current-password"
            value={password} onChange={(e) => setPassword(e.target.value)} required />
          <p className="field-hint hint-empty">{t.hintLoginPasswordEmpty}</p>
          <Link className="link self-end text-sm" to="/forgot-password">{t.forgotPassword}</Link>
          {error && <p role="alert" className="alert-error">{tr(error)}</p>}
          <button className="btn-primary btn-lg mt-2 w-full" disabled={busy}>
            {busy ? <><LoaderCircle aria-hidden className="animate-spin" /> {t.loggingIn}</> : t.logIn}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-muted">{t.noAccount} <Link className="link" to={forDemo ? '/register?role=physio&next=demo' : '/register'}>{t.createOne}</Link></p>
      </main>
    </AuthLayout>
  )
}

export default LoginPage

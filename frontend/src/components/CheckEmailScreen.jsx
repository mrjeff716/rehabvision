// =============================================================================
// CheckEmailScreen.jsx — shown instead of the app to a new account (patient or
// physio) that hasn't confirmed its email yet. The server refuses everything
// else until then ("Please confirm your email address first").
// Send a new link, continue once confirmed (e.g. on another device), or log out.
// =============================================================================

import { useState } from 'react'
import { toast } from 'react-hot-toast'
import { LoaderCircle, LogOut, MailCheck, RefreshCw } from 'lucide-react'
import { api } from '../api'
import { useAuth } from '../auth/authContext'
import AuthLayout from './AuthLayout'
import { useLang } from '../i18n/AppLanguage'

export default function CheckEmailScreen() {
  const { user, refresh, logout } = useAuth()
  const { t, tr } = useLang()
  const [busy, setBusy] = useState('') // 'resend' | 'check'

  const resend = async () => {
    setBusy('resend')
    try {
      await api('/auth/resend-verification', { method: 'POST' })
      toast.success(t.emailResent)
    } catch (e) {
      toast.error(tr(e.message))
    } finally {
      setBusy('')
    }
  }

  // Confirmed in another tab or on the phone: reload the account (the app opens if it is)
  const check = async () => {
    setBusy('check')
    try {
      const fresh = await refresh()
      if (fresh.emailVerified === false) toast(t.notConfirmedYet)
    } catch (e) {
      toast.error(tr(e.message))
    } finally {
      setBusy('')
    }
  }

  return (
    <AuthLayout>
      <main className="auth-card flex flex-col gap-4">
        <span aria-hidden className="grid h-16 w-16 place-items-center rounded-full bg-accent-tint text-accent">
          <MailCheck className="h-8 w-8" />
        </span>
        <h1 className="text-3xl font-semibold">{t.checkInboxTitle}</h1>
        <p className="text-ink">{t.checkInboxText(user.email)}</p>
        <button className="btn-primary btn-lg w-full" onClick={check} disabled={!!busy}>
          {busy === 'check' ? <LoaderCircle aria-hidden className="animate-spin" /> : <RefreshCw aria-hidden />} {t.confirmedContinue}
        </button>
        <button className="btn-secondary w-full" onClick={resend} disabled={!!busy}>
          {busy === 'resend' && <LoaderCircle aria-hidden className="animate-spin" />} {t.resendEmail}
        </button>
        <button className="btn-ghost self-center" onClick={logout}>
          <LogOut aria-hidden className="rtl:-scale-x-100" /> {t.logout}
        </button>
      </main>
    </AuthLayout>
  )
}

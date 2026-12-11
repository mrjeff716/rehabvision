// =============================================================================
// EmailBanner.jsx — "please confirm your email" with a button to send a new
// link. Shown only to accounts that still have to confirm (new sign-ups);
// it doesn't block anything.
// =============================================================================

import { useState } from 'react'
import { toast } from 'react-hot-toast'
import { LoaderCircle, Mail } from 'lucide-react'
import { api } from '../api'
import { useAuth } from '../auth/authContext'
import { useLang } from '../i18n/AppLanguage'

export default function EmailBanner() {
  const { user } = useAuth()
  const { t, tr } = useLang()
  const [busy, setBusy] = useState(false)
  if (user.emailVerified !== false) return null

  const resend = async () => {
    setBusy(true)
    try {
      await api('/auth/resend-verification', { method: 'POST' })
      toast.success(t.emailResent)
    } catch (e) {
      toast.error(tr(e.message))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="notice mb-6 flex-wrap items-center bg-amber-tint text-amber-ink" role="status">
      <Mail aria-hidden />
      <span className="flex-1">{t.emailBanner(user.email)}</span>
      <button className="btn-dark" onClick={resend} disabled={busy}>
        {busy && <LoaderCircle aria-hidden className="animate-spin" />} {t.resendEmail}
      </button>
    </div>
  )
}

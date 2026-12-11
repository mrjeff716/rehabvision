// =============================================================================
// Tour.jsx — the first-login guide: a few short steps for physios or patients
// in a dialog (native <dialog>: focus stays inside, Esc skips).
// Opens by itself for new accounts (user.showTour, set at sign-up) and from
// the Guide button in the header at any time. Finishing or skipping tells
// the server, so it doesn't open again on another device.
// =============================================================================

import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { BadgeCheck, Camera, ChartLine, CreditCard, Dumbbell, OctagonAlert, Sparkles, UserPlus, UsersRound } from 'lucide-react'
import { api } from '../api'
import { useAuth } from '../auth/authContext'
import { useLang } from '../i18n/AppLanguage'

const ICONS = {
  physio: [Sparkles, BadgeCheck, UserPlus, Dumbbell, ChartLine, CreditCard],
  patient: [Sparkles, UserPlus, Camera, OctagonAlert, UsersRound],
}

export default function Tour({ open, onClose }) {
  const { user, setUser } = useAuth()
  const { t } = useLang()
  const navigate = useNavigate()
  const ref = useRef(null)
  const [step, setStep] = useState(0)
  const isPhysio = user.role === 'physio'
  const steps = isPhysio ? t.tourPhysio : t.tourPatient
  const icons = ICONS[isPhysio ? 'physio' : 'patient']
  const last = step === steps.length - 1

  useEffect(() => {
    if (open) { setStep(0); ref.current?.showModal() }
  }, [open])

  const close = (finished) => {
    ref.current?.close()
    onClose()
    if (user.showTour) {
      setUser({ ...user, showTour: undefined })
      api('/auth/tour-done', { method: 'PUT' }).catch(() => {}) // worst case it shows once more
    }
    // a new physio's next step is verification
    if (finished && isPhysio && user.verification?.status !== 'approved') navigate('/?tab=verification')
  }

  const [title, text] = steps[step]
  const Icon = icons[step]
  return (
    <dialog ref={ref} className="dialog" aria-labelledby="tour-title" aria-describedby="tour-text"
      onCancel={(e) => { e.preventDefault(); close(false) }}>
      <div className="flex flex-col gap-5 p-6 sm:p-8">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-muted">{t.tourOf(step + 1, steps.length)}</p>
          {!last && <button className="btn-ghost" onClick={() => close(false)}>{t.tourSkip}</button>}
        </div>
        <span aria-hidden className="grid h-16 w-16 place-items-center self-center rounded-full bg-accent-tint text-accent">
          <Icon className="h-8 w-8" />
        </span>
        <div className="text-center" aria-live="polite">
          <h2 id="tour-title" className="text-xl font-semibold">{title}</h2>
          <p id="tour-text" className="mt-2 text-muted">{text}</p>
        </div>
        <div className="flex justify-center gap-1.5" aria-hidden>
          {steps.map((_, i) => <span key={i} className={`h-2 rounded-full transition-all ${i === step ? 'w-6 bg-accent' : 'w-2 bg-ink/15'}`} />)}
        </div>
        <div className="flex flex-wrap justify-between gap-3">
          <button className="btn-secondary" disabled={step === 0} onClick={() => setStep(step - 1)}>{t.tourBack}</button>
          {last
            ? <button className="btn-primary" autoFocus onClick={() => close(true)}>{t.tourDone}</button>
            : <button className="btn-primary" autoFocus onClick={() => setStep(step + 1)}>{t.tourNext}</button>}
        </div>
      </div>
    </dialog>
  )
}

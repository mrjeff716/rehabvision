// =============================================================================
// PhysioDashboard.jsx — the physio's home: tabs for Patients (PhysioHome), My exercises,
// Public profile (Physiotherapists page, notes, featuring), Verification, Plan and billing, Financial aid. (The review team has its own
// page: /admin.) The chosen tab is in the URL (?tab=...), so links and Back work.
// =============================================================================

import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { BadgeCheck, CreditCard, Dumbbell, HandHeart, IdCard, MessagesSquare, ShieldAlert, UsersRound } from 'lucide-react'
import FeedbackPanel from '../components/FeedbackPanel'
import Tabs from '../components/Tabs'
import InvitePanel from './physio/InvitePanel'
import PhysioHome from './PhysioHome'
import VerificationPanel from './physio/VerificationPanel'
import BillingPanel from './physio/BillingPanel'
import AidPanel from './physio/AidPanel'
import CustomExercisesPanel from './physio/CustomExercisesPanel'
import PublicProfilePanel from './physio/PublicProfilePanel'
import DemoCta from '../demo/DemoCta'
import { useAuth } from '../auth/authContext'
import { api } from '../api'
import { useLang } from '../i18n/AppLanguage'

export default function PhysioDashboard() {
  const { user, logout } = useAuth()
  const { t, tr, locale } = useLang()
  const fmtDate = (d) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(d))
  const [params, setParams] = useSearchParams()
  const [account, setAccount] = useState(null)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    try {
      setAccount(await api('/physio/account'))
      setError('')
    } catch (e) {
      if (e.status === 401) logout()
      else setError(e.message)
    }
  }, [logout])
  useEffect(() => { reload() }, [reload])

  const tabs = [
    ['patients', t.tabPatients, UsersRound],
    ['custom', t.tabCustom, Dumbbell],
    ['profile', t.tabProfile, IdCard], // what patients see on the Physiotherapists page
    ['verification', t.tabVerification, BadgeCheck],
    ['billing', t.tabBilling, CreditCard],
    ['aid', t.tabAid, HandHeart],
    ['feedback', t.fbTitle, MessagesSquare],
  ]
  const tab = tabs.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'patients'
  const go = (key) => setParams(key === 'patients' ? {} : { tab: key })

  const notVerified = account && !account.verification.verified

  return (
    <div className="flex flex-col gap-8">
      <div data-tour="tabs">
      <Tabs label={t.dashboardNav} value={tab} onChange={go} prevLabel={t.tabsPrev} nextLabel={t.tabsNext}
        tabs={tabs.map(([key, label, Icon]) => [key, label, Icon, key === 'verification' && notVerified ? '!' : 0])} />
      </div>

      {error && <p role="alert" className="alert-error">{tr(error)}</p>}

      <div id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} key={tab} className="animate-fade-up">
        {tab === 'patients' && (
          <>
            {notVerified && (
              <div className="notice mb-6 flex-wrap items-center bg-amber-tint text-amber-ink">
                <ShieldAlert aria-hidden />
                <span className="flex-1">{t.notVerifiedBanner}</span>
                <button className="btn-dark" onClick={() => go('verification')}>{t.goVerify}</button>
              </div>
            )}
            {account?.access && new Date(account.access.coveredUntil) <= new Date() && (
              <div className={`notice mb-6 flex-wrap items-center ${account.access.paused ? 'bg-danger-tint text-danger' : 'bg-amber-tint text-amber-ink'}`} role="status">
                <CreditCard aria-hidden />
                <span className="flex-1">{account.access.paused ? t.payPaused : t.payGrace(fmtDate(account.access.pausedFrom))}</span>
                <button className="btn-dark" onClick={() => go('billing')}>{t.payRenew}</button>
              </div>
            )}
            <div className="flex flex-col gap-8">
              {account?.verification.verified && <InvitePanel />}
              <PhysioHome />
              <DemoCta />
            </div>
          </>
        )}
        {tab === 'custom' && <CustomExercisesPanel />}
        {tab === 'profile' && <PublicProfilePanel reload={reload} />}
        {tab === 'feedback' && <FeedbackPanel />}
        {['verification', 'billing', 'aid'].includes(tab) && (account
          ? tab === 'verification' ? <VerificationPanel account={account} reload={reload} />
            : tab === 'billing' ? <BillingPanel account={account} reload={reload} />
              : <AidPanel account={account} reload={reload} />
          : <div className="skeleton h-64" aria-busy="true" aria-label={t.loading} />)}
      </div>
    </div>
  )
}

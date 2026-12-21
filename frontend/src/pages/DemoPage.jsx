// =============================================================================
// DemoPage.jsx — /demo: the physio's practice copy of their dashboard.
//   1. Gate: a physio asks for demo access (POST /api/demo/request); the
//      review team approves it on the admin page. No verification or
//      documents are needed, because the demo never touches real data.
//   2. Sandbox (once approved): the real pages (Patients, My exercises) run on
//      sample patients. api.js hands every request to demo/demoBackend.js
//      while this page is open, so nothing reaches the server except a few
//      read-only requests. A "Patient view" tab lets the physio try a sample
//      patient's exercise with the camera, and tips appear at the top the
//      first time each button is pressed (demo/DemoTips.jsx).
// =============================================================================

import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'react-hot-toast'
import { Clock, Dumbbell, FlaskConical, LoaderCircle, LogOut, MonitorPlay, RotateCcw, UsersRound } from 'lucide-react'
import { useAuth } from '../auth/authContext'
import { networkApi, setDemoHandler } from '../api'
import Tabs from '../components/Tabs'
import useConfirm from '../components/useConfirm'
import SiteFooter from '../components/SiteFooter'
import PhysioHome from './PhysioHome'
import InvitePanel from './physio/InvitePanel'
import CustomExercisesPanel from './physio/CustomExercisesPanel'
import DemoTips from '../demo/DemoTips'
import DemoPatientView from '../demo/DemoPatientView'
import { addDemoSession, clearState, freshState, handleDemoRequest, loadState, saveState } from '../demo/demoBackend'
import { LanguagePicker, useLang } from '../i18n/AppLanguage'

function DemoHeader({ children }) {
  const { t } = useLang()
  return (
    <header className="app-header">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link to="/" className="flex shrink-0 items-center gap-2.5 text-lg font-semibold tracking-tight" dir="ltr">
          <img src="/logo-mark.png" alt="" className="h-9 w-9 shrink-0" />
          <span className="sr-only sm:not-sr-only">RehabVision</span>
          <span className="chip bg-amber-tint text-amber-ink"><FlaskConical aria-hidden className="h-3.5 w-3.5" /> {t.demoBadge}</span>
        </Link>
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
          {children}
          <LanguagePicker />
          <Link to="/" className="btn-ghost shrink-0 max-sm:px-2.5" title={t.demoExit}>
            <LogOut aria-hidden className="rtl:-scale-x-100" /> <span className="sr-only sm:not-sr-only">{t.demoExit}</span>
          </Link>
        </div>
      </div>
    </header>
  )
}

// ---- Before access: explain, ask, wait ---------------------------------------
function DemoGate({ demo, onChange }) {
  const { t, tr } = useLang()
  const [busy, setBusy] = useState(false)
  const status = demo?.status ?? 'none'

  const request = async () => {
    setBusy(true)
    try {
      const data = await networkApi('/demo/request', { method: 'POST' })
      onChange(data.demo)
      toast.success(t.demoRequested)
    } catch (e) {
      toast.error(tr(e.message))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card mx-auto flex max-w-2xl flex-col gap-5 p-6 sm:p-8">
      <span aria-hidden className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-tint text-amber-ink"><FlaskConical className="h-6 w-6" /></span>
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">{t.demoIntroTitle}</h2>
        <p className="mt-2 leading-relaxed text-muted">{t.demoIntro}</p>
      </div>
      <div>
        <h3 className="font-semibold">{t.demoHowTitle}</h3>
        <ol className="mt-2 flex flex-col gap-2">
          {t.demoHowSteps.map((step, i) => (
            <li key={step} className="flex items-start gap-3 text-sm">
              <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-tint text-xs font-semibold text-accent-hover">{i + 1}</span>
              <span className="pt-0.5">{step}</span>
            </li>
          ))}
        </ol>
      </div>
      {status === 'pending' ? (
        <p role="status" className="notice bg-amber-tint text-amber-ink"><Clock aria-hidden /> <span>{t.demoPending}</span></p>
      ) : (
        <>
          {status === 'rejected' && (
            <div className="notice flex-col items-start bg-danger-tint text-danger">
              <p>{t.demoRejected}</p>
              {demo.note && <p><b>{t.demoNoteLabel}</b> <bdi>{demo.note}</bdi></p>}
            </div>
          )}
          <button type="button" className="btn-primary btn-lg self-start" onClick={request} disabled={busy}>
            {busy && <LoaderCircle aria-hidden className="animate-spin" />} {status === 'rejected' ? t.demoAskAgain : t.demoRequest}
          </button>
        </>
      )}
    </section>
  )
}

// ---- With access: the sandbox --------------------------------------------------
const TAB_KEYS = ['patients', 'custom', 'patientView']

function DemoSandbox({ user }) {
  const { t } = useLang()
  const [params, setParams] = useSearchParams()
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState('')
  const [round, setRound] = useState(0) // bumped by Reset: the pages remount on fresh data
  const ctxRef = useRef(null)
  const rootRef = useRef(null)
  const [confirm, confirmDialog] = useConfirm()

  // Install the pretend server before any page inside makes a request; remove it on the way out
  useEffect(() => {
    let live = true
    networkApi('/exercises').then((catalog) => {
      if (!live) return
      const ctx = {
        catalog,
        catalogIds: new Set(catalog.exercises.map((e) => e.id)),
        state: loadState(user._id, catalog),
        save: () => saveState(user._id, ctx.state),
        passThrough: networkApi,
      }
      ctxRef.current = ctx
      setDemoHandler((path, opts) => handleDemoRequest(path, opts, ctx))
      setReady(true)
    }).catch((e) => { if (live) setFailed(e.message) })
    return () => { live = false; setDemoHandler(null) }
  }, [user._id])

  const reset = async () => {
    const ok = await confirm({ title: t.demoResetTitle, message: t.demoResetMsg, confirmLabel: t.demoReset })
    if (!ok) return
    const ctx = ctxRef.current
    clearState(user._id)
    ctx.state = freshState(ctx.catalog)
    ctx.save()
    setRound((n) => n + 1)
    toast.success(t.demoResetDone)
  }

  const addSession = useCallback((patientId, summary) => {
    const ctx = ctxRef.current
    addDemoSession(ctx.state, patientId, summary)
    ctx.save()
  }, [])

  const tab = TAB_KEYS.includes(params.get('tab')) ? params.get('tab') : 'patients'
  const go = (key) => setParams(key === 'patients' ? {} : { tab: key })
  const tabs = [
    ['patients', t.tabPatients, UsersRound],
    ['custom', t.tabCustom, Dumbbell],
    ['patientView', t.demoTabPatientView, MonitorPlay],
  ]

  return (
    <>
      <DemoHeader>
        {ready && (
          <button type="button" className="btn-ghost shrink-0 max-sm:px-2.5" onClick={reset} title={t.demoReset}>
            <RotateCcw aria-hidden /> <span className="sr-only md:not-sr-only">{t.demoReset}</span>
          </button>
        )}
      </DemoHeader>
      <main id="content" ref={rootRef} className="mx-auto flex max-w-5xl animate-fade-in flex-col gap-6 px-4 pb-8 pt-8 sm:px-6 sm:pt-10">
        <h1 className="sr-only">{t.demoIntroTitle}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <p role="note" className="notice flex-1 bg-amber-tint text-amber-ink"><FlaskConical aria-hidden /> <span>{t.demoBanner}</span></p>
          {ready && <DemoTips rootRef={rootRef} />}
        </div>
        {failed ? <p role="alert" className="alert-error">{failed}</p> : !ready ? (
          <div className="skeleton h-64" aria-busy="true" aria-label={t.loading} />
        ) : (
          <div key={round} className="flex flex-col gap-8">
            <Tabs label={t.dashboardNav} value={tab} onChange={go} prevLabel={t.tabsPrev} nextLabel={t.tabsNext} tabs={tabs} />
            <div id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} key={tab} className="animate-fade-up">
              {tab === 'patients' && (
                <div className="flex flex-col gap-8">
                  <InvitePanel />
                  <PhysioHome />
                </div>
              )}
              {tab === 'custom' && <CustomExercisesPanel />}
              {tab === 'patientView' && <DemoPatientView state={ctxRef.current.state} onSession={addSession} />}
            </div>
          </div>
        )}
      </main>
      {confirmDialog}
      <SiteFooter />
    </>
  )
}

export default function DemoPage() {
  const { user } = useAuth()
  const { t, tr } = useLang()
  const [demo, setDemo] = useState(undefined) // undefined: loading
  const [error, setError] = useState('')

  useEffect(() => {
    networkApi('/demo').then((d) => setDemo(d.demo)).catch((e) => setError(e.message))
  }, [])

  if (demo?.status === 'approved') return <DemoSandbox user={user} />

  return (
    <>
      <DemoHeader />
      <main id="content" className="mx-auto max-w-5xl animate-fade-in px-4 pb-8 pt-8 sm:px-6 sm:pt-10">
        <h1 className="sr-only">{t.demoIntroTitle}</h1>
        {error ? <p role="alert" className="alert-error">{tr(error)}</p>
          : demo === undefined ? <div className="skeleton mx-auto h-64 max-w-2xl" aria-busy="true" aria-label={t.loading} />
            : <DemoGate demo={demo} onChange={setDemo} />}
      </main>
      <SiteFooter />
    </>
  )
}

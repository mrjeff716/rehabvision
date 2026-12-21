// =============================================================================
// PatientHome.jsx — the patient's home page.
//   1. Link to a physiotherapist: type their public ID, check the name that
//      comes back, then confirm.
//   2. See the (up to 3) exercises the physio assigned, and start one.
//   3. When an exercise is finished, save the results (or keep them on the
//      device if offline, and send them next time), then show a summary of
//      the session with the pain report underneath.
//   4. The patient's session history, with the rep statistics of each session.
// Page text follows the app language; the exercise coach follows it too,
// unless the patient picks a different coach language.
// =============================================================================

import { useEffect, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'
import { Link } from 'react-router'
import { ArrowRight, LoaderCircle, Play, TriangleAlert, UsersRound } from 'lucide-react'
import useConfirm from '../components/useConfirm'
import { useAuth } from '../auth/authContext'
import { api, addSessionReport, saveSession, flushPendingSessions } from '../api'
import ExerciseCoach from '../pose/ExerciseCoach'
import { ResourceList } from '../components/ExerciseResources'
import { loadCatalog } from '../pose/catalog'
import SessionSummary from '../components/SessionSummary'
import SessionHistory from '../components/SessionHistory'
import RateCard from '../components/physios/RateCard'
import FeedbackPanel from '../components/FeedbackPanel'
import { INVITE_KEY } from '../components/JoinInvite'
import { LANGUAGES, getStrings, loadLang, saveLang } from '../i18n/messages'
import { useLang } from '../i18n/AppLanguage'

const PatientHome = () => {
  const { user, setUser, refresh, logout } = useAuth()
  const { t, tr, lang: appLang } = useLang()
  const [coachChoice, setCoachLang] = useState(loadLang)
  const coachLang = coachChoice ?? appLang // until the patient picks one, the coach speaks the app language
  const [catalog, setCatalog] = useState(null) // exercise instructions
  const [resources, setResources] = useState({}) // my physio's videos, photos and links, by exercise
  const [active, setActive] = useState(null)   // the exercise being done now
  const [finished, setFinished] = useState(null) // a finished session: its summary + pain report
  const [lookupId, setLookupId] = useState('')
  const [found, setFound] = useState(null)     // physio who sent the invite, not yet linked
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sessionsDone, setSessionsDone] = useState(0) // refreshes the rating card after each session
  const [confirm, confirmDialog] = useConfirm()
  const { exercises: exerciseNames, howTo, ui: pageUi } = getStrings(appLang) // page language
  const tRef = useRef(t) // current text for the one-time effect below
  tRef.current = t

  // Expired login -> back to the login page; anything else -> show the message
  const handleError = (e) => (e.status === 401 ? logout() : setError(e.message))

  // When the page opens: reload the plan (the physio may have changed it),
  // load exercise instructions, and send any sessions saved while offline.
  useEffect(() => {
    refresh().catch((e) => { if (e.status === 401) logout() })
    // grouped by exercise (not Object.groupBy: older phones lack it)
    api('/resources/for-me').then((d) => setResources(d.resources.reduce((m, r) => ({ ...m, [r.exerciseId]: [...(m[r.exerciseId] ?? []), r] }), {}))).catch(() => {})
    loadCatalog().then(setCatalog).catch(() => {}) // built-in + my physio's own exercises in my plan
    flushPendingSessions(user._id).then((n) => {
      if (n) toast.success(tRef.current.sentEarlier(n))
    })
  }, [user._id, refresh, logout])

  const changeCoachLang = (e) => {
    setCoachLang(e.target.value)
    saveLang(e.target.value)
  }

  // Opening or closing an exercise swaps the whole page, so start at the top
  useEffect(() => { window.scrollTo(0, 0) }, [active, finished])

  // Step 1 of linking: check the invite code and show who sent it
  const checkInvite = async (code) => {
    setError('')
    setFound(null)
    setBusy(true)
    try {
      const data = await api(`/patient/invite/${encodeURIComponent(code.trim())}`)
      setFound(data.physio)
    } catch (err) {
      handleError(err)
    } finally {
      setBusy(false)
    }
  }

  // Step 2 of linking: the patient confirmed it's the right person
  const linkPhysio = async () => {
    setError('')
    setBusy(true)
    try {
      const data = await api('/patient/physio', { method: 'PUT', body: { code: lookupId } })
      setUser(data.user)
      setFound(null)
      setLookupId('')
      try { sessionStorage.removeItem(INVITE_KEY) } catch { /* ignore */ }
      toast.success(t.nowYourPhysio(data.user.physio.name))
    } catch (err) {
      handleError(err)
    } finally {
      setBusy(false)
    }
  }

  const findPhysio = (e) => { e.preventDefault(); checkInvite(lookupId) }

  // Opened with an invite link (/join/CODE): fill the code in and check it once
  useEffect(() => {
    let code = null
    try { code = sessionStorage.getItem(INVITE_KEY) } catch { /* ignore */ }
    if (!code) return
    setLookupId(code)
    checkInvite(code)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const unlinkPhysio = async () => {
    const ok = await confirm({
      title: t.removePhysioTitle(user.physio.name),
      message: t.removePhysioMsg,
      confirmLabel: t.removePhysio,
    })
    if (!ok) return
    setError('')
    try {
      const data = await api('/patient/physio', { method: 'DELETE' })
      setUser(data.user)
    } catch (err) {
      handleError(err)
    }
  }

  // Called by ExerciseCoach when the patient presses "Finish session".
  // The session is saved first (so it's never lost), then we ask about pain.
  const handleFinish = async (summary) => {
    const exercise = active
    setActive(null)
    try {
      const id = await saveSession(user._id, summary)
      setFinished({ id, summary, name: nameOf(exercise.exerciseId) })
    } catch (err) {
      toast.error(t.couldNotSave(tr(err.message)))
    }
  }

  const saveFinished = async (report) => {
    try {
      await addSessionReport(user._id, finished.id, report)
    } catch (err) {
      toast.error(t.couldNotSave(tr(err.message)))
    }
    setFinished(null)
    setSessionsDone((n) => n + 1)
  }

  // Exercise name in the page language, else the catalog's (physio-made exercises)
  const nameOf = (id) => exerciseNames[id] ?? catalog?.exercises.find((e) => e.id === id)?.name ?? id

  // Doing an exercise: show only the coach
  if (active) {
    return (
      <ExerciseCoach
        key={active._id}
        assignment={active}
        name={catalog?.exercises.find((e) => e.id === active.exerciseId)?.name}
        lang={coachLang}
        onFinish={handleFinish}
        onCancel={() => setActive(null)}
      />
    )
  }

  if (finished) {
    return <SessionSummary summary={finished.summary} saved={Boolean(finished.id)} name={finished.name} onSave={saveFinished} />
  }

  const exercises = user.exercises ?? []
  const catalogById = Object.fromEntries((catalog?.exercises ?? []).map((ex) => [ex.id, ex]))

  return (
    <div className="stagger flex flex-col gap-6">
      {/* Language for the exercise coach (spoken + on-screen feedback) */}
      <label className="flex items-center gap-3 self-end text-sm font-medium text-ink">
        <span>{t.coachLanguage}</span>
        <select value={coachLang} onChange={changeCoachLang} className="field-sm w-auto cursor-pointer">
          {Object.entries(LANGUAGES).map(([code, l]) => (
            <option key={code} value={code} lang={code}>{l.name}</option>
          ))}
        </select>
      </label>

      {error && <p role="alert" className="alert-error">{tr(error)}</p>}

      {/* --- Physiotherapist --- */}
      <section data-tour="physio">
        <h2 className="section-title">{t.myPhysio}</h2>
        {user.physio ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-accent-tint px-4 py-3">
            <span className="font-semibold text-ink">{user.physio.name} <bdi className="ms-1 text-sm font-medium text-accent" dir="ltr">({user.physio.publicId})</bdi></span>
            <button className="btn-danger" onClick={unlinkPhysio}>{t.removePhysio}</button>
          </div>
        ) : (
          <>
            <label htmlFor="physio-id" className="mb-1 block font-semibold">{t.invCodeLabel}</label>
            <p className="mb-3 text-sm text-muted">{t.invCodeHelp}</p>
            <form onSubmit={findPhysio} onInvalidCapture={(e) => { e.preventDefault(); e.currentTarget.querySelector(':invalid')?.focus() }} className="flex flex-wrap gap-2">
              {/* invalid fields show the styled hints below instead of the browser's popup */}
              <input id="physio-id" className="field min-w-0 max-w-xs flex-1 font-mono uppercase tracking-wider placeholder:normal-case placeholder:tracking-normal" placeholder="XXXX-XXXX" value={lookupId}
                onChange={(e) => setLookupId(e.target.value)} required />
              <p className="field-hint hint-empty order-last basis-full [--gap:0.5rem]">{t.invCodeEmpty}</p>
              <button className="btn-primary" disabled={busy}>
                {busy && !found ? <LoaderCircle aria-hidden className="animate-spin" /> : null} {t.findPhysio}
              </button>
            </form>
            {found && (
              <div role="status" className="mt-4 flex animate-alert-in flex-wrap items-center gap-3 rounded-2xl bg-accent-tint px-4 py-3 text-sm ring-2 ring-accent/40">
                <span className="me-auto text-ink">{t.invJoin} <b>{found.name}</b> <bdi dir="ltr">({found.publicId})</bdi></span>
                <button className="btn-primary" onClick={linkPhysio} disabled={busy}>{t.yesThatsThem}</button>
                <button className="btn-secondary" onClick={() => { setFound(null); try { sessionStorage.removeItem(INVITE_KEY) } catch { /* ignore */ } }}>{t.cancel}</button>
              </div>
            )}
          </>
        )}
      </section>

      {/* The Physiotherapists page (search, profiles, ratings) replaces the old directory box */}
      {!user.physio && (
        <Link to="/physios" className="card card-hover flex items-center gap-4 p-5 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-accent">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-accent-tint text-accent"><UsersRound aria-hidden className="h-6 w-6" /></span>
          <span className="min-w-0 flex-1 break-words [hyphens:auto]">
            <span className="block text-lg font-semibold">{t.browsePhysios}</span>
            <span className="block text-sm text-muted">{t.browsePhysiosHelp}</span>
          </span>
          <ArrowRight aria-hidden className="h-5 w-5 shrink-0 text-accent rtl:-scale-x-100" />
        </Link>
      )}

      {/* --- Exercises --- */}
      <section data-tour="exercises">
        <h2 className="section-title">{t.myExercises}</h2>
        {!user.physio ? (
          <p className="card border-dashed px-5 py-8 text-center text-sm text-muted">{t.addPhysioFirst}</p>
        ) : exercises.length === 0 ? (
          <p className="card border-dashed px-5 py-8 text-center text-sm text-muted">{t.noExercisesYet}</p>
        ) : (
          <>
            <p className="mb-4 text-sm text-muted">{t.cameraStays}</p>
            <ul className="stagger flex flex-col gap-4">
              {exercises.map((a) => {
                const info = catalogById[a.exerciseId]
                // translated instructions (i18n/patientText.js) if we have them, else the catalog's English.
                // Physio-made exercises: their own text, in the language they wrote it in.
                const custom = info?.custom
                const translated = howTo[a.exerciseId]
                const how = translated ?? (info && { setup: info.setup, form: info.ideal_form, camera: info.measurement.preferred_camera_view })
                const textLang = translated ? {} : custom ? { lang: info.lang, dir: "auto" } : { lang: "en", dir: "ltr" }
                return (
                  <li key={a._id} className="card card-hover flex flex-col gap-2 p-5 sm:p-6">
                    <h3 className="text-lg font-bold leading-snug text-ink" {...(custom ? { lang: info.lang, dir: "auto" } : {})}>{exerciseNames[a.exerciseId] ?? info?.name ?? a.exerciseId}</h3>
                    {custom && <p className="-mt-1 text-xs font-medium text-muted">{t.cxByPhysio}</p>}
                    <div className="flex flex-wrap gap-2">
                      <span className="chip bg-accent-tint text-accent-hover">{t[a.side]}</span>
                      <span className="chip">{t.repsFromTo(a.reps, a.startAngle, a.targetAngle)}</span>
                    </div>
                    <p className="flex items-start gap-2.5 rounded-xl bg-danger-tint px-3 py-2 text-sm font-medium text-danger">
                      <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{t.stopIf} <bdi>{a.stopCriteria}</bdi></span>
                    </p>
                    {resources[a.exerciseId] && (
                      <details className="mt-1 rounded-2xl bg-paper px-4 py-3 text-sm text-ink [&[open]>summary]:mb-2">
                        <summary>{t.rsWatch}</summary>
                        <ResourceList resources={resources[a.exerciseId]} />
                      </details>
                    )}
                    {how && (
                      <details className="mt-1 rounded-2xl bg-paper px-4 py-3 text-sm text-ink [&[open]>summary]:mb-2 [&>p]:leading-relaxed">
                        <summary>{t.howToDoIt} {!translated && !custom && t.instructionsInEnglish && <span className="font-normal text-muted">{t.instructionsInEnglish}</span>}</summary>
                        <div {...textLang} className="text-start">
                          <p>{how.setup}</p>
                          <ul className="my-2 list-disc space-y-1 ps-5 marker:text-accent">
                            {how.form.map((line) => <li key={line}>{line}</li>)}
                          </ul>
                          {how.camera && <p className="text-xs font-medium text-muted">{pageUi.camera} {how.camera}</p>}
                        </div>
                        {custom && (info.equipment || info.hold_seconds > 0) && (
                          <ul className="mt-2 flex flex-wrap gap-2">
                            {info.equipment && <li className="chip"><span>{t.cxEquipment}:</span> <bdi lang={info.lang}>{info.equipment}</bdi></li>}
                            {info.hold_seconds > 0 && <li className="chip">{t.cxHoldLine(info.hold_seconds)}</li>}
                          </ul>
                        )}
                      </details>
                    )}
                    <button className="btn-primary btn-lg mt-2 w-full sm:w-auto sm:self-start" onClick={() => setActive(a)} disabled={a.exerciseId.startsWith("custom:") && !info}>
                      <Play aria-hidden className="rtl:-scale-x-100" /> {t.startExercise}
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </section>

      {/* Past sessions, with each one's rep statistics from the pose model */}
      <SessionHistory refreshKey={sessionsDone} nameOf={nameOf} />

      <RateCard refreshKey={sessionsDone} />

      <FeedbackPanel />
      {confirmDialog}
      {catalog?.safety_note && <p className="text-sm leading-relaxed text-muted">{t.safetyNote}</p>}
    </div>
  )
}

export default PatientHome

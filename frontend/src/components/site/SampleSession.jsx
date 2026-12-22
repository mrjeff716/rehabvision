// =============================================================================
// SampleSession.jsx — a whole session with sample data and no camera, in six
// steps from getting ready to the physiotherapist's review. The movement is
// made up (siteLogic.js) but counted by the app's real repetition counter.
// Plays by itself unless the device asks for reduced motion; can always be
// paused, stepped, restarted or skipped.
// =============================================================================

import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, SkipForward, Volume2 } from 'lucide-react'
import RepChart from '../RepChart'
import { getStrings } from '../../i18n/messages'
import { APP_LANGS, useLang } from '../../i18n/AppLanguage'
import { useSite } from '../../i18n/site'
import { sessionStats } from '../../pose/sessionStats'
import { canSpeak, prepareVoice, speak, stopSpeaking } from '../../pose/speak'
import { Figures } from './DemoSummary'
import { SquatPhoto } from './HeroVisual'
import ShareWithPhysio from './ShareWithPhysio'
import { TOUR_FPS, TOUR_PLAN, sampleTrace } from './siteLogic'

const COUNTING = 2 // the step with the moving graph
const LAST = 5
const READ_MS = 7000
const CUES = ['good', 'notEnough', 'tooFar'] // same order as tour.cues
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export default function SampleSession() {
  const s = useSite()
  const { frames, reps } = useMemo(sampleTrace, [])
  const end = frames.length - 1
  const [step, setStep] = useState(0)
  const [frame, setFrame] = useState(0)
  const [playing, setPlaying] = useState(() => !calm())

  const goTo = (n) => { setStep(n); setFrame(n === COUNTING && !calm() ? 0 : end) }

  useEffect(() => {
    if (!playing || step === LAST) return
    if (step === COUNTING && frame < end) {
      const id = setTimeout(() => setFrame(frame + 1), 1000 / TOUR_FPS)
      return () => clearTimeout(id)
    }
    const id = setTimeout(() => goTo(step + 1), step === COUNTING ? READ_MS / 3 : READ_MS)
    return () => clearTimeout(id)
  }) // re-armed after every step or frame

  const [title, text] = s.tour.steps[step]
  const stats = sessionStats({ plan: TOUR_PLAN, reps })

  return (
    <div className="flex flex-col gap-8">
      <div className="overflow-hidden rounded-2xl bg-white shadow-soft ring-1 ring-ink/10">
        <div className="flex h-1.5 gap-1 bg-white" aria-hidden>
          {s.tour.steps.map(([name], i) => <span key={name} className={`flex-1 ${i <= step ? 'bg-accent' : 'bg-paper'}`} />)}
        </div>
        <div className="grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <div className="grid min-h-[17rem] sm:min-h-[24rem]">
            {step <= 1 && <SquatPhoto eager mark={step === 1} className="max-h-[52svh] lg:max-h-none" />}
            {step === COUNTING && <Trace frames={frames} frame={frame} />}
            {step === 3 && <Voice onUse={() => setPlaying(false)} />}
            {step === 4 && (
              <div className="flex flex-col justify-center gap-6 bg-mist p-5 sm:p-8">
                <Figures items={[[s.summary.reps, stats.total], [s.ws.targetAngle, `${TOUR_PLAN.targetAngle}°`], [s.summary.best, `${stats.bestAngle}°`]]} />
                <RepChart peaks={stats.peaks} reps={reps} plan={TOUR_PLAN} />
              </div>
            )}
            {step === LAST && <Review stats={stats} reps={reps} />}
          </div>
          <div className="flex flex-col gap-4 p-5 sm:p-8 lg:border-s lg:border-rule">
            <p className="text-sm text-muted">{s.tour.note}</p>
            {/* spoken by screen readers when the step changes */}
            <div aria-live="polite" className="lg:min-h-[13rem]">
              <p className="text-sm font-semibold text-accent-hover">{s.tour.step(step + 1, LAST + 1)}</p>
              <h2 className="mt-1 text-2xl font-semibold sm:text-3xl">{title}</h2>
              <p className="mt-3 text-muted">{text}</p>
            </div>
            <div className="mt-auto flex flex-wrap items-center gap-2">
              <button type="button" className="btn-secondary px-3" aria-label={s.tour.back} disabled={step === 0} onClick={() => goTo(step - 1)}><ChevronLeft aria-hidden className="rtl:-scale-x-100" /></button>
              {step < LAST
                ? <button type="button" className="btn-primary min-w-[8rem]" onClick={() => setPlaying(!playing)}>{playing ? <Pause aria-hidden /> : <Play aria-hidden />} {playing ? s.tour.pause : s.tour.play}</button>
                : <button type="button" className="btn-primary min-w-[8rem]" onClick={() => { goTo(0); setPlaying(!calm()) }}><RotateCcw aria-hidden /> {s.tour.restart}</button>}
              <button type="button" className="btn-secondary px-3" aria-label={s.tour.next} disabled={step === LAST} onClick={() => goTo(step + 1)}><ChevronRight aria-hidden className="rtl:-scale-x-100" /></button>
              {step < LAST && <button type="button" className="btn-ghost whitespace-normal" onClick={() => goTo(LAST)}><SkipForward aria-hidden className="rtl:-scale-x-100" /> {s.tour.skip}</button>}
            </div>
          </div>
        </div>
      </div>

      {step === LAST && (
        <div className="grid items-start gap-8 lg:grid-cols-2">
          <ShareWithPhysio Heading="h2" />
          <div className="flex flex-col items-start gap-4 lg:p-7">
            <h2 className="text-2xl font-semibold">{s.ws.title}</h2>
            <p className="text-muted">{s.ws.text}</p>
            <Link to="/for-physiotherapists#therapists" className="btn-secondary btn-lg whitespace-normal">{s.hero.ctaPhysio}</Link>
          </div>
        </div>
      )}
    </div>
  )
}

// The knee angle over time, with the target as a dashed line
function Trace({ frames, frame }) {
  const s = useSite()
  const W = 600, H = 260
  const x = (i) => (i / (frames.length - 1)) * W
  const y = (deg) => H - (deg / 105) * H
  const now = frames[frame]
  return (
    <div className="flex flex-col justify-center gap-5 bg-ink p-5 text-white sm:p-8">
      <dl className="flex gap-10">
        {[[s.hero.knee, `${now.angle}°`], [s.hero.target, `${TOUR_PLAN.targetAngle}°`], [s.hero.reps, now.reps]].map(([label, value]) => (
          <div key={label} className="min-w-0"><dt className="text-sm text-white/75">{label}</dt><dd className="text-3xl font-semibold tabular-nums sm:text-4xl">{value}</dd></div>
        ))}
      </dl>
      <svg role="img" aria-label={s.tour.angleTime} viewBox={`-6 -6 ${W + 12} ${H + 12}`} className="w-full" direction="ltr">
        <line x1="0" x2={W} y1={H} y2={H} stroke="#fff" strokeOpacity=".3" strokeWidth="2" />
        <line x1="0" x2={W} y1={y(TOUR_PLAN.targetAngle)} y2={y(TOUR_PLAN.targetAngle)} stroke="#F2B33D" strokeWidth="2.5" strokeDasharray="9 9" />
        <polyline points={frames.slice(0, frame + 1).map((f, i) => `${x(i).toFixed(1)},${y(f.angle)}`).join(' ')} fill="none" stroke="#A8DCCF" strokeWidth="4" strokeLinejoin="round" />
        <circle cx={x(frame)} cy={y(now.angle)} r="7" fill="#fff" />
      </svg>
    </div>
  )
}

// The coach's phrases, spoken when tapped
function Voice({ onUse }) {
  const { lang } = useLang()
  const s = useSite().tour
  const [voiceLang, setVoiceLang] = useState(lang)
  const [note, setNote] = useState('')
  const strings = getStrings(voiceLang)
  const { speech, dir } = strings
  useEffect(() => {
    window.speechSynthesis?.getVoices() // browsers load the list on the first call
    return stopSpeaking
  }, [])
  useEffect(() => { prepareVoice(getStrings(voiceLang)) }, [voiceLang])
  const hear = (key) => {
    onUse()
    setNote(canSpeak(strings) ? '' : 'speechSynthesis' in window ? s.noVoice : s.noSpeech)
    speak(key, strings)
  }
  return (
    <div className="flex flex-col justify-center gap-5 bg-mist p-5 sm:p-8">
      <label className="field-label max-w-xs">{s.voiceLang}
        <select className="field" value={voiceLang} onFocus={onUse} onChange={(e) => { setVoiceLang(e.target.value); setNote('') }}>
          {APP_LANGS.map((l) => <option key={l.code} value={l.code} lang={l.code}>{l.label}</option>)}
        </select>
      </label>
      <ul className="flex flex-col gap-3">
        {CUES.map((key, i) => (
          <li key={key} className="flex items-center justify-between gap-4 rounded-xl bg-white p-4">
            <div className="min-w-0">
              <p className="text-sm text-muted">{s.cues[i]}</p>
              <p id={`cue-${key}`} lang={voiceLang} dir={dir} className="text-lg font-semibold">{speech[key]}</p>
            </div>
            <button type="button" className="btn-secondary shrink-0" aria-describedby={`cue-${key}`} onClick={() => hear(key)}><Volume2 aria-hidden /> {s.hear}</button>
          </li>
        ))}
      </ul>
      <p role="status" className="text-sm text-muted empty:hidden">{note}</p>
    </div>
  )
}

// The same session as the physiotherapist finds it
function Review({ stats, reps }) {
  const { locale } = useLang()
  const s = useSite().ws
  const today = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(0, 'day')
  return (
    <div className="flex flex-col justify-center gap-5 bg-mist p-5 sm:p-8">
      <div className="flex flex-col gap-5 rounded-xl bg-white p-5 shadow-soft">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-xl font-semibold"><bdi>Maya H.</bdi></p>
          <p className="text-sm text-muted first-letter:uppercase">{today}</p>
        </div>
        <p className="flex flex-wrap gap-x-6 gap-y-1 font-semibold"><span>{s.counted(stats.total, TOUR_PLAN.reps)}</span><span>{s.painOf(1)}</span></p>
        <RepChart peaks={stats.peaks} reps={reps} plan={TOUR_PLAN} />
      </div>
    </div>
  )
}

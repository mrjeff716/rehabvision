// =============================================================================
// TryItYourself.jsx — on the home page, anyone can try the camera coach before
// signing up: pick an easy exercise and a side, and the real ExerciseCoach runs
// with a short sample plan. Nothing is saved or sent: the video stays in the
// browser (as always) and the result is only shown here. The pose model
// loads only when "Start the camera" is pressed.
// =============================================================================

import { useState } from 'react'
import { Link } from 'react-router'
import { Camera, PartyPopper, RotateCcw, TriangleAlert } from 'lucide-react'
import ExerciseCoach from '../pose/ExerciseCoach'
import { getStrings } from '../i18n/messages'
import { useLang } from '../i18n/AppLanguage'


// Easy, standing exercises with a gentle sample plan (same units as the app)
const TRY = [
  { exerciseId: 'standing_shoulder_abduction', startAngle: 10, targetAngle: 80, permittedMin: 0, permittedMax: 90 },
  { exerciseId: 'standing_bicep_curl', startAngle: 20, targetAngle: 120, permittedMin: 0, permittedMax: 130 },
  { exerciseId: 'mini_squat', startAngle: 15, targetAngle: 40, permittedMin: 0, permittedMax: 45 },
]

export default function TryItYourself() {
  const { t, lang } = useLang()
  const names = getStrings(lang).exercises
  const [pick, setPick] = useState(TRY[0].exerciseId)
  const [side, setSide] = useState('right')
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState(null) // { good, total }
  const plan = TRY.find((x) => x.exerciseId === pick)

  if (running) {
    return (
      <div className="rounded-[2rem] bg-white p-4 shadow-lift sm:p-6">
        <ExerciseCoach
          assignment={{ _id: 'try', ...plan, side, reps: 5, stopCriteria: t.tryNote }}
          lang={lang}
          onFinish={(summary) => {
            const reps = summary.reps ?? []
            setResult({ good: reps.filter((r) => r.reachedTarget).length, total: reps.length })
            setRunning(false)
          }}
          onCancel={() => setRunning(false)}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5 rounded-[2rem] bg-white p-6 shadow-soft ring-1 ring-ink/5 sm:p-8">
      <div>
        <h3 className="flex items-center gap-2.5 text-2xl font-semibold"><Camera aria-hidden className="h-6 w-6 text-accent" /> {t.tryTitle}</h3>
        <p className="mt-2 text-muted">{t.tryText}</p>
      </div>

      {result ? (
        <div role="status" className="flex animate-alert-in flex-col gap-3 rounded-2xl bg-accent-tint p-4">
          <p className="flex items-center gap-2 font-semibold text-ink"><PartyPopper aria-hidden className="h-5 w-5 text-accent" /> {t.tryDone(result.good, result.total)}</p>
          <p className="text-sm text-muted">{t.tryDoneText}</p>
          <div className="flex flex-wrap gap-2">
            <Link to="/register?role=patient" className="btn-primary">{t.ctaPatient}</Link>
            <Link to="/register?role=physio" className="btn-secondary">{t.ctaPhysio}</Link>
            <button type="button" className="btn-ghost" onClick={() => setResult(null)}><RotateCcw aria-hidden /> {t.tryAgain}</button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <label className="field-label">{t.tryPick}
              <select className="field" value={pick} onChange={(e) => setPick(e.target.value)}>
                {TRY.map((x) => <option key={x.exerciseId} value={x.exerciseId}>{names[x.exerciseId] ?? x.exerciseId}</option>)}
              </select>
            </label>
            <label className="field-label">{t.trySide}
              <select className="field" value={side} onChange={(e) => setSide(e.target.value)}>
                <option value="right">{t.right}</option>
                <option value="left">{t.left}</option>
              </select>
            </label>
          </div>
          <p className="chip self-start">{t.repsFromTo(5, plan.startAngle, plan.targetAngle)}</p>
          <button type="button" className="btn-primary btn-lg self-start" onClick={() => setRunning(true)}>
            <Camera aria-hidden /> {t.tryStart}
          </button>
        </>
      )}
      <p className="flex items-start gap-2 text-xs text-muted"><TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-caution" /> {t.tryNote}</p>
    </div>
  )
}

// =============================================================================
// DemoPatientView.jsx — the demo's "Patient view" tab: pick a sample patient,
// see their plan as they do, and try an exercise with the real camera coach.
// A finished try-out is added to that sample patient's sessions (demo only).
// =============================================================================

import { useEffect, useState } from 'react'
import { toast } from 'react-hot-toast'
import { Camera, TriangleAlert } from 'lucide-react'
import ExerciseCoach from '../pose/ExerciseCoach'
import { loadCatalog } from '../pose/catalog'
import { getStrings } from '../i18n/messages'
import { useLang } from '../i18n/AppLanguage'

export default function DemoPatientView({ state, onSession }) {
  const { t, lang } = useLang()
  const names = getStrings(lang).exercises
  const [patientId, setPatientId] = useState(state.patients[0]?._id ?? '')
  const [trying, setTrying] = useState(null) // an assignment
  const [catalog, setCatalog] = useState(null) // built-in + the demo's own exercises (registers them with the coach)
  useEffect(() => { loadCatalog().then(setCatalog).catch(() => {}) }, [])
  const patient = state.patients.find((p) => p._id === patientId) ?? state.patients[0]
  const nameOf = (id) => names[id] ?? catalog?.exercises.find((e) => e.id === id)?.name ?? id

  if (trying) {
    return (
      <ExerciseCoach key={trying._id} assignment={trying} name={catalog?.exercises.find((e) => e.id === trying.exerciseId)?.name} lang={lang}
        onFinish={(summary) => { onSession(patient._id, summary); setTrying(null); toast.success(t.demoSessionAdded) }}
        onCancel={() => setTrying(null)} />
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="max-w-2xl text-sm text-muted">{t.demoPatientViewIntro}</p>
      {state.patients.length > 0 && (
        <label className="field-label max-w-xs">
          {t.demoChoosePatient}
          <select className="field" value={patient?._id ?? ''} onChange={(e) => setPatientId(e.target.value)}>
            {state.patients.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
          </select>
        </label>
      )}
      {!patient || !(patient.exercises ?? []).length ? (
        <p className="card border-dashed px-5 py-8 text-center text-sm text-muted">{t.demoNoExercises}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {patient.exercises.map((a) => (
            <li key={a._id} className="card flex flex-col gap-3 p-5">
              <h3 className="text-lg font-semibold leading-snug">
                {nameOf(a.exerciseId)}
                <span className="chip ms-2 bg-accent-tint align-middle text-accent-hover">{t[a.side]}</span>
              </h3>
              <span className="chip self-start">{t.repsFromTo(a.reps, a.startAngle, a.targetAngle)}</span>
              <p className="flex items-start gap-2.5 rounded-xl bg-danger-tint px-3 py-2 text-sm font-medium text-danger">
                <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{t.stopIf} <bdi>{a.stopCriteria}</bdi></span>
              </p>
              <button type="button" className="btn-primary mt-auto self-start" onClick={() => setTrying(a)} disabled={!catalog}>
                <Camera aria-hidden /> {t.demoTryAsPatient}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

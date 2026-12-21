// =============================================================================
// CustomExercisesPanel.jsx — "My exercises": exercises a physio makes themself.
//   From a template (A): pick a movement the camera measures, set the angles.
//   Record on the body model (B+C): pose a figure start -> end; the movement,
//     side and angles are detected (pose/mannequin.js detectMovement).
// Then the same "How to do it" form. Saved exercises can be assigned to this
// physio's own patients right away, tried with the camera, or suggested for
// the shared catalog (D): the review team gets a generated catalog entry.
// The physio's own text is shown to patients as written; every label here is
// translated (i18n/custom.js).
// =============================================================================

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'react-hot-toast'
import { Camera, LayoutTemplate, LoaderCircle, Pencil, PersonStanding, Send, Trash2, X } from 'lucide-react'
import { api } from '../../api'
import { useLang, APP_LANGS } from '../../i18n/AppLanguage'
import useConfirm from '../../components/useConfirm'
import Mannequin from '../../components/Mannequin'
import ExerciseCoach from '../../pose/ExerciseCoach'
import { VideoPicker } from '../../components/ExerciseVideo'
import { MOVEMENTS, registerCustomExercises } from '../../pose/angles'
import { detectMovement, upgradeRecording } from '../../pose/mannequin'

const POSITIONS = ['standing', 'sitting', 'lying_back', 'lying_front', 'lying_side']
const DRAFT_ID = 'custom:draft' // try-out of an unsaved exercise

const emptyDraft = (lang, mode) => ({
  mode, name: '', movement: 'knee_flexion', side: 'right', position: 'standing',
  startAngle: '0', endAngle: '90', setup: '', stepsText: '', camera: '', equipment: '',
  holdSeconds: '0', defaultReps: '10', lang,
  recording: { view: 'side', side: 'r', frames: [] },
})

const fromEntry = (e) => ({
  id: e.id.slice('custom:'.length), mode: e.source, name: e.name, movement: e.movement, side: e.side, position: e.position,
  startAngle: String(e.illustrative_motion_deg.start), endAngle: String(e.illustrative_motion_deg.end),
  setup: e.setup, stepsText: e.ideal_form.join('\n'), camera: e.measurement.preferred_camera_view ?? '',
  equipment: e.equipment ?? '', holdSeconds: String(e.hold_seconds ?? 0), defaultReps: String(e.default_reps ?? 10), lang: e.lang,
  recording: upgradeRecording(e.pose ? { side: e.side === 'left' ? 'l' : 'r', ...e.pose } : null),
})

function StatusPill({ status }) {
  const { t } = useLang()
  if (status === 'pending') return <span className="pill-wait text-xs">{t.cxStatusPending}</span>
  if (status === 'approved') return <span className="pill-ok text-xs">{t.cxStatusApproved}</span>
  if (status === 'rejected') return <span className="pill-quiet text-xs">{t.cxStatusRejected}</span>
  return null
}

function Field({ label, help, children, wide }) {
  return (
    <label className={`field-label ${wide ? 'sm:col-span-2' : ''}`}>
      {label}
      {children}
      {help && <span className="text-xs font-normal">{help}</span>}
    </label>
  )
}

function Editor({ initial, onCancel, onSaved, onTry }) {
  const { t, tr } = useLang()
  const [d, setD] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (patch) => setD((x) => ({ ...x, ...patch }))
  const mannequin = d.mode === 'mannequin'

  // A recording sets the movement, side and angles; the physio can still adjust them
  const detected = useMemo(() => (mannequin ? detectMovement(d.recording) : null), [mannequin, d.recording])
  useEffect(() => {
    if (detected) set({ movement: detected.movement, side: detected.side, startAngle: String(detected.startAngle), endAngle: String(detected.endAngle) })
  }, [detected])

  const body = () => ({
    name: d.name, movement: d.movement, source: d.mode, position: d.position, side: d.side,
    startAngle: Math.round(Number(d.startAngle)), endAngle: Math.round(Number(d.endAngle)),
    setup: d.setup, steps: d.stepsText.split('\n').map((s) => s.trim()).filter(Boolean),
    camera: d.camera, equipment: d.equipment, holdSeconds: Math.round(Number(d.holdSeconds) || 0),
    defaultReps: Math.round(Number(d.defaultReps) || 10), lang: d.lang,
    pose: mannequin && d.recording.frames.length >= 2
      ? { view: d.recording.view, side: d.recording.side, frames: d.recording.frames } : null,
  })

  const save = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const path = d.id ? `/custom-exercises/${d.id}` : '/custom-exercises'
      await api(path, { method: d.id ? 'PUT' : 'POST', body: body() })
      toast.success(t.cxSaved)
      onSaved()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  const movementLabel = (m) => t[`cxMove_${m}`]
  const cameraHint = MOVEMENTS[d.movement]?.view === 'front' ? t.cxCameraFront : t.cxCameraSide

  return (
    <form onSubmit={save} className="panel flex flex-col gap-5 animate-fade-up">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-xl font-semibold">{d.id ? t.cxEditTitle : mannequin ? t.cxFromRecording : t.cxFromTemplate}</h3>
        <button type="button" className="btn-ghost" onClick={onCancel} aria-label={t.cancel}><X aria-hidden /></button>
      </div>

      {mannequin && (
        <section className="flex flex-col gap-3">
          <h4 className="font-semibold">{t.cxRecTitle}</h4>
          <Mannequin recording={d.recording} onChange={(recording) => set({ recording })} />
          <p className={detected ? 'alert-success text-sm' : 'well text-sm text-muted'} aria-live="polite" data-tour="cx-detected">
            {detected
              ? t.cxDetected(movementLabel(detected.movement), detected.side === 'right' ? t.right : t.left, detected.startAngle, detected.endAngle)
              : d.recording.frames.length >= 2 ? t.cxNoMovement : t.cxRecordFirst}
          </p>
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-2" data-tour="cx-text">
        <Field label={t.cxName} help={t.cxNameHelp} wide>
          <input className="field" required maxLength={80} value={d.name} onChange={(e) => set({ name: e.target.value })} dir="auto" lang={d.lang} />
        </Field>
        <Field label={t.cxMovement} help={mannequin ? t.cxMovementDetectedHelp : t.cxMovementHelp}>
          <select className="field" value={d.movement} onChange={(e) => set({ movement: e.target.value })}>
            {Object.keys(MOVEMENTS).map((m) => <option key={m} value={m}>{movementLabel(m)}</option>)}
          </select>
        </Field>
        <Field label={t.cxPosition}>
          <select className="field" value={d.position} onChange={(e) => set({ position: e.target.value })}>
            {POSITIONS.map((p) => <option key={p} value={p}>{t[`cxPos_${p}`]}</option>)}
          </select>
        </Field>
        <Field label={t.side}>
          <select className="field" value={d.side} onChange={(e) => set({ side: e.target.value })}>
            <option value="left">{t.left}</option>
            <option value="right">{t.right}</option>
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t.cxStart}><input className="field" type="number" min="0" max="180" required value={d.startAngle} onChange={(e) => set({ startAngle: e.target.value })} /></Field>
          <Field label={t.cxEnd}><input className="field" type="number" min="0" max="180" required value={d.endAngle} onChange={(e) => set({ endAngle: e.target.value })} /></Field>
        </div>
        <Field label={t.cxWriteLang} help={t.cxWriteLangHelp}>
          <select className="field" value={d.lang} onChange={(e) => set({ lang: e.target.value })}>
            {APP_LANGS.map((l) => <option key={l.code} value={l.code} lang={l.code}>{l.label}</option>)}
          </select>
        </Field>
        <Field label={t.cxSetup} wide>
          <textarea className="field min-h-[5rem]" required maxLength={400} value={d.setup} placeholder={t.cxSetupPh}
            onChange={(e) => set({ setup: e.target.value })} dir="auto" lang={d.lang} />
        </Field>
        <Field label={t.cxSteps} help={t.cxStepsHelp} wide>
          <textarea className="field min-h-[8rem]" required value={d.stepsText} placeholder={t.cxStepsPh}
            onChange={(e) => set({ stepsText: e.target.value })} dir="auto" lang={d.lang} />
        </Field>
        <Field label={t.cxCamera} wide>
          <input className="field" maxLength={200} value={d.camera} placeholder={cameraHint} onChange={(e) => set({ camera: e.target.value })} dir="auto" lang={d.lang} />
        </Field>
        <Field label={t.cxEquipment}>
          <input className="field" maxLength={100} value={d.equipment} placeholder={t.cxEquipmentPh} onChange={(e) => set({ equipment: e.target.value })} dir="auto" lang={d.lang} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t.cxHold}><input className="field" type="number" min="0" max="60" value={d.holdSeconds} onChange={(e) => set({ holdSeconds: e.target.value })} /></Field>
          <Field label={t.cxReps}><input className="field" type="number" min="1" max="100" value={d.defaultReps} onChange={(e) => set({ defaultReps: e.target.value })} /></Field>
        </div>
      </div>

      {error && <p role="alert" className="alert-error">{tr(error)}</p>}
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={busy} data-tour="cx-save">
          {busy && <LoaderCircle aria-hidden className="animate-spin" />} {t.cxSave}
        </button>
        <button type="button" className="btn-secondary" onClick={() => onTry(body())} data-tour="cx-try">
          <Camera aria-hidden /> {t.cxTry}
        </button>
        <button type="button" className="btn-ghost" onClick={onCancel}>{t.cancel}</button>
      </div>
    </form>
  )
}

export default function CustomExercisesPanel() {
  const { t, tr, lang } = useLang()
  const [list, setList] = useState(null)
  const [editing, setEditing] = useState(null) // a draft, or null
  const [trying, setTrying] = useState(null)   // { assignment, name } for the camera try-out
  const [error, setError] = useState('')
  const [confirm, confirmDialog] = useConfirm()

  const load = useCallback(async () => {
    try {
      const { exercises } = await api('/custom-exercises')
      registerCustomExercises(exercises)
      setList(exercises)
    } catch (err) {
      setError(err.message)
      setList((l) => l ?? [])
    }
  }, [])
  useEffect(() => { load() }, [load])

  // Try it with the camera: the real coach, nothing saved
  const tryOut = (b, id = DRAFT_ID) => {
    registerCustomExercises([{ id, movement: b.movement }])
    const lo = Math.min(b.startAngle, b.endAngle)
    const hi = Math.max(b.startAngle, b.endAngle)
    setTrying({
      name: b.name || t.cxUntitled,
      assignment: { _id: 'try', exerciseId: id, side: b.side, startAngle: b.startAngle, targetAngle: b.endAngle,
        permittedMin: lo, permittedMax: hi, reps: b.defaultReps || 10, stopCriteria: '' },
    })
  }

  const remove = async (e) => {
    const ok = await confirm({ title: t.cxDeleteTitle(e.name), message: t.cxDeleteMsg, confirmLabel: t.cxDelete })
    if (!ok) return
    try {
      await api(`/custom-exercises/${e.id.slice('custom:'.length)}`, { method: 'DELETE' })
      toast.success(t.cxDeleted)
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  const request = async (e) => {
    try {
      await api(`/custom-exercises/${e.id.slice('custom:'.length)}/request`, { method: 'POST' })
      toast.success(t.cxRequested)
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  if (trying) {
    return (
      <div className="flex flex-col gap-3">
        <p className="well text-sm">{t.cxTryNote}</p>
        <ExerciseCoach key={trying.assignment.exerciseId + trying.name} assignment={trying.assignment} name={trying.name} lang={lang}
          onFinish={() => { setTrying(null); toast.success(t.cxTryDone) }} onCancel={() => setTrying(null)} />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {confirmDialog}
      <section className="flex flex-col gap-4">
        <h2 className="section-title mb-0">{t.tabCustom}</h2>
        <p className="max-w-2xl text-sm text-muted">{t.cxIntro}</p>
        {!editing && (
          <div className="grid gap-3 sm:grid-cols-2">
            <button className="card card-hover flex items-start gap-4 p-5 text-start" onClick={() => setEditing(emptyDraft(lang, 'template'))} data-tour="cx-template">
              <LayoutTemplate aria-hidden className="h-8 w-8 shrink-0 text-accent" />
              <span><span className="block font-semibold">{t.cxFromTemplate}</span><span className="text-sm text-muted">{t.cxFromTemplateHelp}</span></span>
            </button>
            <button className="card card-hover flex items-start gap-4 p-5 text-start" onClick={() => setEditing(emptyDraft(lang, 'mannequin'))} data-tour="cx-record">
              <PersonStanding aria-hidden className="h-8 w-8 shrink-0 text-accent" />
              <span><span className="block font-semibold">{t.cxFromRecording}</span><span className="text-sm text-muted">{t.cxFromRecordingHelp}</span></span>
            </button>
          </div>
        )}
      </section>

      {editing && (
        <Editor key={editing.id ?? editing.mode} initial={editing} onCancel={() => setEditing(null)}
          onSaved={() => { setEditing(null); load() }} onTry={(b) => tryOut(b)} />
      )}

      {error && <p role="alert" className="alert-error">{tr(error)}</p>}

      <section>
        {list === null ? (
          <div className="skeleton h-28" aria-label={t.loading} />
        ) : list.length === 0 ? (
          <p className="card border-dashed px-5 py-8 text-center text-sm text-muted">{t.cxEmpty}</p>
        ) : (
          <ul className="stagger flex flex-col gap-3">
            {list.map((e) => (
              <li key={e.id} className="card flex flex-col gap-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-semibold" lang={e.lang} dir="auto">{e.name}</h3>
                    <p className="text-sm text-muted">
                      {t[`cxMove_${e.movement}`]} · {e.side === 'left' ? t.left : t.right} · {e.illustrative_motion_deg.start}° → {e.illustrative_motion_deg.end}°
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className="chip">{e.source === 'mannequin' ? t.cxSourceRecording : t.cxSourceTemplate}</span>
                    <StatusPill status={e.catalogRequest} />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button className="btn-secondary" onClick={() => setEditing(fromEntry(e))}><Pencil aria-hidden /> {t.cxEdit}</button>
                  <button className="btn-secondary" onClick={() => tryOut({ ...e, movement: e.movement, side: e.side, startAngle: e.illustrative_motion_deg.start, endAngle: e.illustrative_motion_deg.end, defaultReps: e.default_reps }, e.id)}>
                    <Camera aria-hidden /> {t.cxTry}
                  </button>
                  {['none', 'rejected'].includes(e.catalogRequest) && (
                    <button className="btn-secondary" title={t.cxRequestHelp} onClick={() => request(e)}><Send aria-hidden className="rtl:-scale-x-100" /> {t.cxRequest}</button>
                  )}
                  <button className="btn-danger ms-auto" onClick={() => remove(e)}><Trash2 aria-hidden /> {t.cxDelete}</button>
                </div>
                <VideoPicker exerciseId={e.id} />
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="text-xs text-muted">{t.cxRequestHelp}</p>
    </div>
  )
}

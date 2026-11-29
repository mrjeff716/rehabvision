// =============================================================================
// Mannequin.jsx — a body figure physios pose to record a movement.
// Drag the teal dots (or focus one and use the arrow keys) and add each
// position in order (2–8): the first is the start (flag), the last the end.
// One pose is shared by the front and side views and both sides, so switching
// view or side keeps the movement. The parent gets { view, side, frames };
// mannequin.js detectMovement() turns it into an exercise.
// =============================================================================

import { useEffect, useRef, useState } from 'react'
import { ArrowLeftRight, Flag, FlagTriangleRight, Pause, Play, Plus, RotateCcw, Save, Trash2 } from 'lucide-react'
import { FLOOR_Y, MAX_FRAMES, NEUTRAL, VIEW, along, angleFromDrag, copySide, figure, handles, nudge } from '../pose/mannequin'
import { useLang } from '../i18n/AppLanguage'

const JOINT = { Shoulder: 'cxShoulder', ShoulderAbd: 'cxShoulder', Elbow: 'cxElbow', Hip: 'cxHip', HipAbd: 'cxHip', Knee: 'cxKnee' }

function Toggle({ name, value, options, onChange }) {
  return (
    <div className="segmented max-w-xs text-sm font-semibold">
      <span className="segmented-indicator" aria-hidden />
      {options.map(([v, label]) => (
        <label key={v}>
          <input className="sr-only" type="radio" name={name} checked={value === v} onChange={() => onChange(v)} />
          {label}
        </label>
      ))}
    </div>
  )
}

// a small flag marking where a hand or foot was in the previous position
const FlagMark = ({ p, n }) => (
  <g className="mq-flag" transform={`translate(${p.x} ${p.y})`} aria-hidden>
    <line x1="0" y1="0" x2="0" y2="-22" />
    <path d="M0 -22 L14 -17 L0 -12 Z" />
    <text x="3" y="-14.5">{n}</text>
  </g>
)

export default function Mannequin({ recording, onChange }) {
  const { t } = useLang()
  const { view, side, frames } = recording
  const [pose, setPose] = useState(frames.at(-1) ?? NEUTRAL)
  const [sel, setSel] = useState(null) // index of the position being edited, or null = new
  const [playing, setPlaying] = useState(false)
  const svgRef = useRef(null)
  const dragRef = useRef(null)

  useEffect(() => {
    if (!playing || frames.length < 2) return
    let raf
    const t0 = performance.now()
    const span = 1200 * (frames.length - 1)
    const tick = (now) => {
      const phase = ((now - t0) / span) % 2
      setPose(along(frames, phase < 1 ? phase : 2 - phase))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, frames])

  const fig = figure(pose, view, side)
  const hs = handles(view, side)
  // the position before the one being edited, drawn faded with flags
  const prevIdx = sel === null ? frames.length - 1 : sel - 1
  const ghost = !playing && prevIdx >= 0 ? figure(frames[prevIdx], view, side) : null
  const tips = (f) => Object.entries(f.limbs).filter(([k]) => k !== 'spine').map(([k, pts]) => [k, pts[2]])

  const toSvg = (e) => {
    const svg = svgRef.current
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    return pt.matrixTransform(svg.getScreenCTM().inverse())
  }
  const onDown = (h) => (e) => {
    setPlaying(false)
    dragRef.current = h
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e) => {
    const h = dragRef.current
    if (!h) return
    const pivot = fig.limbs[h.limb][h.pivot]
    setPose((p) => ({ ...p, [h.key]: angleFromDrag(p, h, pivot, toSvg(e)) }))
  }
  const onUp = () => { dragRef.current = null }
  const onKey = (h) => (e) => {
    const step = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5 }[e.key]
    if (step === undefined) return
    e.preventDefault()
    setPlaying(false)
    setPose((p) => nudge(p, h.key, step))
  }

  const setFrames = (next) => onChange({ ...recording, frames: next })
  const savePos = () => {
    setPlaying(false)
    if (sel === null) setFrames([...frames, pose])
    else { setFrames(frames.map((f, i) => (i === sel ? pose : f))); setSel(null) }
  }
  const pick = (i) => { setPlaying(false); setSel(i); setPose(frames[i]) }
  const removePos = () => { setFrames(frames.filter((_, i) => i !== sel)); setSel(null) }
  const reset = () => { setPlaying(false); setSel(null); setPose(NEUTRAL); setFrames([]) }

  const sideLabel = (s) => (s === 'r' ? t.right : t.left)
  const line = (pts, cls) => <polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} className={cls} />
  const full = sel === null && frames.length >= MAX_FRAMES

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">{t.cxRecHelp}</p>
      <div className="flex flex-wrap gap-3">
        <Toggle name="mq-view" value={view} options={[['front', t.cxViewFront], ['side', t.cxViewSide]]}
          onChange={(v) => onChange({ ...recording, view: v })} />
        {view === 'side' && (
          <Toggle name="mq-side" value={side} options={[['r', t.right], ['l', t.left]]}
            onChange={(s) => onChange({ ...recording, side: s })} />
        )}
        {view === 'side' && (
          <button type="button" className="btn-ghost" onClick={() => setPose((p) => copySide(p, side))}>
            <ArrowLeftRight aria-hidden /> {t.cxCopySide}
          </button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
        <svg ref={svgRef} viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} className="mannequin mx-auto w-full max-w-[22rem] touch-none select-none rounded-3xl bg-paper"
          onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} role="group" aria-label={t.cxRecTitle} dir="ltr">
          <line x1="-40" y1={FLOOR_Y + 6} x2="340" y2={FLOOR_Y + 6} className="mq-floor" />
          {ghost && (
            <g className="mq-ghost" aria-hidden>
              {Object.entries(ghost.limbs).filter(([k]) => k !== 'spine').map(([k, pts]) => <g key={k}>{line(pts, 'mq-limb')}</g>)}
            </g>
          )}
          {view === 'side' && <>{line(fig.limbs.legBack, 'mq-limb mq-back')}{line(fig.limbs.armBack, 'mq-limb mq-back')}</>}
          {view === 'front'
            ? <polygon points={fig.trunk.map((p) => `${p.x},${p.y}`).join(' ')} className="mq-trunk" />
            : line(fig.trunk, 'mq-limb mq-spine')}
          <line x1={fig.neck.x} y1={fig.neck.y} x2={fig.head.x} y2={fig.head.y + 10} className="mq-limb mq-neck" />
          <circle cx={fig.head.x} cy={fig.head.y} r="21" className="mq-head" />
          {view === 'front'
            ? <>{['rLeg', 'lLeg', 'rArm', 'lArm'].map((k) => <g key={k}>{line(fig.limbs[k], 'mq-limb')}</g>)}</>
            : <>{line(fig.limbs.leg, 'mq-limb')}{line(fig.limbs.arm, 'mq-limb')}</>}
          {ghost && tips(ghost).filter(([k, p]) => {
            const now = fig.limbs[k]?.[2]
            return now && Math.hypot(now.x - p.x, now.y - p.y) > 12
          }).map(([k, p]) => <FlagMark key={k} p={p} n={prevIdx + 1} />)}
          {hs.map((h) => {
            const p = fig.limbs[h.limb][h.tip]
            const label = h.key === 'trunk' ? t.cxTrunkHandle : t.cxHandle(t[JOINT[h.key.slice(1)]], sideLabel(h.key[0]))
            return (
              <circle key={h.key} cx={p.x} cy={p.y} r="11" className="mq-handle" tabIndex={0} role="slider"
                aria-label={label} aria-valuenow={Math.round(pose[h.key] ?? 0)} aria-valuetext={`${Math.round(pose[h.key] ?? 0)}°`}
                onPointerDown={onDown(h)} onKeyDown={onKey(h)}>
                <title>{label}</title>
              </circle>
            )
          })}
        </svg>

        <div className="flex flex-col gap-2 sm:w-56">
          <button type="button" className="btn-primary justify-start" disabled={full} onClick={savePos}>
            {sel === null ? <Plus aria-hidden /> : <Save aria-hidden />} {sel === null ? t.cxAddPos : t.cxUpdatePos(sel + 1)}
          </button>
          {sel !== null && (
            <div className="flex gap-2">
              <button type="button" className="btn-ghost flex-1" onClick={() => setSel(null)}>{t.cancel}</button>
              <button type="button" className="btn-danger" onClick={removePos} aria-label={t.cxRemovePos}><Trash2 aria-hidden /></button>
            </div>
          )}
          <button type="button" className="btn-secondary justify-start" disabled={frames.length < 2}
            onClick={() => { setSel(null); setPlaying((p) => !p) }}>
            {playing ? <Pause aria-hidden /> : <Play aria-hidden className="rtl:-scale-x-100" />} {playing ? t.cxStop : t.cxPlay}
          </button>
          <button type="button" className="btn-ghost justify-start" onClick={reset}>
            <RotateCcw aria-hidden /> {t.cxReset}
          </button>
          <p className="mt-1 text-xs font-semibold text-muted">{t.cxPositions(frames.length, MAX_FRAMES)}</p>
          <ol className="flex flex-wrap gap-1.5" aria-live="polite">
            {frames.map((_, i) => {
              const Icon = i === 0 ? Flag : i === frames.length - 1 ? FlagTriangleRight : null
              return (
                <li key={i}>
                  <button type="button" onClick={() => pick(i)} aria-pressed={sel === i} aria-label={t.cxPosN(i + 1)}
                    className={`mq-chip ${sel === i ? 'mq-chip-on' : ''}`}>
                    {Icon && <Icon aria-hidden className="h-3.5 w-3.5" />}{i + 1}
                  </button>
                </li>
              )
            })}
          </ol>
        </div>
      </div>
    </div>
  )
}

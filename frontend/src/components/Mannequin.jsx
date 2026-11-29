// =============================================================================
// Mannequin.jsx — a body figure physios pose to record a movement.
// Drag the teal dots (or focus one and use the arrow keys), set the start pose,
// move to the end pose, and play it back. The parent gets the recording
// { view, side, start, end }; mannequin.js detectMovement() turns it into an
// exercise. Front view: arms and legs out to the side. Side view: arm, elbow,
// hip and knee of one side forward/back and bending.
// =============================================================================

import { useEffect, useRef, useState } from 'react'
import { Flag, FlagTriangleRight, Pause, Play, RotateCcw } from 'lucide-react'
import { NEUTRAL, VIEW, angleFromDrag, between, figure, handles, nudge } from '../pose/mannequin'
import { useLang } from '../i18n/AppLanguage'

const JOINT = { Shoulder: 'cxShoulder', Elbow: 'cxElbow', Hip: 'cxHip', Knee: 'cxKnee' }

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

export default function Mannequin({ recording, onChange }) {
  const { t } = useLang()
  const { view, side } = recording
  const [pose, setPose] = useState(recording.end ?? recording.start ?? NEUTRAL)
  const [playing, setPlaying] = useState(false)
  const svgRef = useRef(null)
  const dragRef = useRef(null)

  // Playback: start -> end -> start, eased, until stopped
  useEffect(() => {
    if (!playing || !recording.start || !recording.end) return
    let raf
    const t0 = performance.now()
    const tick = (now) => {
      const phase = ((now - t0) / 1400) % 2 // 1.4 s each way
      setPose(between(recording.start, recording.end, phase < 1 ? phase : 2 - phase))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, recording.start, recording.end])

  const fig = figure(pose, view, side)
  const hs = handles(view, side)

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
    setPose((p) => ({ ...p, [h.key]: angleFromDrag(p, view, h, pivot, toSvg(e)) }))
  }
  const onUp = () => { dragRef.current = null }
  const onKey = (h) => (e) => {
    const step = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5 }[e.key]
    if (step === undefined) return
    e.preventDefault()
    setPlaying(false)
    setPose((p) => nudge(p, view, h.key, step))
  }

  const reset = (next = {}) => {
    setPlaying(false)
    setPose(NEUTRAL)
    onChange({ view, side, start: null, end: null, ...next })
  }
  const sideLabel = (s) => (s === 'r' ? t.right : t.left)
  const line = (pts, cls) => <polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} className={cls} />

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">{t.cxRecHelp}</p>
      <div className="flex flex-wrap gap-3">
        <Toggle name="mq-view" value={view} options={[['front', t.cxViewFront], ['side', t.cxViewSide]]}
          onChange={(v) => reset({ view: v })} />
        {view === 'side' && (
          <Toggle name="mq-side" value={side} options={[['r', t.right], ['l', t.left]]}
            onChange={(s) => reset({ side: s })} />
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
        <svg ref={svgRef} viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} className="mannequin mx-auto w-full max-w-[22rem] touch-none select-none rounded-3xl bg-paper"
          onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} role="group" aria-label={t.cxRecTitle} dir="ltr">
          <line x1="-20" y1="404" x2="320" y2="404" className="mq-floor" />
          {view === 'side' && <>{line(fig.limbs.legBack, 'mq-limb mq-back')}{line(fig.limbs.armBack, 'mq-limb mq-back')}</>}
          {view === 'front'
            ? <polygon points={fig.trunk.map((p) => `${p.x},${p.y}`).join(' ')} className="mq-trunk" />
            : line(fig.trunk, 'mq-limb mq-spine')}
          <line x1={fig.neck.x} y1={fig.neck.y} x2={fig.head.x} y2={fig.head.y + 10} className="mq-limb mq-neck" />
          <circle cx={fig.head.x} cy={fig.head.y} r="21" className="mq-head" />
          {view === 'front'
            ? <>{['rLeg', 'lLeg', 'rArm', 'lArm'].map((k) => <g key={k}>{line(fig.limbs[k], 'mq-limb')}</g>)}</>
            : <>{line(fig.limbs.leg, 'mq-limb')}{line(fig.limbs.arm, 'mq-limb')}</>}
          {hs.map((h) => {
            const p = fig.limbs[h.limb][h.tip]
            const label = t.cxHandle(t[JOINT[h.key.slice(1)]], sideLabel(h.key[0]))
            return (
              <circle key={h.key} cx={p.x} cy={p.y} r="11" className="mq-handle" tabIndex={0} role="slider"
                aria-label={label} aria-valuenow={Math.round(pose[h.key])} aria-valuetext={`${Math.round(pose[h.key])}°`}
                onPointerDown={onDown(h)} onKeyDown={onKey(h)}>
                <title>{label}</title>
              </circle>
            )
          })}
        </svg>

        <div className="flex flex-col gap-2 sm:w-56">
          <button type="button" className="btn-secondary justify-start" onClick={() => { setPlaying(false); onChange({ ...recording, start: pose }) }}>
            <Flag aria-hidden /> {t.cxSetStart}
          </button>
          <button type="button" className="btn-secondary justify-start" onClick={() => { setPlaying(false); onChange({ ...recording, end: pose }) }}>
            <FlagTriangleRight aria-hidden /> {t.cxSetEnd}
          </button>
          <button type="button" className="btn-secondary justify-start" disabled={!recording.start || !recording.end}
            onClick={() => setPlaying((p) => !p)}>
            {playing ? <Pause aria-hidden /> : <Play aria-hidden className="rtl:-scale-x-100" />} {playing ? t.cxStop : t.cxPlay}
          </button>
          <button type="button" className="btn-ghost justify-start" onClick={() => reset()}>
            <RotateCcw aria-hidden /> {t.cxReset}
          </button>
          <ul className="mt-1 flex flex-wrap gap-2 text-xs" aria-live="polite">
            <li className={recording.start ? 'pill-ok' : 'pill-quiet'}>{recording.start ? t.cxStartSet : t.cxSetStart}</li>
            <li className={recording.end ? 'pill-ok' : 'pill-quiet'}>{recording.end ? t.cxEndSet : t.cxSetEnd}</li>
          </ul>
        </div>
      </div>
    </div>
  )
}

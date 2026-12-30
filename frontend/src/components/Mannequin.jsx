// =============================================================================
// Mannequin.jsx — a body figure physios pose to record a movement.
// Drag the dots (or focus one and use the arrow keys, or the sliders under the
// figure) and add each position in order (2–8): the first is the start (flag),
// the last the end. One pose is shared by the front, side and top views and
// both sides, so switching keeps the movement. Top view: swing a raised arm or
// leg around the body (e.g. arm at shoulder height from the side to the front).
// Right side teal, left side amber. The parent gets { view, side, frames };
// mannequin.js detectMovement() turns it into an exercise.
// The 3D view (Body3D.jsx, loaded only when shown) uses the same pose: pull a
// limb, or tap a joint and use the sliders; it also shows wrists, fingers and feet, with
// cameras that zoom on a hand or foot. Presets, mirror and undo work in both.
// It isn't saved as a view: the saved recording keeps the last flat view.
// =============================================================================

import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { ArrowLeftRight, Flag, FlagTriangleRight, Lock, LockOpen, Pause, Play, Plus, Redo2, RotateCcw, Save, Trash2, Undo2 } from 'lucide-react'
import { FLOOR_Y, MAX_FRAMES, NEUTRAL, PRESETS, POSE_KEYS, VIEW, along, copySide, dragPatch, figure, handles, nudge, setJoint, sliders } from '../pose/mannequin'
import { useLang } from '../i18n/AppLanguage'

const JOINT = { Shoulder: 'cxShoulder', ShoulderAbd: 'cxShoulder', Elbow: 'cxElbow', Hip: 'cxHip', HipAbd: 'cxHip', Knee: 'cxKnee', Ankle: 'cxAnkle', Wrist: 'cxWrist', Fingers: 'cxHand' }
const Body3D = lazy(() => import('./Body3D'))
// 3D needs WebGL; without it the flat figure is all there is
const webgl = (() => { try { return !!document.createElement('canvas').getContext('webgl2') } catch { return false } })()
// one entry per joint group, for picking a joint without tapping (keyboard, screen readers)
const PICKABLE = ['trunk', ...POSE_KEYS.filter((k) => k !== 'trunk' && !k.endsWith('Abd'))]

function Toggle({ name, value, options, onChange }) {
  return (
    <div className={`segmented ${options.length === 3 ? "segmented-3 max-w-sm" : "max-w-xs"} text-sm font-semibold`}>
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

// A row of choices for more options than the two- or three-way toggle holds
function Chips({ value, options, onChange, label }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
          className={`rounded-full px-3 py-1.5 text-sm font-semibold ${value === v ? 'bg-ink text-white' : 'bg-paper text-ink'}`}>{text}</button>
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

const pts = (list) => list.map((p) => `${p.x},${p.y}`).join(' ')

// One arm or leg: the limb, round joints, and a hand or foot. A leg with a
// 4th point (side view) has a posable foot: ankle -> toe tip.
function Limb({ p, cls, hand, foot }) {
  return (
    <g className={cls}>
      <polyline points={pts(p.slice(0, 3))} className="mq-limb" />
      <circle cx={p[1].x} cy={p[1].y} r="7.5" className="mq-joint" />
      {hand && <circle cx={p[2].x} cy={p[2].y} r="8.5" className="mq-end" />}
      {p[3] ? <line x1={p[2].x} y1={p[2].y} x2={p[3].x} y2={p[3].y} className="mq-foot" />
        : foot && <line x1={p[2].x} y1={p[2].y} x2={p[2].x + foot} y2={p[2].y} className="mq-foot" />}
    </g>
  )
}

export default function Mannequin({ recording, onChange }) {
  const { t } = useLang()
  const { view, side, frames } = recording
  const [pose, setPose] = useState(frames.at(-1) ?? NEUTRAL)
  const [sel, setSel] = useState(null) // index of the position being edited, or null = new
  const [playing, setPlaying] = useState(false)
  const [active, setActive] = useState(null) // the joint last touched: shown with its angle and sliders
  const [dragging, setDragging] = useState(false)
  const svgRef = useRef(null)
  const dragRef = useRef(null)
  const [is3d, setIs3d] = useState(webgl)
  const [cam, setCam] = useState('front')
  const [freeCam, setFreeCam] = useState(false)
  // undo / redo of the pose being edited
  const undo = useRef([]), redo = useRef([])
  const [, setHistory] = useState(0)
  const remember = () => { undo.current = [...undo.current.slice(-49), pose]; redo.current = []; setHistory((n) => n + 1) }
  const stepHistory = (from, to) => {
    if (!from.current.length) return
    setPlaying(false)
    to.current = [...to.current, pose]
    setPose(from.current.at(-1))
    from.current = from.current.slice(0, -1)
    setHistory((n) => n + 1)
  }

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
  const prevIdx = sel === null ? frames.length - 1 : sel - 1
  const ghost = !playing && prevIdx >= 0 ? figure(frames[prevIdx], view, side) : null
  const tips = (f) => Object.entries(f.limbs).filter(([k]) => k !== 'spine').map(([k, p]) => [k, p[2]])

  const toSvg = (e) => {
    const svg = svgRef.current
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    return pt.matrixTransform(svg.getScreenCTM().inverse())
  }
  const onDown = (h) => (e) => {
    remember()
    setPlaying(false)
    setActive(h.key)
    setDragging(true)
    dragRef.current = h
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e) => {
    const h = dragRef.current
    if (!h) return
    const pivot = fig.limbs[h.limb][h.pivot]
    setPose((p) => ({ ...p, ...dragPatch(p, h, pivot, toSvg(e)) }))
  }
  const onUp = () => { dragRef.current = null; setDragging(false) }
  const onKey = (h) => (e) => {
    const step = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5 }[e.key]
    if (step === undefined) return
    e.preventDefault()
    remember()
    setPlaying(false)
    setActive(h.key)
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
  const handleLabel = (key) => (key === 'trunk' ? t.cxTrunkHandle : t.cxHandle(t[JOINT[key.slice(1)]], sideLabel(key[0])))
  const jointName = (key) => (key === 'trunk' ? t.cxSlLean : `${sideLabel(key[0])} ${t[JOINT[key.slice(1)]]}`)
  const full = sel === null && frames.length >= MAX_FRAMES
  const other = side === 'r' ? 'l' : 'r'
  // front view: a limb reaching back is drawn behind the body, forward in front of it
  const behind = (s, j) => (pose[`${s}${j}`] ?? 0) < 0
  const frontLimbs = (back) => [['rLeg', 'r', 'Hip'], ['lLeg', 'l', 'Hip'], ['rArm', 'r', 'Shoulder'], ['lArm', 'l', 'Shoulder']]
    .filter(([, s, j]) => behind(s, j) === back)
    .map(([k, s]) => <Limb key={k} p={fig.limbs[k]} cls={`mq-${s}`} hand={k.endsWith('Arm')} foot={k.endsWith('Leg') ? (s === 'r' ? -12 : 12) : 0} />)

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">{t.cxRecHelp}</p>
      <div className="flex flex-wrap gap-3">
        <Chips label={t.cxRecTitle} value={is3d ? '3d' : view} options={[...(webgl ? [['3d', t.cxView3d]] : []), ['front', t.cxViewFront], ['side', t.cxViewSide], ['top', t.cxViewTop]]}
          onChange={(v) => { if (v === '3d') return setIs3d(true); setIs3d(false); onChange({ ...recording, view: v }) }} />
        {!is3d && view === 'side' && (
          <Toggle name="mq-side" value={side} options={[['r', t.right], ['l', t.left]]}
            onChange={(s) => onChange({ ...recording, side: s })} />
        )}
        <button type="button" className="btn-ghost" onClick={() => { remember(); setPose((p) => copySide(p, !is3d && view === 'side' ? side : (active?.[0] === 'l' ? 'l' : 'r'))) }}>
          <ArrowLeftRight aria-hidden /> {t.cxCopySide}
        </button>
      </div>
      {!is3d && view === 'top' && <p className="well text-sm">{t.cxTopHelp}</p>}
      {is3d && (
        <div className="flex flex-col gap-2">
          <p className="well text-sm">{t.cx3dHelp}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Chips label={t.cx3dHelp} value={cam} options={[['front', t.cxViewFront], ['side', t.cxViewSide], ['top', t.cxViewTop], ['hand', t.cxCamHand], ['foot', t.cxCamFoot]]} onChange={setCam} />
            <button type="button" className="btn-ghost" aria-pressed={freeCam} onClick={() => setFreeCam((f) => !f)}>
              {freeCam ? <LockOpen aria-hidden /> : <Lock aria-hidden />} {freeCam ? t.cxCamLock : t.cxCamFree}
            </button>
            {['hand', 'foot'].includes(cam) && (
              <Toggle name="mq-cam-side" value={side} options={[['r', t.right], ['l', t.left]]} onChange={(s) => onChange({ ...recording, side: s })} />
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
        <div className="flex flex-col gap-3">
          {is3d ? (
            <>
              <Suspense fallback={<div className="skeleton mx-auto aspect-[4/5] w-full max-w-[26rem]" aria-busy="true" aria-label={t.loading} />}>
                <Body3D pose={pose} active={active} cam={cam} side={side} free={freeCam} label={t.cxRecTitle}
                  onPick={(k) => { setPlaying(false); setActive(k) }} onGrab={() => { remember(); setPlaying(false) }} onPose={setPose} onFail={() => setIs3d(false)} />
              </Suspense>
              <label className="field-label text-xs">
                {t.cxJointPick}
                <select className="field-sm" value={active ?? ''} onChange={(e) => { setPlaying(false); setActive(e.target.value || null) }}>
                  <option value="">—</option>
                  {PICKABLE.map((k) => <option key={k} value={k}>{jointName(k)}</option>)}
                </select>
              </label>
            </>
          ) : (
          <svg ref={svgRef} data-tour="mq-figure" viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} className="mannequin mx-auto w-full max-w-[22rem] touch-none select-none rounded-3xl bg-paper"
            onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} role="group" aria-label={t.cxRecTitle} dir="ltr">
            {view !== 'top' && <line x1="-40" y1={FLOOR_Y + 6} x2="340" y2={FLOOR_Y + 6} className="mq-floor" />}
            {ghost && (
              <g className="mq-ghost" aria-hidden>
                {Object.entries(ghost.limbs).filter(([k]) => k !== 'spine').map(([k, p]) => <polyline key={k} points={pts(p)} className="mq-limb" />)}
              </g>
            )}

            {view === 'front' && (
              <>
                {frontLimbs(true)}
                <polygon points={pts(fig.trunk)} className="mq-trunk" />
                <line x1={fig.neck.x} y1={fig.neck.y} x2={fig.head.x} y2={fig.head.y + 10} className="mq-limb mq-neck" />
                <circle cx={fig.head.x} cy={fig.head.y} r="21" className="mq-head" />
                {frontLimbs(false)}
              </>
            )}

            {view === 'side' && (
              <>
                <Limb p={fig.limbs.legBack} cls={`mq-${other} mq-back`} foot={18} />
                <Limb p={fig.limbs.armBack} cls={`mq-${other} mq-back`} hand />
                <polyline points={pts(fig.trunk)} className="mq-limb mq-spine" />
                <line x1={fig.neck.x} y1={fig.neck.y} x2={fig.head.x} y2={fig.head.y + 10} className="mq-limb mq-neck" />
                <circle cx={fig.head.x} cy={fig.head.y} r="21" className="mq-head" />
                <circle cx={fig.head.x + 15} cy={fig.head.y - 3} r="3.5" className="mq-eye" />
                <Limb p={fig.limbs.leg} cls={`mq-${side}`} foot={18} />
                <Limb p={fig.limbs.arm} cls={`mq-${side}`} hand />
              </>
            )}

            {view === 'top' && (
              <>
                <g className="mq-back">
                  <Limb p={fig.limbs.rLeg} cls="mq-r" />
                  <Limb p={fig.limbs.lLeg} cls="mq-l" />
                </g>
                <ellipse cx="150" cy="150" rx="52" ry="20" className="mq-trunk" />
                <circle cx="150" cy="150" r="21" className="mq-head" />
                <path d="M144 170 L150 180 L156 170 Z" className="mq-head" aria-hidden />
                <Limb p={fig.limbs.rArm} cls="mq-r" hand />
                <Limb p={fig.limbs.lArm} cls="mq-l" hand />
              </>
            )}

            {view !== 'side' && (
              <g className="mq-side-label" aria-hidden>
                <text x={view === 'top' ? 92 : 104} y={view === 'top' ? 128 : 76} className="mq-r-text">{t.right.slice(0, 1).toUpperCase()}</text>
                <text x={view === 'top' ? 200 : 188} y={view === 'top' ? 128 : 76} className="mq-l-text">{t.left.slice(0, 1).toUpperCase()}</text>
              </g>
            )}

            {ghost && tips(ghost).filter(([k, p]) => {
              const now = fig.limbs[k]?.[2]
              return now && Math.hypot(now.x - p.x, now.y - p.y) > 12
            }).map(([k, p]) => <FlagMark key={k} p={p} n={prevIdx + 1} />)}

            {hs.map((h) => {
              const p = fig.limbs[h.limb][h.tip]
              const label = handleLabel(h.key)
              return (
                <circle key={h.key} cx={p.x} cy={p.y} r="11" className={`mq-handle ${h.key === 'trunk' ? '' : `mq-handle-${h.key[0]}`} ${active === h.key ? 'mq-handle-on' : ''}`}
                  tabIndex={0} role="slider" aria-label={label} aria-valuenow={Math.round(pose[h.key] ?? 0)} aria-valuetext={`${Math.round(pose[h.key] ?? 0)}°`}
                  onPointerDown={onDown(h)} onKeyDown={onKey(h)} onFocus={() => setActive(h.key)}>
                  <title>{label}</title>
                </circle>
              )
            })}

            {active && dragging && (
              <text x={VIEW.x + 16} y={VIEW.y + 30} className="mq-readout">{jointName(active)} · {Math.round(pose[active] ?? 0)}°</text>
            )}
          </svg>
          )}

          {/* fine-tune the selected joint */}
          {active ? (
            <fieldset className="flex flex-col gap-2 rounded-2xl bg-paper p-3">
              <legend className="px-1 text-xs font-semibold text-muted">{jointName(active)}</legend>
              {sliders(active).map(([key, label, lo, hi]) => (
                <label key={key} className="grid grid-cols-[7rem_minmax(0,1fr)_3rem] items-center gap-2 text-xs font-medium">
                  {t[label]}
                  <input type="range" min={lo} max={hi} value={Math.round(pose[key] ?? 0)} className="mq-range"
                    onPointerDown={remember} onKeyDown={remember}
                    onChange={(e) => { setPlaying(false); setPose((p) => setJoint(p, key, Number(e.target.value))) }} />
                  <span className="text-end tabular-nums">{Math.round(pose[key] ?? 0)}°</span>
                </label>
              ))}
            </fieldset>
          ) : <p className="text-xs text-muted">{t.cxPickJoint}</p>}
        </div>

        <div className="flex flex-col gap-2 sm:w-56">
          <button type="button" className="btn-primary justify-start" disabled={full} onClick={savePos} data-tour="mq-add">
            {sel === null ? <Plus aria-hidden /> : <Save aria-hidden />} {sel === null ? t.cxAddPos : t.cxUpdatePos(sel + 1)}
          </button>
          {sel !== null && (
            <div className="flex gap-2">
              <button type="button" className="btn-ghost flex-1" onClick={() => setSel(null)}>{t.cancel}</button>
              <button type="button" className="btn-danger" onClick={removePos} aria-label={t.cxRemovePos}><Trash2 aria-hidden /></button>
            </div>
          )}
          <button type="button" className="btn-secondary justify-start" disabled={frames.length < 2} data-tour="mq-play"
            onClick={() => { setSel(null); setPlaying((p) => !p) }}>
            {playing ? <Pause aria-hidden /> : <Play aria-hidden className="rtl:-scale-x-100" />} {playing ? t.cxStop : t.cxPlay}
          </button>
          <div className="flex gap-2">
            <button type="button" className="btn-ghost flex-1" disabled={!undo.current.length} onClick={() => stepHistory(undo, redo)}><Undo2 aria-hidden /> {t.cxUndo}</button>
            <button type="button" className="btn-ghost flex-1" disabled={!redo.current.length} onClick={() => stepHistory(redo, undo)}><Redo2 aria-hidden /> {t.cxRedo}</button>
          </div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(PRESETS).map(([k, p]) => (
              <button key={k} type="button" className="btn-ghost flex-1" onClick={() => { remember(); setPlaying(false); setPose({ ...NEUTRAL, ...p }) }}>{t[`cxPos_${k}`]}</button>
            ))}
          </div>
          <button type="button" className="btn-ghost justify-start" onClick={reset}>
            <RotateCcw aria-hidden /> {t.cxReset}
          </button>
          <p className="mt-1 text-xs font-semibold text-muted">{t.cxPositions(frames.length, MAX_FRAMES)}</p>
          <ol className="flex flex-wrap gap-1.5" aria-live="polite" data-tour="mq-frames">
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

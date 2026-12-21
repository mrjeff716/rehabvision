// =============================================================================
// Mannequin.jsx — a light 3D body physios pose to record a movement.
// Drag the background to turn the body; drag a coloured dot to move that joint
// (or focus it and use the arrow keys, or the sliders under the figure), and
// add each position in order (2–8): the first is the start (flag), the last
// the end. Front / side / top jump the camera to that view. Right side teal,
// left side amber. Drawn as plain SVG (pose/body3d.js does the 3D maths), so
// there's no 3D library to download.
// The parent gets { view, side, frames }: view/side are the nearest plain
// view to the camera (front, or side right/left), as the server expects;
// mannequin.js detectMovement() turns it into an exercise.
// =============================================================================

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeftRight, Flag, FlagTriangleRight, Pause, Play, Plus, Rotate3d, RotateCcw, Save, Trash2 } from 'lucide-react'
import { MAX_FRAMES, NEUTRAL, along, copySide, setJoint, sliders } from '../pose/mannequin'
import { HANDLES, LIMB_PAIRS, camera, classifyView, keyPatch, projectAll, solveDrag, startCamera, wrapYaw } from '../pose/body3d'
import { Body, Floor } from './Body3D'
import { useLang } from '../i18n/AppLanguage'

const JOINT = { Shoulder: 'cxShoulder', ShoulderAbd: 'cxShoulder', Elbow: 'cxElbow', Hip: 'cxHip', HipAbd: 'cxHip', Knee: 'cxKnee' }
const BOX = { x: -210, y: -250, w: 420, h: 470 }
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function Toggle({ name, value, options, onChange }) {
  return (
    <div className={`segmented ${options.length === 3 ? 'segmented-3 max-w-sm' : 'max-w-xs'} text-sm font-semibold`}>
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
  const [active, setActive] = useState(null) // the joint last touched: shown with its angle and sliders
  const [dragging, setDragging] = useState(false)
  const [cam, setCam] = useState(() => startCamera(view, side))
  const svgRef = useRef(null)
  const dragRef = useRef(null)   // { handle } or { orbit: { x, y, yaw, pitch } }
  const pendingRef = useRef(null) // latest pointer point, solved once per frame
  const rafRef = useRef(0)
  const tweenRef = useRef(0)
  const recRef = useRef(recording)
  recRef.current = recording

  const viewCam = useMemo(() => camera(cam.yaw, cam.pitch), [cam])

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

  useEffect(() => () => { cancelAnimationFrame(rafRef.current); cancelAnimationFrame(tweenRef.current) }, [])

  // The saved view/side follow the camera (nearest plain view)
  const commitView = useCallback((yaw) => {
    const c = classifyView(yaw)
    const rec = recRef.current
    const next = { view: c.view, side: c.side ?? rec.side }
    if (next.view !== rec.view || next.side !== rec.side) onChange({ ...rec, ...next })
  }, [onChange])

  const flyTo = (target) => {
    cancelAnimationFrame(tweenRef.current)
    const from = { ...cam }
    const dyaw = wrapYaw(target.yaw - from.yaw)
    commitView(target.yaw)
    if (reducedMotion()) { setCam(target); return }
    const t0 = performance.now()
    const step = (now) => {
      const x = Math.min(1, (now - t0) / 420)
      const e = 1 - (1 - x) ** 3
      setCam({ yaw: from.yaw + dyaw * e, pitch: from.pitch + (target.pitch - from.pitch) * e })
      if (x < 1) tweenRef.current = requestAnimationFrame(step)
    }
    tweenRef.current = requestAnimationFrame(step)
  }
  const preset = cam.pitch > 60 ? 'top' : classifyView(cam.yaw).view
  const goPreset = (v) => {
    if (v === 'top') flyTo({ yaw: cam.yaw, pitch: 82 })
    else if (v === 'front') flyTo({ yaw: 0, pitch: 8 })
    else flyTo({ yaw: side === 'l' ? 90 : -90, pitch: 8 })
  }
  const goSide = (s) => flyTo({ yaw: s === 'l' ? 90 : -90, pitch: Math.min(cam.pitch, 30) })

  const P = projectAll(viewCam, pose)
  const prevIdx = sel === null ? frames.length - 1 : sel - 1
  const ghostPose = !playing && prevIdx >= 0 ? frames[prevIdx] : null
  const ghost = ghostPose ? projectAll(viewCam, ghostPose) : null

  const toSvg = (e) => {
    const svg = svgRef.current
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    return pt.matrixTransform(svg.getScreenCTM().inverse())
  }
  const onHandleDown = (h) => (e) => {
    e.stopPropagation()
    cancelAnimationFrame(tweenRef.current)
    setPlaying(false)
    setActive(h.id)
    setDragging(true)
    dragRef.current = { handle: h }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onBackDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return
    cancelAnimationFrame(tweenRef.current)
    dragRef.current = { orbit: { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch } }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e) => {
    const d = dragRef.current
    if (!d) return
    if (d.orbit) {
      setCam({ yaw: wrapYaw(d.orbit.yaw - (e.clientX - d.orbit.x) * 0.5), pitch: Math.max(-5, Math.min(85, d.orbit.pitch + (e.clientY - d.orbit.y) * 0.35)) })
      return
    }
    pendingRef.current = toSvg(e)
    if (rafRef.current) return
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0
      const target = pendingRef.current
      const h = dragRef.current?.handle
      if (!target || !h) return
      setPose((p) => ({ ...p, ...solveDrag(p, h, viewCam, target) }))
    })
  }
  const onUp = () => {
    if (dragRef.current?.orbit) commitView(cam.yaw)
    dragRef.current = null
    setDragging(false)
  }
  const onKey = (h) => (e) => {
    const patch = keyPatch(pose, h, e.key)
    if (!patch) return
    e.preventDefault()
    setPlaying(false)
    setActive(h.id)
    setPose((p) => ({ ...p, ...(keyPatch(p, h, e.key) ?? {}) }))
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
  const chestZ = P.chest.z

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">{t.cxRecHelp}</p>
      <div className="flex flex-wrap gap-3">
        <Toggle name="mq-view" value={preset} options={[['front', t.cxViewFront], ['side', t.cxViewSide], ['top', t.cxViewTop]]} onChange={goPreset} />
        {preset === 'side' && <Toggle name="mq-side" value={side} options={[['r', t.right], ['l', t.left]]} onChange={goSide} />}
        <button type="button" className="btn-ghost" onClick={() => setPose((p) => copySide(p, view === 'side' ? side : (active?.[0] === 'l' ? 'l' : 'r')))}>
          <ArrowLeftRight aria-hidden /> {t.cxCopySide}
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
        <div className="flex flex-col gap-3">
          <div className="relative">
            <svg ref={svgRef} data-tour="mq-figure" viewBox={`${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}`}
              className={`mannequin mannequin-3d mx-auto w-full max-w-[24rem] touch-none select-none rounded-3xl ${dragging ? '' : 'cursor-grab active:cursor-grabbing'}`}
              onPointerDown={onBackDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
              role="group" aria-label={`${t.cxRecTitle} · ${t.cx3dLabel}`} dir="ltr">
              <Floor pose={pose} cam={viewCam} />
              {ghost && (
                <g className="mq-ghost" aria-hidden>
                  {LIMB_PAIRS.map(([a, b]) => (
                    <line key={`g${a}${b}`} x1={ghost[a].x} y1={ghost[a].y} x2={ghost[b].x} y2={ghost[b].y} className="mq-limb" />
                  ))}
                </g>
              )}
              <Body pose={pose} cam={viewCam} />
              {ghost && ['rWrist', 'lWrist', 'rAnkle', 'lAnkle'].filter((k) => Math.hypot(P[k].x - ghost[k].x, P[k].y - ghost[k].y) > 12)
                .map((k) => <FlagMark key={k} p={ghost[k]} n={prevIdx + 1} />)}

              {HANDLES.map((h) => {
                const p = P[h.point]
                const label = handleLabel(h.keys[0])
                const value = Math.round(pose[h.keys[0]] ?? 0)
                const far = p.z < chestZ - 12
                return (
                  <circle key={h.id} cx={p.x} cy={p.y} r={11 * p.k}
                    className={`mq-handle ${h.id === 'trunk' ? '' : `mq-handle-${h.id[0]}`} ${active === h.id ? 'mq-handle-on' : ''} ${far ? 'mq3-far' : ''}`}
                    tabIndex={0} role="slider" aria-label={label} aria-valuenow={value} aria-valuetext={`${value}°`}
                    onPointerDown={onHandleDown(h)} onKeyDown={onKey(h)} onFocus={() => setActive(h.id)}>
                    <title>{label}</title>
                  </circle>
                )
              })}

              {active && dragging && (
                <text x={BOX.x + 16} y={BOX.y + 30} className="mq-readout">{jointName(active)} · {Math.round(pose[active] ?? 0)}°</text>
              )}
            </svg>
            <button type="button" className="absolute end-2 top-2 grid h-9 w-9 place-items-center rounded-full bg-white/85 text-ink shadow-soft ring-1 ring-ink/10 transition hover:bg-white"
              onClick={() => flyTo(startCamera(view, side))} title={t.cx3dReset} aria-label={t.cx3dReset}>
              <RotateCcw aria-hidden className="h-4 w-4" />
            </button>
          </div>
          <p className="flex items-start gap-2 text-xs text-muted">
            <Rotate3d aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <span>{t.cx3dHelp} <span className="whitespace-nowrap"><span className="mq3-key mq3-key-r" /> {t.right}</span> <span className="whitespace-nowrap"><span className="mq3-key mq3-key-l" /> {t.left}</span></span>
          </p>

          {/* fine-tune the selected joint */}
          {active ? (
            <fieldset className="flex flex-col gap-2 rounded-2xl bg-paper p-3">
              <legend className="px-1 text-xs font-semibold text-muted">{jointName(active)}</legend>
              {sliders(active).map(([key, label, lo, hi]) => (
                <label key={key} className="grid grid-cols-[7rem_minmax(0,1fr)_3rem] items-center gap-2 text-xs font-medium">
                  {t[label]}
                  <input type="range" min={lo} max={hi} value={Math.round(pose[key] ?? 0)} className="mq-range"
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

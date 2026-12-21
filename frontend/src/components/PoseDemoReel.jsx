// =============================================================================
// PoseDemoReel.jsx — the home page's live demo: a light 3D figure doing rehab
// exercises (shoulder raise, bicep curl, mini squat, knee raise) with the pose
// model's landmark dots on top. The angle shown is computed from those dots
// with the app's own maths (pose/angles.js measureAngle) and the reps are
// counted by the coach's own rep counter, so it behaves like the real thing.
// It is an animation, not a filmed video: no camera, nothing to download.
// Pauses when off screen; starts paused if the visitor prefers less motion.
// =============================================================================

import { useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { NEUTRAL } from '../pose/mannequin'
import { camera, projectAll, skeleton } from '../pose/body3d'
import { EXERCISES, makeRepCounter, measureAngle } from '../pose/angles'
import { Body, Floor } from './Body3D'
import { getStrings } from '../i18n/messages'
import { useLang } from '../i18n/AppLanguage'

// MediaPipe landmark id -> body point (the person's left = MediaPipe "left")
const LANDMARK_POINT = {
  0: 'head', 11: 'lShoulder', 12: 'rShoulder', 13: 'lElbow', 14: 'rElbow', 15: 'lWrist', 16: 'rWrist',
  23: 'lHip', 24: 'rHip', 25: 'lKnee', 26: 'rKnee', 27: 'lAnkle', 28: 'rAnkle', 31: 'lToe', 32: 'rToe',
}
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [27, 31], [24, 26], [26, 28], [28, 32]]

// Each clip: the exercise, its plan (start → target, app angles), the camera,
// and the pose at progress u (0 = start, 1 = a little past the target)
const CLIPS = [
  { id: 'standing_shoulder_abduction', start: 10, target: 90, yaw: -18, pitch: 8,
    pose: (u) => ({ rShoulderAbd: 4 + 84 * u, lShoulderAbd: 4, rElbow: 4 }) },
  { id: 'standing_bicep_curl', start: 20, target: 130, yaw: -62, pitch: 8,
    pose: (u) => ({ rElbow: 15 + 122 * u, rShoulder: 6, lElbow: 6 }) },
  { id: 'mini_squat', start: 15, target: 45, yaw: -58, pitch: 10,
    pose: (u) => ({ rKnee: 6 + 42 * u, lKnee: 6 + 42 * u, rHip: 4 + 36 * u, lHip: 4 + 36 * u, trunk: 4 + 22 * u, rShoulder: 10 + 45 * u, lShoulder: 10 + 45 * u }) },
  { id: 'standing_hip_flexion', start: 10, target: 90, yaw: -50, pitch: 10,
    pose: (u) => ({ rHip: 6 + 88 * u, rKnee: 6 + 86 * u, lShoulderAbd: 12, rShoulderAbd: 12 }) },
]
const REPS_PER_CLIP = 3
const REP_MS = 3000 // up 1.1 s, hold .4 s, down 1.1 s, rest .4 s
const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2)

// Progress 0..1 through one rep at time ms into it
function repProgress(ms) {
  const x = ms % REP_MS
  if (x < 1100) return ease(x / 1100)
  if (x < 1500) return 1
  if (x < 2600) return 1 - ease((x - 1500) / 1100)
  return 0
}

// What the pose model would report: MediaPipe world landmarks (y down) from the 3D figure
function landmarksOf(pose) {
  const sk = skeleton(pose)
  const world = []
  for (const [i, name] of Object.entries(LANDMARK_POINT)) {
    const [x, y, z] = sk[name]
    world[i] = { x: x / 100, y: -y / 100, z: -z / 100 }
  }
  return world
}

export default function PoseDemoReel() {
  const { t, lang } = useLang()
  const names = getStrings(lang).exercises
  const [playing, setPlaying] = useState(() => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  const [visible, setVisible] = useState(true)
  const [frame, setFrame] = useState({ clip: 0, u: 0.75, angle: null, reps: 0, yawWobble: 0 })
  const rootRef = useRef(null)
  const clockRef = useRef({ ms: 1100, clip: 0, counter: null })

  // Only animate while on screen
  useEffect(() => {
    const el = rootRef.current
    if (!el || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.15 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // A still frame (paused): the current clip at the target
  useEffect(() => {
    if (playing) return
    const c = CLIPS[clockRef.current.clip]
    const pose = { ...NEUTRAL, ...c.pose(1) }
    setFrame((f) => ({ ...f, clip: clockRef.current.clip, u: 1, angle: measureAngle(c.id, 'right', landmarksOf(pose)) }))
  }, [playing])

  useEffect(() => {
    if (!playing || !visible) return
    let raf
    let last = performance.now()
    const tick = (now) => {
      const clock = clockRef.current
      clock.ms += Math.min(64, now - last) // a hidden tab doesn't jump ahead
      last = now
      if (clock.ms >= REP_MS * REPS_PER_CLIP) { clock.ms = 0; clock.clip = (clock.clip + 1) % CLIPS.length; clock.counter = null }
      const c = CLIPS[clock.clip]
      clock.counter ??= makeRepCounter({ start: c.start, target: c.target })
      const u = repProgress(clock.ms)
      const angle = measureAngle(c.id, 'right', landmarksOf({ ...NEUTRAL, ...c.pose(u) }))
      const { reps } = clock.counter(angle)
      setFrame({ clip: clock.clip, u, angle, reps, yawWobble: Math.sin(now / 2600) * 9 })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, visible])

  const clip = CLIPS[frame.clip]
  const pose = useMemo(() => ({ ...NEUTRAL, ...clip.pose(frame.u) }), [clip, frame.u])
  const cam = useMemo(() => camera(clip.yaw + frame.yawWobble, clip.pitch), [clip, frame.yawWobble])
  const P = projectAll(cam, pose)
  const measured = new Set(EXERCISES[clip.id].landmarks.right.slice(0, 3))
  const lm = (i) => P[LANDMARK_POINT[i]]
  const angle = frame.angle == null ? null : Math.round(frame.angle)
  const progress = angle == null ? 0 : Math.max(0, Math.min(1, (angle - clip.start) / (clip.target - clip.start)))

  return (
    <figure ref={rootRef} className="relative overflow-hidden rounded-[2rem] bg-ink p-3 shadow-lift sm:p-4">
      <div className="relative overflow-hidden rounded-[1.5rem]">
        <svg viewBox="-210 -250 420 470" className="mannequin mannequin-3d block w-full" role="img" aria-label={t.reelLabel}>
          <Floor pose={pose} cam={cam} />
          <Body pose={pose} cam={cam} prefix="reel" />
          {/* the pose model's view: 33 points, here the ones the coach uses */}
          <g aria-hidden>
            {BONES.map(([a, b]) => (
              <line key={`${a}-${b}`} x1={lm(a).x} y1={lm(a).y} x2={lm(b).x} y2={lm(b).y}
                className={measured.has(a) && measured.has(b) ? 'reel-bone reel-bone-on' : 'reel-bone'} />
            ))}
            {Object.keys(LANDMARK_POINT).filter((i) => i !== '0').map((i) => (
              <circle key={i} cx={lm(i).x} cy={lm(i).y} r={measured.has(Number(i)) ? 6 : 4.2} className={measured.has(Number(i)) ? 'reel-dot reel-dot-on' : 'reel-dot'} />
            ))}
          </g>
        </svg>
        <span className="absolute start-3 top-3 inline-flex items-center gap-2 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-ink shadow-soft">
          <span aria-hidden className={`h-2 w-2 rounded-full bg-danger ${playing && visible ? 'animate-pulse' : ''}`} /> {t.reelLive}
        </span>
        <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={playing ? t.reelPause : t.reelPlay} title={playing ? t.reelPause : t.reelPlay}
          className="absolute end-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/90 text-ink shadow-soft transition hover:bg-white">
          {playing ? <Pause aria-hidden className="h-4 w-4" /> : <Play aria-hidden className="h-4 w-4 rtl:-scale-x-100" />}
        </button>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 text-white" aria-live="off">
        <p className="col-span-3 truncate text-sm font-semibold text-white/85">{names[clip.id] ?? clip.id}</p>
        <div className="rounded-2xl bg-white/10 px-3 py-2">
          <p className="text-[0.7rem] font-semibold uppercase tracking-wide text-white/60">{t.reelAngle}</p>
          <p className="text-2xl font-semibold tabular-nums">{angle ?? '–'}°</p>
        </div>
        <div className="rounded-2xl bg-white/10 px-3 py-2">
          <p className="text-[0.7rem] font-semibold uppercase tracking-wide text-white/60">{t.reelTarget}</p>
          <p className="text-2xl font-semibold tabular-nums">{clip.target}°</p>
        </div>
        <div className="rounded-2xl bg-white/10 px-3 py-2">
          <p className="text-[0.7rem] font-semibold uppercase tracking-wide text-white/60">{t.reelReps}</p>
          <p className="text-2xl font-semibold tabular-nums">{frame.reps}<span className="text-base text-white/50">/{REPS_PER_CLIP}</span></p>
        </div>
        <div className="col-span-3 h-2 overflow-hidden rounded-full bg-white/10" aria-hidden>
          <span className={`block h-full rounded-full transition-[width] duration-100 ${progress >= 0.8 ? 'bg-amber' : 'bg-accent'}`} style={{ width: `${progress * 100}%` }} />
        </div>
      </div>
      <figcaption className="mt-2 text-xs text-white/60">{t.reelCaption}</figcaption>
    </figure>
  )
}

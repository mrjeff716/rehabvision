// =============================================================================
// Body3D.jsx — draws the 3D body (pose/body3d.js) as plain SVG: limbs as
// shaded tubes, a trunk, head and eyes (so you can tell where it faces), all
// sorted far-to-near, plus a floor disc. Used by the body model physios pose
// (Mannequin.jsx) and the home page's demo reel. Right side teal, left amber.
// =============================================================================

import { project, projectAll, skeleton } from '../pose/body3d'

const LIMB_SEGS = (s) => [
  [`${s}Shoulder`, `${s}Elbow`, 15], [`${s}Elbow`, `${s}Wrist`, 13],
  [`${s}Hip`, `${s}Knee`, 18], [`${s}Knee`, `${s}Ankle`, 16], [`${s}Ankle`, `${s}Toe`, 10],
]
const pts = (list) => list.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')

// The body as depth-sorted SVG shapes (far first), for one pose and camera
export function Body({ pose, cam, prefix = 'b' }) {
  const P = projectAll(cam, pose)
  const zs = Object.values(P).map((p) => p.z)
  const zMin = Math.min(...zs), zMax = Math.max(...zs)
  const shade = (z) => 0.55 + 0.45 * ((z - zMin) / Math.max(1, zMax - zMin)) // nearer = stronger
  const items = []
  const seg = (a, b, w, cls, bias = 2) => {
    const z = (P[a].z + P[b].z) / 2 + bias
    const k = (P[a].k + P[b].k) / 2
    items.push({ z, el: (
      <g key={`${prefix}${a}-${b}`} className={cls} opacity={shade(z).toFixed(2)}>
        <line x1={P[a].x} y1={P[a].y} x2={P[b].x} y2={P[b].y} strokeWidth={w * k} className="mq3-seg" />
        <line x1={P[a].x} y1={P[a].y - w * k * 0.18} x2={P[b].x} y2={P[b].y - w * k * 0.18} strokeWidth={w * k * 0.32} className="mq3-shine" />
      </g>
    ) })
  }
  const ball = (a, r, cls, bias = 3) => items.push({ z: P[a].z + bias, el: <circle key={`${prefix}${a}`} cx={P[a].x} cy={P[a].y} r={r * P[a].k} className={cls} opacity={shade(P[a].z).toFixed(2)} /> })

  for (const s of ['r', 'l']) {
    for (const [a, b, w] of LIMB_SEGS(s)) seg(a, b, w, `mq3-${s}`)
    ball(`${s}Elbow`, 6.5, 'mq3-joint')
    ball(`${s}Knee`, 7.5, 'mq3-joint')
    ball(`${s}Wrist`, 8.5, `mq3-hand mq3-${s}-fill`)
  }
  // trunk: a rounded quad (shoulders, hips) and a thick spine so it has depth from the side
  const quad = ['rShoulder', 'lShoulder', 'lHip', 'rHip']
  const tz = quad.reduce((a, k) => a + P[k].z, 0) / 4
  items.push({ z: tz, el: <polygon key={`${prefix}trunk`} points={pts(quad.map((k) => P[k]))} className="mq3-trunk" strokeWidth={22 * P.chest.k} /> })
  items.push({ z: tz + 0.5, el: <line key={`${prefix}spine`} x1={P.pelvis.x} y1={P.pelvis.y} x2={P.chest.x} y2={P.chest.y} className="mq3-spine" strokeWidth={34 * P.chest.k} /> })
  items.push({ z: P.neck.z, el: <line key={`${prefix}neck`} x1={P.chest.x} y1={P.chest.y} x2={P.neck.x} y2={P.neck.y} className="mq3-spine" strokeWidth={13 * P.neck.k} /> })
  items.push({ z: P.head.z, el: <circle key={`${prefix}head`} cx={P.head.x} cy={P.head.y} r={21 * P.head.k} className="mq3-head" /> })
  for (const e of ['rEye', 'lEye']) if (P[e].z > P.head.z + 2) items.push({ z: P.head.z + 0.5, el: <circle key={`${prefix}${e}`} cx={P[e].x} cy={P[e].y} r={3.2 * P[e].k} className="mq3-eye" /> })

  items.sort((a, b) => a.z - b.z)
  return <g>{items.map((i) => i.el)}</g>
}

// Floor disc under the feet (in perspective) with a small mark where the person faces
export function Floor({ pose, cam }) {
  const sk = skeleton(pose)
  const cx = (sk.rAnkle[0] + sk.lAnkle[0]) / 2, cz = (sk.rAnkle[2] + sk.lAnkle[2]) / 2
  const ring = Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2
    return project(cam, [cx + Math.cos(a) * 125, 0, cz + Math.sin(a) * 125])
  })
  const front = [[-14, 112], [14, 112], [0, 134]].map(([x, z]) => project(cam, [cx + x, 0, cz + z]))
  const shadow = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2
    return project(cam, [cx + Math.cos(a) * 52, 0, cz + Math.sin(a) * 34])
  })
  return (
    <g aria-hidden>
      <polygon points={pts(ring)} className="mq3-floor" />
      <polygon points={pts(shadow)} className="mq3-shadow" />
      <polygon points={pts(front)} className="mq3-facing" />
    </g>
  )
}

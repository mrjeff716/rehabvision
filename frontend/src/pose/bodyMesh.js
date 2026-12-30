// =============================================================================
// bodyMesh.js — the person in the 3D view (three.js), in metres: skin, face, hair,
// T-shirt, shorts, socks and trainers.
// Two kinds of pieces:
//   loft  a rigid shape made of rounded cross-sections, with slightly bevelled ends
//         (head, trunk, palms, shoes); what repeats is one InstancedMesh
//   tube  a limb: one continuous surface along shoulder–elbow–wrist or hip–knee–ankle,
//         reshaped at every pose, so skin and cloth bend at the joints
// makeBody(materials) -> { group, update(skeleton), dispose }
// =============================================================================

import * as THREE from 'three'
import { SIZE } from './body3d.js'

const TILE = 0.1 // metres of surface one texture tile covers

// rings: [along, half width, half depth, { x, z: centre, n: 2 round … 4 boxy }]
// bevel: size of the rounded edge at both ends (metres)
export function loft(rings, { bevel = 0.006, around = 32, steps = 5 } = {}) {
  const full = rings.map(([y, rx, rz, o = {}]) => [y, rx, rz, o.x ?? 0, o.z ?? 0, o.n ?? 2])
  // smooth curve through the rings
  const curve = (i, t) => full[0].map((_, c) => {
    const [a, b, d, e] = [full[Math.max(0, i - 1)][c], full[i][c], full[i + 1][c], full[Math.min(full.length - 1, i + 2)][c]]
    return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t)
  })
  const rows = []
  for (let i = 0; i < full.length - 1; i++) for (let s = 0; s < steps; s++) rows.push(curve(i, s / steps))
  rows.push(full.at(-1))
  // bevelled ends: a quarter circle, then a flat cap
  const end = (row, way) => [0, 0.25, 0.5, 0.75, 1].map((q) => {
    const a = (q * Math.PI) / 2, cut = Math.min(bevel, row[1] * 0.9, row[2] * 0.9)
    return [row[0] + way * cut * Math.sin(a), row[1] - cut * (1 - Math.cos(a)), row[2] - cut * (1 - Math.cos(a)), ...row.slice(3)]
  }).slice(1)
  const head = end(rows[0], -1).reverse(), tail = end(rows.at(-1), 1)
  const flat = (row) => [row[0], 1e-5, 1e-5, ...row.slice(3)]
  const all = [flat(head[0]), head[0], ...head, ...rows, ...tail, tail.at(-1), flat(tail.at(-1))]
  // the doubled rows split the cap from the bevel, so the cap stays flat
  const cuts = new Set([1, all.length - 3])

  const pos = [], uv = [], index = []
  const girth = Math.max(...full.map((r) => r[1] + r[2])) * Math.PI
  const wraps = Math.max(1, Math.round(girth / TILE))
  for (const [y, rx, rz, cx, cz, n] of all) {
    for (let j = 0; j <= around; j++) {
      const a = (j / around) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a)
      pos.push(cx + rx * Math.sign(c) * Math.abs(c) ** (2 / n), y, cz + rz * Math.sign(s) * Math.abs(s) ** (2 / n))
      uv.push((j / around) * wraps, y / TILE)
    }
  }
  const w = around + 1
  for (let i = 0; i < all.length - 1; i++) {
    if (cuts.has(i)) continue
    for (let j = 0; j < around; j++) {
      const p = i * w + j
      index.push(p, p + w, p + 1, p + 1, p + w, p + w + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  // close the seam: first and last column are the same points
  const N = g.attributes.normal, A = new THREE.Vector3(), B = new THREE.Vector3()
  for (let i = 0; i < all.length; i++) {
    A.fromBufferAttribute(N, i * w).add(B.fromBufferAttribute(N, i * w + around)).normalize()
    N.setXYZ(i * w, A.x, A.y, A.z); N.setXYZ(i * w + around, A.x, A.y, A.z)
  }
  return g
}

const at = (x, y, z, s = 1, turn) => new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), turn ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)) : new THREE.Quaternion(),
  Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s))
const bump = (d, size) => Math.exp(-((d / size) ** 2))
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

// --- Head -------------------------------------------------------------------------
// Origin: the middle of the head; the face looks along +z
const SKULL = [
  [-0.1165, 0.008, 0.008, { z: 0.046 }], [-0.112, 0.026, 0.027, { z: 0.045 }], [-0.1, 0.042, 0.046, { z: 0.034 }], [-0.075, 0.056, 0.068, { z: 0.016 }], [-0.04, 0.066, 0.083, { z: 0.006 }],
  [0, 0.072, 0.092], [0.035, 0.0755, 0.096, { z: -0.004 }], [0.068, 0.071, 0.09, { z: -0.007 }], [0.094, 0.054, 0.069, { z: -0.009 }], [0.107, 0.031, 0.04, { z: -0.009 }], [0.1125, 0.008, 0.01, { z: -0.009 }],
]
const EYE = [0.0305, 0.004, 0.0712]
const skull = () => loft(SKULL, { bevel: 0.002, around: 96, steps: 14 })

function face() {
  const g = skull(), P = g.attributes.position, color = []
  const C = new THREE.Color(), LIPS = new THREE.Color(0.84, 0.6, 0.58), WARM = new THREE.Color(1.03, 0.9, 0.87)
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), side = Math.abs(x)
    C.setRGB(1, 1, 1)
    if (z > 0.02) {
      const f = ease(0.02, 0.05, z)
      const nose = bump(x, 0.0085 + 0.005 * ease(0, -0.036, y)) * ease(0.02, -0.036, y) * ease(-0.052, -0.038, y) * 0.0205
      const wings = bump(side - 0.0095, 0.006) * bump(y + 0.039, 0.007) * 0.006
      const socket = -bump(side - EYE[0], 0.017) * bump(y - EYE[1], 0.011) * 0.0085
      const brow = bump(side - 0.028, 0.026) * bump(y - 0.024, 0.009) * 0.0035
      const cheek = bump(side - 0.042, 0.016) * bump(y + 0.026, 0.018) * 0.004
      const lips = bump(x, 0.0165) * (bump(y + 0.0625, 0.0042) + bump(y + 0.0715, 0.005) * 1.15) * 0.005
      const chin = bump(x, 0.02) * bump(y + 0.097, 0.012) * 0.005
      P.setZ(i, z + f * (nose + wings + socket + brow + cheek + lips + chin))
      C.lerp(WARM, bump(side - 0.042, 0.02) * bump(y + 0.028, 0.02) * f)
      const tall = 0.0105 * Math.sqrt(Math.max(0, 1 - (side / 0.0235) ** 2)) // full in the middle, closing at the corners
      const mouth = ease(tall + 0.0012, tall - 0.0012, Math.abs(y + 0.067 - side * side * 6)) * ease(0.0235, 0.021, side)
      C.lerp(LIPS, mouth * f)
      C.multiplyScalar(1 - 0.35 * f * ease(0.027, 0.02, side) * bump(y + 0.067 - side * side * 6, 0.0016))
    }
    color.push(C.r, C.g, C.b)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  g.computeVertexNormals()
  return seam(g, 97)
}

// The same skull, raised where there is hair and hidden just under the skin elsewhere
function hair() {
  const g = skull(), P = g.attributes.position
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i)
    // hairline: high on the forehead, down in front of the ears, low at the neck
    const line = z > 0.02 ? 0.02 + 0.05 * ease(0.02, 0.062, z) - 0.008 * bump(Math.abs(x) - 0.045, 0.014) : 0.02 - 0.085 * ease(0.012, -0.045, z)
    const strands = 0.0012 * Math.sin(Math.atan2(x, z + 0.03) * 46 + 9 * y) * ease(0.1, 0.07, y)
    const under = 0.004 + 0.02 * ease(0.03, 0.06, z) * ease(0.06, 0.04, y) // below the eye sockets too
    const thick = -under + (under + 0.0095 + 0.006 * ease(0.03, 0.1, y) + strands) * ease(line - 0.003, line + 0.012, y)
    const n = new THREE.Vector3(x / 0.075, (y - 0.01) / 0.105, (z + 0.004) / 0.095).normalize().multiplyScalar(thick)
    P.setXYZ(i, x + n.x, y + n.y, z + n.z)
  }
  g.computeVertexNormals()
  return seam(g, 97)
}

function eyeball() { // looks along +z: white, iris, pupil
  const g = new THREE.SphereGeometry(0.0122, 32, 48).rotateX(Math.PI / 2), P = g.attributes.position, color = []
  for (let i = 0; i < P.count; i++) {
    const a = Math.acos(Math.min(1, P.getZ(i) / 0.0122))
    color.push(...(a < 0.24 ? [0.01, 0.01, 0.012] : a < 0.54 ? [0.16, 0.075, 0.035] : a < 0.6 ? [0.06, 0.03, 0.02] : [0.62, 0.59, 0.56]))
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  return g
}

// --- Limbs --------------------------------------------------------------------------
// profile: loft rings, their first number measured along the limb's middle line.
// path(points, front of each bone) at every pose; joints are rounded over `soft` metres.
const FOLD = [[0.003, -0.0015], [0.004, -0.005], [-0.012, -0.007]] // a hem: the cloth turns inwards
function tube(profile, { soft, around = 32, steps = 6, hem = false }) {
  const full = profile.map(([y, rx, rz, o = {}]) => [y, rx, rz, o.x ?? 0, o.z ?? 0])
  const rows = []
  for (let i = 0; i < full.length - 1; i++) for (let k = 0; k < steps; k++) {
    const t = k / steps
    rows.push(full[0].map((_, c) => {
      const [a, b, d, e] = [full[Math.max(0, i - 1)][c], full[i][c], full[i + 1][c], full[Math.min(full.length - 1, i + 2)][c]]
      return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t)
    }))
  }
  const last = full.at(-1)
  rows.push(last)
  if (hem) for (const [y, r] of FOLD) rows.push([last[0] + y, last[1] + r, last[2] + r, last[3], last[4]])
  const w = around + 1, index = [], uv = []
  const wraps = Math.max(1, Math.round((Math.max(...full.map((r) => r[1] + r[2])) * Math.PI) / TILE))
  rows.forEach((r, i) => { for (let j = 0; j < w; j++) {
    uv.push((j / around) * wraps, r[0] / TILE)
    if (i < rows.length - 1 && j < around) { const p = i * w + j; index.push(p, p + w, p + 1, p + 1, p + w, p + w + 1) }
  } })
  const g = new THREE.BufferGeometry()
  const pos = new THREE.BufferAttribute(new Float32Array(rows.length * w * 3), 3).setUsage(THREE.DynamicDrawUsage)
  g.setAttribute('position', pos)
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  const round = Array.from({ length: w }, (_, j) => [Math.cos((j / around) * Math.PI * 2), Math.sin((j / around) * Math.PI * 2)])
  const P = new THREE.Vector3(), T = new THREE.Vector3(), F = new THREE.Vector3(), X = new THREE.Vector3(), Q = new THREE.Vector3()

  const bend = ({ points, dirs, lengths, fronts }) => {
    rows.forEach(([s, rx, rz, cx, cz], i) => {
      let b = 0, start = 0
      while (b < lengths.length - 1 && s > start + lengths[b]) start += lengths[b++]
      const into = s - start, left = start + lengths[b] - s
      // which joint rounds this ring, if any: the one between bones j and j + 1
      const j = b < lengths.length - 1 && left < soft ? b : b > 0 && into < soft ? b - 1 : -1
      if (j < 0) { P.copy(points[b]).addScaledVector(dirs[b], into); T.copy(dirs[b]); F.copy(fronts[b]) } else {
        const u = (j === b ? soft - left : soft + into) / (2 * soft), joint = points[j + 1]
        P.copy(joint).addScaledVector(dirs[j], -soft * (1 - u) ** 2).addScaledVector(dirs[j + 1], soft * u * u)
        Q.copy(joint).sub(P) // knees and elbows keep their point
        P.addScaledVector(Q, (j ? 0.45 : 0.05) * bump(u - 0.5, 0.3))
        T.copy(dirs[j]).multiplyScalar(1 - u).addScaledVector(dirs[j + 1], u).normalize()
        F.copy(fronts[j]).multiplyScalar(1 - u).addScaledVector(fronts[j + 1], u)
      }
      F.addScaledVector(T, -F.dot(T)).normalize()
      X.crossVectors(T, F)
      round.forEach(([c, d], k) => {
        const x = cx + rx * c, z = cz + rz * d
        pos.setXYZ(i * w + k, P.x + X.x * x + F.x * z, P.y + X.y * x + F.y * z, P.z + X.z * x + F.z * z)
      })
    })
    pos.needsUpdate = true
    g.computeVertexNormals()
    seam(g, w)
  }
  return { geometry: g, bend }
}

// First and last column of a closed shape are the same points: give them the same normal
function seam(g, w) {
  const N = g.attributes.normal
  for (let i = 0; i < N.count; i += w) {
    const e = i + w - 1, x = N.getX(i) + N.getX(e), y = N.getY(i) + N.getY(e), z = N.getZ(i) + N.getZ(e), l = Math.hypot(x, y, z) || 1
    N.setXYZ(i, x / l, y / l, z / l); N.setXYZ(e, x / l, y / l, z / l)
  }
  N.needsUpdate = true
  return g
}

const COLLAR = 0.1, PELVIS = 0.075 // the limb starts inside the trunk: how far before the shoulder and the hip
function limbs() {
  const { upperArm: UA, forearm: FA, thigh: TH, shin: SN } = SIZE
  const e = COLLAR + UA, k = PELVIS + TH, foot = k + SN
  return {
    arm: [
      ['skin', tube([[COLLAR + 0.08, 0.045, 0.049], [COLLAR + 0.17, 0.0425, 0.047, { z: 0.003 }], [e - 0.06, 0.036, 0.038], [e, 0.0365, 0.036], [e + 0.055, 0.041, 0.038], [e + 0.14, 0.034, 0.031], [e + FA - 0.035, 0.0265, 0.021], [e + FA + 0.012, 0.0265, 0.0185]], { soft: 0.05 })],
      ['shirt', tube([[0, 0.03, 0.036], [0.05, 0.039, 0.05], [COLLAR, 0.047, 0.059], [COLLAR + 0.07, 0.05, 0.058], [COLLAR + 0.13, 0.052, 0.057], [COLLAR + 0.168, 0.0535, 0.058]], { soft: 0.062, around: 40 })],
      ['side', tube([[COLLAR + 0.166, 0.0539, 0.0584], [COLLAR + 0.173, 0.0543, 0.0588], [COLLAR + 0.18, 0.0543, 0.0588]], { soft: 0.062, around: 40, steps: 2, hem: true })],
    ],
    leg: [
      ['skin', tube([[PELVIS + 0.17, 0.071, 0.077, { z: 0.003 }], [k - 0.1, 0.057, 0.061, { z: 0.003 }], [k - 0.035, 0.051, 0.055, { z: 0.004 }], [k + 0.005, 0.05, 0.053, { z: 0.005 }], [k + 0.05, 0.047, 0.049, { z: 0 }], [k + 0.13, 0.053, 0.057, { z: -0.012 }], [k + 0.23, 0.044, 0.047, { z: -0.009 }], [foot - 0.07, 0.034, 0.037, { z: -0.003 }], [foot, 0.034, 0.037]], { soft: 0.062, around: 36 })],
      ['shorts', tube([[0, 0.078, 0.088, { z: -0.01 }], [PELVIS, 0.087, 0.1, { z: -0.008 }], [PELVIS + 0.08, 0.089, 0.098, { z: -0.002 }], [PELVIS + 0.17, 0.087, 0.093], [PELVIS + 0.265, 0.086, 0.09]], { soft: 0.07, around: 44, hem: true })],
      ['side', tube([[foot - 0.1, 0.0385, 0.0415, { z: -0.004 }], [foot - 0.093, 0.0395, 0.0425, { z: -0.004 }], [foot - 0.05, 0.037, 0.04, { z: -0.002 }], [foot + 0.01, 0.037, 0.04]], { soft: 0.062, around: 28 })],
    ],
  }
}

// --- Rigid pieces: material, geometry, and the places it sits: [bone, matrix] ---------
function pieces() {
  const { palm: PA, heel: HE, foot: FO, sole: SO, trunk: TR } = SIZE
  const H = SIZE.head - SIZE.neck // the head bone starts at the top of the neck and ends in the middle of the head
  const list = []
  const add = (material, geometry, on, places = [at(0, 0, 0)]) => list.push({ material, geometry, places: places.map((m) => ({ on, m })) })

  // Trunk
  add('shorts', loft([[-0.075, 0.09, 0.085, { z: -0.012, n: 2.3 }], [-0.03, 0.15, 0.112, { z: -0.013, n: 2.5 }], [0.03, 0.158, 0.113, { z: -0.01, n: 2.5 }], [0.09, 0.143, 0.1, { z: -0.004, n: 2.4 }]], { bevel: 0.012, around: 56 }), 'torso')
  add('shirt', loft([[0.052, 0.156, 0.112, { z: -0.005, n: 2.5 }], [0.1, 0.147, 0.104, { z: -0.002, n: 2.4 }], [0.18, 0.138, 0.1, { z: 0.001, n: 2.4 }], [0.28, 0.152, 0.11, { z: 0.004, n: 2.5 }], [0.37, 0.167, 0.117, { z: 0.005, n: 2.5 }], [0.44, 0.164, 0.106, { n: 2.5 }], [0.495, 0.14, 0.085, { z: -0.004, n: 2.3 }], [0.532, 0.113, 0.071, { z: -0.007 }], [TR + 0.05, 0.073, 0.063, { z: -0.007 }]], { bevel: 0.008, around: 64 }), 'torso')
  add('trim', loft([[-0.004, 0.071, 0.0625], [0.004, 0.0695, 0.061]], { bevel: 0.004, around: 48, steps: 2 }), 'torso', [at(0, TR + 0.0525, -0.007, 1, [0.14, 0, 0])])
  add('skin', loft([[TR + 0.02, 0.068, 0.06, { z: -0.008 }], [TR + 0.06, 0.056, 0.053, { z: -0.007 }], [TR + 0.1, 0.05, 0.053, { z: -0.004 }], [TR + 0.16, 0.05, 0.056]], { around: 40 }), 'torso')
  // Head
  add('face', face(), 'head', [at(0, H, 0)])
  add('hair', hair(), 'head', [at(0, H, 0)])
  add('eye', eyeball(), 'head', [-1, 1].map((s) => at(s * EYE[0], H + EYE[1], EYE[2])))
  const lid = new THREE.SphereGeometry(0.0132, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.43)
  add('skin', lid, 'head', [-1, 1].map((s) => at(s * EYE[0], H + EYE[1], EYE[2], 1, [0.12, 0, -s * 0.08])))
  add('skin', lid.clone(), 'head', [-1, 1].map((s) => at(s * EYE[0], H + EYE[1], EYE[2], 1, [Math.PI + 0.12, 0, 0]))) // lower lid
  for (const e of [-1, 1]) { // eyebrows
    const arch = (x) => ({ x: -e * x })
    add('hair', loft([[-0.014, 0.0022, 0.0016], [-0.004, 0.0034, 0.0022, arch(0.0022)], [0.008, 0.0028, 0.002, arch(0.002)], [0.016, 0.0014, 0.0012, arch(-0.001)]], { bevel: 0.0012, around: 12, steps: 3 }), 'head',
      [at(e * (EYE[0] + 0.001), H + 0.0235, 0.0885, 1, [0, e * 0.33, -e * Math.PI / 2])])
  }
  // ears: a rim around a shallow bowl
  const ear = [-1, 1].map((s) => at(s * 0.0745, H - 0.004, -0.008, 0.92, [0.12, s < 0 ? Math.PI + 0.28 : -0.28, s * -0.06]))
  add('skin', new THREE.SphereGeometry(1, 24, 16).scale(0.0065, 0.027, 0.0155), 'head', ear)
  add('skin', new THREE.TorusGeometry(1, 0.2, 10, 28).rotateY(Math.PI / 2).scale(0.016, 0.0262, 0.0155).translate(0.004, 0.002, -0.001), 'head', ear.map((m) => m.clone()))

  // Hands
  add('skin', loft([[-0.004, 0.0265, 0.0185], [0.022, 0.03, 0.0175, { n: 2.3 }], [0.055, 0.039, 0.016, { n: 2.6 }], [PA - 0.004, 0.0395, 0.012, { n: 2.8 }]], { bevel: 0.007, around: 36 }), 'palm')
  list.push({ material: 'skin', finger: 0.03, geometry: loft([[0, 0.0086, 0.0084], [0.012, 0.0081, 0.0079], [0.024, 0.0079, 0.0076]], { bevel: 0.0074, around: 18, steps: 3 }), places: [] })
  list.push({ material: 'nail', tip: true, geometry: new THREE.SphereGeometry(1, 14, 10).scale(0.0056, 0.0072, 0.0018), places: [] })

  // Trainers: upper, sole, tongue and laces
  add('shoe', loft([[0.006, 0.031, 0.03, { z: -0.032, n: 2.3 }], [0.045, 0.036, 0.041, { z: -0.02, n: 2.3 }], [0.085, 0.039, 0.038, { z: -0.024, n: 2.4 }], [0.13, 0.044, 0.028, { z: -0.035, n: 2.5 }], [0.18, 0.047, 0.021, { z: -0.042, n: 2.5 }], [HE + FO - 0.016, 0.037, 0.015, { z: -0.047, n: 2.4 }]], { bevel: 0.013, around: 40 }), 'foot')
  add('sole', loft([[-0.004, 0.034, 0.008, { z: 0.008 - SO, n: 3 }], [0.05, 0.04, 0.0085, { z: 0.0085 - SO, n: 3 }], [0.1, 0.041, 0.0075, { z: 0.0075 - SO, n: 3 }], [0.175, 0.051, 0.0075, { z: 0.0075 - SO, n: 3 }], [HE + FO - 0.008, 0.041, 0.0085, { z: 0.0095 - SO, n: 2.6 }]], { bevel: 0.007, around: 40 }), 'foot')
  add('lace', loft([[-0.02, 0.0026, 0.0018], [0.02, 0.0026, 0.0018]], { bevel: 0.0016, around: 10, steps: 1 }), 'foot',
    [[0.098, 0.0125], [0.113, 0.0068], [0.128, 0.0012], [0.143, -0.0045]].map(([y, z]) => at(0, y, z - 0.0075, 1, [0, 0, Math.PI / 2])))
  return list
}

export function makeBody(materials) {
  const group = new THREE.Group(), list = pieces()
  const skins = ['r', 'l'].map((s) => {
    const set = limbs()
    for (const parts of Object.values(set)) for (const [material, { geometry }] of parts) {
      const mesh = new THREE.Mesh(geometry, materials[material === 'side' ? `side_${s}` : material])
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false // reshaped without updating the bounds
      group.add(mesh)
    }
    return { s, ...set }
  })
  const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), Q = new THREE.Quaternion()
  const vec = (p) => new THREE.Vector3(p.x, p.y, p.z)
  let sets = null

  // Which bones each copy rides on is worked out once: the skeleton always has the same parts
  const wire = (parts) => list.map((piece) => {
    const spots = []
    parts.forEach((p, i) => {
      const finger = p.name === 'phalanx' || p.name === 'thumb'
      if (piece.finger) { if (finger) spots.push({ i, thick: p.name === 'thumb' ? 1.22 : 1 }) } else if (piece.tip) {
        if (finger && p.bone === (p.name === 'thumb' ? 1 : 2)) spots.push({ i, nail: p.name === 'thumb' ? 1.22 : 1 })
      } else for (const { on, m } of piece.places) if (on === p.name) spots.push({ i, m })
    })
    const mesh = new THREE.InstancedMesh(piece.geometry, materials[piece.material], spots.length)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false // copies are moved without updating the bounds
    group.add(mesh)
    return { mesh, spots, ref: piece.finger }
  })

  // The middle line of a limb: it starts inside the trunk, `before` the first joint
  const line = (inside, bones) => {
    const points = [inside, ...bones.map((b) => vec(b.at)), vec(bones.at(-1).to)]
    const dirs = points.slice(1).map((p, i) => p.clone().sub(points[i]))
    const lengths = dirs.map((d) => d.length())
    dirs.forEach((d) => d.normalize())
    const fronts = bones.map((b) => vec(b.front))
    fronts.unshift(fronts[0].clone().applyQuaternion(Q.setFromUnitVectors(dirs[1], dirs[0]))) // no twist in the shoulder or hip
    return { points, dirs, lengths, fronts }
  }

  return {
    group,
    update({ parts }) {
      sets ??= wire(parts)
      const frames = parts.map((p) => {
        Y.set(p.to.x - p.at.x, p.to.y - p.at.y, p.to.z - p.at.z)
        const length = Y.length()
        Y.divideScalar(length)
        Z.set(p.front.x, p.front.y, p.front.z)
        X.crossVectors(Y, Z)
        return { length, m: new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(p.at.x, p.at.y, p.at.z) }
      })
      for (const { mesh, spots, ref } of sets) {
        spots.forEach(({ i, m, thick, nail }, n) => {
          const f = frames[i]
          if (ref) M.copy(f.m).multiply(at(0, 0, 0, [thick, f.length / ref + 0.12, thick]))
          else if (nail) M.copy(f.m).multiply(at(0, f.length - 0.003, -0.0068 * nail, nail))
          else M.multiplyMatrices(f.m, m)
          mesh.setMatrixAt(n, M)
        })
        mesh.instanceMatrix.needsUpdate = true
      }
      const trunk = frames[parts.findIndex((p) => p.name === 'torso')].m
      for (const { s, arm, leg } of skins) {
        const bone = (name) => parts.find((p) => p.name === name && p.s === s), out = s === 'r' ? -1 : 1
        const inTrunk = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(trunk)
        // the trunk's own x axis points to the person's left, like the world's
        const a = line(inTrunk(out * (SIZE.shoulders - Math.sqrt(COLLAR ** 2 - 0.032 ** 2)), SIZE.trunk + 0.032, -0.004), [bone('upperArm'), bone('forearm')])
        const h = Math.sqrt(PELVIS ** 2 - 0.02 ** 2)
        const l = line(inTrunk(out * (SIZE.hips - 0.02), h, 0), [bone('thigh'), bone('shin')])
        arm.forEach(([, t]) => t.bend(a))
        leg.forEach(([, t]) => t.bend(l))
      }
    },
    dispose() {
      list.forEach((p) => p.geometry.dispose())
      skins.forEach(({ arm, leg }) => [...arm, ...leg].forEach(([, t]) => t.geometry.dispose()))
      sets?.forEach(({ mesh }) => mesh.dispose())
    },
  }
}

// The stand: a round bevelled base with a metal rim and a mark every 15°
export function makeStand(materials) {
  const group = new THREE.Group()
  const base = new THREE.Mesh(loft([[-0.03, 0.6, 0.6], [-0.008, 0.6, 0.6]], { bevel: 0.008, around: 96, steps: 1 }), materials.base)
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.603, 0.006, 12, 96).rotateX(Math.PI / 2).translate(0, -0.016, 0), materials.metal)
  const marks = new THREE.InstancedMesh(loft([[-0.0008, 0.0025, 0.012, { n: 4 }], [0.0008, 0.0025, 0.012, { n: 4 }]], { bevel: 0.0006, around: 12, steps: 1 }), materials.metal, 24)
  const M = new THREE.Matrix4()
  for (let i = 0; i < 24; i++) marks.setMatrixAt(i, M.makeRotationY((i / 24) * Math.PI * 2).multiply(at(0, 0.0004, 0.555, [1, 1, i % 6 ? 1 : 2.2])))
  base.receiveShadow = true
  group.add(base, rim, marks)
  return { group, dispose() { for (const m of [base, rim, marks]) m.geometry.dispose(); marks.dispose() } }
}

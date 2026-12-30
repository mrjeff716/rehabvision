// =============================================================================
// Body3D.jsx — the body model in 3D (three.js), posed by the same joint angles as
// the flat figure. pose/body3d.js does the maths (metres), pose/bodyMesh.js the
// shapes, pose/bodyLook.js the materials and light. Loaded lazily by Mannequin.jsx,
// so three.js only downloads on the exercise editor.
//   pose     -> joint angles (mannequin.js POSE_KEYS)
//   active   -> the selected joint key (glows)
//   onPick   -> called with a joint key when a dot is tapped
//   onGrab   -> called when a limb starts to be pulled (for undo)
//   onPose   -> called with the new pose while a limb is pulled
//   onFail   -> called when this device can't draw 3D
//   cam      -> "front" | "side" | "top" | "hand" | "foot" (side: which hand/foot)
//   free     -> false: the camera is locked, so the outline stays easy to read;
//               true: drag beside the body to turn it, two fingers or the wheel zoom
// Pulling a dot or a limb poses it, with the camera locked or free.
// It only draws when something changes, to save battery.
// =============================================================================

import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GRABBABLE, KEY_OF, drag, grab, skeleton3d } from '../pose/body3d'
import { makeBody, makeStand } from '../pose/bodyMesh'
import { makeMaterials, makeStudio } from '../pose/bodyLook'

const DOT = { r: 0x2fd3bb, l: 0xf2b33d, t: 0xdce5ed }
const REACH = 26 // how close to a dot or limb a finger must land, in pixels
// The limb drawn between two joints: pulling anywhere on it pulls its far end
const LIMBS = [['Shoulder', 'Elbow'], ['Elbow', 'Wrist'], ['Wrist', 'Fingers'], ['Fingers', 'Tips'], ['Hip', 'Knee'], ['Knee', 'Ankle'], ['Ankle', 'Toes']]
const SEGMENTS = [['trunk', 'head'], ...['r', 'l'].flatMap((s) => LIMBS.map(([a, b]) => [s + a, s + b]))]
const HIDDEN = /(^trunk|Heel|SoleToes)$/
// Development only: #flat shows plain colours, to judge the shapes on their own
const FLAT = import.meta.env.DEV && window.location.hash === '#flat'

// Where each dot sits: the toe dots on the foot, the head dot on the crown, off the face
function spotsOf(joints) {
  const mix = (...parts) => Object.fromEntries(['x', 'y', 'z'].map((c) => [c, parts.reduce((m, [n, k]) => m + joints[n][c] * k, 0)]))
  const spots = { ...joints, head: mix(['head', 1.22], ['trunk', -0.22]) }
  for (const s of ['r', 'l']) spots[`${s}Toes`] = mix([`${s}SoleToes`, 0.65], [`${s}Ankle`, 0.2], [`${s}Toes`, 0.15])
  return spots
}

// Where the camera goes for each view: [position offset from target, target], in metres
function aim(cam, side, joints) {
  const s = side === 'l' ? 'l' : 'r', out = s === 'r' ? -1 : 1
  if (cam === 'hand') return [new THREE.Vector3(out * 0.74, 0.2, 0.38), joints[`${s}Fingers`]]
  if (cam === 'foot') return [new THREE.Vector3(out * 0.95, 0.26, 0.45), joints[`${s}Ankle`]]
  const mid = { x: 0, y: 1.05, z: 0 } // leaves room for raised arms
  if (cam === 'side') return [new THREE.Vector3(-5.85, 0.25, 0), mid]
  if (cam === 'top') return [new THREE.Vector3(0, 6, 0.006), mid]
  return [new THREE.Vector3(0, 0.25, 5.85), mid]
}

export default function Body3D({ pose, active, onPick, onGrab, onPose, onFail, cam = 'front', side = 'r', free = false, label }) {
  const wrap = useRef(null)
  const world = useRef(null) // three.js objects that live as long as the component
  const now = useRef(null) // the latest props, for the pointer handlers
  now.current = { pose, onPick, onGrab, onPose, onFail, free }

  // Build the scene once
  useEffect(() => {
    const el = wrap.current
    let renderer
    try { renderer = new THREE.WebGLRenderer({ antialias: FLAT }) } catch { now.current.onFail?.(); return }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    const canvas = renderer.domElement
    el.appendChild(canvas)
    canvas.style.position = 'absolute' // its fixed pixel size must not stop the page from getting narrower
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(24, 1, 0.05, 20)
    const controls = new OrbitControls(camera, canvas)
    controls.enablePan = false
    controls.minDistance = 0.35
    controls.maxDistance = 9
    controls.maxPolarAngle = Math.PI * 0.56 // not from under the floor

    const materials = makeMaterials({ flat: FLAT })
    const studio = makeStudio(renderer, scene, camera, { flat: FLAT })
    const body = makeBody(materials), stand = makeStand(materials)
    scene.add(body.group, stand.group)

    // Handles: one dot per joint, drawn over the body
    const names = Object.keys(skeleton3d(now.current.pose).joints).filter((n) => !HIDDEN.test(n) && !n.includes('Sole'))
    const dotShape = new THREE.SphereGeometry(1, 16, 12)
    const dotPaint = new THREE.MeshBasicMaterial({ depthTest: false, transparent: true, opacity: 0.95 })
    const dots = new THREE.InstancedMesh(dotShape, dotPaint, names.length)
    const halo = new THREE.InstancedMesh(dotShape, new THREE.MeshBasicMaterial({ color: 0x0b2239, depthTest: false, transparent: true, opacity: 0.75 }), names.length)
    halo.renderOrder = 2; dots.renderOrder = 3
    halo.frustumCulled = dots.frustumCulled = false
    // A ring that glows around the selected joint, always facing the camera
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.075, 12, 48), new THREE.MeshBasicMaterial({ depthTest: false, transparent: true }))
    ring.renderOrder = 4
    ring.visible = false
    scene.add(halo, dots, ring)

    const w = { camera, controls, names, body, joints: null, active: null, hover: null, near: 1, aimed: null, held: null }
    const M = new THREE.Matrix4(), C = new THREE.Color()
    const depth = (p) => Math.hypot(p.x - camera.position.x, p.y - camera.position.y, p.z - camera.position.z)
    w.paint = () => {
      const { joints } = w
      if (!joints) return
      // Farther dots first: seen from the side, the near arm's dots cover the far arm's
      const order = names.map((n) => [depth(joints[n]), n]).sort((a, b) => b[0] - a[0])
      order.forEach(([, n], i) => {
        const p = joints[n], key = KEY_OF(n)
        const small = /(Fingers|Tips|Toes)$/.test(n)
        const r = w.near * (small ? 0.011 : 0.016) * (w.hover === n || w.held?.name === n ? 1.5 : 1)
        dots.setMatrixAt(i, M.makeScale(r, r, r).setPosition(p.x, p.y, p.z))
        halo.setMatrixAt(i, M.makeScale(r * 1.35, r * 1.35, r * 1.35).setPosition(p.x, p.y, p.z))
        dots.setColorAt(i, C.set(DOT[n === 'head' ? 't' : key[0]]))
      })
      dots.instanceMatrix.needsUpdate = halo.instanceMatrix.needsUpdate = dots.instanceColor.needsUpdate = true
      const at = w.active && joints[w.active === 'trunk' ? 'trunk' : w.active.replace('Abd', '')]
      ring.visible = !!at
      if (at) {
        ring.position.set(at.x, at.y, at.z)
        ring.scale.setScalar(w.near * (/(Hip|trunk|Shoulder|Knee)$/.test(w.active.replace('Abd', '')) ? 0.085 : 0.055))
        ring.quaternion.copy(camera.quaternion)
        ring.material.color.set(DOT[w.active === 'trunk' ? 't' : w.active[0]]).multiplyScalar(FLAT ? 1 : w.active === 'trunk' ? 1.5 : 2.6) // brighter than white: blooms
      }
      studio.render()
    }

    const resize = () => {
      const { clientWidth: width, clientHeight: height } = el
      if (!width || !height) return
      studio.setSize(width, height)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      w.paint()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    controls.addEventListener('change', w.paint)

    // --- Pulling limbs ---------------------------------------------------------------
    const V = new THREE.Vector3()
    const project = (p) => {
      V.set(p.x, p.y, p.z).project(camera)
      return { x: ((V.x + 1) / 2) * canvas.clientWidth, y: ((1 - V.y) / 2) * canvas.clientHeight }
    }
    const spot = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
    // What is under the finger: { name } = what a pull moves (null: nothing to pull), { dot } = the dot to pick
    const under = (q) => {
      const near = names.map((n) => { const p = project(w.joints[n]); return { n, d: Math.hypot(p.x - q.x, p.y - q.y), z: depth(w.joints[n]) } })
        .filter((o) => o.d < REACH).sort((a, b) => a.d - b.d)
      // of dots on top of each other, the one closest to the camera
      const dot = near.filter((o) => o.d < near[0].d + 9 && Math.abs(o.z - near[0].z) > 0.12).concat(near.slice(0, 1)).sort((a, b) => a.z - b.z)[0]?.n
      if (dot) return { dot, name: GRABBABLE.includes(dot) ? dot : null }
      let name = null, best = REACH * 0.7, front = Infinity
      for (const [a, b] of SEGMENTS) {
        const p = project(w.joints[a]), r = project(w.joints[b]), dx = r.x - p.x, dy = r.y - p.y
        const t = Math.max(0, Math.min(1, ((q.x - p.x) * dx + (q.y - p.y) * dy) / (dx * dx + dy * dy || 1)))
        const d = Math.hypot(q.x - p.x - t * dx, q.y - p.y - t * dy)
        const z = depth(w.joints[a])
        if (d < best - 6 || (d < best + 6 && d < REACH * 0.7 && z < front - 0.05)) { best = d; name = b; front = z }
      }
      return name && { dot: null, name }
    }
    let down = null
    const onDown = (e) => {
      if (!w.joints || down || (e.pointerType === 'mouse' && e.button !== 0)) return
      const q = spot(e), hit = under(q)
      if (!hit) return
      e.stopImmediatePropagation() // the body, not the camera
      canvas.setPointerCapture(e.pointerId)
      const tip = hit.name && project(w.real[hit.name])
      down = { id: e.pointerId, q, ...hit, off: tip && { x: tip.x - q.x, y: tip.y - q.y } }
    }
    const onMove = (e) => {
      const q = spot(e)
      if (!down) {
        const hit = e.pointerType === 'mouse' && w.joints && !e.buttons ? under(q) : null
        const hover = hit?.dot ?? hit?.name ?? null
        canvas.style.cursor = hit?.name ? 'grab' : hit ? 'pointer' : now.current.free ? 'move' : 'default'
        if (hover !== w.hover) { w.hover = hover; w.paint() }
        return
      }
      if (e.pointerId !== down.id || !down.name) return
      if (!w.held) {
        if (Math.hypot(q.x - down.q.x, q.y - down.q.y) < 5) return
        w.held = grab(now.current.pose, down.name, project, w.close)
        now.current.onGrab?.()
        now.current.onPick?.(w.held.active)
        canvas.style.cursor = 'grabbing'
      }
      const next = drag(now.current.pose, w.held, { x: q.x + down.off.x, y: q.y + down.off.y }, project)
      now.current = { ...now.current, pose: next } // the next move may come before React draws
      now.current.onPose?.(next)
    }
    const onUp = (e) => {
      if (!down || e.pointerId !== down.id) return
      const { dot, name } = down, pulled = w.held
      down = null
      w.held = null
      canvas.style.cursor = ''
      if (!pulled && e.type === 'pointerup') now.current.onPick?.(KEY_OF(dot ?? name))
      w.paint()
    }
    // With the camera locked, a swipe beside the body scrolls the page as usual
    const onTouch = (e) => { if (w.joints && (now.current.free || under(spot(e.touches[0])))) e.preventDefault() }
    canvas.addEventListener('touchstart', onTouch, { passive: false })
    const onLeave = () => { if (w.hover) { w.hover = null; w.paint() } }
    // before OrbitControls' own listener on the same canvas
    canvas.addEventListener('pointerdown', onDown, { capture: true })
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onUp)
    canvas.addEventListener('pointerleave', onLeave)

    world.current = w
    resize()
    return () => {
      ro.disconnect()
      controls.dispose()
      canvas.removeEventListener('pointerdown', onDown, { capture: true })
      canvas.removeEventListener('touchstart', onTouch)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      canvas.removeEventListener('pointerleave', onLeave)
      body.dispose(); stand.dispose(); materials.dispose(); studio.dispose()
      dots.dispose(); halo.dispose(); dotShape.dispose(); dotPaint.dispose(); halo.material.dispose()
      ring.geometry.dispose(); ring.material.dispose()
      renderer.dispose()
      el.removeChild(canvas)
      world.current = null
    }
  }, [])

  // Pose the body (same meshes every time, only moved) and aim the camera
  useEffect(() => {
    const w = world.current
    if (!w) return
    const skeleton = skeleton3d(pose), { joints } = skeleton
    w.body.update(skeleton)
    const close = cam === 'hand' || cam === 'foot'
    Object.assign(w, { real: joints, joints: spotsOf(joints), active, close, near: close ? 0.32 : 1 }) // close-ups: small dots, so they don't hide the fingers
    w.controls.enabled = free
    w.controls.domElement.style.touchAction = free ? 'none' : 'pan-y'
    // move the camera when the view changes or it is locked again
    const want = `${cam}:${side}:${free}`
    const [offset, target] = aim(cam, side, joints)
    if (w.aimed !== want) {
      if (!free || w.aimed?.replace(/:[^:]*$/, '') !== `${cam}:${side}`) {
        w.controls.target.set(target.x, target.y, target.z)
        w.camera.position.copy(w.controls.target).add(offset)
      }
      w.aimed = want
    } else if (close && !w.held) {
      // follow the hand or foot as it moves, keeping the angle the physio turned to
      const d = new THREE.Vector3(target.x, target.y, target.z).sub(w.controls.target)
      w.controls.target.add(d)
      w.camera.position.add(d)
    }
    w.controls.update()
    w.camera.updateMatrixWorld()
    w.paint()
  }, [pose, active, cam, side, free])

  return <div ref={wrap} className="relative mx-auto aspect-[4/5] w-full max-w-[26rem] overflow-hidden rounded-3xl bg-ink" role="img" aria-label={label} data-tour="mq-figure" />
}

// =============================================================================
// Body3D.jsx — the body model in 3D (three.js), drawn from the same joint
// angles as the flat figure (pose/body3d.js does the maths). Loaded lazily by
// Mannequin.jsx, so three.js only downloads on the exercise editor.
//   pose     -> joint angles (mannequin.js POSE_KEYS)
//   active   -> the selected joint key (highlighted)
//   onPick   -> called with a joint key when a dot is tapped
//   cam      -> "front" | "side" | "top" | "hand" | "foot" (side: which hand/foot)
// One finger (or the mouse) turns the body, two fingers or the wheel zoom.
// It only draws when something changes, to save battery.
// =============================================================================

import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { KEY_OF, skeleton3d } from '../pose/body3d'

const SKIN = 0xd8c2ae, RIGHT = 0x0f7b6c, LEFT = 0xf2b33d
const UP = new THREE.Vector3(0, 1, 0)

// Where the camera goes for each view: [position offset from target, target]
function aim(cam, side, joints) {
  const s = side === 'l' ? 'l' : 'r'
  if (cam === 'hand') { const p = joints[`${s}Fingers`]; return [new THREE.Vector3(s === 'r' ? -45 : 45, 25, 80), p] }
  if (cam === 'foot') { const p = joints[`${s}Ankle`]; return [new THREE.Vector3(s === 'r' ? -110 : 110, 30, 50), p] }
  const mid = { x: 0, y: 175, z: 0 } // the body is about 360 tall
  if (cam === 'side') return [new THREE.Vector3(-760, 0, 0), mid]
  if (cam === 'top') return [new THREE.Vector3(0, 780, 1), mid]
  return [new THREE.Vector3(0, 0, 760), mid]
}

export default function Body3D({ pose, active, onPick, cam = 'front', side = 'r', label }) {
  const wrap = useRef(null)
  const world = useRef(null) // three.js objects that live as long as the component
  const pickRef = useRef(onPick)
  pickRef.current = onPick

  // Build the scene once
  useEffect(() => {
    const el = wrap.current
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    el.appendChild(renderer.domElement)
    renderer.domElement.style.touchAction = 'none'
    const scene = new THREE.Scene()
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a9a98, 2.2))
    const sun = new THREE.DirectionalLight(0xffffff, 1.6)
    sun.position.set(-200, 400, 300)
    scene.add(sun)
    const floor = new THREE.Mesh(new THREE.CircleGeometry(120, 48), new THREE.MeshBasicMaterial({ color: 0x14323a, transparent: true, opacity: 0.08 }))
    floor.rotation.x = -Math.PI / 2
    scene.add(floor)
    const camera = new THREE.PerspectiveCamera(32, 1, 1, 3000)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enablePan = false
    controls.minDistance = 40
    controls.maxDistance = 1400

    const skin = new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.75 })
    const tube = new THREE.CylinderGeometry(1, 1, 1, 18)
    const ball = new THREE.SphereGeometry(1, 20, 14)
    const body = new THREE.Group()
    scene.add(body)
    const head = new THREE.Mesh(ball, skin)
    head.scale.setScalar(21)
    body.add(head)
    const dots = new THREE.Group() // tappable joints
    scene.add(dots)

    const render = () => renderer.render(scene, camera)
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight
      renderer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      render()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    controls.addEventListener('change', render)

    // a tap (not a drag) on a dot picks that joint
    const ray = new THREE.Raycaster()
    let down = null
    const onDown = (e) => { down = [e.clientX, e.clientY] }
    const onUp = (e) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return
      const r = renderer.domElement.getBoundingClientRect()
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera)
      const hit = ray.intersectObjects(dots.children)[0]
      if (hit) pickRef.current?.(hit.object.userData.key)
    }
    renderer.domElement.addEventListener('pointerdown', onDown)
    renderer.domElement.addEventListener('pointerup', onUp)

    world.current = { renderer, scene, camera, controls, body, dots, head, skin, tube, ball, render, parts: null, aimed: null }
    resize()
    return () => {
      ro.disconnect()
      controls.dispose()
      renderer.domElement.removeEventListener('pointerdown', onDown)
      renderer.domElement.removeEventListener('pointerup', onUp)
      scene.traverse((o) => { o.geometry?.dispose(); if (o.material && o.material !== skin) o.material.dispose() })
      skin.dispose(); tube.dispose(); ball.dispose()
      renderer.dispose()
      el.removeChild(renderer.domElement)
      world.current = null
    }
  }, [])

  // Pose the body (same meshes every time, only moved)
  useEffect(() => {
    const w = world.current
    if (!w) return
    const { bones, joints } = skeleton3d(pose)
    if (!w.parts) {
      w.parts = bones.map(([, , r]) => {
        const g = new THREE.Group()
        const rod = new THREE.Mesh(w.tube, w.skin), a = new THREE.Mesh(w.ball, w.skin), b = new THREE.Mesh(w.ball, w.skin)
        for (const m of [rod, a, b]) g.add(m)
        a.scale.setScalar(r); b.scale.setScalar(r)
        w.body.add(g)
        return { rod, a, b, r }
      })
      for (const [name, p] of Object.entries(joints)) {
        if (name === 'trunk' || name.endsWith('Heel')) continue
        const key = KEY_OF(name)
        const dot = new THREE.Mesh(w.ball, new THREE.MeshBasicMaterial({ color: key[0] === 'l' ? LEFT : RIGHT, depthTest: false, transparent: true, opacity: 0.9 }))
        dot.renderOrder = 2
        dot.userData = { key, name }
        w.dots.add(dot)
        dot.position.set(p.x, p.y, p.z)
      }
    }
    bones.forEach(([from, to, r], i) => {
      const { rod, a, b } = w.parts[i]
      const A = new THREE.Vector3(from.x, from.y, from.z), B = new THREE.Vector3(to.x, to.y, to.z)
      const d = B.clone().sub(A)
      rod.position.copy(A).addScaledVector(d, 0.5)
      rod.scale.set(r, Math.max(0.01, d.length()), r)
      rod.quaternion.setFromUnitVectors(UP, d.lengthSq() ? d.clone().normalize() : UP)
      a.position.copy(A); b.position.copy(B)
    })
    w.head.position.set(joints.head.x, joints.head.y, joints.head.z)
    for (const dot of w.dots.children) {
      const p = joints[dot.userData.name]
      dot.position.set(p.x, p.y, p.z)
      const on = dot.userData.key === active
      const near = cam === 'hand' || cam === 'foot' ? 0.4 : 1 // close-ups: small dots, so they don't hide the fingers
      dot.scale.setScalar(near * (on ? 7 : dot.userData.name.endsWith('Fingers') || dot.userData.name.endsWith('Toes') ? 3.2 : 4.5))
      dot.material.color.set(on ? 0x14323a : dot.userData.key === 'trunk' ? 0x4d6870 : dot.userData.key[0] === 'l' ? LEFT : RIGHT)
    }
    // move the camera when the view changes (or the zoomed hand/foot moved)
    const want = `${cam}:${side}`
    if (w.aimed !== want) {
      const [offset, target] = aim(cam, side, joints)
      w.controls.target.set(target.x, target.y, target.z)
      w.camera.position.copy(w.controls.target).add(offset)
      w.controls.update()
      w.aimed = want
    } else if (cam === 'hand' || cam === 'foot') {
      // follow the hand or foot as it moves, keeping the angle the physio turned to
      const t = aim(cam, side, joints)[1]
      const d = new THREE.Vector3(t.x, t.y, t.z).sub(w.controls.target)
      w.controls.target.add(d)
      w.camera.position.add(d)
      w.controls.update()
    }
    w.render()
  }, [pose, active, cam, side])

  return <div ref={wrap} className="mx-auto aspect-[4/5] w-full max-w-[22rem] cursor-grab overflow-hidden rounded-3xl bg-paper" role="img" aria-label={label} data-tour="mq-figure" />
}

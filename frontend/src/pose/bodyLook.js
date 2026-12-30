// =============================================================================
// bodyLook.js — materials, light and finishing of the 3D view (three.js).
// Each material has its own colour, normal and roughness maps, drawn here in code
// (nothing to download), so skin, cotton, hair, rubber and metal read as different
// even without colour.
// makeStudio(renderer, scene, camera) -> { render, setSize, dispose }: reflections
// from a soft room, key + rim light, a little bloom on what glows, a final grade.
// =============================================================================

import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'

const N = 128 // pixels per texture side; every pattern repeats without a seam
// the same "random" numbers every time
const noise = (seed) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647 } }
const smoothNoise = (seed, cells, stretch = 1) => {
  const r = noise(seed), w = cells, h = Math.max(1, Math.round(cells / stretch)), v = Array.from({ length: w * h }, r)
  return (x, y) => {
    const u = (x / N) * w, t = (y / N) * h, i = Math.floor(u), j = Math.floor(t), a = u - i, b = t - j
    const g = (p, q) => v[(q % h) * w + (p % w)], e = (k) => k * k * (3 - 2 * k)
    return (g(i, j) * (1 - e(a)) + g(i + 1, j) * e(a)) * (1 - e(b)) + (g(i, j + 1) * (1 - e(a)) + g(i + 1, j + 1) * e(a)) * e(b)
  }
}
const wave = (v) => 0.5 + 0.5 * Math.cos(v * Math.PI * 2)

// height(x, y) 0–1 gives the bumps; rough and tone say how much roughness and
// brightness follow it: [lowest, highest]
function maps(height, { bump, rough, tone }) {
  const H = new Float32Array(N * N)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H[y * N + x] = height(x, y)
  const h = (x, y) => H[((y + N) % N) * N + ((x + N) % N)]
  const layer = (pixel, space) => {
    const d = new Uint8Array(N * N * 4)
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) d.set([...pixel(x, y), 255], (y * N + x) * 4)
    const t = new THREE.DataTexture(d, N, N)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.magFilter = THREE.LinearFilter
    t.generateMipmaps = true
    t.anisotropy = 4
    if (space) t.colorSpace = space
    t.needsUpdate = true
    return t
  }
  const mix = ([lo, hi], v) => Math.round((lo + (hi - lo) * v) * 255)
  return {
    normalMap: layer((x, y) => {
      const n = new THREE.Vector3((h(x - 1, y) - h(x + 1, y)) * bump, (h(x, y - 1) - h(x, y + 1)) * bump, 1).normalize()
      return [n.x, n.y, n.z].map((c) => Math.round((c * 0.5 + 0.5) * 255))
    }),
    roughnessMap: layer((x, y) => { const v = mix(rough, h(x, y)); return [v, v, v] }), // three reads green
    map: layer((x, y) => { const v = mix(tone, h(x, y)); return [v, v, v] }, THREE.SRGBColorSpace),
  }
}

export const COLOR = {
  skin: 0xc79a7e, face: 0xc79a7e, nail: 0xd9a78c, eye: 0xffffff, hair: 0x2a1c15,
  shirt: 0xe4e9ec, trim: 0xb9c4cb, shorts: 0x5c7488, side_r: 0x14a08c, side_l: 0xf0a622, // right teal, left amber, as in the flat figure
  shoe: 0xf1efea, sole: 0x39444d, lace: 0x7c8a95, metal: 0xc3ccd3, base: 0x22394a,
}
const PAINTED = ['face', 'eye'] // their geometry carries its own colours too

// flat: plain colours with no maps, to judge the shapes on their own
export function makeMaterials({ flat = false } = {}) {
  const made = {}
  const textures = []
  if (flat) {
    for (const [k, color] of Object.entries(COLOR)) made[k] = new THREE.MeshLambertMaterial({ color, vertexColors: PAINTED.includes(k) })
  } else {
    const grain = smoothNoise(11, 64), cloud = smoothNoise(5, 6)
    const streak = smoothNoise(23, 64, 32), fold = smoothNoise(41, 4, 2)
    const P = {
      pores: maps((x, y) => 0.6 * grain(x, y) + 0.4 * cloud(x, y), { bump: 0.5, rough: [0.84, 1], tone: [0.955, 1] }),
      satin: maps((x, y) => 0.65 * grain(x, y) + 0.35 * cloud(x, y), { bump: 0.12, rough: [0.9, 1], tone: [0.985, 1] }),
      knit: maps((x, y) => { const u = (x / N) * 32, v = (y / N) * 32; return 0.3 * wave(u + (Math.floor(v * 2) % 2) / 2) * wave(v * 2) + 0.7 * fold(x, y) }, { bump: 2.2, rough: [0.9, 1], tone: [0.93, 1] }),
      twill: maps((x, y) => 0.35 * wave((x / N) * 24 + (y / N) * 24) + 0.65 * fold(x, y), { bump: 2, rough: [0.88, 1], tone: [0.88, 1] }),
      strands: maps(smoothNoise(77, 64, 16), { bump: 1.6, rough: [0.75, 1], tone: [0.6, 1] }),
      brushed: maps(streak, { bump: 0.5, rough: [0.6, 1], tone: [0.9, 1] }),
      tread: maps((x, y) => Math.min(1, 1.6 * wave((x / N) * 6 + (y / N) * 6)), { bump: 1.8, rough: [1, 0.85], tone: [0.75, 1] }),
    }
    for (const p of Object.values(P)) textures.push(...Object.values(p))
    const make = (k, set, o) => { made[k] = new THREE.MeshPhysicalMaterial({ color: COLOR[k], vertexColors: PAINTED.includes(k), ...(set ?? {}), ...o }) }
    const soft = (v) => new THREE.Vector2(v, v)
    // Skin: matt, a thin film of shine, and a warm edge where light passes through
    const skin = { normalScale: soft(0.22), roughness: 0.62, clearcoat: 0.12, clearcoatRoughness: 0.5, sheen: 0.25, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xe0a08a) }
    make('skin', P.pores, skin)
    make('face', P.pores, skin)
    make('nail', null, { roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.2 })
    make('eye', null, { roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.03 })
    make('hair', P.strands, { roughness: 0.62, sheen: 0.5, sheenRoughness: 0.35, sheenColor: new THREE.Color(0x8a5a3c) })
    const cotton = { normalScale: soft(0.55), roughness: 0.95, sheen: 0.35, sheenRoughness: 0.7, sheenColor: new THREE.Color(0xffffff) }
    make('shirt', P.knit, cotton)
    make('trim', P.knit, cotton)
    for (const k of ['side_r', 'side_l']) make(k, P.knit, cotton)
    make('shorts', P.twill, { ...cotton, roughness: 0.85 })
    make('shoe', P.satin, { normalScale: soft(0.18), roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.3 })
    make('sole', P.tread, { roughness: 1 })
    make('lace', P.knit, cotton)
    make('metal', P.brushed, { roughness: 0.34, metalness: 1 })
    make('base', P.satin, { normalScale: soft(0.18), roughness: 0.7, clearcoat: 0.2, clearcoatRoughness: 0.4 })
  }
  return { ...made, dispose() { Object.values(made).forEach((m) => m.dispose()); textures.forEach((t) => t.dispose()) } }
}

// Final grade: a little contrast and colour, cool shadows, warm lights, darker
// corners, and a trace of noise so the backdrop doesn't show steps
const Grade = {
  name: 'Grade',
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.18);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, 1.08);
      c += mix(vec3(-0.004, 0.004, 0.014), vec3(0.014, 0.006, -0.008), smoothstep(0.1, 0.8, l));
      vec2 d = vUv - 0.5;
      c *= 1.0 - 0.32 * smoothstep(0.25, 0.75, length(d));
      c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
}

function backdrop() {
  const c = document.createElement('canvas')
  c.width = 4; c.height = 256
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256)
  g.addColorStop(0, '#16354a'); g.addColorStop(0.62, '#24506a'); g.addColorStop(1, '#0f2636')
  x.fillStyle = g
  x.fillRect(0, 0, 4, 256)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function makeStudio(renderer, scene, camera, { flat = false } = {}) {
  const back = backdrop()
  scene.background = back
  const key = new THREE.DirectionalLight(0xfff1e0, flat ? 1.8 : 1.75)
  key.position.set(-1.6, 3.4, 2.6)
  key.target.position.set(0, 0.9, 0)
  const rim = new THREE.DirectionalLight(0x9fd8ff, flat ? 0.6 : 2.4) // from behind: draws the outline
  rim.position.set(1.8, 2.4, -2.8)
  rim.target.position.set(0, 0.9, 0)
  scene.add(key, key.target, rim, rim.target)
  if (flat) {
    scene.add(new THREE.HemisphereLight(0xffffff, 0x6c8494, 1.6))
    return { render: () => renderer.render(scene, camera), setSize: (w, h) => renderer.setSize(w, h), dispose: () => back.dispose() }
  }

  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -1.4, right: 1.4, top: 1.6, bottom: -1.4, near: 0.5, far: 8 })
  key.shadow.bias = -0.0004
  key.shadow.normalBias = 0.012
  key.shadow.radius = 3

  const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment()
  const env = pmrem.fromScene(room, 0.04)
  room.dispose()
  pmrem.dispose()
  scene.environment = env.texture
  scene.environmentIntensity = 0.42

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }))
  const passes = [new RenderPass(scene, camera), new UnrealBloomPass(new THREE.Vector2(256, 256), 0.34, 0.45, 1.15), new OutputPass(), new ShaderPass(Grade)]
  passes.forEach((p) => composer.addPass(p))
  return {
    render: () => composer.render(),
    setSize(w, h) { renderer.setSize(w, h); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h) },
    dispose() { passes.forEach((p) => p.dispose?.()); composer.dispose(); env.dispose(); back.dispose(); key.shadow.map?.dispose() },
  }
}

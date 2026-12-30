// =============================================================================
// make-map.mjs — draws frontend/src/components/physios/lebanonMap.js: the outline
// of each region of the site, from the borders of Lebanon's 26 districts.
//   node scripts/make-map.mjs geoBoundaries-LBN-ADM2_simplified.geojson
// Borders: geoBoundaries (geoboundaries.org), LBN ADM2, public domain, after a map
// by Wikimedia Commons user Rarelibra.
// =============================================================================
import { readFileSync, writeFileSync } from 'node:fs'

// Region of the site -> its districts, as the file spells them
const DISTRICTS = {
  beirut: ['Beirut'],
  keserwan_jbeil: ['Kesrouan', 'Jbail'],
  mount_lebanon: ['El Metn', 'Baabda', 'Aley', 'Chouf'],
  north_koura: ['Koura', 'Batroun', 'Zgharta', 'Bcharre'],
  bekaa: ['Zahle', 'West Bekaa', 'Rachaya'],
  north_tripoli: ['Tripoli', 'Minieh-Dinnieh'],
  south: ['Saida', 'Sour', 'Jezzine'],
  nabatieh: ['Nabatiye', 'Bent Jbail', 'Marjaayoun', 'Hasbaya'],
  baalbek_hermel: ['Baalbek', 'Hermel'],
  akkar: ['Akkar'],
}
const HEIGHT = 400
const PAD = 4

const { features } = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const byName = new Map(features.map((f) => [f.properties.shapeName, f.geometry]))
const used = Object.values(DISTRICTS).flat()
if (used.length !== byName.size || used.some((d) => !byName.has(d))) throw new Error('Every district must be in exactly one region')

const ringsOf = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).flat()
const all = features.flatMap((f) => ringsOf(f.geometry).flat())
const lons = all.map((p) => p[0]), lats = all.map((p) => p[1])
const west = Math.min(...lons), east = Math.max(...lons), south = Math.min(...lats), north = Math.max(...lats)
const squeeze = Math.cos((((south + north) / 2) * Math.PI) / 180) // a degree of longitude is shorter than one of latitude
const scale = (HEIGHT - 2 * PAD) / (north - south)
const WIDTH = Math.ceil((east - west) * squeeze * scale + 2 * PAD)
const project = ([lon, lat]) => [PAD + (lon - west) * squeeze * scale, PAD + (north - lat) * scale]

// Joins districts: a border walked by two of them (in opposite directions) is inside the region
function outline(districts) {
  const edges = new Map()
  for (const ring of districts.flatMap((d) => ringsOf(byName.get(d)))) {
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = [ring[i - 1].join(), ring[i].join()]
      if (a === b) continue
      if (!edges.delete(`${b}|${a}`)) edges.set(`${a}|${b}`, [a, b])
    }
  }
  const from = new Map()
  for (const [a, b] of edges.values()) from.set(a, [...(from.get(a) ?? []), b])
  const rings = []
  while (from.size) {
    const start = from.keys().next().value
    const ring = [start]
    for (let at = start; from.has(at);) {
      const next = from.get(at).pop()
      if (!from.get(at).length) from.delete(at)
      ring.push(next)
      at = next
      if (at === start) break
    }
    if (ring[0] !== ring.at(-1)) throw new Error('Open outline')
    rings.push(ring.map((k) => project(k.split(',').map(Number))))
  }
  return rings
}
const area = (r) => r.reduce((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return s + x * v - u * y }, 0) / 2

const inside = ([x, y], rings) => rings.flatMap((r) => r.slice(1).map((b, i) => [r[i], b]))
  .filter(([[x1, y1], [x2, y2]]) => (y1 > y) !== (y2 > y) && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1).length % 2 === 1
const toEdge = ([x, y], rings) => Math.min(...rings.flatMap((r) => r.slice(1).map(([x2, y2], i) => {
  const [x1, y1] = r[i], dx = x2 - x1, dy = y2 - y1
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(x - x1 - t * dx, y - y1 - t * dy)
})))
// Where the number goes: the point deepest inside the region
function middle(rings) {
  let best = [0, 0], depth = -1
  for (let x = 0; x < WIDTH; x += 2) for (let y = 0; y < HEIGHT; y += 2) {
    if (!inside([x, y], rings)) continue
    const d = toEdge([x, y], rings)
    if (d > depth) { depth = d; best = [x, y] }
  }
  return best
}

const lines = Object.entries(DISTRICTS).map(([id, districts]) => {
  const rings = outline(districts).filter((r) => Math.abs(area(r)) > 1) // drops hairline gaps between districts
  const d = rings.map((r) => `M${r.slice(0, -1).map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L')}Z`).join('')
  console.log(id, rings.length, 'outline(s)', middle(rings))
  return `  ${id}: { at: [${middle(rings)}], d: '${d}' },`
})
writeFileSync(new URL('../src/components/physios/lebanonMap.js', import.meta.url), `// Made by scripts/make-map.mjs, do not edit by hand. Outline of each region and
// the point for its number. Borders: geoBoundaries (LBN ADM2), public domain.
export const MAP_WIDTH = ${WIDTH}
export const MAP_HEIGHT = ${HEIGHT}
export const MAP_REGIONS = {
${lines.join('\n')}
}
`)

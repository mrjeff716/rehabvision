// =============================================================================
// mapPins.js — where the physiotherapists' pins go on the map. No React.
// A physio's profile says the region, not the address, so pins are spread over the
// region: the first two far apart, each next one in the largest gap left. The
// closer the zoom, the more of them fit without touching.
// =============================================================================

import { MAP_HEIGHT, MAP_REGIONS, MAP_WIDTH } from './lebanonMap.js'

export const MAX_ZOOM = 18
export const PIN = 30 // room one pin needs, in map units at zoom 1

const ringsOf = (d) => d.split('Z').filter(Boolean).map((r) => r.slice(1).split('L').map((p) => p.split(' ').map(Number)))
const edgesOf = (d) => ringsOf(d).flatMap((r) => r.map((a, i) => [a, r[(i + 1) % r.length]]))

function room([x, y], edges) { // distance to the border, negative outside
  let inside = false, near = Infinity
  for (const [[x1, y1], [x2, y2]] of edges) {
    if ((y1 > y) !== (y2 > y) && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside
    const dx = x2 - x1, dy = y2 - y1
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)))
    near = Math.min(near, Math.hypot(x - x1 - t * dx, y - y1 - t * dy))
  }
  return inside ? near : -near
}

export function boundsOf(id) {
  const p = ringsOf(MAP_REGIONS[id].d).flat()
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1])
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
}

const SPOTS = 40
const cache = new Map()
// Spots of a region, best first: [{ x, y, gap }], gap = distance to the nearest earlier spot
export function spotsIn(id) {
  if (cache.has(id)) return cache.get(id)
  const b = boundsOf(id), edges = edgesOf(MAP_REGIONS[id].d)
  const step = Math.sqrt((b.w * b.h) / 700)
  const grid = []
  for (let x = b.x + step / 2; x < b.x + b.w; x += step) for (let y = b.y + step / 2; y < b.y + b.h; y += step) {
    const space = room([x, y], edges)
    if (space > step * 0.8) grid.push({ x, y, space, gap: Infinity })
  }
  const [cx, cy] = MAP_REGIONS[id].at
  const spots = [{ x: cx, y: cy, gap: Infinity }]
  while (spots.length < SPOTS && grid.length) {
    const last = spots.at(-1)
    let best = 0
    const score = (g) => Math.min(g.gap, g.space * 2.5) // far from the others, but not on a border
    grid.forEach((g, i) => { g.gap = Math.min(g.gap, Math.hypot(g.x - last.x, g.y - last.y)); })
    grid.forEach((g, i) => { if (score(g) > score(grid[best])) best = i })
    spots.push(...grid.splice(best, 1))
  }
  cache.set(id, spots)
  return spots
}

// What to draw for a region with these physios at this zoom: a pin each, as many as
// fit; when some don't, the first spot shows how many are left ({ more }).
// total: how many there are, when `physios` holds only the first of them
export function pinsFor(id, physios, zoom, total = physios.length) {
  if (!physios.length) return []
  const spots = spotsIn(id)
  const tight = spots.findIndex((s) => s.gap * zoom < PIN)
  const fit = tight < 0 ? spots.length : tight
  const all = Math.max(total, physios.length)
  if (all <= fit && all === physios.length) return physios.map((p, i) => ({ x: spots[i].x, y: spots[i].y, p }))
  const room = Math.min(fit - 1, physios.length)
  return [{ ...spots[0], p: null, more: all - room },
    ...physios.slice(0, room).map((p, i) => ({ x: spots[i + 1].x, y: spots[i + 1].y, p }))]
}

// A view { k, x, y }: the map drawn k times larger and moved, always covering the frame
export const HOME = { k: 1, x: 0, y: 0 }
export function clampView({ k, x, y }) {
  const z = Math.min(MAX_ZOOM, Math.max(1, k))
  return { k: z, x: Math.min(0, Math.max(MAP_WIDTH * (1 - z), x)), y: Math.min(0, Math.max(MAP_HEIGHT * (1 - z), y)) }
}
// Zoom by `factor`, keeping the map point under (px, py) where it is
export function zoomAt(view, factor, px = MAP_WIDTH / 2, py = MAP_HEIGHT / 2) {
  const k = Math.min(MAX_ZOOM, Math.max(1, view.k * factor))
  const f = k / view.k
  return clampView({ k, x: px - (px - view.x) * f, y: py - (py - view.y) * f })
}
export function viewOf(id) {
  const b = boundsOf(id)
  const k = Math.min(MAX_ZOOM, 0.78 * Math.min(MAP_WIDTH / b.w, MAP_HEIGHT / b.h))
  return clampView({ k, x: MAP_WIDTH / 2 - (b.x + b.w / 2) * k, y: MAP_HEIGHT / 2 - (b.y + b.h / 2) * k })
}

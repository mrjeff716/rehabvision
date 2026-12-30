// The map has every region of the site, drawn inside its frame.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { REGIONS } from '../../billing/pricing.js'
import { MAP_HEIGHT, MAP_REGIONS, MAP_WIDTH } from './lebanonMap.js'
import { HOME, MAX_ZOOM, PIN, boundsOf, clampView, pinsFor, spotsIn, viewOf, zoomAt } from './mapPins.js'

test('the map draws exactly the regions physios can choose', () => {
  assert.deepEqual(Object.keys(MAP_REGIONS).sort(), Object.keys(REGIONS).sort())
})

test('every outline and number is inside the frame', () => {
  for (const [id, { at, d }] of Object.entries(MAP_REGIONS)) {
    assert.match(d, /^M[\d. LMZ]+Z$/, id)
    for (const [x, y] of [at, ...d.match(/[\d.]+ [\d.]+/g).map((p) => p.split(' ').map(Number))]) {
      assert.ok(x >= 0 && x <= MAP_WIDTH && y >= 0 && y <= MAP_HEIGHT, `${id}: ${x} ${y}`)
    }
  }
})

test('every pin is inside its region, and pins never touch', () => {
  for (const id of Object.keys(MAP_REGIONS)) {
    const spots = spotsIn(id), b = boundsOf(id)
    assert.ok(spots.length >= 20, `${id}: ${spots.length} spots`)
    for (const s of spots) assert.ok(s.x >= b.x && s.x <= b.x + b.w && s.y >= b.y && s.y <= b.y + b.h, id)
    for (const zoom of [1, 3, MAX_ZOOM]) {
      const pins = pinsFor(id, Array.from({ length: 60 }, (_, i) => ({ publicId: i })), zoom)
      pins.forEach((a, i) => pins.slice(0, i).forEach((c) => assert.ok(Math.hypot(a.x - c.x, a.y - c.y) * zoom >= PIN - 1e-6, `${id} at ${zoom}`)))
      assert.equal(pins.reduce((n, p) => n + (p.more ?? 1), 0), 60, `${id}: nobody is left out`)
    }
  }
})

test('when the server sent only the first physios, the map still says how many there are', () => {
  const pins = pinsFor('beirut', [{ publicId: 1 }, { publicId: 2 }], MAX_ZOOM, 9)
  assert.deepEqual([pins.length, pins[0].more], [3, 7])
})

test('zooming keeps the point under the cursor, and the map always fills its frame', () => {
  const v = zoomAt(HOME, 3, 200, 150)
  assert.deepEqual([(200 - v.x) / v.k, (150 - v.y) / v.k].map(Math.round), [200, 150])
  assert.deepEqual(zoomAt(v, 0.01, 10, 10), HOME)
  assert.equal(zoomAt(v, 1e6).k, MAX_ZOOM)
  for (const w of [v, clampView({ k: 2, x: 500, y: -5000 }), ...Object.keys(MAP_REGIONS).map(viewOf)]) {
    assert.ok(w.x <= 0 && w.y <= 0 && w.x + MAP_WIDTH * w.k >= MAP_WIDTH - 1e-9 && w.y + MAP_HEIGHT * w.k >= MAP_HEIGHT - 1e-9)
  }
})

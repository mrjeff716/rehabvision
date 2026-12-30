// The map has every region of the site, drawn inside its frame.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { REGIONS } from '../../billing/pricing.js'
import { MAP_HEIGHT, MAP_REGIONS, MAP_WIDTH } from './lebanonMap.js'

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

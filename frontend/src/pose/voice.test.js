// The recorded coach voice says exactly what the screen says.
// Run: cd frontend && npm test
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { getStrings } from '../i18n/messages.js'
import { CLIP_LANGS } from './speak.js'

const voice = (path) => new URL(`../../public/voice/${path}`, import.meta.url)

test('every phrase has an up-to-date clip (if not: scripts/make-voice.py)', () => {
  const lines = JSON.parse(readFileSync(voice('lines.json'), 'utf8'))
  assert.deepEqual(lines, Object.fromEntries(CLIP_LANGS.map((l) => [l, getStrings(l).speech])))
  for (const l of CLIP_LANGS) for (const key of Object.keys(lines[l])) assert.ok(existsSync(voice(`${l}/${key}.mp3`)), `${l}/${key}`)
})

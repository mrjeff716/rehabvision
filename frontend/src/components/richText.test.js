// The assistant's answers: paragraphs, numbered steps with nested bullets.
// Run: cd frontend && node --test "src/**/*.test.js"
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseRich } from './richText.js'

test('steps with nested bullets stay one numbered list', () => {
  const out = parseRich('Try this:\n\n1. **Allow camera** access\n   - Open settings\n   - Reload\n\n2. Check the light\n\nWhich browser?')
  assert.deepEqual(out, [
    { type: 'p', lines: ['Try this:'] },
    { type: 'ol', items: [{ lines: ['**Allow camera** access'], sub: { type: 'ul', items: ['Open settings', 'Reload'] } }, { lines: ['Check the light'] }] },
    { type: 'p', lines: ['Which browser?'] },
  ])
})

test('plain lines, bullets and headings', () => {
  assert.deepEqual(parseRich('## Hi\nsecond line'), [{ type: 'p', lines: ['Hi', 'second line'] }])
  assert.deepEqual(parseRich('- a\n* b\n• c'), [{ type: 'ul', items: [{ lines: ['a'] }, { lines: ['b'] }, { lines: ['c'] }] }])
})

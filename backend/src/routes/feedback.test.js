import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateFeedback } from './feedback.js'

test('feedback needs a known kind and a 5–2000 character message', () => {
  assert.deepEqual(validateFeedback({ kind: 'idea', message: '  Add dark mode  ' }).value, { kind: 'idea', message: 'Add dark mode', fromAssistant: false })
  assert.ok(validateFeedback({ kind: 'spam', message: 'hello there' }).error)
  assert.ok(validateFeedback({ kind: 'help', message: 'hi' }).error)
  assert.ok(validateFeedback({ kind: 'help', message: 'x'.repeat(2001) }).error)
})

// Run with:  npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { embedOf, siteOf } from './exerciseLinks.js'

test('YouTube links of every common shape play in the privacy-friendly player', () => {
  for (const u of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3', 'https://youtu.be/dQw4w9WgXcQ', 'https://youtube.com/shorts/dQw4w9WgXcQ', 'https://m.youtube.com/embed/dQw4w9WgXcQ'])
    assert.equal(embedOf(u), 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0')
})

test('Vimeo links play in the Vimeo player without tracking', () => {
  assert.equal(embedOf('https://vimeo.com/76979871'), 'https://player.vimeo.com/video/76979871?dnt=1')
  assert.equal(embedOf('https://player.vimeo.com/video/76979871'), 'https://player.vimeo.com/video/76979871?dnt=1')
})

test('anything else is a plain link', () => {
  for (const u of ['https://evil.com/watch?v=dQw4w9WgXcQ', 'javascript:alert(1)', 'http://youtu.be/dQw4w9WgXcQ', 'https://youtube.com/watch?v=short', 'https://vimeo.com/channels/staff', 42])
    assert.equal(embedOf(u), null)
  assert.equal(siteOf('https://www.physio-handouts.org/knee.pdf'), 'physio-handouts.org')
})

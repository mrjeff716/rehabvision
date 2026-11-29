import { test } from 'node:test'
import assert from 'node:assert/strict'
import { youtubeId, videoMime } from './videos.js'

test('YouTube links of every common shape give the video ID; anything else is refused', () => {
  for (const u of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3', 'https://youtu.be/dQw4w9WgXcQ', 'https://youtube.com/shorts/dQw4w9WgXcQ', 'https://m.youtube.com/embed/dQw4w9WgXcQ'])
    assert.equal(youtubeId(u), 'dQw4w9WgXcQ')
  for (const u of ['https://evil.com/watch?v=dQw4w9WgXcQ', 'javascript:alert(1)', 'https://youtube.com/watch?v=short', 42]) assert.equal(youtubeId(u), null)
})

test('video type comes from the bytes', () => {
  assert.equal(videoMime(Buffer.from('\0\0\0\x18ftypisom\0\0\0\0', 'latin1')), 'video/mp4')
  assert.equal(videoMime(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0])), 'video/webm')
  assert.equal(videoMime(Buffer.from('%PDF-1.7 hello', 'latin1')), null)
})

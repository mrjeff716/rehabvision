import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanLink, videoMime } from './resources.js'

test('video type comes from the bytes', () => {
  assert.equal(videoMime(Buffer.from('\0\0\0\x18ftypisom\0\0\0\0', 'latin1')), 'video/mp4')
  assert.equal(videoMime(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0])), 'video/webm')
  assert.equal(videoMime(Buffer.from('%PDF-1.7 hello', 'latin1')), null)
})

test('links: https only, no passwords, sensible length', () => {
  assert.equal(cleanLink(' https://example.org/handout '), 'https://example.org/handout')
  for (const u of ['http://example.org', 'javascript:alert(1)', 'https://user:pw@example.org', 'https://localhost/x', 'https://a.org/' + 'x'.repeat(600), 42]) assert.equal(cleanLink(u), null)
})

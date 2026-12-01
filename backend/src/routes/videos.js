// =============================================================================
// videos.js — model videos physios add to exercises (built-in or their own).
//   GET    /api/videos/mine                  physio: my videos
//   PUT    /api/videos/:exerciseId  { url }  physio: set a YouTube link
//   POST   /api/videos/:exerciseId/file      physio: upload a clip (multipart "file")
//   DELETE /api/videos/:exerciseId           physio: remove
//   GET    /api/videos/for-me                patient: my physio's videos for my exercises
//   GET    /api/videos/file/:id              the clip (its physio, or their patients)
// =============================================================================

import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import mongoose from 'mongoose'
import multer from 'multer'
import ExerciseVideo from '../models/ExerciseVideo.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { deleteFile, fileStoreEnabled, getFile, putFile } from '../storage/fileStore.js'
import { lockDownFileResponse } from '../config/security.js'

const router = Router()
router.use(requireAuth)

export const MAX_VIDEO_BYTES = 15 * 1024 * 1024
const EX_ID = /^(custom:[0-9a-f]{24}|[a-z0-9_]{1,60})$/

// YouTube ID from a watch, short, embed or youtu.be link (or null)
export function youtubeId(url) {
  if (typeof url !== 'string' || url.length > 300) return null
  let u
  try { u = new URL(url.trim()) } catch { return null }
  const host = u.hostname.replace(/^(www\.|m\.)/, '')
  let id = null
  if (host === 'youtu.be') id = u.pathname.slice(1)
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1]
  }
  return /^[\w-]{11}$/.test(id ?? '') ? id : null
}

// The real type from the first bytes
export function videoMime(b) {
  if (!b || b.length < 12) return null
  if (b.subarray(4, 8).toString('latin1') === 'ftyp') return b.subarray(8, 10).toString('latin1') === 'qt' ? 'video/quicktime' : 'video/mp4'
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'video/webm'
  return null
}

const BAD = 'Upload a video (MP4, WebM or MOV) under 15 MB'
const parse = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_VIDEO_BYTES, files: 1, fields: 0 } }).single('file')
const readVideo = (req, res, next) => parse(req, res, (err) => {
  const mime = !err && videoMime(req.file?.buffer)
  if (!mime) return res.status(400).json({ error: BAD })
  req.file.detectedMime = mime
  next()
})

const exId = (req, res) => {
  if (EX_ID.test(req.params.exerciseId)) return req.params.exerciseId
  res.status(400).json({ error: 'Unknown exercise' })
  return null
}

// Deletes the stored clip of a video (if any). A failed delete leaves an orphan, never exposes data.
async function dropFile(id) {
  const key = (await ExerciseVideo.findById(id).select('+storageKey'))?.storageKey
  if (key) deleteFile(key).catch((e) => console.error('Could not delete stored video', key, e.message))
}

router.get('/mine', requireRole('physio'), async (req, res, next) => {
  try {
    res.json({ videos: await ExerciseVideo.find({ owner: req.user._id }) })
  } catch (e) { next(e) }
})

router.get('/for-me', requireRole('patient'), async (req, res, next) => {
  try {
    const ids = (req.user.exercises ?? []).map((a) => a.exerciseId)
    res.json({ videos: req.user.physio ? await ExerciseVideo.find({ owner: req.user.physio, exerciseId: { $in: ids } }) : [] })
  } catch (e) { next(e) }
})

router.put('/:exerciseId', requireRole('physio'), async (req, res, next) => {
  try {
    const exerciseId = exId(req, res)
    if (!exerciseId) return
    const yt = youtubeId(req.body?.url)
    if (!yt) return res.status(400).json({ error: 'Paste a YouTube link' })
    const old = await ExerciseVideo.findOne({ owner: req.user._id, exerciseId })
    if (old) await dropFile(old._id)
    const video = await ExerciseVideo.findOneAndUpdate({ owner: req.user._id, exerciseId },
      { $set: { youtubeId: yt }, $unset: { mime: 1, size: 1, storageKey: 1, data: 1 } }, { upsert: true, new: true })
    res.json({ video })
  } catch (e) { next(e) }
})

router.post('/:exerciseId/file', requireRole('physio'), readVideo, async (req, res, next) => {
  let storageKey = null
  try {
    const exerciseId = exId(req, res)
    if (!exerciseId) return
    const { buffer, detectedMime: mime } = req.file
    if (fileStoreEnabled()) {
      storageKey = `videos/${req.user._id}/${randomUUID()}`
      await putFile(storageKey, buffer, mime)
    }
    const old = await ExerciseVideo.findOne({ owner: req.user._id, exerciseId })
    if (old) await dropFile(old._id)
    const set = { mime, size: buffer.length, ...(storageKey ? { storageKey } : { data: buffer }) }
    const unset = { youtubeId: 1, ...(storageKey ? { data: 1 } : { storageKey: 1 }) }
    const video = await ExerciseVideo.findOneAndUpdate({ owner: req.user._id, exerciseId }, { $set: set, $unset: unset }, { upsert: true, new: true })
    storageKey = null
    res.status(201).json({ video })
  } catch (e) {
    if (storageKey) deleteFile(storageKey).catch(() => {})
    next(e)
  }
})

router.delete('/:exerciseId', requireRole('physio'), async (req, res, next) => {
  try {
    const exerciseId = exId(req, res)
    if (!exerciseId) return
    const video = await ExerciseVideo.findOne({ owner: req.user._id, exerciseId })
    if (video) { await dropFile(video._id); await video.deleteOne() }
    res.json({ ok: true })
  } catch (e) { next(e) }
})

router.get('/file/:id', async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(404).json({ error: 'Not found' })
    const v = await ExerciseVideo.findById(req.params.id).select('+data +storageKey')
    const me = req.user
    const allowed = v?.mime && (v.owner.equals(me._id) || (me.role === 'patient' && me.physio?.equals(v.owner)))
    if (!allowed) return res.status(404).json({ error: 'Not found' })
    lockDownFileResponse(res) // inert: no scripts, no framing, no sniffing
    res.set({ 'Content-Type': v.mime, 'Content-Length': String(v.size), 'Cache-Control': 'private, max-age=3600' })
    if (!v.storageKey) return res.send(v.data)
    const body = await getFile(v.storageKey)
    body.on('error', (e) => res.destroy(e))
    body.pipe(res)
  } catch (e) { next(e) }
})

export default router

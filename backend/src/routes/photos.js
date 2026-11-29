// =============================================================================
// photos.js — physio profile photos for the Physiotherapists page.
//   GET /api/photos/:key -> the image
// <img> tags can't send the login token, so this route needs none. The key is
// a random UUID that only appears on a physio's profile; it changes with
// every new photo, so the image can be cached for a long time. The bucket
// itself stays private: the bytes only ever leave through this route.
// =============================================================================

import { Router } from 'express'
import Photo from '../models/Photo.js'
import { getFile } from '../storage/fileStore.js'

const router = Router()
const KEY_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

router.get('/:key', async (req, res, next) => {
  try {
    if (!KEY_RE.test(req.params.key)) return res.status(404).json({ error: 'Not found' })
    const photo = await Photo.findOne({ key: req.params.key }).select('+data +storageKey')
    if (!photo) return res.status(404).json({ error: 'Not found' })
    res.set({
      'Content-Type': photo.mime,
      'Content-Length': String(photo.size),
      'Cache-Control': 'public, max-age=604800, immutable', // a new photo gets a new key
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline',
      'Cross-Origin-Resource-Policy': 'cross-origin', // the website is on another domain when hosted
    })
    if (!photo.storageKey) return res.send(photo.data)
    const body = await getFile(photo.storageKey)
    body.on('error', (e) => res.destroy(e))
    body.pipe(res)
  } catch (e) {
    next(e)
  }
})

export default router

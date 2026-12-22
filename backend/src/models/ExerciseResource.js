// =============================================================================
// ExerciseResource.js — what a physio attaches to one exercise (built-in or
// their own) for their patients: a video (recorded or uploaded), a photo, a
// PDF, or a link. Up to MAX_PER_EXERCISE per exercise, in the physio's order.
//
// Stored in the "exercisevideos" collection: it began as one model video per
// exercise. Those older documents have no `kind`; toJSON reads them as a video
// (uploaded clip) or a link (YouTube), so nothing needs converting.
// =============================================================================

import mongoose from 'mongoose'

export const KINDS = ['video', 'photo', 'file', 'link']
export const VIDEO_MIME = ['video/mp4', 'video/webm', 'video/quicktime']
export const FILE_MIME = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf', ...VIDEO_MIME]
export const MAX_PER_EXERCISE = 6

const exerciseResourceSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    exerciseId: { type: String, required: true, maxlength: 80 },
    kind: { type: String, enum: KINDS },
    title: { type: String, maxlength: 80, default: '' },
    order: { type: Number, default: 0 },
    url: { type: String, maxlength: 500 },                         // links
    youtubeId: { type: String, match: /^[\w-]{11}$/, default: undefined }, // older YouTube videos
    mime: { type: String, enum: FILE_MIME, default: undefined },   // files
    size: Number,
    storageKey: { type: String, select: false }, // in R2, or...
    data: { type: Buffer, select: false },       // ...the bytes (no R2: local development)
  },
  { timestamps: true, collection: 'exercisevideos' },
)
// Not unique any more (several per exercise): start() drops the old unique index
exerciseResourceSchema.index({ owner: 1, exerciseId: 1, order: 1 })

exerciseResourceSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.kind ??= ret.mime ? 'video' : 'link'
    if (ret.youtubeId && !ret.url) ret.url = `https://www.youtube.com/watch?v=${ret.youtubeId}`
    ret.hasFile = !!ret.mime
    delete ret.youtubeId
    delete ret.data
    delete ret.storageKey
    delete ret.__v
    return ret
  },
})

export default mongoose.model('ExerciseResource', exerciseResourceSchema)

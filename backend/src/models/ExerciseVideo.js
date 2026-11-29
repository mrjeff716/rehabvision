// =============================================================================
// ExerciseVideo.js — a physio's model video for one exercise (built-in or
// their own): a YouTube link or an uploaded clip. Their patients see it with
// that exercise. One per physio per exercise.
// =============================================================================

import mongoose from 'mongoose'

export const VIDEO_MIME = ['video/mp4', 'video/webm', 'video/quicktime']

const exerciseVideoSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    exerciseId: { type: String, required: true, maxlength: 80 },
    youtubeId: { type: String, match: /^[\w-]{11}$/, default: undefined },
    mime: { type: String, enum: VIDEO_MIME, default: undefined },
    size: Number,
    storageKey: { type: String, select: false }, // in R2, or...
    data: { type: Buffer, select: false },       // ...the bytes (no R2: local development)
  },
  { timestamps: true },
)
exerciseVideoSchema.index({ owner: 1, exerciseId: 1 }, { unique: true })

exerciseVideoSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.hasFile = !!ret.mime
    delete ret.data
    delete ret.storageKey
    delete ret.__v
    return ret
  },
})

export default mongoose.model('ExerciseVideo', exerciseVideoSchema)

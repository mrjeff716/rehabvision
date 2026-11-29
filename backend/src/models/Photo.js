// =============================================================================
// Photo.js — a physio's profile photo (512×512, cropped in the browser).
// Stored like documents: in the private R2 bucket under `storageKey`, or the
// bytes in `data` when R2 isn't set up (local development). Patients get it
// through GET /api/photos/:key — a random key that changes with every upload,
// so it can be cached for a long time.
// =============================================================================

import mongoose from 'mongoose'

const photoSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    key: { type: String, required: true, unique: true }, // random, used in the photo URL
    mime: { type: String, enum: ['image/jpeg', 'image/png', 'image/webp'], required: true },
    size: { type: Number, required: true },
    storageKey: { type: String, select: false },
    data: { type: Buffer, select: false },
  },
  { timestamps: true },
)

photoSchema.pre('validate', function () {
  if (this.isNew && !this.storageKey && !this.data?.length) this.invalidate('data', 'A photo needs a file')
})

export default mongoose.model('Photo', photoSchema)

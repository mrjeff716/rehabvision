// =============================================================================
// Rating.js — one patient's stars (and optional note) for one physiotherapist.
// One per patient per physio (unique index), editable later. Only patients
// with a completed session with that physio can rate (data/directory.js).
//
// Display: showName -> "Maria H." (snapshot in authorName), else "Anonymous".
// The patient's email is never shown or sent anywhere.
// allowFeature: the patient agreed the physio may feature this note on their profile.
// hidden: a reviewer hid the note (it no longer shows or counts for featuring;
//         the stars still count). Abusive ratings are deleted by a reviewer.
// =============================================================================

import mongoose from 'mongoose'

const reportSchema = new mongoose.Schema(
  {
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['patient', 'physio'], required: true },
    reason: { type: String, maxlength: 300, default: null },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
)

const ratingSchema = new mongoose.Schema(
  {
    physio: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    stars: { type: Number, required: true, min: 1, max: 5 },
    note: { type: String, maxlength: 500, default: null },
    noteLang: { type: String, maxlength: 5, default: null }, // app language when written (for lang="")
    showName: { type: Boolean, default: false },
    authorName: { type: String, maxlength: 50, default: null }, // "Maria H.", only when showName
    allowFeature: { type: Boolean, default: false },
    hidden: { type: Boolean, default: false },
    reports: { type: [reportSchema], default: [] },
    // open: waiting for a reviewer; kept / hidden: decided (a new report reopens it)
    reportState: { type: String, enum: ['none', 'open', 'kept', 'hidden'], default: 'none', index: true },
  },
  { timestamps: true }, // createdAt, and updatedAt for every edit
)

ratingSchema.index({ physio: 1, patient: 1 }, { unique: true })

export default mongoose.model('Rating', ratingSchema)

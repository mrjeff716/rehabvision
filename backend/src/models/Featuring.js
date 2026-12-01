// =============================================================================
// Featuring.js — a paid (or review-team granted) "Featured in <region>"
// placement on the patients' Physiotherapists page.
//
//   pending   -> the physio sent a Whish reference; the review team checks it
//   active    -> confirmed: runs from startsAt to endsAt (startsAt can be later
//                than the confirmation when the region's slots were full)
//   rejected  -> payment not received
//   cancelled -> stopped by the review team (or a pending request withdrawn)
// "Ended" is not stored: an active placement whose endsAt has passed has ended
// (checked by date when read, see data/directory.js featureState).
// =============================================================================

import mongoose from 'mongoose'

const featuringSchema = new mongoose.Schema(
  {
    physio: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    region: { type: String, required: true, index: true },
    days: { type: Number, required: true, min: 1, max: 365 },
    pricePerDay: { type: Number, default: 0 },
    amount: { type: Number, default: 0 },     // what the physio pays (0 when granted)
    method: { type: String, enum: ['whish', 'omt'], default: null }, // Whish only now; 'omt' kept for older records
    reference: { type: String, maxlength: 40, default: null },
    status: { type: String, enum: ['pending', 'active', 'rejected', 'cancelled'], required: true, index: true },
    startsAt: { type: Date, default: null },
    endsAt: { type: Date, default: null },
    grantedBy: { type: String, default: null }, // reviewer who confirmed or granted it
    free: { type: Boolean, default: false },    // granted by the review team (sponsored)
    // emails already sent, so each goes out once
    mailed: {
      started: { type: Boolean, default: false },
      endingSoon: { type: Boolean, default: false },
      ended: { type: Boolean, default: false },
    },
  },
  { timestamps: true },
)

export default mongoose.model('Featuring', featuringSchema)

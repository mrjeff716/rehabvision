// =============================================================================
// Invite.js — a one-time invite a physio creates for one patient. Patients can
// only link to a physio with an invite, so a physio never gets patients they
// didn't agree to. Rules and code format: data/invites.js.
// =============================================================================

import mongoose from 'mongoose'

const inviteSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },   // e.g. "K7QM-29XH"
    physio: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    label: { type: String, maxlength: 60, default: '' },     // the physio's own reminder ("Sara, knee")
    expiresAt: { type: Date, required: true },
    usedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    usedAt: Date,
    revokedAt: Date,
  },
  { timestamps: true },
)

export default mongoose.model('Invite', inviteSchema)

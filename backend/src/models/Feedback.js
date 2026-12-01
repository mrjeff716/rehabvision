// =============================================================================
// Feedback.js — a message a patient or physio sends from the "Feedback" area
// (an issue, feedback, an idea, or a request for help). The review team reads
// it in the admin page's Feedback tab, can reply, and marks it done.
// =============================================================================

import mongoose from 'mongoose'

export const FEEDBACK_KINDS = ['issue', 'feedback', 'idea', 'help']

const feedbackSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    role: { type: String, enum: ['patient', 'physio'], required: true },
    kind: { type: String, enum: FEEDBACK_KINDS, required: true },
    message: { type: String, required: true, maxlength: 2000 },
    status: { type: String, enum: ['new', 'done'], default: 'new', index: true },
    fromAssistant: { type: Boolean, default: false }, // passed on from the AI assistant chat
    reply: { type: String, maxlength: 2000, default: '' }, // shown to the sender
    repliedAt: Date,
    handledBy: String,
  },
  { timestamps: true },
)

export default mongoose.model('Feedback', feedbackSchema)

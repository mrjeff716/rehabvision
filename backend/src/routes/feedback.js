// =============================================================================
// feedback.js — patients and physios write to the RehabVision team.
//   POST /api/feedback       { kind: 'issue'|'feedback'|'idea'|'help', message, fromAssistant? }
//     (the team gets an email about every message: config/feedbackMail.js)
//   GET  /api/feedback/mine  -> what I sent, with the team's replies
// The team reads and answers them in the admin page (routes/admin.js).
// =============================================================================

import { Router } from 'express'
import Feedback, { FEEDBACK_KINDS } from '../models/Feedback.js'
import { requireAuth } from '../middleware/auth.js'
import { sendFeedbackEmail } from '../config/feedbackMail.js'

const router = Router()
router.use(requireAuth)

const MAX_OPEN = 20 // unanswered messages one person can have at once (stops floods)

export function validateFeedback(b = {}) {
  if (!FEEDBACK_KINDS.includes(b.kind)) return { error: 'Choose what your message is about' }
  if (typeof b.message !== 'string' || b.message.trim().length < 5 || b.message.trim().length > 2000) {
    return { error: 'Write a message of 5 to 2000 characters' }
  }
  // fromAssistant: sent from the AI assistant's "talk to the team" button
  return { value: { kind: b.kind, message: b.message.trim(), fromAssistant: b.fromAssistant === true } }
}

router.post('/', async (req, res, next) => {
  try {
    const { value, error } = validateFeedback(req.body)
    if (error) return res.status(400).json({ error })
    if (await Feedback.countDocuments({ user: req.user._id, status: 'new' }) >= MAX_OPEN) {
      return res.status(429).json({ error: 'Too many requests, please try again later' })
    }
    const fb = await Feedback.create({ ...value, user: req.user._id, role: req.user.role })
    sendFeedbackEmail(fb, req.user) // in the background: never fails the request
    res.status(201).json({ feedback: fb })
  } catch (e) { next(e) }
})

router.get('/mine', async (req, res, next) => {
  try {
    res.json({ feedback: await Feedback.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50).select('-handledBy') })
  } catch (e) { next(e) }
})

export default router

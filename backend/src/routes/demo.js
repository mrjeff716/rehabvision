// =============================================================================
// demo.js — demo access for physiotherapists (rules in data/demo.js).
//   GET  /api/demo          -> my demo status { status, requestedAt, reviewedAt, note }
//   POST /api/demo/request  -> ask the review team for demo access
// The review team decides on the admin page (routes/admin.js, /demo-requests).
// =============================================================================

import { Router } from 'express'
import User from '../models/User.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { demoView, requestProblem } from '../data/demo.js'

const router = Router()
router.use(requireAuth, requireRole('physio'))

router.get('/', (req, res) => {
  res.json({ demo: demoView(req.user) })
})

router.post('/request', async (req, res, next) => {
  try {
    const problem = requestProblem(req.user)
    if (problem) return res.status(409).json({ error: problem })
    // Only move to pending from none/rejected, so two quick clicks can't race
    const updated = await User.findOneAndUpdate(
      { _id: req.user._id, role: 'physio', 'demo.status': { $nin: ['pending', 'approved'] } },
      { $set: { demo: { status: 'pending', requestedAt: new Date() } } },
      { new: true },
    )
    if (!updated) return res.status(409).json({ error: 'Your demo request is already waiting for the review team' })
    res.status(201).json({ demo: demoView(updated) })
  } catch (e) {
    next(e)
  }
})

export default router

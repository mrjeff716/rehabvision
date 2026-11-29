// =============================================================================
// custom.js — physio-made exercises (see data/customExercises.js).
//   GET    /api/custom-exercises              physio: my exercises
//                                             patient: the ones assigned to me
//   POST   /api/custom-exercises              physio: create
//   PUT    /api/custom-exercises/:id          physio: edit my own
//   DELETE /api/custom-exercises/:id          physio: delete my own (not while assigned)
//   POST   /api/custom-exercises/:id/request  physio: suggest it for the shared catalog
// Everything is returned in the catalog's shape (toCatalogEntry).
// =============================================================================

import { Router } from 'express'
import mongoose from 'mongoose'
import User from '../models/User.js'
import CustomExercise from '../models/CustomExercise.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import {
  MAX_CUSTOM_PER_PHYSIO, customId, isCustomId, objectIdOf, toCatalogEntry, validateCustom,
} from '../data/customExercises.js'

const router = Router()
router.use(requireAuth)

router.get('/', async (req, res, next) => {
  try {
    let docs
    if (req.user.role === 'physio') {
      docs = await CustomExercise.find({ owner: req.user._id }).sort({ createdAt: -1 })
    } else {
      // A patient only gets the custom exercises in their own plan, from their own physio
      const ids = (req.user.exercises ?? []).map((a) => a.exerciseId).filter(isCustomId).map(objectIdOf)
      docs = ids.length && req.user.physio
        ? await CustomExercise.find({ _id: { $in: ids }, owner: req.user.physio })
        : []
    }
    res.json({ exercises: docs.map(toCatalogEntry) })
  } catch (e) {
    next(e)
  }
})

// Finds one of the logged-in physio's own exercises, or sends a 404
async function findMine(req, res) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    res.status(404).json({ error: 'Not found' })
    return null
  }
  const doc = await CustomExercise.findOne({ _id: req.params.id, owner: req.user._id })
  if (!doc) res.status(404).json({ error: 'Not found' })
  return doc
}

router.post('/', requireRole('physio'), async (req, res, next) => {
  try {
    const { error, value } = validateCustom(req.body)
    if (error) return res.status(400).json({ error })
    if (await CustomExercise.countDocuments({ owner: req.user._id }) >= MAX_CUSTOM_PER_PHYSIO) {
      return res.status(400).json({ error: `You can create at most ${MAX_CUSTOM_PER_PHYSIO} exercises` })
    }
    const doc = await CustomExercise.create({ ...value, owner: req.user._id })
    res.status(201).json({ exercise: toCatalogEntry(doc) })
  } catch (e) {
    next(e)
  }
})

router.put('/:id', requireRole('physio'), async (req, res, next) => {
  try {
    const doc = await findMine(req, res)
    if (!doc) return
    const { error, value } = validateCustom(req.body)
    if (error) return res.status(400).json({ error })
    doc.set(value)
    await doc.save()
    res.json({ exercise: toCatalogEntry(doc) })
  } catch (e) {
    next(e)
  }
})

router.delete('/:id', requireRole('physio'), async (req, res, next) => {
  try {
    const doc = await findMine(req, res)
    if (!doc) return
    // Deleting it would leave patients with an exercise the coach can't measure
    if (await User.exists({ role: 'patient', 'exercises.exerciseId': customId(doc) })) {
      return res.status(400).json({ error: 'This exercise is assigned to a patient. Remove it from their plan first.' })
    }
    await doc.deleteOne()
    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

router.post('/:id/request', requireRole('physio'), async (req, res, next) => {
  try {
    const doc = await findMine(req, res)
    if (!doc) return
    if (['pending', 'approved'].includes(doc.catalogRequest?.status)) {
      return res.status(400).json({ error: 'Already sent for review' })
    }
    doc.catalogRequest = { status: 'pending', requestedAt: new Date() }
    await doc.save()
    res.json({ exercise: toCatalogEntry(doc) })
  } catch (e) {
    next(e)
  }
})

export default router

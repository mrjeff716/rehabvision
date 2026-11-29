// =============================================================================
// Setting.js — settings the review team changes on the admin page.
// One document per key; currently only "featuring" ({ pricePerDay, slotsPerRegion }).
// =============================================================================

import mongoose from 'mongoose'
import { DEFAULT_SETTINGS } from '../data/directory.js'

const settingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    value: { type: Object, default: {} },
    updatedBy: { type: String, default: null },
  },
  { timestamps: true },
)

const Setting = mongoose.model('Setting', settingSchema)
export default Setting

// Featuring price per day (USD) and slots per region, with defaults
export async function featuringSettings() {
  const doc = await Setting.findOne({ key: 'featuring' }).lean()
  return { ...DEFAULT_SETTINGS, ...(doc?.value ?? {}) }
}

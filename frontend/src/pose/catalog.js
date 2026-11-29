// =============================================================================
// catalog.js — the exercise list the pages use: the built-in catalog plus the
// physio-made exercises this person may see (a physio: their own; a patient:
// the ones in their plan). Custom ones are registered with the coach so they
// can be measured, and come in the catalog's shape so pages treat them alike.
// =============================================================================

import { api } from '../api'
import { registerCustomExercises } from './angles'

export async function loadCatalog() {
  const [catalog, custom] = await Promise.all([
    api('/exercises'),
    api('/custom-exercises').catch(() => ({ exercises: [] })), // older server: built-in only
  ])
  registerCustomExercises(custom.exercises)
  return { ...catalog, exercises: [...catalog.exercises, ...custom.exercises] }
}

// =============================================================================
// exerciseSearch.js — the search behind the physio's exercise picker
// (ExercisePicker.jsx). Plain functions, no React, so they can be tested.
//
// Matching is forgiving, in every app language:
//   - case, accents and Arabic vowel marks are ignored ("genou" finds "Genou",
//     "elevation" finds "Élévation", أ/إ/آ match ا, ة matches ه, ى matches ي)
//   - every typed word must appear somewhere: the name in the app language,
//     the catalog's English name, or the joint ("knee", "genou", "ركبة", ...)
//   - names starting with what was typed come first, then the catalog order
// =============================================================================

export const JOINTS = ['shoulder', 'elbow', 'wrist', 'hand', 'hip', 'knee', 'ankle']

// Lower-case, without accents or marks, with look-alike letters unified
export function fold(text) {
  return String(text ?? '')
    .normalize('NFKD') // also splits ligatures such as Armenian "և" into "եւ"
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase()
    .replace(/[ـ]/g, '') // Arabic tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[’'`´-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// The joint an exercise moves: built-in ones say it, physio-made ones carry it
// in their measurement (backend data/customExercises.js toCatalogEntry).
export const jointOf = (ex) => ex?.primary_joint ?? ex?.measurement?.joint ?? null

// items: [{ id, name, alt: [other names], joint, jointName }]
// Returns the items that match `query` (and `joint`, when one is picked), best first.
export function searchExercises(items, query = '', joint = null) {
  const words = fold(query).split(' ').filter(Boolean)
  const ranked = []
  items.forEach((item, order) => {
    if (joint && item.joint !== joint) return
    const name = fold(item.name)
    const hay = [name, ...(item.alt ?? []).map(fold), fold(item.joint), fold(item.jointName)].join(' | ')
    if (!words.every((w) => hay.includes(w))) return
    const first = words[0]
    const rank = !first ? 2
      : name.startsWith(first) ? 0
      : name.split(' ').some((part) => part.startsWith(first)) ? 1
      : 2
    ranked.push({ item, rank, order })
  })
  return ranked.sort((a, b) => a.rank - b.rank || a.order - b.order).map((r) => r.item)
}

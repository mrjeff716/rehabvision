// =============================================================================
// tipMatch.js — which demo tip belongs to a pressed button, matched by the
// button's own (translated) label, so the real pages need no changes.
// =============================================================================

const clean = (s) => (s || '').replace(/\s+/g, ' ').trim()

// [button label, tip key]: longest labels first so "Edit exercise" never wins over a longer one
export function tipTable(t) {
  return [
    [t.tabPatients, 'tabPatients'], [t.tabCustom, 'tabCustom'], [t.demoTabPatientView, 'tabPatientView'],
    [t.editExercises, 'editExercises'], [t.showSessions, 'showSessions'], [t.removePatient, 'removePatient'],
    [t.addExercise, 'addExercise'], [t.saveExercises, 'saveExercises'], [t.refreshList, 'refresh'],
    [t.invCreate, 'invite'], [t.cxFromTemplate, 'fromTemplate'], [t.cxFromRecording, 'fromRecording'],
    [t.cxTry, 'tryCamera'], [t.demoTryAsPatient, 'tryAsPatient'], [t.cxRequest, 'suggest'], [t.copyId, 'copyId'],
  ].filter(([label]) => typeof label === 'string' && label.trim())
    .map(([label, key]) => [clean(label), key])
    .sort((a, b) => b[0].length - a[0].length)
}

// The tip for a pressed element's label: exact match, or a card whose text starts with the label
export function tipFor(table, label) {
  const l = clean(label)
  if (!l) return null
  return (table.find(([x]) => l === x) ?? table.find(([x]) => l.startsWith(x)))?.[1] ?? null
}

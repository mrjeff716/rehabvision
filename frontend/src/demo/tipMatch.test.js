import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tipFor, tipTable } from './tipMatch.js'
import { DEMO } from '../i18n/demo.js'

const labels = {
  tabPatients: 'Patients', tabCustom: 'My exercises', demoTabPatientView: 'Patient view',
  editExercises: 'Edit exercises', showSessions: 'Show sessions', removePatient: 'Remove patient',
  addExercise: 'Add exercise', saveExercises: 'Save exercises', refreshList: 'Refresh list',
  invCreate: 'Create invite', cxFromTemplate: 'From a movement template', cxFromRecording: 'Record on the body model',
  cxTry: 'Try it with my camera', demoTryAsPatient: 'Try as the patient', cxRequest: 'Suggest for the catalog', copyId: 'Copy ID',
}

test('demo tips: each button label finds its own tip', () => {
  const table = tipTable(labels)
  assert.equal(table.length, 16)
  for (const [label, key] of table) assert.equal(tipFor(table, label), key, label)
  assert.equal(tipFor(table, '  Edit exercises\n '), 'editExercises') // whitespace from icons/markup
  assert.equal(tipFor(table, 'Patients 3'), 'tabPatients')               // a tab with a badge
  assert.equal(tipFor(table, 'Patient view'), 'tabPatientView')          // not "Patients"
  assert.equal(tipFor(table, ''), null)
  assert.equal(tipFor(table, 'Something else'), null)
  assert.deepEqual(tipTable({ ...labels, copyId: undefined }).map(([, k]) => k).includes('copyId'), false)
})

test('demo tips: every language has a tip for every matched button', () => {
  const keys = tipTable(labels).map(([, k]) => k)
  for (const [lang, d] of Object.entries(DEMO)) {
    for (const k of [...keys, 'welcome']) assert.equal(typeof d.tips[k], 'string', `${lang}.${k}`)
  }
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tabToken } from './tabToken.js'

// localStorage shared by two tabs
const shared = () => {
  const m = new Map()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }
}

test('a login in another tab does not switch this tab to that account', () => {
  const storage = shared()
  storage.setItem('authToken', 'physio')
  const physioTab = tabToken(storage, 'authToken')
  const patientTab = tabToken(storage, 'authToken')
  patientTab.set('patient')
  physioTab.onStorage({ key: 'authToken', oldValue: 'physio', newValue: 'patient' })
  assert.equal(physioTab.get(), 'physio') // uploads keep the physio's token
  assert.equal(tabToken(storage, 'authToken').get(), 'patient') // a new tab / reload uses the latest login
})

test('logging out of the same account in another tab logs this tab out', () => {
  const storage = shared()
  storage.setItem('authToken', 'physio')
  const a = tabToken(storage, 'authToken')
  const b = tabToken(storage, 'authToken')
  b.set(null)
  a.onStorage({ key: 'authToken', oldValue: 'physio', newValue: null })
  assert.equal(a.get(), null)
})

test('another account logging out leaves this tab signed in', () => {
  const a = tabToken(shared(), 'authToken')
  a.set('physio')
  a.onStorage({ key: 'authToken', oldValue: 'patient', newValue: null })
  a.onStorage({ key: 'appLanguage', oldValue: 'en', newValue: null })
  assert.equal(a.get(), 'physio')
})

test('blocked storage still works for this tab', () => {
  const blocked = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') }, removeItem() {} }
  const a = tabToken(blocked, 'authToken')
  assert.equal(a.get(), null)
  a.set('x')
  assert.equal(a.get(), 'x')
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeSessionQueue } from './sessionQueue.js'

// A pretend server that stores one record per clientId, like the real one
function setup() {
  let stored = null
  const server = { records: new Map(), mode: 'ok', calls: [] }
  const send = async (path, { method, body }) => {
    server.calls.push([method, path])
    if (server.mode === 'offline') throw Object.assign(new Error('offline'), { status: 0 })
    if (server.mode === 'refuse') throw Object.assign(new Error('Invalid reps'), { status: 400 })
    if (method === 'PATCH') { Object.assign([...server.records.values()].find((r) => path.includes(r._id)), body); return { ok: true } }
    if (!server.records.has(body.clientId)) server.records.set(body.clientId, { ...body, _id: `s${server.records.size + 1}` })
    if (server.mode === 'lost-reply') { server.mode = 'ok'; throw Object.assign(new Error('offline'), { status: 0 }) }
    return { session: server.records.get(body.clientId) }
  }
  const q = makeSessionQueue({ read: () => stored, write: (v) => { stored = v }, send })
  return { q, server, set: (v) => { stored = JSON.stringify(v) } }
}

test('a lost reply is sent again with the same id: one record', async () => {
  const { q, server } = setup()
  server.mode = 'lost-reply'
  assert.equal((await q.save('u', { reps: [1] })).state, 'pending')
  assert.equal(await q.flush('u'), 1)
  assert.deepEqual([server.records.size, q.list('u').length], [1, 0])
})

test('offline: the report joins its own result, not just the newest one', async () => {
  const { q, server } = setup()
  server.mode = 'offline'
  const a = await q.save('u', { exerciseId: 'a' }); const b = await q.save('u', { exerciseId: 'b' })
  assert.equal(await q.report('u', a, { exerciseId: 'a' }, { painScore: 8 }), 'pending')
  server.mode = 'ok'
  await q.flush('u')
  assert.deepEqual([server.records.get(a.clientId).painScore, server.records.get(b.clientId).painScore], [8, undefined])
})

test('a report for a saved result survives being offline', async () => {
  const { q, server } = setup()
  const s = await q.save('u', { exerciseId: 'a' })
  server.mode = 'offline'
  assert.equal(await q.report('u', s, {}, { painScore: 3 }), 'pending')
  server.mode = 'ok'
  await q.flush('u')
  assert.equal(server.records.get(s.clientId).painScore, 3)
})

test('refused results stay visible, others go on, and other people on this device are left alone', async () => {
  const { q, server, set } = setup()
  set([{ userId: 'u', summary: { reps: [] } }, { userId: 'other', summary: {} }]) // saved by the older version, without ids
  server.mode = 'refuse'
  await q.flush('u')
  assert.equal(q.list('u')[0].failed, 'Invalid reps')
  assert.equal(q.list('other').length, 1)
  q.forget(q.list('u')[0].id)
  assert.equal(q.list('u').length, 0)
  await assert.rejects(q.save('u', {}))
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { createCoachSession } from '../src/modules/coach-session.ts'
import { invalidateSessionEpoch } from '../src/modules/auth-session.ts'
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
function fixture(t) {
  const calls = []
  const state = createCoachSession({ list: async () => [], messages: async () => [], selectModel: async () => {},
    create: (payload, requestId) => { const d = deferred(); calls.push({ ...d, payload, requestId }); return d.promise },
  })
  t.after(() => state.dispose())
  return { state, calls }
}
for (const scope of ['project:9', 'materials:1', 'scoped:project:null']) test(`${scope}: retries preserve command identity and accept one atomic snapshot`, async t => {
  const { state, calls } = fixture(t)
  const payload = { kbIds: [11], learningProjectId: 9, learningProjectVersion: 3, learningRequirements: '' }
  const pending = state.create(scope, payload)
  assert.equal(state.create(scope, payload), pending)
  payload.kbIds.push(12)
  assert.deepEqual(calls[0].payload.kbIds, [11], 'transport owns an immutable input snapshot')
  calls[0].reject(Error('offline')); await assert.rejects(pending, /offline/)
  assert.equal(state.creationPending.value, false)
  const retry = state.create(scope, { ...payload, kbIds: [11] })
  assert.equal(calls[1].requestId, calls[0].requestId)
  calls[1].resolve({ id: 42, selectedModel: { id: 7 }, selectedKbIds: '[11]' })
  assert.equal((await retry).id, 42)
  assert.equal(state.currentSessionId.value, 42)
  assert.equal(state.selectedModelId.value, 7)
  assert.deepEqual(state.messages.value, [])
  assert.equal(state.sessions.value.length, 1)
})
test('changed creation input gets a new command identity', async t => {
  const { state, calls } = fixture(t)
  const a = state.create('project:9', { learningRequirements: 'old' }); calls[0].reject(Error('offline')); await assert.rejects(a)
  const b = state.create('project:9', { learningRequirements: 'new' })
  assert.notEqual(calls[0].requestId, calls[1].requestId)
  calls[1].resolve({ id: 2 }); await b
})
for (const invalidate of ['identity', 'reset', 'open', 'dispose']) test(`${invalidate} prevents a late creation from replacing the current selection`, async t => {
  const { state, calls } = fixture(t)
  const pending = state.create('project:9', { title: 'old identity' })
  if (invalidate === 'identity') invalidateSessionEpoch()
  else if (invalidate === 'open') await state.open(8)
  else state[invalidate]()
  calls[0].resolve({ id: 99 })
  assert.equal(await pending, null)
  assert.equal(state.currentSessionId.value, invalidate === 'open' ? 8 : null)
  assert.deepEqual(state.sessions.value, [])
  assert.equal(state.creationPending.value, false)
})
test('old failed request cannot clear a new identity creation or surface its error', async t => {
  const { state, calls } = fixture(t)
  const a = state.create('project:9', { title: 'same' }); invalidateSessionEpoch()
  const b = state.create('project:9', { title: 'same' })
  assert.notEqual(calls[0].requestId, calls[1].requestId)
  calls[0].reject(Error('old error')); assert.equal(await a, null)
  assert.equal(state.creationPending.value, true)
  calls[1].resolve({ id: 2 }); await b
  assert.equal(state.currentSessionId.value, 2)
})
test('a distinct concurrent creation is not mistaken for the in-flight request', async t => {
  const { state, calls } = fixture(t)
  const first = state.create('project:9', { title: 'first' })
  assert.equal(await state.create('scoped:project:null', { title: 'second' }), null)
  assert.equal(calls.length, 1)
  calls[0].resolve({ id: 1 }); await first
})

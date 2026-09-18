import test from 'node:test'
import assert from 'node:assert/strict'
import { createCoachSession } from '../src/modules/coach-session.ts'
import { invalidateSessionEpoch } from '../src/modules/auth-session.ts'
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b }); return { promise, resolve, reject } }
async function fixture(t) {
  const reads = [], writes = []
  let initial = true
  const write = () => { const d = deferred(); writes.push(d); return d.promise }
  const state = createCoachSession({
    list: () => { if (initial) { initial = false; return Promise.resolve([{ id: 1, title: 'one' }, { id: 2, title: 'two' }]) } const d = deferred(); reads.push(d); return d.promise },
    messages: async () => [{ role: 'user', content: 'hello' }], selectModel: async () => {},
    rename: write, remove: write, clear: write,
  })
  t.after(() => state.dispose())
  await state.refresh()
  return { state, reads, writes }
}
for (const operation of ['remove', 'clear', 'rename']) test(`${operation} fences list reads before and during the mutation`, async t => {
  const { state, reads, writes } = await fixture(t)
  if (operation !== 'clear') await state.open(1)
  const before = state.refresh()
  const mutation = operation === 'rename' ? state.rename(2, 'new') : operation === 'remove' ? state.remove(2) : state.clear()
  const during = state.refresh()
  writes[0].resolve({ message: 'ok' }); assert.ok(await mutation)
  for (const read of reads) read.resolve([{ id: 1, title: 'one' }, { id: 2, title: 'two' }])
  assert.equal(await before, false); assert.equal(await during, false)
  assert.deepEqual(state.sessions.value.map(s => [s.id, s.title]), operation === 'clear' ? [] : operation === 'remove' ? [[1, 'one']] : [[1, 'one'], [2, 'new']])
  assert.equal(state.currentSessionId.value, operation === 'clear' ? null : 1)
})
test('failed deletion preserves selected conversation and history', async t => {
  const { state, writes } = await fixture(t); await state.open(1)
  const pending = state.remove(1); writes[0].reject(Error('offline'))
  await assert.rejects(pending, /offline/)
  assert.deepEqual(state.sessions.value.map(s => s.id), [1, 2]); assert.equal(state.currentSessionId.value, 1)
  assert.equal(state.messages.value.length, 1)
})
test('deleting current conversation resets history but deleting another preserves it', async t => {
  const { state, writes } = await fixture(t); await state.open(1)
  const first = state.remove(2); writes[0].resolve(); await first
  assert.equal(state.messages.value.length, 1)
  const second = state.remove(1); writes[1].resolve(); await second
  assert.equal(state.currentSessionId.value, null); assert.deepEqual(state.messages.value, [])
})
for (const change of ['identity', 'dispose']) test(`${change} discards late mutation results and errors`, async t => {
  const { state, writes } = await fixture(t)
  const pending = state.rename(2, 'old account')
  if (change === 'identity') invalidateSessionEpoch(); else state.dispose()
  writes[0].reject(Error('stale'))
  assert.equal(await pending, false)
  assert.equal(state.sessions.value.some(s => s.title === 'old account'), false)
})
test('overlapping writes are not sent concurrently', async t => {
  const { state, writes } = await fixture(t)
  const first = state.rename(2, 'new')
  assert.equal(await state.remove(2), false)
  assert.equal(writes.length, 1)
  writes[0].resolve(); await first
})

test('a fresh list after mutation is accepted and clears the pending flag', async t => {
  const { state, reads, writes } = await fixture(t)
  const pending = state.rename(2, 'new'); writes[0].resolve(); await pending
  assert.equal(state.listMutationPending.value, false)
  const fresh = state.refresh(); reads[0].resolve([{ id: 2, title: 'new' }, { id: 3, title: 'other device' }])
  assert.equal(await fresh, true); assert.equal(state.sessions.value.length, 2)
})

test('an old identity success cannot clear a new identity pending mutation', async t => {
  const { state, reads, writes } = await fixture(t)
  const old = state.clear(); invalidateSessionEpoch()
  const refresh = state.refresh(); reads[0].resolve([{ id: 9, title: 'new account' }]); await refresh
  const current = state.rename(9, 'updated')
  writes[0].resolve({ message: 'old' }); assert.equal(await old, false)
  assert.equal(state.listMutationPending.value, true)
  assert.equal(state.sessions.value[0].title, 'new account')
  writes[1].resolve(); assert.equal(await current, true)
  assert.equal(state.sessions.value[0].title, 'updated')
})

test('a list that completes during a pending rename cannot replace its target', async t => {
  const { state, reads, writes } = await fixture(t)
  const rename = state.rename(2, 'confirmed')
  const refresh = state.refresh(); reads[0].resolve([{ id: 2, title: 'stale' }])
  assert.equal(await refresh, false)
  writes[0].resolve(); await rename
  assert.deepEqual(state.sessions.value.map(s => s.title), ['one', 'confirmed'])
})


test('deletion reports the selection at confirmation, not at request start', async t => {
  const { state, writes } = await fixture(t)
  await state.open(1)
  const pending = state.remove(2)
  await state.open(2)
  writes[0].resolve()
  assert.deepEqual(await pending, { removedCurrent: true })
  assert.equal(state.currentSessionId.value, null)
})

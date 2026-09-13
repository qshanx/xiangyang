import assert from 'node:assert/strict'
import test from 'node:test'
import { createCoachSession } from '../src/modules/coach-session.ts'
import { invalidateSessionEpoch } from '../src/modules/auth-session.ts'

function deferred() {
  let resolve, reject
  const promise = new Promise((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
const original = () => [{ id: 1, selectedModel: { id: 17 }, subject: '数学', learningProjectId: 9, selectedKbIds: '[11]' }, { id: 2, selectedModel: { id: 19 } }]
async function fixture(t) {
  const lists = [], histories = [], writes = []
  const state = createCoachSession({
    list: () => { const d = deferred(); lists.push(d); return d.promise },
    messages: id => { const d = deferred(); histories.push({ ...d, id }); return d.promise },
    selectModel: (id, modelId) => { const d = deferred(); writes.push({ ...d, id, modelId }); return d.promise },
  })
  t.after(() => state.dispose())
  const refresh = state.refresh(); lists.shift().resolve(original()); await refresh
  const open = state.open(1); histories.shift().resolve([{ content: '原历史' }]); await open
  return { state, lists, histories, writes }
}

test('refresh started before model switch cannot overwrite selection or cached session', async t => {
  const { state, lists, writes } = await fixture(t)
  const refresh = state.refresh(), change = state.selectModel({ id: 18 })
  writes[0].resolve(); await change
  lists[0].resolve(original()); assert.equal(await refresh, false)
  assert.equal(state.selectedModelId.value, 18)
  assert.equal(state.sessions.value[0].selectedModel.id, 18)
})

test('refresh started during model write remains stale after completion', async t => {
  const { state, lists, writes } = await fixture(t)
  const change = state.selectModel({ id: 18 }), refresh = state.refresh()
  writes[0].resolve(); await change
  lists[0].resolve(original()); assert.equal(await refresh, false)
  assert.equal(state.selectedModelId.value, 18)
})

test('model write failure preserves previous selection and releases switch control', async t => {
  const { state, writes } = await fixture(t)
  const change = state.selectModel({ id: 18 })
  writes[0].reject(new Error('offline'))
  await assert.rejects(change, /offline/)
  assert.equal(state.selectedModelId.value, 17)
  assert.equal(state.sessions.value[0].selectedModel.id, 17)
  assert.equal(state.modelSwitchPending.value, false)
})

test('older list response cannot overwrite newer refresh', async t => {
  const { state, lists } = await fixture(t)
  const older = state.refresh(), newer = state.refresh()
  lists[1].resolve([{ id: 1, selectedModel: { id: 18 } }]); await newer
  lists[0].resolve(original()); await older
  assert.equal(state.selectedModelId.value, 18)
})

test('A history arriving after B cannot replace B messages, model or metadata', async t => {
  const { state, histories } = await fixture(t)
  const a = state.open(1), b = state.open(2)
  histories[1].resolve([{ content: 'B' }]); assert.equal(await b, true)
  histories[0].resolve([{ content: 'A' }]); assert.equal(await a, false)
  assert.equal(state.currentSessionId.value, 2)
  assert.equal(state.messages.value[0].content, 'B')
  assert.equal(state.selectedModelId.value, 19)
  assert.equal(state.sessions.value[0].learningProjectId, 9)
  assert.equal(state.sessions.value[0].selectedKbIds, '[11]')
})

test('starting a project draft invalidates old history and list', async t => {
  const { state, histories, lists } = await fixture(t)
  const history = state.open(2), list = state.refresh()
  state.reset()
  histories[0].resolve([{ content: 'late' }]); lists[0].resolve(original())
  assert.equal(await history, false); assert.equal(await list, false)
  assert.equal(state.currentSessionId.value, null)
  assert.deepEqual(state.messages.value, [])
  assert.equal(state.sessionHistoryState.value, 'ready')
})

test('history failure blocks sending state until successful retry', async t => {
  const { state, histories } = await fixture(t)
  const first = state.open(2); histories[0].reject(new Error('offline'))
  await assert.rejects(first, /offline/)
  assert.equal(state.sessionHistoryState.value, 'failed')
  const retry = state.open(2); histories[1].resolve([{ content: 'restored' }]); await retry
  assert.equal(state.sessionHistoryState.value, 'ready')
})

test('late failure from a previous conversation does not report current history failure', async t => {
  const { state, histories } = await fixture(t)
  const a = state.open(1), b = state.open(2)
  histories[1].resolve([]); await b
  histories[0].reject(new Error('stale'))
  assert.equal(await a, false)
  assert.equal(state.sessionHistoryState.value, 'ready')
})

test('model choice during history loading survives history completion', async t => {
  const { state, histories, writes } = await fixture(t)
  const history = state.open(1), change = state.selectModel({ id: 18 })
  writes[0].resolve(); await change
  histories[0].resolve([]); await history
  assert.equal(state.selectedModelId.value, 18)
})

test('identity change clears old account state and rejects in-flight results', async t => {
  const { state, histories, lists, writes } = await fixture(t)
  const history = state.open(1), list = state.refresh(), model = state.selectModel({ id: 18 })
  invalidateSessionEpoch()
  histories[0].resolve([{ content: 'private' }]); lists[0].resolve(original()); writes[0].resolve()
  assert.deepEqual(await Promise.all([history, list, model]), [false, false, false])
  assert.deepEqual(state.sessions.value, []); assert.deepEqual(state.messages.value, [])
  assert.equal(state.currentSessionId.value, null); assert.equal(state.selectedModelId.value, null)
})

test('dispose prevents late mutation and unsubscribes account listener', async t => {
  const { state, histories } = await fixture(t)
  const history = state.open(2)
  state.dispose(); histories[0].resolve([{ content: 'late' }])
  assert.equal(await history, false)
  assert.deepEqual(state.messages.value, [])
})

test('draft model selection needs no write and invalidates old refresh', async t => {
  const { state, lists, writes } = await fixture(t)
  state.reset()
  const refresh = state.refresh()
  await state.selectModel({ id: 18 })
  lists[0].resolve(original()); assert.equal(await refresh, false)
  assert.equal(writes.length, 0); assert.equal(state.selectedModelId.value, 18)
})

test('missing selected session clears history; failed list preserves existing data', async t => {
  const { state, lists } = await fixture(t)
  const failed = state.refresh(); lists[0].reject(new Error('offline'))
  await assert.rejects(failed, /offline/)
  assert.equal(state.messages.value[0].content, '原历史')
  const refresh = state.refresh(); lists[1].resolve([]); await refresh
  assert.equal(state.currentSessionId.value, null); assert.deepEqual(state.messages.value, [])
})

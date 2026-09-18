import test from 'node:test'
import assert from 'node:assert/strict'
import { createCoachSession } from '../src/modules/coach-session.ts'
import { createWrongQuestionStream } from '../src/modules/wrong-question-stream.ts'
import { beginSessionTransition, completeSessionTransition, invalidateSessionEpoch } from '../src/modules/auth-session.ts'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => 'synthetic-token' } })
Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: () => null } })
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes }); return { promise, resolve } }
const frame = (event, value) => new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(value)}\n\n`)

function fixture(t) {
  const history = deferred(), list = deferred(), write = deferred(), started = deferred()
  let delayed = false, cancelled = 0, signal
  const rows = [{ id: 1, selectedModel: { id: 17 } }, { id: 2, selectedModel: { id: 18 } }]
  const coach = createCoachSession({
    list: () => delayed ? list.promise : Promise.resolve(rows),
    messages: () => delayed ? history.promise : Promise.resolve([{ content: 'current identity' }]),
    selectModel: () => write.promise,
  })
  const source = new ReadableStream({
    start(controller) { controller.enqueue(frame('delta', { content: 'partial reply' })) },
    cancel() { cancelled++ },
  })
  let response = new Response(source)
  const stream = createWrongQuestionStream('/synthetic', async (_, options) => { signal = options.signal; return response })
  t.after(() => { coach.dispose(); stream.dispose(); invalidateSessionEpoch() })
  return { coach, stream, history, list, write, started, rows,
    delay(value) { delayed = value },
    respond(value) { response = new Response(frame('done', value)) },
    get cancelled() { return cancelled }, get signal() { return signal },
  }
}

test('one identity transition invalidates both coach histories/model writes and the live wrongbook stream', async t => {
  const f = fixture(t)
  await f.coach.refresh(); await f.coach.open(1)
  f.delay(true)
  const history = f.coach.open(2), list = f.coach.refresh(), model = f.coach.selectModel({ id: 19 })
  const progress = []
  const pending = f.stream.run(async () => ({ requestId: 'joint-test' }), event => { progress.push(event); f.started.resolve() })
  const rejected = assert.rejects(pending, error => error.kind === 'cancelled')
  await f.started.promise
  const transition = beginSessionTransition()
  await rejected
  f.history.resolve([{ content: 'old identity' }]); f.list.resolve(f.rows); f.write.resolve()
  assert.deepEqual(await Promise.all([history, list, model]), [false, false, false])
  assert.deepEqual(f.coach.messages.value, [])
  assert.deepEqual(f.coach.sessions.value, [])
  assert.equal(f.coach.selectedModelId.value, null)
  assert.equal(f.coach.modelSwitchPending.value, false)
  assert.equal(f.signal.aborted, true)
  assert.equal(f.cancelled, 1)
  assert.equal(progress.length, 1)
  assert.equal(completeSessionTransition(transition, () => {}), true)
  f.delay(false)
  await f.coach.refresh(); await f.coach.open(1)
  assert.equal(f.coach.messages.value[0].content, 'current identity')
  f.respond({ wrongQuestionId: 3, conversation: { revision: 1 } })
  assert.equal((await f.stream.run(async () => ({}), () => {})).wrongQuestionId, 3)
})

for (const disposed of ['coach', 'stream']) test(`disposing ${disposed} leaves the other module's identity listener active`, async t => {
  const f = fixture(t)
  await f.coach.refresh(); await f.coach.open(1)
  const pending = f.stream.run(async () => ({}), () => f.started.resolve())
  const rejected = assert.rejects(pending, error => error.kind === 'cancelled')
  await f.started.promise
  f[disposed].dispose()
  invalidateSessionEpoch()
  await rejected
  if (disposed === 'stream') assert.deepEqual(f.coach.sessions.value, [])
  else assert.equal(f.signal.aborted, true)
  assert.equal(f.cancelled, 1)
})

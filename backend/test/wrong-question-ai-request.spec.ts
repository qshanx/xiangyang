import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { WrongQuestionAiRequest } from '../src/student/wrong-question-ai-request'
import { WrongQuestionAnalysisUnavailableError, canTryNextWrongQuestionModel } from '../src/student/wrong-question-ai-errors'
import { encrypt } from '../src/common/crypto.util'

process.env.ENCRYPTION_KEY ||= 'synthetic-request-contract-key'
const request = { model: { id: 1, provider: 'test', modelCode: 'test', encryptedApiKey: encrypt('synthetic-credential') },
  messages: [{ role: 'user' as const, content: 'synthetic' }], maxTokens: 40, temperature: 0.3, purpose: 'guidance' as const }
const flush = () => new Promise<void>(resolve => setImmediate(resolve))

for (const route of ['gateway', 'compatibility']) {
  function fixture(content?: string, done = false, delay = 0) {
    let signal: AbortSignal | undefined, closed = 0
    const bytes = new TextEncoder()
    const module = new WrongQuestionAiRequest(
      { get: () => ({ supportsStreaming: () => true,
        buildStreamRequest: () => ({ url: 'https://synthetic.invalid', method: 'POST', headers: {}, body: {} }),
        parseStreamLine: (line: string) => line === 'done' ? { done: true } : line ? { content: line } : null,
      }) } as any,
      { stream: async function* (input: any) {
        signal = input.signal
        try {
          if (delay) await new Promise(resolve => setTimeout(resolve, delay))
          if (content) yield { content }
          if (done) return
          await new Promise((_, reject) => {
            if (signal!.aborted) reject(signal!.reason)
            else signal!.addEventListener('abort', () => reject(signal!.reason), { once: true })
          })
        } finally { closed++ }
      } } as any,
      { resolve: () => route === 'gateway' ? 'test-alias' : null } as any,
      async (_, options) => {
        signal = options!.signal ?? undefined
        let emitTimer: ReturnType<typeof setTimeout> | undefined
        const stream = new ReadableStream({
          start(controller) {
            const emit = () => {
              if (content) controller.enqueue(bytes.encode(content + '\n'))
              if (done) controller.enqueue(bytes.encode('done\n'))
            }
            if (delay) emitTimer = setTimeout(emit, delay)
            else emit()
          }, cancel() { clearTimeout(emitTimer); closed++ },
        })
        return new Response(stream)
      },
    )
    return { module, get signal() { return signal }, get closed() { return closed } }
  }
  for (const phase of ['before-content', 'after-content']) test(`${route}: cancellation ${phase} aborts transport and closes the stream`, async () => {
    const f = fixture(phase === 'after-content' ? 'partial' : undefined)
    const cancel = new AbortController()
    const iterator = f.module.stream({ ...request, signal: cancel.signal })[Symbol.asyncIterator]()
    if (phase === 'after-content') assert.equal((await iterator.next()).value, 'partial')
    const next = iterator.next()
    const rejected = assert.rejects(next, { name: 'AbortError' })
    await flush(); cancel.abort(); await rejected; await flush()
    assert.equal(f.signal?.aborted, true)
    assert.equal(f.closed, 1)
  })
  test(`${route}: successful terminal closes without waiting for remote EOF`, async () => {
    const f = fixture('answer', true), chunks: string[] = []
    for await (const chunk of f.module.stream(request)) chunks.push(chunk)
    await flush()
    assert.deepEqual(chunks, ['answer']); assert.equal(f.closed, 1)
  })
  test(`${route}: recognition first-content deadline is enforced`, async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const f = fixture()
    const next = f.module.stream({ ...request, purpose: 'recognition' })[Symbol.asyncIterator]().next()
    const rejected = assert.rejects(next, (error: any) => error.failure === 'first_content_timeout')
    await flush(); t.mock.timers.tick(15_000); await rejected; await flush()
    assert.equal(f.signal?.aborted, true); assert.equal(f.closed, 1)
  })
  test(`${route}: guidance accepts a first answer after the former 12-second cutoff`, async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const f = fixture('answer', true, 20_000)
    const pending = (async () => {
      const chunks: string[] = []
      for await (const chunk of f.module.stream(request)) chunks.push(chunk)
      return chunks
    })()
    const result = assert.doesNotReject(async () => assert.deepEqual(await pending, ['answer']))
    await flush(); t.mock.timers.tick(20_000); await result; await flush()
    assert.equal(f.closed, 1)
  })
  test(`${route}: silent guidance still aborts at the total deadline`, async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const f = fixture()
    const pending = f.module.stream(request)[Symbol.asyncIterator]().next()
    const rejected = assert.rejects(pending, (error: any) => error.failure === 'timeout')
    await flush(); t.mock.timers.tick(90_000); await rejected; await flush()
    assert.equal(f.signal?.aborted, true); assert.equal(f.closed, 1)
  })
  test(`${route}: total deadline survives receipt of the first content`, async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const f = fixture('partial'), iterator = f.module.stream(request)[Symbol.asyncIterator]()
    assert.equal((await iterator.next()).value, 'partial')
    const next = iterator.next(), rejected = assert.rejects(next, (error: any) => error.failure === 'timeout')
    await flush(); t.mock.timers.tick(90_000); await rejected; await flush()
    assert.equal(f.signal?.aborted, true); assert.equal(f.closed, 1)
  })
}

test('guidance legacy completion receives the same cancellation lifecycle', async () => {
  let signal: AbortSignal | undefined
  const cancel = new AbortController()
  const module = new WrongQuestionAiRequest({} as any, {} as any, { resolve: () => null } as any, async () => { throw Error('unexpected') },
    { completeWithModelMessages: async (_id, _messages, _tokens, _temperature, _code, received) => {
      signal = received
      return new Promise((_, reject) => signal!.addEventListener('abort', () => reject(signal!.reason), { once: true }))
    } })
  const pending = module.complete({ ...request, signal: cancel.signal })
  const rejected = assert.rejects(pending, { name: 'AbortError' })
  cancel.abort(); await rejected
  assert.equal(signal?.aborted, true)
})

test('retry classification preserves terminal failures and stops after visible content', () => {
  for (const failure of ['invalid_response', 'invalid_provider_response', 'empty_content', 'incomplete_stream', 'unauthorized', 'request_failed']) {
    assert.equal(canTryNextWrongQuestionModel(new WrongQuestionAnalysisUnavailableError('synthetic', failure)), false)
  }
  for (const failure of ['timeout', 'first_content_timeout', 'upstream_timeout', 'upstream_unavailable']) {
    const error = new WrongQuestionAnalysisUnavailableError('synthetic', failure)
    assert.equal(canTryNextWrongQuestionModel(error), true)
    assert.equal(canTryNextWrongQuestionModel(error, 'partial'), false)
    assert.equal(canTryNextWrongQuestionModel(error, '', AbortSignal.abort()), false)
  }
  for (const status of [400, 401, 403]) assert.equal(canTryNextWrongQuestionModel(new WrongQuestionAnalysisUnavailableError('synthetic', 'upstream_http', status)), false)
  for (const status of [429, 502, 503]) assert.equal(canTryNextWrongQuestionModel(new WrongQuestionAnalysisUnavailableError('synthetic', 'upstream_http', status)), true)
  assert.equal(canTryNextWrongQuestionModel(Error('unknown')), false)
})

test('caller break releases an upstream iterator without another read', async () => {
  let closed = 0, signal: AbortSignal | undefined
  const module = new WrongQuestionAiRequest({} as any, { stream: async function* (input: any) {
    signal = input.signal
    try { yield { content: 'first' }; throw Error('must not request another chunk') }
    finally { closed++ }
  } } as any, { resolve: () => 'gateway' } as any, async () => { throw Error('unexpected') })
  for await (const content of module.stream(request)) { assert.equal(content, 'first'); break }
  await flush()
  assert.equal(signal?.aborted, true); assert.equal(closed, 1)
})

test('compatibility stream EOF without its completion frame is not successful', async () => {
  const module = new WrongQuestionAiRequest({ get: () => ({ supportsStreaming: () => true,
    buildStreamRequest: () => ({ url: 'https://synthetic.invalid', method: 'POST', headers: {}, body: {} }),
    parseStreamLine: (content: string) => ({ content }),
  }) } as any, {} as any, { resolve: () => null } as any, async () => new Response('partial\n'))
  const chunks: string[] = []
  await assert.rejects(async () => { for await (const content of module.stream(request)) chunks.push(content) }, (error: any) => error.failure === 'incomplete_stream')
  assert.deepEqual(chunks, ['partial'])
})

test('original recognition stream keeps its existing EOF semantics', async () => {
  const module = new WrongQuestionAiRequest({ get: () => ({ supportsStreaming: () => true,
    buildStreamRequest: () => ({ url: 'https://synthetic.invalid', method: 'POST', headers: {}, body: {} }),
    parseStreamLine: (content: string) => ({ content }),
  }) } as any, {} as any, { resolve: () => null } as any, async () => new Response('recognized-card\n'))
  const chunks: string[] = []
  for await (const content of module.stream({ ...request, purpose: 'recognition' })) chunks.push(content)
  assert.deepEqual(chunks, ['recognized-card'])
})

test('empty gateway stream is a terminal empty-content failure', async () => {
  const module = new WrongQuestionAiRequest({} as any, { stream: async function* () {} } as any,
    { resolve: () => 'gateway' } as any, async () => { throw Error('unexpected') })
  await assert.rejects(module.stream(request)[Symbol.asyncIterator]().next(), (error: any) => error.failure === 'empty_content')
})

test('completion deadline aborts an in-flight gateway request', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let signal: AbortSignal | undefined
  const module = new WrongQuestionAiRequest({} as any, { complete: async (input: any) => {
    signal = input.signal
    return new Promise((_, reject) => signal!.addEventListener('abort', () => reject(signal!.reason), { once: true }))
  } } as any, { resolve: () => 'gateway' } as any, async () => { throw Error('unexpected') })
  const pending = module.complete(request), rejected = assert.rejects(pending, (error: any) => error.failure === 'timeout')
  t.mock.timers.tick(90_000); await rejected
  assert.equal(signal?.aborted, true)
})

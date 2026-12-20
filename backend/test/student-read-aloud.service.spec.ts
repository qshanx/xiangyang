import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentReadAloudService } from '../src/student/student-read-aloud.service'
import { HttpException } from '@nestjs/common'
import { HttpSpeechSynthesisAdapter } from '../src/learning-core/adapters/ai-gateway/http-speech-synthesis.adapter'

test('student read-aloud resolves only the owned assistant English paragraph', async () => {
  let query: any
  let spoken: any
  const service = new StudentReadAloudService({
    chatMessage: {
      findFirst: async (input: any) => {
        query = input
        return {
          content: '注意 watches 的结尾。\n\nMy brother watches TV after dinner.\n\n[AI_COACH_QUESTION]{"answer":"hidden"}',
          createdAt: new Date('2026-09-19T08:00:00.000Z'),
        }
      },
    },
  }, {
    synthesize: async (request: any) => {
      spoken = request
      return { audio: new Uint8Array([1, 2]), contentType: 'audio/mpeg' }
    },
  })

  const result = await service.synthesize(7, 31, {
    sourceType: 'assistant_message',
    sourceRef: 'chat-message:81',
    readableBlockRef: 'english-block:0',
    contentVersion: '2026-09-19T08:00:00.000Z',
  })

  assert.deepEqual(query.where, { id: 81, sessionId: 31, role: 'assistant', session: { userId: 7 } })
  assert.match(spoken.requestId, /^[a-f0-9-]{36}$/)
  assert.deepEqual({ text: spoken.text, locale: spoken.locale }, {
    text: 'My brother watches TV after dinner.',
    locale: 'en-GB',
  })
  assert.deepEqual([...result.audio], [1, 2])
  assert.match(result.etag, /^[a-f0-9]{64}$/)
})

test('student read-aloud rejects a stale content version before it calls speech', async () => {
  const service = new StudentReadAloudService({
    chatMessage: {
      findFirst: async () => ({ content: 'She goes to school every day.', createdAt: new Date('2026-09-19T08:00:00.000Z') }),
    },
  }, {
    synthesize: async () => { throw new Error('must not call speech') },
  })

  await assert.rejects(
    () => service.synthesize(7, 31, {
      sourceType: 'assistant_message',
      sourceRef: 'chat-message:81',
      readableBlockRef: 'english-block:0',
      contentVersion: '2026-09-19T07:00:00.000Z',
    }),
    (error: unknown) => error instanceof HttpException
      && error.getStatus() === 409
      && (error.getResponse() as { code?: string }).code === 'read_aloud_content_stale',
  )
})

test('student read-aloud exposes visible English blocks without sending links, code, formulas, or hidden answers to speech', async () => {
  const service = new StudentReadAloudService({
    chatMessage: {
      findFirst: async () => ({
        content: [
          "[xy1-scene-inline]: #xy '" + JSON.stringify({ type: 'scene', title: 'Distance over time.', views: [{ marks: [['point', 1, 2]] }] }) + "'",
          '',
          '这里使用一般现在时：\nShe goes to school every day.',
          '',
          '- He stays at home.',
          '- Read [this lesson](https://example.com/lesson).',
          '',
          '`const answer = 42` and $x + y = 3$ must stay silent.',
          '',
          '[AI_COACH_ANSWER]Hidden answer.[/AI_COACH_ANSWER]',
        ].join('\n'),
        createdAt: new Date('2026-09-19T08:00:00.000Z'),
      }),
    },
  }, { synthesize: async () => { throw new Error('must not synthesize') } })

  const result = await service.readableBlocks(7, 31, 'chat-message:81', '2026-09-19T08:00:00.000Z')

  assert.deepEqual(result.blocks, [
    { id: 'english-block:0', displayText: '这里使用一般现在时： She goes to school every day.', text: 'She goes to school every day.' },
    { id: 'english-block:1', displayText: 'He stays at home.', text: 'He stays at home.' },
    { id: 'english-block:2', displayText: 'Read this lesson.', text: 'Read this lesson.' },
  ])
})

test('student read-aloud reuses one authorized synthesis for sequential and concurrent requests', async () => {
  let calls = 0
  let release: (() => void) | undefined
  const waiting = new Promise<void>(resolve => { release = resolve })
  const service = new StudentReadAloudService({
    chatMessage: {
      findFirst: async () => ({ content: 'She goes to school every day.', createdAt: new Date('2026-09-19T08:00:00.000Z') }),
    },
  }, {
    synthesize: async () => {
      calls += 1
      await waiting
      return { audio: new Uint8Array([1, 2]), contentType: 'audio/mpeg' }
    },
  })
  const request = {
    sourceType: 'assistant_message', sourceRef: 'chat-message:81', readableBlockRef: 'english-block:0', contentVersion: '2026-09-19T08:00:00.000Z',
  }

  const first = service.synthesize(7, 31, request)
  const second = service.synthesize(7, 31, request)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(calls, 1)
  release!()
  await Promise.all([first, second])
  await service.synthesize(7, 31, request)
  assert.equal(calls, 1)
})

test('student read-aloud lets one waiter cancel without cancelling the shared synthesis', async () => {
  let calls = 0
  let release: (() => void) | undefined
  const waiting = new Promise<void>(resolve => { release = resolve })
  const service = new StudentReadAloudService({
    chatMessage: {
      findFirst: async () => ({ content: 'She goes to school every day.', createdAt: new Date('2026-09-19T08:00:00.000Z') }),
    },
  }, {
    synthesize: async () => {
      calls += 1
      await waiting
      return { audio: new Uint8Array([1, 2]), contentType: 'audio/mpeg' }
    },
  })
  const request = {
    sourceType: 'assistant_message', sourceRef: 'chat-message:81', readableBlockRef: 'english-block:0', contentVersion: '2026-09-19T08:00:00.000Z',
  }
  const terminalLogs: any[] = []
  ;(service as any).logger.log = (value: string) => {
    const entry = JSON.parse(value)
    if (entry.event === 'read_aloud_wait_finished') terminalLogs.push(entry)
  }
  const firstWaiter = new AbortController()

  const first = service.synthesize(7, 31, request, { signal: firstWaiter.signal, requestId: 'waiter-one' })
  const second = service.synthesize(7, 31, request, { requestId: 'waiter-two' })
  firstWaiter.abort()

  await assert.rejects(first, { name: 'AbortError' })
  assert.equal(calls, 1)
  release!()
  assert.deepEqual([...(await second).audio], [1, 2])
  assert.equal(calls, 1)
  assert.deepEqual(terminalLogs.map(entry => ({ requestId: entry.requestId, outcome: entry.outcome, cacheStatus: entry.cacheStatus })), [
    { requestId: 'waiter-one', outcome: 'cancelled', cacheStatus: 'miss' },
    { requestId: 'waiter-two', outcome: 'success', cacheStatus: 'shared_wait' },
  ])
  assert.equal(terminalLogs.some(entry => JSON.stringify(entry).includes('She goes to school')), false)
})

test('student read-aloud removes failed shared tasks so a retry starts a fresh synthesis', async () => {
  let calls = 0
  const service = new StudentReadAloudService({
    chatMessage: {
      findFirst: async () => ({ content: 'She goes to school every day.', createdAt: new Date('2026-09-19T08:00:00.000Z') }),
    },
  }, {
    synthesize: async () => {
      calls += 1
      if (calls === 1) throw new Error('temporary failure')
      return { audio: new Uint8Array([3, 4]), contentType: 'audio/mpeg' }
    },
  })
  const request = {
    sourceType: 'assistant_message', sourceRef: 'chat-message:81', readableBlockRef: 'english-block:0', contentVersion: '2026-09-19T08:00:00.000Z',
  }

  await assert.rejects(() => service.synthesize(7, 31, request))
  assert.deepEqual([...(await service.synthesize(7, 31, request)).audio], [3, 4])
  assert.equal(calls, 2)
})

test('student read-aloud never caches corrupted WAV returned by its HTTP speech adapter', async () => {
  let calls = 0
  const validWav = serviceTestWav([3, 0])
  const adapter = new HttpSpeechSynthesisAdapter({
    baseUrl: 'https://gateway.example.com', accessSecret: 'gateway-access-secret', modelAlias: 'student-en-gb',
  }, async () => {
    calls += 1
    const audio = calls === 1 ? validWav.subarray(0, validWav.length - 1) : validWav
    return new Response(audio, { status: 200, headers: { 'content-type': 'audio/wav' } })
  })
  const service = new StudentReadAloudService({
    chatMessage: {
      findFirst: async () => ({ content: 'She goes to school every day.', createdAt: new Date('2026-09-19T08:00:00.000Z') }),
    },
  }, adapter)
  const request = {
    sourceType: 'assistant_message', sourceRef: 'chat-message:81', readableBlockRef: 'english-block:0', contentVersion: '2026-09-19T08:00:00.000Z',
  }

  await assert.rejects(() => service.synthesize(7, 31, request), (error: any) => error.code === 'invalid_gateway_response')
  assert.deepEqual([...(await service.synthesize(7, 31, request)).audio], [...validWav])
  await service.synthesize(7, 31, request)
  assert.equal(calls, 2, 'the corrupt result is not cached, while the later valid result is cached')
})

test('shared synthesis deadline aborts upstream and evicts a hung task independently of its waiters', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] })
  let calls = 0
  let upstreamSignal: AbortSignal | undefined
  let finishOld: ((value: any) => void) | undefined
  const service = new StudentReadAloudService({
    chatMessage: { findFirst: async () => ({ content: 'She goes to school every day.', createdAt: new Date('2026-09-19T08:00:00.000Z') }) },
  }, {
    synthesize: async request => {
      calls += 1
      if (calls > 1) return { audio: new Uint8Array([2]), contentType: 'audio/mpeg' }
      upstreamSignal = request.signal
      return new Promise(resolve => { finishOld = resolve })
    },
  })
  const request = { sourceType: 'assistant_message', sourceRef: 'chat-message:81', readableBlockRef: 'english-block:0', contentVersion: '2026-09-19T08:00:00.000Z' }
  const waiter = new AbortController()
  const first = service.synthesize(7, 31, request, { signal: waiter.signal })
  const second = service.synthesize(7, 31, request)
  const firstResult = assert.rejects(first, { name: 'AbortError' })
  const secondResult = assert.rejects(second, (error: any) => error.code === 'upstream_timeout')
  await new Promise(resolve => setImmediate(resolve))
  waiter.abort()
  await firstResult
  assert.equal(upstreamSignal?.aborted, false)
  context.mock.timers.tick(28_000)
  await secondResult
  assert.equal(upstreamSignal?.aborted, true)
  assert.equal(calls, 1)
  assert.deepEqual([...(await service.synthesize(7, 31, request)).audio], [2])
  finishOld!({ audio: new Uint8Array([1]), contentType: 'audio/mpeg' })
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual([...(await service.synthesize(7, 31, request)).audio], [2])
  assert.equal(calls, 2, 'late old task completion cannot replace the fresh cached result')
})

function serviceTestWav(data: number[]) {
  const output = Buffer.alloc(44 + data.length)
  output.write('RIFF', 0)
  output.writeUInt32LE(36 + data.length, 4)
  output.write('WAVEfmt ', 8)
  output.writeUInt32LE(16, 16)
  output.writeUInt16LE(1, 20)
  output.writeUInt16LE(1, 22)
  output.writeUInt32LE(24_000, 24)
  output.writeUInt32LE(48_000, 28)
  output.writeUInt16LE(2, 32)
  output.writeUInt16LE(16, 34)
  output.write('data', 36)
  output.writeUInt32LE(data.length, 40)
  Buffer.from(data).copy(output, 44)
  return new Uint8Array(output)
}

import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import {
  ChatCompletionError,
  type ChatCompletionRequest,
} from '../src/learning-core/ports/chat-completion.port'
import { HttpChatCompletionAdapter } from '../src/learning-core/adapters/ai-gateway/http-chat-completion.adapter'
import { InMemoryChatCompletionAdapter } from '../src/learning-core/adapters/in-memory/in-memory-chat-completion.adapter'
import { ChatGatewayRouting, wrongQuestionGatewayRoutingFromEnv } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { HttpSpeechSynthesisAdapter } from '../src/learning-core/adapters/ai-gateway/http-speech-synthesis.adapter'
import { LlmService } from '../src/rag/llm.service'

const request: ChatCompletionRequest = {
  modelAlias: 'teacher-primary',
  messages: [
    { role: 'system', content: '只依据教材回答。' },
    { role: 'user', content: '二元一次方程组怎么解？' },
  ],
  maxTokens: 2048,
  temperature: 0,
  topP: 1,
}

test('HTTP Chat Adapter sends only a business alias and generation inputs to AI Gateway', async () => {
  let capturedUrl = ''
  let capturedOptions: RequestInit | undefined
  const adapter = new HttpChatCompletionAdapter({
    baseUrl: 'https://gateway.example.com/ai-gateway/',
    accessSecret: 'gateway-access-secret',
    timeoutMs: 1234,
  }, async (url, options) => {
    capturedUrl = url
    capturedOptions = options
    return new Response(JSON.stringify({
      choices: [{ message: { content: '先把一个未知数表示出来。[S1]' } }],
    }), { status: 200, headers: { 'content-type': 'application/json' } })
  })

  const result = await adapter.complete(request)

  assert.deepEqual(result, { content: '先把一个未知数表示出来。[S1]' })
  assert.equal(capturedUrl, 'https://gateway.example.com/ai-gateway/v1/chat/completions')
  assert.deepEqual(capturedOptions?.headers, {
    'Content-Type': 'application/json',
    Authorization: 'Bearer gateway-access-secret',
  })
  const body: any = JSON.parse(String(capturedOptions?.body))
  assert.deepEqual(body, {
    model: 'teacher-primary',
    messages: request.messages,
    max_tokens: 2048,
    temperature: 0,
    top_p: 1,
    stream: false,
  })
  assert.equal('apiKey' in body, false)
  assert.equal('providerKey' in body, false)
  assert.equal('provider' in body, false)
  assert.equal('endpoint' in body, false)
})

test('HTTP Speech Adapter sends only a visible English block and a gateway model alias', async () => {
  let capturedUrl = ''
  let capturedOptions: RequestInit | undefined
  const adapter = new HttpSpeechSynthesisAdapter({
    baseUrl: 'https://gateway.example.com/ai-gateway/',
    accessSecret: 'gateway-access-secret',
    modelAlias: 'student-en-gb',
  }, async (url, options) => {
    capturedUrl = url
    capturedOptions = options
    return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'audio/mpeg' } })
  })

  const taskController = new AbortController()
  const result = await adapter.synthesize({
    text: 'My brother watches TV after dinner.',
    locale: 'en-GB',
    requestId: 'speech-task-1',
    signal: taskController.signal,
  })

  assert.equal(capturedUrl, 'https://gateway.example.com/ai-gateway/v1/audio/speech')
  assert.equal(capturedOptions?.signal, taskController.signal)
  assert.deepEqual(capturedOptions?.headers, {
    'Content-Type': 'application/json',
    Authorization: 'Bearer gateway-access-secret',
    'X-Correlation-ID': 'speech-task-1',
  })
  assert.deepEqual(JSON.parse(String(capturedOptions?.body)), {
    model: 'student-en-gb',
    input: 'My brother watches TV after dinner.',
    locale: 'en-GB',
    response_format: 'mp3',
  })
  assert.deepEqual([...result.audio], [1, 2, 3])
  assert.equal(result.contentType, 'audio/mpeg')
})

test('HTTP Speech Adapter preserves timeout, rate-limit, and configuration failures', async () => {
  const request = { text: 'Read this sentence.', locale: 'en-GB' as const, requestId: 'speech-task-2' }
  const cases: Array<{ status: number; gatewayCode: string; expected: string; retryAfter?: string }> = [
    { status: 504, gatewayCode: 'upstream_timeout', expected: 'upstream_timeout' },
    { status: 429, gatewayCode: 'upstream_rate_limited', expected: 'upstream_rate_limited', retryAfter: '12' },
    { status: 401, gatewayCode: 'unauthorized', expected: 'speech_not_configured' },
    { status: 503, gatewayCode: 'speech_not_configured', expected: 'speech_not_configured' },
    { status: 502, gatewayCode: 'unsupported_audio_format', expected: 'unsupported_audio_format' },
  ]

  for (const item of cases) {
    const adapter = new HttpSpeechSynthesisAdapter({
      baseUrl: 'https://gateway.example.com', accessSecret: 'gateway-access-secret', modelAlias: 'student-en-gb', timeoutMs: 28_000,
    }, async () => new Response(JSON.stringify({ error: { code: item.gatewayCode, message: 'provider detail must not escape' } }), {
      status: item.status,
      headers: item.retryAfter ? { 'Retry-After': item.retryAfter } : undefined,
    }))

    await assert.rejects(() => adapter.synthesize(request), (error: any) => {
      assert.equal(error.code, item.expected)
      assert.equal(error.retryAfterSeconds, item.retryAfter ? Number(item.retryAfter) : undefined)
      assert.doesNotMatch(error.message, /provider detail/)
      return true
    })
  }
})

test('HTTP Speech Adapter classifies its own deadline as a timeout', async () => {
  const adapter = new HttpSpeechSynthesisAdapter({
    baseUrl: 'https://gateway.example.com', accessSecret: 'gateway-access-secret', modelAlias: 'student-en-gb', timeoutMs: 28_000,
  }, async () => { throw Object.assign(new Error('aborted'), { name: 'AbortError' }) })

  await assert.rejects(
    () => adapter.synthesize({ text: 'Read this sentence.', locale: 'en-GB', requestId: 'speech-task-3' }),
    (error: any) => error.code === 'upstream_timeout',
  )
})

test('HTTP Speech Adapter rejects unsupported and corrupted audio before returning success', async () => {
  const request = { text: 'Read this sentence.', locale: 'en-GB' as const, requestId: 'speech-task-audio-validation' }
  const validWav = testWav([1, 0])
  const cases = [
    { contentType: 'audio/ogg', audio: validWav, expected: 'unsupported_audio_format' },
    { contentType: 'audio/wav', audio: new Uint8Array(Buffer.from('not-a-wav')), expected: 'invalid_gateway_response' },
    { contentType: 'audio/wav', audio: validWav.subarray(0, validWav.length - 1), expected: 'invalid_gateway_response' },
  ]

  for (const item of cases) {
    const adapter = new HttpSpeechSynthesisAdapter({
      baseUrl: 'https://gateway.example.com', accessSecret: 'gateway-access-secret', modelAlias: 'student-en-gb',
    }, async () => new Response(item.audio, { status: 200, headers: { 'content-type': item.contentType } }))
    await assert.rejects(() => adapter.synthesize(request), (error: any) => error.code === item.expected)
  }
})

test('HTTP Chat Adapter maps Gateway timeout and model errors to stable codes', async () => {
  const timeoutAdapter = new HttpChatCompletionAdapter({
    baseUrl: 'https://gateway.example.com',
    accessSecret: 'gateway-access-secret',
  }, async () => new Response(JSON.stringify({
    error: { code: 'upstream_timeout', message: 'Upstream request timed out' },
  }), { status: 504 }))
  const missingModelAdapter = new HttpChatCompletionAdapter({
    baseUrl: 'https://gateway.example.com',
    accessSecret: 'gateway-access-secret',
  }, async () => new Response(JSON.stringify({
    error: { code: 'model_not_available', message: 'Unknown model alias' },
  }), { status: 400 }))

  await assert.rejects(
    () => timeoutAdapter.complete(request),
    (error: unknown) => {
      assert.ok(error instanceof ChatCompletionError)
      assert.equal(error.code, 'upstream_timeout')
      return true
    },
  )
  await assert.rejects(
    () => missingModelAdapter.complete(request),
    (error: unknown) => {
      assert.ok(error instanceof ChatCompletionError)
      assert.equal(error.code, 'model_not_available')
      return true
    },
  )
})

test('HTTP Chat Adapter streams Gateway deltas using only the business alias', async () => {
  let capturedBody: any = null
  const adapter = new HttpChatCompletionAdapter({
    baseUrl: 'https://gateway.example.com',
    accessSecret: 'gateway-access-secret',
  }, async (_url, options) => {
    capturedBody = JSON.parse(String(options?.body))
    return new Response([
      'data: {"choices":[{"delta":{"content":"先看"}}]}',
      '',
      'data: {"choices":[{"delta":{"content":"已知条件"}}]}',
      '',
      'data: [DONE]',
      '',
    ].join('\n'), { status: 200, headers: { 'content-type': 'text/event-stream' } })
  })
  const deltas: string[] = []

  for await (const event of adapter.stream(request)) {
    deltas.push(event.content)
  }

  assert.deepEqual(deltas, ['先看', '已知条件'])
  assert.equal(capturedBody.model, 'teacher-primary')
  assert.equal(capturedBody.stream, true)
  assert.equal('apiKey' in capturedBody, false)
  assert.equal('providerKey' in capturedBody, false)
})

test('HTTP Chat Adapter maps a Gateway stream failure to a stable code', async () => {
  const adapter = new HttpChatCompletionAdapter({
    baseUrl: 'https://gateway.example.com',
    accessSecret: 'gateway-access-secret',
  }, async () => new Response([
    'event: error',
    'data: {"error":{"code":"upstream_stream_failed","message":"Upstream stream ended unexpectedly"}}',
    '',
  ].join('\n'), { status: 200, headers: { 'content-type': 'text/event-stream' } }))

  await assert.rejects(
    async () => {
      for await (const _event of adapter.stream(request)) {}
    },
    (error: unknown) => {
      assert.ok(error instanceof ChatCompletionError)
      assert.equal(error.code, 'upstream_stream_failed')
      return true
    },
  )
})

test('HTTP Chat Adapter fails an idle Gateway stream instead of leaving the tutor pending', async () => {
  const adapter = new HttpChatCompletionAdapter({
    baseUrl: 'https://gateway.example.com',
    accessSecret: 'gateway-access-secret',
    timeoutMs: 5,
  }, async () => new Response(new ReadableStream<Uint8Array>({
    start() {},
  }), { status: 200, headers: { 'content-type': 'text/event-stream' } }))

  const result = await Promise.race([
    (async () => {
      try {
        for await (const _event of adapter.stream(request)) {}
        return 'completed'
      } catch (error: unknown) {
        assert.ok(error instanceof ChatCompletionError)
        assert.equal(error.code, 'upstream_timeout')
        return 'timed_out'
      }
    })(),
    new Promise<'still_pending'>(resolve => setTimeout(() => resolve('still_pending'), 50)),
  ])

  assert.equal(result, 'timed_out')
})

test('HTTP Chat Adapter keeps waiting for the first answer while the connection stays alive', async () => {
  const encoder = new TextEncoder()
  const adapter = new HttpChatCompletionAdapter({
    baseUrl: 'https://gateway.example.com',
    accessSecret: 'gateway-access-secret',
    timeoutMs: 30,
  }, async () => new Response(new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(encoder.encode(': thinking\n\n'))
      await new Promise(resolve => setTimeout(resolve, 20))
      controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"第二题。"},"finish_reason":"stop"}]}\n\n'))
      controller.enqueue(encoder.encode('data: [DONE]\n\n'))
      controller.close()
    },
  }), { status: 200, headers: { 'content-type': 'text/event-stream' } }))

  const deltas: string[] = []
  for await (const event of adapter.stream(request)) deltas.push(event.content)
  assert.deepEqual(deltas, ['第二题。'])
})

test('wrong-question guidance uses the caller wait profile through the Gateway adapter', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const encoder = new TextEncoder()
  let sawProfile = false
  const adapter = new HttpChatCompletionAdapter({
    baseUrl: 'https://gateway.example.com',
    accessSecret: 'gateway-access-secret',
    timeoutMs: 45_000,
  }, async (_url, options) => {
    sawProfile = new Headers(options?.headers).get('X-AI-Stream-Timing') === 'wrong-question-guidance'
    assert.equal(options?.timeout, 90_000)
    assert.equal(JSON.parse(String(options?.body)).streamTiming, undefined)
    return new Response(new ReadableStream<Uint8Array>({
      start(controller) {
        setTimeout(() => {
          controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"继续解题"}}]}\n\ndata: [DONE]\n\n'))
          controller.close()
        }, 20_000)
      },
    }), { status: 200, headers: { 'content-type': 'text/event-stream' } })
  })

  const pending = (async () => {
    const chunks: string[] = []
    for await (const event of adapter.stream({ ...request, streamTiming: 'wrong-question-guidance' })) chunks.push(event.content)
    return chunks
  })()
  await new Promise<void>(resolve => setImmediate(resolve))
  t.mock.timers.tick(20_000)
  assert.deepEqual(await pending, ['继续解题'])
  assert.equal(sawProfile, true)
})

test('HTTP Chat Adapter rejects heartbeat-only Gateway streams before the tutor appears to answer', async () => {
  const encoder = new TextEncoder()
  const adapter = new HttpChatCompletionAdapter({
    baseUrl: 'https://gateway.example.com',
    accessSecret: 'gateway-access-secret',
    timeoutMs: 5,
  }, async () => new Response(new ReadableStream<Uint8Array>({
    start(controller) {
      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': keep-alive\n\n'))
        } catch {
          clearInterval(heartbeat)
        }
      }, 1)
      setTimeout(() => clearInterval(heartbeat), 30)
    },
  }), { status: 200, headers: { 'content-type': 'text/event-stream' } }))

  const result = await Promise.race([
    (async () => {
      try {
        for await (const _event of adapter.stream(request)) {}
        return 'completed'
      } catch (error: unknown) {
        assert.ok(error instanceof ChatCompletionError)
        assert.equal(error.code, 'upstream_timeout')
        return 'timed_out'
      }
    })(),
    new Promise<'still_pending'>(resolve => setTimeout(() => resolve('still_pending'), 50)),
  ])

  assert.equal(result, 'timed_out')
})

test('in-memory Chat Adapter is deterministic and records only Port requests', async () => {
  const adapter = new InMemoryChatCompletionAdapter({
    'teacher-primary': '内存回答',
  })

  assert.deepEqual(await adapter.complete(request), { content: '内存回答' })
  assert.deepEqual(adapter.requests, [request])
})

test('RAG LLM calls ChatCompletionPort with the alias and preserves answer sources', async () => {
  const adapter = new InMemoryChatCompletionAdapter({
    'teacher-primary': '代入消元法是先把一个未知数用另一个未知数表示，再代入另一个方程。[S1]',
  })
  const service = new LlmService({} as any, {} as any, adapter)

  const result = await service.answerWithGatewayModel(
    '什么是代入消元法？',
    [{
      chunkId: 11,
      documentId: 9,
      fileName: '数学七年级下册.pdf',
      content: '代入消元法可以把二元一次方程组转化为一元一次方程。',
      score: 0.91,
      knowledgeBaseId: 1,
    }],
    'teacher-primary',
    8192,
    { subject: '数学', responseMode: 'direct_answer' },
  )

  assert.equal(result.content, '代入消元法是先把一个未知数用另一个未知数表示，再代入另一个方程。[S1]')
  assert.equal(result.sources[0].documentId, 9)
  assert.equal(adapter.requests.length, 1)
  assert.equal(adapter.requests[0].modelAlias, 'teacher-primary')
  assert.equal(adapter.requests[0].maxTokens, 8192)
  assert.deepEqual(adapter.requests[0].messages.map(message => message.role), ['system', 'user'])
})

test('RAG LLM accepts short replies and rejects only empty Gateway answers', async () => {
  const adapter = new InMemoryChatCompletionAdapter({ 'teacher-primary': '你好！' })
  const service = new LlmService({} as any, {} as any, adapter)
  assert.equal((await service.answerWithGatewayModel('你好', [], 'teacher-primary', 8192)).content, '你好！')
  const emptyService = new LlmService({} as any, {} as any, { complete: async () => ({ content: '  ' }) } as any)
  await assert.rejects(() => emptyService.answerWithGatewayModel('你好', [], 'teacher-primary', 8192), (error: unknown) => error instanceof ChatCompletionError && error.code === 'invalid_gateway_response')
})

test('V2 Gateway routing is default-off and resolves configured provider:modelCode aliases', () => {
  const disabled = ChatGatewayRouting.fromEnv({})
  const enabled = ChatGatewayRouting.fromEnv({
    STUDENT_V2_AI_GATEWAY_ENABLED: 'true',
    AI_GATEWAY_MODEL_ALIASES: JSON.stringify({
      'deepseek:deepseek-chat': 'teacher-primary',
    }),
  })

  assert.equal(disabled.enabled, false)
  assert.equal(disabled.resolve({ provider: 'deepseek', modelCode: 'deepseek-chat' }), null)
  assert.equal(enabled.enabled, true)
  assert.equal(enabled.resolve({ provider: 'DeepSeek', modelCode: 'deepseek-chat' }), 'teacher-primary')
  assert.equal(enabled.resolve({ provider: 'moonshot', modelCode: 'kimi-k2' }), null)
})

test('wrong-question coaching inherits the enabled student stream route unless explicitly disabled', () => {
  const inherited = wrongQuestionGatewayRoutingFromEnv({
    STUDENT_V1_SSE_AI_GATEWAY_ENABLED: 'true',
    AI_GATEWAY_MODEL_ALIASES: JSON.stringify({ 'openai:gpt-5.5': 'student-coach' }),
  })
  const disabled = wrongQuestionGatewayRoutingFromEnv({
    STUDENT_V1_SSE_AI_GATEWAY_ENABLED: 'true',
    STUDENT_WRONG_QUESTION_AI_GATEWAY_ENABLED: 'false',
    AI_GATEWAY_MODEL_ALIASES: JSON.stringify({ 'openai:gpt-5.5': 'student-coach' }),
  })
  assert.equal(inherited.resolve({ provider: 'openai', modelCode: 'gpt-5.5' }), 'student-coach')
  assert.equal(disabled.enabled, false)
})

function testWav(data: number[]) {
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

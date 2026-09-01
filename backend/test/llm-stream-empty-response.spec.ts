import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LlmService } from '../src/rag/llm.service'

const proxyKeys = ['HTTPS_PROXY', 'https_proxy', 'HTTP_PROXY', 'http_proxy', 'ALL_PROXY', 'all_proxy'] as const

function withoutProxy() {
  const previous = new Map(proxyKeys.map(key => [key, process.env[key]]))
  for (const key of proxyKeys) delete process.env[key]
  return () => {
    for (const key of proxyKeys) {
      const value = previous.get(key)
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
}

test('an empty provider stream rejects so the tutor can use its non-streaming recovery', async () => {
  const service = new LlmService(
    { aiModel: { findUnique: async () => ({ id: 7, provider: 'ollama', modelCode: 'test-model', maxTokensLimit: 256, encryptedApiKey: '' }) } } as any,
    {
      get: () => ({
        displayName: 'Test provider',
        supportsStreaming: () => true,
        buildStreamRequest: () => ({ url: 'https://provider.test/stream', method: 'POST', headers: {}, body: {} }),
        parseStreamLine: () => null,
      }),
    } as any,
    {} as any,
  )
  const originalFetch = globalThis.fetch
  const restoreProxy = withoutProxy()
  globalThis.fetch = async () => new Response('', { status: 200 })
  try {
    const result = await service.answerWithModelStream(
      '请讲解勾股定理',
      [{ chunkId: 11, documentId: 9, knowledgeBaseId: 6, fileName: '八年级数学.pdf', content: '直角三角形两直角边平方和等于斜边平方。', score: 0.9 }],
      7,
    )
    await assert.rejects(async () => {
      for await (const _ of result.stream) {
        assert.fail('empty provider stream must not yield a tutor answer')
      }
    }, /empty stream/i)
  } finally {
    globalThis.fetch = originalFetch
    restoreProxy()
  }
})

test('a heartbeat-only direct provider stream fails before the tutor appears to answer', async () => {
  const service = new LlmService(
    { aiModel: { findUnique: async () => ({ id: 7, provider: 'ollama', modelCode: 'test-model', maxTokensLimit: 256, encryptedApiKey: '' }) } } as any,
    {
      get: () => ({
        displayName: 'Test provider',
        supportsStreaming: () => true,
        buildStreamRequest: () => ({ url: 'https://provider.test/stream', method: 'POST', headers: {}, body: {} }),
        parseStreamLine: () => null,
      }),
    } as any,
    {} as any,
  )
  const originalFetch = globalThis.fetch
  const restoreProxy = withoutProxy()
  const previousTimeout = process.env.DIRECT_STREAM_FIRST_CONTENT_TIMEOUT_MS
  process.env.DIRECT_STREAM_FIRST_CONTENT_TIMEOUT_MS = '5'
  const encoder = new TextEncoder()
  globalThis.fetch = async () => new Response(new ReadableStream<Uint8Array>({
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
  }), { status: 200 })

  try {
    const result = await service.answerWithModelStream(
      '请讲解提公因式法',
      [{ chunkId: 11, documentId: 9, knowledgeBaseId: 6, fileName: '八年级数学.pdf', content: '把多项式各项的公因式提取出来。', score: 0.9 }],
      7,
    )
    const status = await Promise.race([
      (async () => {
        try {
          for await (const _ of result.stream) {}
          return 'completed'
        } catch {
          return 'timed_out'
        }
      })(),
      new Promise<'still_pending'>(resolve => setTimeout(() => resolve('still_pending'), 15)),
    ])
    assert.equal(status, 'timed_out')
  } finally {
    globalThis.fetch = originalFetch
    restoreProxy()
    if (previousTimeout === undefined) delete process.env.DIRECT_STREAM_FIRST_CONTENT_TIMEOUT_MS
    else process.env.DIRECT_STREAM_FIRST_CONTENT_TIMEOUT_MS = previousTimeout
  }
})

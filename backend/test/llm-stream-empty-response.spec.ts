import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LlmService } from '../src/rag/llm.service'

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
  }
})

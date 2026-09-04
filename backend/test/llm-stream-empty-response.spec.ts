import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LlmService } from '../src/rag/llm.service'
import { encrypt } from '../src/common/crypto.util'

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

test('student chat prompt preserves teaching contracts and configured instructions', () => {
  const service = new LlmService({} as any, {} as any, {} as any)
  const criticalTeacherRule = '关键规则：学生要求原文时必须逐字输出。'
  const prompt = (service as any).buildSystemPrompt(
    '[S1] 勾股定理资料',
    {
      compactPrompt: true,
      subject: '数学',
      studentName: '小满',
      instructionPrompts: [`${'请耐心引导学生。'.repeat(300)}${criticalTeacherRule}`],
    },
  ) as string

  assert.match(prompt, /Seven老师/)
  assert.match(prompt, /引用规则：资料已按 \[S1\]、\[S2\] 编号/)
  assert.match(prompt, /\[S1\] 勾股定理资料/)
  assert.match(prompt, /原文输出模式/)
  assert.match(prompt, /math-diagram/)
  assert.match(prompt, /状态7：学生焦虑/)
  assert.match(prompt, /历史 assistant 回复与本轮资料冲突/)
  assert.match(prompt, new RegExp(criticalTeacherRule))
})

test('ordinary chat never treats a formal exercise as an untracked chat reply', () => {
  const service = new LlmService({} as any, {} as any, {} as any)
  const prompt = (service as any).buildSystemPrompt('[S1] 因式分解资料', { subject: '数学' }) as string

  assert.match(prompt, /不得把正式练习题直接发在聊天里/)
  assert.match(prompt, /进入可保存答题卡/)
  assert.match(prompt, /不得要求学生“做完后把答案发给我”/)
})

test('learning-round guidance overrides direct-answer mode and stays bound to the selected knowledge point', () => {
  const service = new LlmService({} as any, {} as any, {} as any)
  const prompt = (service as any).buildSystemPrompt('[S1] 因式分解资料', {
    subject: '数学',
    responseMode: 'direct_answer',
    learningMode: 'socratic_guidance',
    learningTarget: '因式分解',
  }) as string

  assert.match(prompt, /本轮苏格拉底引导学习模式/)
  assert.match(prompt, /当前学习知识点：因式分解/)
  assert.match(prompt, /一句话概述 → 一个可回答的问题/)
  assert.doesNotMatch(prompt, /本轮教材直接问答模式/)
})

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

test('DeepSeek V4 uses direct SSE so the tutor can display the first token before full completion', async () => {
  const previousKey = process.env.ENCRYPTION_KEY
  process.env.ENCRYPTION_KEY = previousKey || 'test-encryption-key-for-deepseek-v4-fallback'
  const service = new LlmService(
    { aiModel: { findUnique: async () => ({ id: 7, provider: 'deepseek', modelCode: 'deepseek-v4-pro', maxTokensLimit: 256, encryptedApiKey: encrypt('sk-test-configured-deepseek-v4') }) } } as any,
    {
      get: () => ({
        displayName: 'DeepSeek',
        supportsStreaming: () => true,
        buildStreamRequest: () => ({ url: 'https://api.deepseek.com/v1/chat/completions', method: 'POST', headers: {}, body: {} }),
        buildChatRequest: () => assert.fail('DeepSeek V4 should not wait for the whole non-streaming completion'),
        parseStreamLine: (line: string) => line === 'data: [DONE]'
          ? { done: true }
          : { content: JSON.parse(line.slice('data: '.length)).choices[0].delta.content },
      }),
    } as any,
    {} as any,
  )
  const latencyLogs: string[] = []
  ;(service as any).logger.log = (message: string) => {
    if (message.includes('[LLM_PROVIDER_LATENCY]')) latencyLogs.push(message)
  }
  const originalFetch = globalThis.fetch
  const restoreProxy = withoutProxy()
  globalThis.fetch = async () => new Response(
    'data: {"choices":[{"delta":{"content":"完整回复"}}]}\n\ndata: [DONE]\n\n',
    { status: 200 },
  )
  try {
    const result = await service.answerWithModelStream('请讲解提公因式法', [], 7)
    const chunks: string[] = []
    for await (const chunk of result.stream) chunks.push(chunk)
    assert.deepEqual(chunks, ['完整回复'])
    assert.equal(latencyLogs.some(line => line.includes('stage=request_sent')), true)
    assert.equal(latencyLogs.some(line => line.includes('stage=response_headers')), true)
    assert.equal(latencyLogs.some(line => line.includes('stage=first_content')), true)
  } finally {
    globalThis.fetch = originalFetch
    restoreProxy()
    if (previousKey === undefined) delete process.env.ENCRYPTION_KEY
    else process.env.ENCRYPTION_KEY = previousKey
  }
})

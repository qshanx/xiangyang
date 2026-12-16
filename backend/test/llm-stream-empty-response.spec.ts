import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LlmService } from '../src/rag/llm.service'
import { encrypt } from '../src/common/crypto.util'
import { ConversationContext } from '../src/rag/conversation-context'
import { createHash } from 'node:crypto'
import { InMemoryChatCompletionAdapter } from '../src/learning-core/adapters/in-memory/in-memory-chat-completion.adapter'
import { presentationPlan, TEACHING_PRESENTATION_RULES } from '../src/rag/teaching-presentation.prompt'
import { composePresentation } from '../src/rag/teaching-presentation-v1.prompt'

test('ordinary chat without textbooks offers the diagram protocol on demand and preserves streamed diagram source', async () => {
  const question = '在直角三角形 ABC 中，已知两条直角边，求斜边。'
  const { options } = await new ConversationContext({
    chatMessage: { findMany: async () => [] },
  } as any, {} as any).prepare({ sessionId: 2, knowledgeBaseIds: [], question, ordinary: true })
  assert.equal(options.rawConversation, true)
  assert.equal(options.richContentOutput, true)
  const service = new LlmService({ aiModel: { findUnique: async () => ({
    id: 7, provider: 'ollama', modelCode: 'test', encryptedApiKey: '',
  }) } } as any, { get: () => ({ supportsStreaming: () => true }) } as any, {} as any)
  const diagram = '```geometry\nA = point(0, 3)\nB = point(0, 0)\nAB = line(A, B)\n```'
  ;(service as any).callAdapterStream = async function* (_question: string, prompt: string) {
    assert.match(prompt || '', /```geometry/)
    assert.match(prompt, /math-diagram/)
    assert.match(prompt, /LengthAB = text/)
    assert.match(prompt, /mark\(equal, BM, MC\)/)
    assert.match(prompt, /辅助线用 dashed=true/)
    assert.match(prompt, /可自行判断是否需要图示/)
    assert.doesNotMatch(prompt, /你必须自行判断是否需要图示/)
    assert.doesNotMatch(prompt, /状态7：学生焦虑|诊断式教学规则/)
    yield diagram.slice(0, 15)
    yield diagram.slice(15)
  }
  const result = await service.answerWithModelStream(question, [], 7, options)
  let content = ''
  for await (const part of result.stream) content += part
  assert.equal(content, diagram)
})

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
  assert.match(prompt, /简单问答、确认和单步提示直接简短回应/)
  assert.match(prompt, /不得越过诊断式教学的当前步骤提前给出完整答案/)
  assert.doesNotMatch(prompt, /默认用标题、列表、分段展示内容/)
  assert.match(prompt, /math-diagram/)
  assert.match(prompt, /```geometry/)
  assert.match(prompt, /along\(A,B,0.5\)/)
  assert.match(prompt, /平台会拒绝错误标记/)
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

test('02C product copy and scoped rules reach the gateway once, with an independent legacy rollback', async t => {
  const student = 'STUDENT_COACH_PRESENTATION_V1_ENABLED'
  const wrong = 'WRONG_COACH_PRESENTATION_V1_ENABLED'
  for (const key of [student, wrong]) {
    const old = process.env[key]
    t.after(() => { if (old === undefined) delete process.env[key]; else process.env[key] = old })
  }
  for (const mode of ['00', '10', '01', '11']) {
    process.env[student] = String(mode[0] === '1')
    process.env[wrong] = String(mode[1] === '1')
    const adapter = new InMemoryChatCompletionAdapter({ layout: '合成回答。' })
    const llm = new LlmService({} as any, {} as any, adapter)
    const chat = presentationPlan('learning-chat')
    assert.equal(!!chat, mode[0] === '1')
    assert.equal(!!presentationPlan('wrong-guide'), mode[1] === '1')
    await llm.answerWithGatewayModel('简单解释', [], 'layout', 8192, {
      rawConversation: true, richContentOutput: true, presentation: chat,
    })
    const system = String(adapter.requests[0].messages[0].content)
    assert.equal(system.split(chat?.rules ?? TEACHING_PRESENTATION_RULES).length - 1, 1)
    assert.equal(system.includes(TEACHING_PRESENTATION_RULES), !chat)
    assert.equal(system.includes('OUT-01｜'), !!chat)
    assert.equal(system.split('组间用无属性的 <br> 分行').length - 1, chat ? 1 : 0)
    assert.ok(!system.includes('OUT-09｜'))
    assert.equal(system.includes('仅英文表格数据格可使用上文指定的无属性换行符'), !!chat)
    assert.ok(system.includes('禁止其他 HTML、SVG、CSS、脚本和未授权组件') || !chat)
    assert.ok(system.includes('本轮题卡协议优先') && system.includes('普通列表和文字练习使用 Markdown'))
    assert.equal(system.split('【可交互题目协议】').length - 1, 1)
    assert.ok(!system.includes('选择题、填空题等练习先用清晰 Markdown'))
    await llm.answerWithGatewayModel('比较英文搭配', [], 'layout', 8192, {
      responseMode: 'direct_answer', presentation: chat,
    })
    const direct = String(adapter.requests[1].messages[0].content)
    assert.equal(direct.includes('仅英文表格数据格可使用上文指定的无属性换行符'), !!chat)
    assert.ok(!direct.includes('【可交互题目协议】') && !direct.includes('本轮题卡协议优先'))
    assert.ok(!chat || !direct.includes('5. 不输出 HTML'))
  }
  const full = presentationPlan('learning-teaching')!
  assert.equal(full.version, '02c-v1')
  assert.equal(full.modules.length, 18)
  // Pin the original 18 sections and the assembled rules independently.
  const product = composePresentation('learning-teaching', false).rules
  assert.equal(createHash('sha256').update(product).digest('hex'), '36c2d1db62adff68845fe2afbab8050bb54c373dab4ce28a8ee1764ccaa773a8')
  assert.equal(createHash('sha256').update(full.rules).digest('hex'), '2e6d335408e48e7f60a086ac296822cbda36ed05e015eeb032a891ba0238c0c9')
  const english = full.rules.slice(product.length)
  assert.match(english, /^\n\n英文只加粗核心词/)
  const hint = presentationPlan('wrong-hint')!
  assert.deepEqual(hint.modules, ['OUT-01', 'OUT-04', 'OUT-15', 'OUT-17', 'OUT-18'])
  assert.equal(presentationPlan('wrong-agent', true)!.rules, hint.rules)
  assert.doesNotMatch(hint.rules, /完整讲解|解题讲解：|试卷批改/)
  assert.match(hint.rules, /不得通过标题、加粗、图示/)
  for (const purpose of ['learning-chat', 'learning-teaching', 'learning-agent', 'wrong-map', 'wrong-guide',
    'wrong-explain', 'wrong-practice', 'wrong-hint', 'wrong-review', 'wrong-agent'] as const) {
    const plan = presentationPlan(purpose)!
    const base = composePresentation(purpose, false).rules
    assert.equal(plan.rules, plan.modules.includes('OUT-10') ? base + english : base)
    assert.deepEqual(plan.rules.match(/OUT-\d{2}/g), plan.modules)
    assert.deepEqual([...new Set(plan.modules)].sort(), plan.modules)
    for (const id of ['OUT-01', 'OUT-04', 'OUT-17', 'OUT-18'] as const) assert.ok(plan.modules.includes(id))
  }
})

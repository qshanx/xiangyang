import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { Logger } from '@nestjs/common'
import { encrypt } from '../src/common/crypto.util'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { ChatCompletionError } from '../src/learning-core/ports/chat-completion.port'

process.env.ENCRYPTION_KEY ||= 'wrong-question-test-encryption-key-32-characters'

test('错题地图保留必要知识与自检，按模型内容分段而不强制固定标题', async () => {
  const response = { knowledge: '完全平方公式', solution: '因为 $9=3^2$ 且 $-6x=-2\\cdot x\\cdot3$，所以 $x^2-6x+9=(x-3)^2$，选 A。', pitfalls: 'B 展开后中间项为 $+6x$，与原题的 $-6x$ 不符。', check: '展开核对。' }
  const service = new StudentWrongQuestionAiAnalysisService(
    { aiModel: { findMany: async () => [{ id: 1, provider: 'zhipu', modelCode: 'glm-5.3-flash', connectionStatus: 1 }] } } as any,
    {} as any,
    { complete: async () => ({ content: JSON.stringify(response) }) } as any,
    { resolve: () => 'coach' } as any,
  )
  const simple = await service.learningMap({ difficulty: 2 })
  assert.match(simple, /因为 \$9=3\^2\$/)
  assert.match(simple, /B 展开后中间项/)
  assert.doesNotMatch(simple, /^## /m)
  assert.match(simple, /完全平方公式/)
  assert.match(simple, /展开核对/)

  const complex = await service.learningMap({ difficulty: 3 })
  assert.equal(complex, simple)
})

test('简单错题的流式旧标题兼容保存，保留答案与检查信息', async () => {
  const content = '## 最终答案\n选 A。\n\n## 完整解题\n必要步骤和结论。\n\n## 易错点\nB 的符号不对。\n\n## 怎样检查\n展开核对。'
  const service = new StudentWrongQuestionAiAnalysisService(
    { aiModel: { findMany: async () => [{ id: 1, provider: 'zhipu', modelCode: 'glm-5.3-flash', connectionStatus: 1 }] } } as any,
    {} as any,
    { stream: async function* () { yield { content } } } as any,
    { resolve: () => 'coach' } as any,
  )
  const events: any[] = []
  for await (const event of service.learningMapStream({ difficulty: 2 })) events.push(event)
  assert.equal(events.at(-1).type, 'completed')
  assert.equal(events.at(-1).content, content)
})

test('带原题图的流式学习地图选择视觉模型并发送图片', async () => {
  const service: any = new StudentWrongQuestionAiAnalysisService({} as any, {} as any, {} as any, { resolve: () => null } as any)
  const model = { id: 1, provider: 'deepseek', modelCode: 'deepseek-flash' }
  let selectedVision = false, request: any
  service.uploadedCoachVisionModels = async () => { selectedVision = true; return [model] }
  service.streamLearningMapContent = async function* (_model: unknown, messages: unknown) { request = messages; yield '已知长方形的长为 8 厘米，宽为 5 厘米，周长是 26 厘米。' }
  const events: any[] = []
  for await (const event of service.learningMapStream({ title: '看图求周长' }, false, undefined, undefined, { mimeType: 'image/png', data: Buffer.from('figure-evidence') })) events.push(event)
  assert.equal(selectedVision, true)
  assert.equal(request[1].content[1].image_url.url, `data:image/png;base64,${Buffer.from('figure-evidence').toString('base64')}`)
  assert.equal(events.at(-1).type, 'completed')
})

test('图片识别只记录已选 GLM Flash 的一次尝试，且不记录题目、凭据或上游错误正文', async t => {
  const logs: any[] = []
  t.mock.method(Logger.prototype, 'log', value => logs.push(JSON.parse(String(value))))
  let calls = 0
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [
    { id: 6, provider: 'zhipu', modelCode: 'glm-5.3-flash', encryptedApiKey: encrypt('private-test-credential'), apiEndpoint: 'https://transit.example/v1/chat/completions' },
  ] } } as any,
    { get: () => ({ buildChatRequest: () => ({ url: 'https://transit.example', method: 'POST', headers: { Authorization: 'private-test-credential' }, body: {} }), parseChatResponse: (data: any) => data.content }) } as any,
    {} as any, ChatGatewayRouting.disabled(), async () => {
      calls += 1
      return new Response(JSON.stringify({ content: JSON.stringify({ ...recognizedCard, title: 'private-test-question' }) }))
    })
  await service.recognizeUploadedQuestionImage({ mimeType: 'image/png', data: Buffer.from('private-test-image') })
  assert.equal(calls, 1)
  assert.equal(logs.length, 1)
  assert.deepEqual(logs.map(log => [log.attempt, log.modelId, log.outcome, log.upstreamStatus]), [[1, 6, 'success', undefined]])
  assert.ok(logs.every(log => log.elapsedMs >= 0 && log.operation === 'recognition'))
  assert.doesNotMatch(JSON.stringify(logs), /private-|transit\.example|Authorization/)
})

test('wrong-question analysis uses the configured Gateway alias and scopes the record to its learner', async () => {
  let wrongQuestionQuery: any = null
  const gatewayRequests: any[] = []
  const service = new StudentWrongQuestionAiAnalysisService(
    {
      wrongQuestion: {
        findFirst: async (query: any) => {
          wrongQuestionQuery = query
          return { id: 17 }
        },
      },
      user: { findUnique: async () => ({ name: '小林' }) },
      aiModel: {
        findFirst: async () => ({
          name: '学生分析模型',
          provider: 'deepseek',
          modelCode: 'deepseek-chat',
          encryptedApiKey: 'must-not-be-read-by-gateway',
        }),
      },
    } as any,
    {} as any,
    {
      complete: async (request: any) => {
        gatewayRequests.push(request)
        return { content: '【错因分析】漏看了单位换算。' }
      },
    } as any,
    ChatGatewayRouting.fromEnv({
      STUDENT_WRONG_QUESTION_AI_GATEWAY_ENABLED: 'true',
      AI_GATEWAY_MODEL_ALIASES: JSON.stringify({
        'deepseek:deepseek-chat': 'student-analysis-primary',
      }),
    }, 'STUDENT_WRONG_QUESTION_AI_GATEWAY_ENABLED'),
  )

  const result = await service.analyze(17, 8, {
    questionType: 'choice',
    questionTitle: '1 千米等于多少米？',
    options: [{ label: 'A', content: '10' }],
    userAnswer: 'A',
    correctAnswer: '1000',
  })

  assert.deepEqual(result, { analysis: '【错因分析】漏看了单位换算。' })
  assert.deepEqual(wrongQuestionQuery, {
    where: { id: 17, userId: 8 },
    select: { id: true },
  })
  assert.equal(gatewayRequests.length, 1)
  assert.equal(gatewayRequests[0].modelAlias, 'student-analysis-primary')
  assert.equal(gatewayRequests[0].maxTokens, 2048)
  assert.equal(gatewayRequests[0].messages[0].role, 'user')
  assert.match(gatewayRequests[0].messages[0].content, /小林同学/)
  assert.match(gatewayRequests[0].messages[0].content, /正确答案】1000/)
})

test('wrong-question analysis for a published test makes a failed model catalogue retryable', async () => {
  const service = new StudentWrongQuestionAiAnalysisService(
    { aiModel: { findMany: async () => { throw new Error('private catalogue error') } } } as any,
    {} as any, { complete: async () => assert.fail('Model catalogue failed before dispatch') } as any,
    ChatGatewayRouting.disabled(),
  )
  await assert.rejects(() => service.explainPublishedTestQuestion({
    earnedCenti: 0, maxCenti: 100, hasQuestionImage: false, hasAnswerImage: false,
  }), (error: unknown) => (error as { getStatus(): number }).getStatus() === 503
    && !(error instanceof Error && error.message.includes('private catalogue error')))
})

test('wrong-question analysis rejects another learner record before calling AI', async () => {
  let called = false
  const service = new StudentWrongQuestionAiAnalysisService(
    {
      wrongQuestion: { findFirst: async () => null },
    } as any,
    {} as any,
    { complete: async () => { called = true; return { content: '不应调用' } } } as any,
    ChatGatewayRouting.disabled(),
  )

  await assert.rejects(() => service.analyze(17, 8, {}), /错题记录不存在/)
  assert.equal(called, false)
})

test('互动辅导可使用已启用的 DeepSeek 文本模型，并安全降级可读但非 JSON 的回复', async () => {
  const requests: any[] = []
  const service = new StudentWrongQuestionAiAnalysisService(
    {
      aiModel: {
        findMany: async (query: any) => [{ id: 9, provider: 'deepseek', modelCode: 'deepseek-chat', connectionStatus: 1 }],
      },
    } as any,
    {} as any,
    {
      complete: async (request: any) => {
        requests.push(request)
        return { content: '很好，∠AEF 和 ∠CED 是由 AF∥BC 得到的一对内错角。接下来比较哪两条边？' }
      },
    } as any,
    { resolve: ({ provider }: any) => provider === 'deepseek' ? 'coach-deepseek' : null } as any,
  )

  const result = await service.guideWrongQuestion({
    question: { title: '几何证明题' }, phase: 'guide', messages: [{ role: 'user', content: '能 ∠AEF=∠CED' }],
  })

  assert.deepEqual(result, {
    reply: '很好，∠AEF 和 ∠CED 是由 AF∥BC 得到的一对内错角。接下来比较哪两条边？',
    nextStep: 'guide',
  })
  assert.equal(requests[0].modelAlias, 'coach-deepseek')
})

test('互动辅导的网关首选模型失败时，会继续尝试下一个已启用模型', async () => {
  const aliases: string[] = []
  const service = new StudentWrongQuestionAiAnalysisService(
    {
      aiModel: {
        findMany: async () => [
          { id: 1, provider: 'openai', modelCode: 'primary', connectionStatus: 1 },
          { id: 2, provider: 'moonshot', modelCode: 'fallback', connectionStatus: 1 },
        ],
      },
    } as any,
    {} as any,
    {
      complete: async ({ modelAlias }: any) => {
        aliases.push(modelAlias)
        if (modelAlias === 'coach-primary') throw new ChatCompletionError('upstream_timeout', 'timed out', 504)
        return { content: JSON.stringify({ reply: '先比较由中点得到的两条线段。', nextStep: 'guide' }) }
      },
    } as any,
    { resolve: ({ modelCode }: any) => modelCode === 'primary' ? 'coach-primary' : 'coach-fallback' } as any,
  )

  const result = await service.guideWrongQuestion({
    question: { title: '几何证明题' }, phase: 'guide', messages: [{ role: 'user', content: '我不会' }],
  })

  assert.deepEqual(result, { reply: '先比较由中点得到的两条线段。', nextStep: 'guide' })
  assert.deepEqual(aliases, ['coach-primary', 'coach-fallback'])
})

test('Student V1 HTTP adapter delegates wrong-question analysis to the dedicated deep module', () => {
  const controller = readFileSync(join(process.cwd(), 'src/student/student.controller.ts'), 'utf8')
  const legacyService = readFileSync(join(process.cwd(), 'src/student/student.service.ts'), 'utf8')

  assert.match(controller, /wrongQuestionAiAnalysis\.analyze\(id, req\.user\.id, body\)/)
  assert.doesNotMatch(legacyService, /async aiAnalysis\(/)
  assert.doesNotMatch(legacyService, /decrypt\(model\.encryptedApiKey\)/)
})

const recognizedCard = {
  title: '分解因式：x²-6x+9 =（ ）',
  type: 'single_choice',
  subject: '数学',
  knowledgePoints: ['完全平方公式'],
  difficulty: 2,
  userAnswer: 'B',
  correctAnswer: 'A',
  errorReason: '公式符号看错',
  remediation: '先识别完全平方结构。',
  stepHints: ['观察二次项'],
  analysis: 'x²-6x+9=(x-3)²',
  pitfalls: ['中间项符号'],
  options: [{ label: 'A', content: '(x-3)²' }, { label: 'B', content: '(x+3)²' }],
  variants: Array.from({ length: 5 }, (_, index) => ({
    title: `变式题 ${index + 1}`,
    type: 'single_choice',
    difficulty: 2,
    level: index < 2 ? 'basic' : index < 4 ? 'intermediate' : 'advanced',
    correctAnswer: 'A',
    analysis: '解析',
    options: [{ label: 'A', content: '正确' }, { label: 'B', content: '错误' }],
  })),
}

test('uploaded image recognition selects a tested GLM Flash model instead of the first unrelated active model', async () => {
  const queries: any[] = []
  const prisma = {
    knowledgePrompt: {
      findFirst: async () => ({ systemPrompt: '只输出 JSON', maxTokens: 4096, temperature: 0.3 }),
    },
    aiModel: {
      findFirst: async (query: any) => {
        queries.push(query)
        return query.where?.provider === 'zhipu'
          ? { provider: 'openai', modelCode: 'gpt-5.6-sol' }
          : { provider: 'deepseek', modelCode: 'deepseek-v4-pro' }
      },
    },
  }
  const service = new StudentWrongQuestionAiAnalysisService(
    prisma as any,
    {} as any,
    { complete: async () => ({ content: JSON.stringify(recognizedCard) }) } as any,
    { resolve: ({ provider }: any) => provider === 'openai' ? 'vision-model' : null } as any,
  )

  const card = await service.recognizeUploadedQuestionImage({ mimeType: 'image/png', data: Buffer.from('fixture') })

  assert.equal(card.title, recognizedCard.title)
  assert.equal(queries[0].where.provider, 'zhipu')
  assert.equal(queries[0].where.modelCode, 'glm-5.3-flash')
  assert.equal(queries[0].where.connectionStatus, 1)
})

test('uploaded image recognition reuses the configured GPT/Kimi model endpoint when no Gateway alias exists', async () => {
  let providerRequest: any = null
  let requestedUrl = ''
  const service = new StudentWrongQuestionAiAnalysisService(
    {
      knowledgePrompt: {
        findFirst: async () => ({ systemPrompt: '只输出 JSON', maxTokens: 4096, temperature: 0.3 }),
      },
      aiModel: {
        findFirst: async () => ({
          provider: 'openai',
          modelCode: 'gpt-5.6-sol',
          encryptedApiKey: encrypt('sk-test-wrong-question-vision'),
          apiEndpoint: 'https://domestic-transit.example/v1/chat/completions',
        }),
      },
    } as any,
    {
      get: () => ({
        buildChatRequest: (_apiKey: string, request: any) => {
          providerRequest = request
          return { url: 'https://unused.example', method: 'POST', headers: {}, body: request }
        },
        parseChatResponse: (data: any) => data.choices[0].message.content,
      }),
    } as any,
    { complete: async () => { throw new Error('Gateway should not be called without an alias') } } as any,
    ChatGatewayRouting.disabled(),
    async (url: string, options?: any) => {
      requestedUrl = url
      assert.equal(options?.bypassProxy, undefined)
      assert.equal(options?.timeout, 45000)
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(recognizedCard) } }] }), { status: 200 })
    },
  )

  const card = await service.recognizeUploadedQuestionImage({ mimeType: 'image/png', data: Buffer.from('fixture') })

  assert.equal(card.title, recognizedCard.title)
  assert.equal(requestedUrl, 'https://domestic-transit.example/v1/chat/completions')
  assert.equal(providerRequest.messages[1].content[1].type, 'image_url')
  assert.match(providerRequest.messages[1].content[1].image_url.url, /^data:image\/png;base64,/)
})

test('uploaded coach uses the standard proxy-aware transport used by ordinary student chat', async () => {
  const attempts: any[] = []
  const service = new StudentWrongQuestionAiAnalysisService(
    { aiModel: { findMany: async () => [{
      id: 17, provider: 'deepseek', modelCode: 'deepseek-flash', encryptedApiKey: encrypt('private-test-deepseek-key'),
      apiEndpoint: 'https://deepseek.example/v1/chat/completions', isActive: 1,
    }] } } as any,
    { get: () => ({
      buildChatRequest: (_apiKey: string, request: any) => ({ url: 'https://unused.example', method: 'POST', headers: {}, body: request }),
      parseChatResponse: (data: any) => data.choices[0].message.content,
    }) } as any,
    {} as any,
    ChatGatewayRouting.disabled(),
    async (_url: string, options?: any) => {
      attempts.push(options)
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ knowledge: '整式', solution: '合并同类项。', pitfalls: '不要漏项。', check: '逐项核对。' }) } }] }), { status: 200 })
    },
  )

  await service.learningMap({ difficulty: 2 })

  assert.equal(attempts.length, 1)
  assert.equal(attempts[0].bypassProxy, undefined)
})

test('uploaded image recognition exposes a safe 503 diagnostic when the model endpoint rejects the request', async () => {
  const service = new StudentWrongQuestionAiAnalysisService(
    {
      knowledgePrompt: {
        findFirst: async () => ({ systemPrompt: '只输出 JSON', maxTokens: 4096, temperature: 0.3 }),
      },
      aiModel: {
        findFirst: async () => ({
          provider: 'openai',
          modelCode: 'gpt-5.6-sol',
          encryptedApiKey: encrypt('sk-test-wrong-question-vision'),
          apiEndpoint: 'https://domestic-transit.example/v1/chat/completions',
        }),
      },
    } as any,
    {
      get: () => ({
        buildChatRequest: (_apiKey: string, request: any) => ({ url: 'https://unused.example', method: 'POST', headers: {}, body: request }),
        parseChatResponse: () => '',
      }),
    } as any,
    {} as any,
    ChatGatewayRouting.disabled(),
    async () => new Response(JSON.stringify({ error: { message: 'provider detail must not leak' } }), { status: 400 }),
  )

  await assert.rejects(
    () => service.recognizeUploadedQuestionImage({ mimeType: 'image/png', data: Buffer.from('fixture') }),
    (error: any) => error.getStatus() === 503
      && error.getResponse().code === 'wrong_question_ai_unavailable'
      && error.getResponse().message === 'AI 分析暂时不可用（API错误）',
  )
})

test('uploaded image recognition accepts a valid JSON card wrapped in model prose and a code fence', async () => {
  const service = new StudentWrongQuestionAiAnalysisService(
    {
      knowledgePrompt: {
        findFirst: async () => ({ systemPrompt: '只输出 JSON', maxTokens: 4096, temperature: 0.3 }),
      },
      aiModel: {
        findFirst: async () => ({ provider: 'openai', modelCode: 'gpt-5.6-sol' }),
      },
    } as any,
    {} as any,
    {
      complete: async () => ({ content: `已按要求整理：\n\n\`\`\`json\n${JSON.stringify(recognizedCard)}\n\`\`\`\n请核对。` }),
    } as any,
    { resolve: () => 'vision-model' } as any,
  )

  const card = await service.recognizeUploadedQuestionImage({ mimeType: 'image/png', data: Buffer.from('fixture') })

  assert.equal(card.title, recognizedCard.title)
  assert.equal(card.variants.length, 0)
})

test('uploaded image recognition retries once with a compact JSON instruction after an incomplete model reply', async () => {
  const requests: any[] = []
  let calls = 0
  const service = new StudentWrongQuestionAiAnalysisService(
    { aiModel: { findMany: async () => [{ provider: 'zhipu', modelCode: 'glm-5.3-flash' }] } } as any,
    {} as any,
    {
      complete: async (request: any) => {
        requests.push(request)
        calls += 1
        return { content: calls === 1 ? '{"title":"没有结束' : JSON.stringify(recognizedCard) }
      },
    } as any,
    { resolve: () => 'vision-model' } as any,
  )

  const card = await service.recognizeUploadedQuestionImage({ mimeType: 'image/png', data: Buffer.from('fixture') })

  assert.equal(card.title, recognizedCard.title)
  assert.equal(calls, 2)
  assert.match(requests[1].messages[1].content[0].text, /一行完整合法 JSON/)
})

test('uploaded image recognition returns the reviewable card without waiting for variant generation', async () => {
  const responses = [
    JSON.stringify({ ...recognizedCard, variants: undefined }),
    JSON.stringify({ variants: recognizedCard.variants }),
  ]
  let calls = 0
  const service = new StudentWrongQuestionAiAnalysisService(
    {
      knowledgePrompt: {
        findFirst: async () => ({ systemPrompt: '只输出 JSON', maxTokens: 4096, temperature: 0.3 }),
      },
      aiModel: {
        findFirst: async () => ({ provider: 'openai', modelCode: 'gpt-5.6-sol' }),
      },
    } as any,
    {} as any,
    {
      complete: async () => ({ content: responses[calls++] }),
    } as any,
    { resolve: () => 'vision-model' } as any,
  )

  const card = await service.recognizeUploadedQuestionImage({ mimeType: 'image/png', data: Buffer.from('fixture') })

  assert.equal(calls, 1)
  assert.equal(card.title, recognizedCard.title)
  assert.equal(card.variants.length, 0)
})

test('uploaded image recognition prefers the complete card over an earlier reasoning JSON object', async () => {
  const service = new StudentWrongQuestionAiAnalysisService(
    {
      knowledgePrompt: {
        findFirst: async () => ({ systemPrompt: '只输出 JSON', maxTokens: 4096, temperature: 0.3 }),
      },
      aiModel: {
        findFirst: async () => ({ provider: 'openai', modelCode: 'gpt-5.6-sol' }),
      },
    } as any,
    {} as any,
    {
      complete: async () => ({ content: `<think>${JSON.stringify({ analysis: '先分析题图' })}</think>\n${JSON.stringify(recognizedCard)}` }),
    } as any,
    { resolve: () => 'vision-model' } as any,
  )

  const card = await service.recognizeUploadedQuestionImage({ mimeType: 'image/png', data: Buffer.from('fixture') })

  assert.equal(card.title, recognizedCard.title)
  assert.equal(card.correctAnswer, recognizedCard.correctAnswer)
})

test('uploaded image recognition selects GLM Flash directly and leaves enough output for a complete card', async () => {
  const aliases: string[] = []
  const maxTokens: number[] = []
  const service = new StudentWrongQuestionAiAnalysisService(
    {
      knowledgePrompt: {
        findFirst: async () => ({ systemPrompt: '只输出 JSON', maxTokens: 4096, temperature: 0.3 }),
      },
      aiModel: {
        findMany: async () => [
          { provider: 'zhipu', modelCode: 'glm-5.3-flash' },
        ],
      },
    } as any,
    {} as any,
    {
      complete: async ({ modelAlias, maxTokens: requestedMaxTokens }: any) => {
        aliases.push(modelAlias)
        maxTokens.push(requestedMaxTokens)
        return { content: modelAlias === 'kimi-vision' ? JSON.stringify(recognizedCard) : JSON.stringify({ error: 'the GPT fallback must not run' }) }
      },
    } as any,
    { resolve: ({ provider }: any) => provider === 'openai' ? 'gpt-vision' : 'kimi-vision' } as any,
  )

  const card = await service.recognizeUploadedQuestionImage({ mimeType: 'image/png', data: Buffer.from('fixture') })

  assert.equal(card.title, recognizedCard.title)
  assert.deepEqual(aliases, ['kimi-vision'])
  assert.deepEqual(maxTokens, [4096])
})

test('uploaded image recognition sends a real first-content signal before the final validated card', async () => {
  const encoded = JSON.stringify(recognizedCard)
  const service = new StudentWrongQuestionAiAnalysisService(
    {
      aiModel: {
        findFirst: async () => ({
          provider: 'moonshot', modelCode: 'kimi-k3', encryptedApiKey: encrypt('sk-test-wrong-question-vision'),
          apiEndpoint: 'https://api.moonshot.cn/v1/chat/completions',
        }),
      },
    } as any,
    {
      get: () => ({
        supportsStreaming: () => true,
        buildStreamRequest: () => ({ url: 'https://unused.example', method: 'POST', headers: {}, body: {} }),
        parseStreamLine: (line: string) => line === 'data: first' ? { content: encoded.slice(0, 14), done: false }
          : line === 'data: rest' ? { content: encoded.slice(14), done: false }
          : line === 'data: [DONE]' ? { done: true } : null,
      }),
    } as any,
    { stream: async function* () { throw new Error('Gateway should not be called without an alias') } } as any,
    ChatGatewayRouting.disabled(),
    async () => new Response(streamFrom(['data: first\n\n', 'data: rest\n\n', 'data: [DONE]\n\n']), { status: 200 }),
  )

  const events = [] as any[]
  for await (const event of service.recognizeUploadedQuestionImageStream({ mimeType: 'image/png', data: Buffer.from('fixture') })) events.push(event)

  assert.deepEqual(events.map(event => event.type), ['first_content', 'preview', 'preview', 'completed'])
  assert.ok(events[1].preview.title.length > 0)
  assert.ok(events[1].preview.title.length < recognizedCard.title.length)
  assert.deepEqual(events.at(-1).recognized, { ...recognizedCard, variants: [] })
  assert.equal('content' in events[0], false)
})

test('streaming recognition retries once when the streamed JSON is incomplete', async () => {
  let completeCalls = 0
  const service = new StudentWrongQuestionAiAnalysisService(
    { aiModel: { findMany: async () => [{ provider: 'zhipu', modelCode: 'glm-5.3-flash' }] } } as any,
    {} as any,
    {
      stream: async function* () { yield { content: '{"title":"中途结束' } },
      complete: async () => { completeCalls += 1; return { content: JSON.stringify(recognizedCard) } },
    } as any,
    { resolve: () => 'vision-model' } as any,
  )

  const events: any[] = []
  for await (const event of service.recognizeUploadedQuestionImageStream({ mimeType: 'image/png', data: Buffer.from('fixture') })) events.push(event)

  assert.equal(completeCalls, 1)
  assert.equal(events.at(-1).type, 'completed')
  assert.equal(events.at(-1).recognized.title, recognizedCard.title)
})

test('uploaded image recognition turns empty provider content into a safe 503 instead of a 500', async () => {
  const service = new StudentWrongQuestionAiAnalysisService(
    {
      knowledgePrompt: {
        findFirst: async () => ({ systemPrompt: '只输出 JSON', maxTokens: 4096, temperature: 0.3 }),
      },
      aiModel: {
        findFirst: async () => ({
          provider: 'moonshot',
          modelCode: 'kimi-k3',
          encryptedApiKey: encrypt('sk-test-wrong-question-vision'),
          apiEndpoint: 'https://api.moonshot.cn/v1/chat/completions',
        }),
      },
    } as any,
    {
      get: () => ({
        buildChatRequest: (_apiKey: string, request: any) => ({ url: 'https://unused.example', method: 'POST', headers: {}, body: request }),
        parseChatResponse: () => '（模型返回为空）',
      }),
    } as any,
    {} as any,
    ChatGatewayRouting.disabled(),
    async () => new Response(JSON.stringify({ choices: [{ message: { content: '' } }] }), { status: 200 }),
  )

  await assert.rejects(
    () => service.recognizeUploadedQuestionImage({ mimeType: 'image/png', data: Buffer.from('fixture') }),
    (error: any) => error.getStatus() === 503
      && error.getResponse().code === 'wrong_question_ai_unavailable'
      && error.getResponse().message === 'AI 分析暂时不可用（模型返回为空）',
  )
})

function streamFrom(parts: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  return new ReadableStream({ start(controller) { for (const part of parts) controller.enqueue(encoder.encode(part)); controller.close() } })
}

test('uploaded choice recognition preserves available options including incomplete editable drafts', async () => {
  for (const options of [recognizedCard.options, [...recognizedCard.options, { label: 'C', content: '第三项' }, { label: 'D', content: '第四项' }], []]) {
    const service = new StudentWrongQuestionAiAnalysisService(
      { aiModel: { findFirst: async () => ({ provider: 'openai', modelCode: 'vision' }) } } as any,
      {} as any,
      { complete: async () => ({ content: JSON.stringify({ ...recognizedCard, options }) }) } as any,
      { resolve: () => 'vision-model' } as any,
    )
    const result = service.recognizeUploadedQuestionImage({ mimeType: 'image/png', data: Buffer.from('fixture') })
    assert.deepEqual((await result).options, options)
  }
})

for (const response of [
  { solvable: true, correctAnswer: 'A', analysis: '重新求解依据' },
  { solvable: true, correctAnswer: 'Z', analysis: '无效标签' },
  { solvable: false, correctAnswer: 'A', analysis: '条件不足' },
]) test(`校正题面的标准答案核验：${JSON.stringify(response)}`, async () => {
  let sent: any
  const service = new StudentWrongQuestionAiAnalysisService(
    { aiModel: { findFirst: async () => ({ provider: 'zhipu', modelCode: 'glm-5.3-flash' }) } } as any, {} as any,
    { complete: async (input: any) => { sent = input; return { content: JSON.stringify(response) } } } as any,
    { resolve: () => 'vision-model' } as any,
  )
  const result = service.reviewUploadedQuestion(recognizedCard as any)
  if (response.solvable && response.correctAnswer === 'A') {
    assert.deepEqual(await result, { correctAnswer: 'A', analysis: '重新求解依据' })
    const input = JSON.parse(sent.messages[1].content)
    assert.deepEqual(input.options, recognizedCard.options)
    assert.equal(input.correctAnswer, undefined); assert.equal(input.userAnswer, undefined)
  } else await assert.rejects(result)
})

for (const completed of [false, true]) test(`追问兼容流必须正常结束，不能将EOF当作完成（completed=${completed}）`, async () => {
  const service = new StudentWrongQuestionAiAnalysisService(
    { aiModel: { findMany: async () => [{ id: 1, provider: 'openai', modelCode: 'fixture', encryptedApiKey: encrypt('sk-synthetic-stream-test') }] } } as any,
    { get: () => ({ supportsStreaming: () => true, buildStreamRequest: () => ({ url: 'https://fixture.invalid', method: 'POST', headers: {} }), parseStreamLine: (line: string) => line === 'data: [DONE]' ? { done: true } : line === 'data: partial' ? { content: '常数项是不含字母的项。' } : null }) } as any,
    {} as any, { resolve: () => null } as any,
    async () => new Response('data: partial\n\n' + (completed ? 'data: [DONE]\n\n' : '')),
  )
  const read = async () => { const chunks: string[] = []; for await (const chunk of service.discussLearningStream({ mode: 'guide', messages: [{role:'user',content:'常数项是什么'}] })) chunks.push(chunk); return chunks.join('') }
  if (completed) assert.equal(await read(), '常数项是不含字母的项。')
  else await assert.rejects(read(), /提前结束/)
})

for (const stage of ['before-content', 'after-content', 'before-start']) test(`uploaded recognition cancellation ${stage} reaches the gateway and never repairs or completes`, async () => {
  const controller = new AbortController()
  let streams = 0, repairs = 0
  const service = new StudentWrongQuestionAiAnalysisService(
    { aiModel: { findMany: async () => [{ id: 6, provider: 'zhipu', modelCode: 'glm-5.3-flash' }] } } as any,
    {} as any,
    { stream: async function* (request: any) {
      streams++
      assert.ok(request.signal instanceof AbortSignal)
      if (stage === 'before-content') { controller.abort(); request.signal.throwIfAborted() }
      yield { content: '{"title":"partial' }
      controller.abort()
      request.signal.throwIfAborted()
    }, complete: async () => { repairs++; return { content: '{}' } } } as any,
    { resolve: () => 'vision' } as any,
  )
  if (stage === 'before-start') controller.abort()
  const events: any[] = []
  await assert.rejects(async () => {
    for await (const event of service.recognizeUploadedQuestionImageStream({ mimeType: 'image/png', data: Buffer.from('synthetic') }, controller.signal)) events.push(event)
  }, { name: 'AbortError' })
  assert.equal(streams, stage === 'before-start' ? 0 : 1)
  assert.equal(repairs, 0)
  assert.equal(events.some(event => event.type === 'completed'), false)
})

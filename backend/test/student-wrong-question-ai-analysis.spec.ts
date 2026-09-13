import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'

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

test('uploaded wrong-question recognition rejects an incomplete variant set from the local instruction', async () => {
  const service = new StudentWrongQuestionAiAnalysisService(
    {
      knowledgePrompt: { findFirst: async () => ({ systemPrompt: '只输出 JSON', maxTokens: 4096, temperature: 0.3 }) },
      aiModel: { findFirst: async () => ({ provider: 'openai', modelCode: 'gpt-4.1-mini' }) },
    } as any,
    {} as any,
    { complete: async () => ({ content: JSON.stringify({ title: '题目', type: 'single_choice', correctAnswer: 'A', variants: [] }) }) } as any,
    ChatGatewayRouting.fromEnv({ STUDENT_WRONG_QUESTION_AI_GATEWAY_ENABLED: 'true', AI_GATEWAY_MODEL_ALIASES: JSON.stringify({ 'openai:gpt-4.1-mini': 'wrong-question-gpt-vision' }) }, 'STUDENT_WRONG_QUESTION_AI_GATEWAY_ENABLED'),
  )
  await assert.rejects(() => service.recognizeUploadedQuestionImage({ mimeType: 'image/png', data: Buffer.from('question-image') }), /五道变式题/)
})

test('uploaded wrong-question recognition sends the original image to the configured GPT or Kimi Gateway alias', async () => {
  const gatewayRequests: any[] = []
  const service = new StudentWrongQuestionAiAnalysisService(
    {
      knowledgePrompt: { findFirst: async () => ({ systemPrompt: '只输出 JSON', maxTokens: 4096, temperature: 0.3 }) },
      aiModel: { findFirst: async () => ({ provider: 'openai', modelCode: 'gpt-4.1-mini' }) },
    } as any,
    {} as any,
    {
      complete: async (request: any) => {
        gatewayRequests.push(request)
        return { content: JSON.stringify({
          title: '分解因式', type: 'single_choice', subject: '数学', knowledgePoints: ['完全平方公式'], difficulty: 2,
          userAnswer: 'B', correctAnswer: 'A', errorReason: '符号错误', remediation: '复习公式', stepHints: ['观察中间项'], analysis: '解析', pitfalls: ['符号'],
          options: [{ label: 'A', content: '(x-3)²' }, { label: 'B', content: '(x+3)²' }],
          variants: Array.from({ length: 5 }, (_, index) => ({ title: `变式 ${index + 1}`, type: 'single_choice', difficulty: 2, level: index < 2 ? 'basic' : index < 4 ? 'intermediate' : 'advanced', correctAnswer: 'A', analysis: '解析', options: [{ label: 'A', content: '正确' }, { label: 'B', content: '错误' }] })),
        }) }
      },
    } as any,
    ChatGatewayRouting.fromEnv({ STUDENT_WRONG_QUESTION_AI_GATEWAY_ENABLED: 'true', AI_GATEWAY_MODEL_ALIASES: JSON.stringify({ 'openai:gpt-4.1-mini': 'wrong-question-gpt-vision' }) }, 'STUDENT_WRONG_QUESTION_AI_GATEWAY_ENABLED'),
  )

  const result = await service.recognizeUploadedQuestionImage({ mimeType: 'image/png', data: Buffer.from('question-image') })

  assert.equal(result.variants.length, 5)
  assert.equal(gatewayRequests.length, 1)
  assert.equal(gatewayRequests[0].modelAlias, 'wrong-question-gpt-vision')
  assert.deepEqual(gatewayRequests[0].messages[1].content[1], {
    type: 'image_url', image_url: { url: `data:image/png;base64,${Buffer.from('question-image').toString('base64')}` },
  })
})

test('uploaded wrong-question recognition fails closed instead of using an OCR or non-vision model', async () => {
  let gatewayCalled = false
  const service = new StudentWrongQuestionAiAnalysisService(
    {
      knowledgePrompt: { findFirst: async () => ({ systemPrompt: '只输出 JSON', maxTokens: 4096, temperature: 0.3 }) },
      aiModel: { findFirst: async () => ({ provider: 'deepseek', modelCode: 'deepseek-chat' }) },
    } as any,
    {} as any,
    { complete: async () => { gatewayCalled = true; return { content: '{}' } } } as any,
    ChatGatewayRouting.fromEnv({ STUDENT_WRONG_QUESTION_AI_GATEWAY_ENABLED: 'true', AI_GATEWAY_MODEL_ALIASES: JSON.stringify({ 'deepseek:deepseek-chat': 'text-only' }) }, 'STUDENT_WRONG_QUESTION_AI_GATEWAY_ENABLED'),
  )

  await assert.rejects(
    () => service.recognizeUploadedQuestionImage({ mimeType: 'image/png', data: Buffer.from('question-image') }),
    /当前模型设为 GPT 或 Kimi/,
  )
  assert.equal(gatewayCalled, false)
})

test('Student V1 HTTP adapter delegates wrong-question analysis to the dedicated deep module', () => {
  const controller = readFileSync(join(process.cwd(), 'src/student/student.controller.ts'), 'utf8')
  const legacyService = readFileSync(join(process.cwd(), 'src/student/student.service.ts'), 'utf8')

  assert.match(controller, /wrongQuestionAiAnalysis\.analyze\(id, req\.user\.id, body\)/)
  assert.doesNotMatch(legacyService, /async aiAnalysis\(/)
  assert.doesNotMatch(legacyService, /decrypt\(model\.encryptedApiKey\)/)
})

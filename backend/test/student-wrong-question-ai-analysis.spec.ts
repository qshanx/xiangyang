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

test('Student V1 HTTP adapter delegates wrong-question analysis to the dedicated deep module', () => {
  const controller = readFileSync(join(process.cwd(), 'src/student/student.controller.ts'), 'utf8')
  const legacyService = readFileSync(join(process.cwd(), 'src/student/student.service.ts'), 'utf8')

  assert.match(controller, /wrongQuestionAiAnalysis\.analyze\(id, req\.user\.id, body\)/)
  assert.doesNotMatch(legacyService, /async aiAnalysis\(/)
  assert.doesNotMatch(legacyService, /decrypt\(model\.encryptedApiKey\)/)
})

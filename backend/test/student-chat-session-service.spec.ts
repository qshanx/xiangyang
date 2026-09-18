import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { NestFactory } from '@nestjs/core'
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { ChatGatewayRouting, STUDENT_WRONG_QUESTION_AI_GATEWAY_ROUTING } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { CHAT_COMPLETION_PORT } from '../src/learning-core/ports/chat-completion.port'
import { StudentChatSessionService } from '../src/student/student-chat-session.service'
import { TEACHING_INSTRUCTIONS } from '../src/prompt-admin/public'
import { PromptAdminService } from '../src/prompt-admin/prompt-admin.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { LEARNING_ROUND_STREAM_PARTICIPANT } from '../src/learning-core/round/implementation/learning-round-stream-participant'
import { TUTOR_QUALITY_FEEDBACK_DELETION_PARTICIPANT } from '../src/learning-core/tutor-quality/implementation/tutor-quality-feedback-deletion-participant'

test('Student chat session provider resolves the Prisma token', async () => {
  const app = await NestFactory.createApplicationContext({
    module: class StudentChatSessionSmokeModule {},
    providers: [
      StudentChatSessionService,
      { provide: 'PRISMA', useValue: {} },
      { provide: LEARNING_ROUND_STREAM_PARTICIPANT, useValue: {} },
      { provide: TUTOR_QUALITY_FEEDBACK_DELETION_PARTICIPANT, useValue: {} },
      { provide: TEACHING_INSTRUCTIONS, useValue: {} },
    ],
  }, { logger: false, abortOnError: false })

  try {
    assert.ok(app.get(StudentChatSessionService))
  } finally {
    await app.close()
  }
})

test('配置教练指令选择透传取消信号，且不写入会话状态', async () => {
  const abort = new AbortController()
  let receivedSignal: AbortSignal | undefined
  const prisma: any = {
    chatSession: {
      findFirst: async () => ({ id: 41, userId: 8, status: 1, selectedKbIds: '[11]', instructionVersionId: 9 }),
      updateMany: async () => assert.fail('保持当前版本时不应写入会话'),
    },
  }
  const teaching: any = {
    resolve: async (_input: unknown, options?: { signal?: AbortSignal }) => {
      receivedSignal = options?.signal
      return { kind: 'selected', instruction: { versionId: 9, instructionId: 2, name: '已固定教练', systemPrompt: '安全指令', requiresKnowledgeBase: true } }
    },
  }
  const service = new StudentChatSessionService(prisma, {} as any, undefined, teaching)

  const result = await service.resolveTeachingInstruction(41, 8, {
    question: '请解释', subject: '数学', authorizedKnowledgeBaseIds: [11], modelAlias: 'coach', requireKnowledgeBase: false,
  }, { signal: abort.signal })

  assert.equal(result.kind, 'selected')
  assert.equal(receivedSignal, abort.signal)
})

test('配置教练在选择指令前已经取消时不调用模型', async () => {
  const abort = new AbortController()
  abort.abort()
  const service = new PromptAdminService({} as any, {
    complete: async () => assert.fail('已取消的选择不应调用模型'),
  } as any)

  await assert.rejects(service.resolve({
    question: '取消前的问题', subject: '数学', authorizedKnowledgeBaseIds: [11], modelAlias: 'coach', requireKnowledgeBase: false,
  }, { signal: abort.signal }), { name: 'AbortError' })
})

test('Student wrong-question analysis starts without a custom fetcher provider', async () => {
  const app = await NestFactory.createApplicationContext({
    module: class StudentWrongQuestionAnalysisSmokeModule {},
    providers: [
      StudentWrongQuestionAiAnalysisService,
      { provide: 'PRISMA', useValue: {} },
      { provide: AdapterRegistry, useValue: {} },
      { provide: CHAT_COMPLETION_PORT, useValue: {} },
      {
        provide: STUDENT_WRONG_QUESTION_AI_GATEWAY_ROUTING,
        useValue: ChatGatewayRouting.fromEnv({}),
      },
    ],
  }, { logger: false, abortOnError: false })

  try {
    assert.ok(app.get(StudentWrongQuestionAiAnalysisService))
  } finally {
    await app.close()
  }
})

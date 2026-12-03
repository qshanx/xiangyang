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

test('配置教练发现教材已切换时，不按过期教材选指令或固定版本', async () => {
  const prisma = {
    chatSession: {
      findFirst: async () => ({ id: 41, userId: 8, status: 1, selectedKbIds: '[12]', instructionVersionId: null }),
      updateMany: async () => assert.fail('教材变化后不应固定旧教材的指令'),
    },
  }
  const teaching = { resolve: async () => assert.fail('教材变化后不应选择旧教材的指令') }
  const service = new StudentChatSessionService(prisma as any, {} as any, undefined, teaching)

  await assert.rejects(service.resolveTeachingInstruction(41, 8, {
    question: '请解释', subject: '数学', authorizedKnowledgeBaseIds: [11], modelAlias: 'coach', requireKnowledgeBase: true,
  }, { observedSelectedKbIds: '[11]' }), { status: 409 })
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

function publishedInstruction(id: number, scope?: { subjectId: number | null; materialId: number | null }) {
  const constraints = { coach: {
    enabled: true, requiresKnowledgeBase: true, name: `指令 ${id}`, description: '练习',
    knowledgeBaseIds: [], ...(scope ? { scope } : {}),
  } }
  return { id, name: `指令 ${id}`, description: '练习', status: 1, constraints,
    currentVersion: { id: id * 10, promptId: id, systemPrompt: `版本 ${id * 10}`, constraints } }
}

test('指令适用范围只使用已授权资料，并按教材、学科、全局、旧范围筛选候选', async () => {
  const instructions = [
    publishedInstruction(1),
    publishedInstruction(2, { subjectId: null, materialId: null }),
    publishedInstruction(3, { subjectId: 9, materialId: null }),
    publishedInstruction(4, { subjectId: 9, materialId: 11 }),
  ]
  const catalogue = [
    { id: 11, subjectId: 9, textbookId: 71, status: 0, ready: true },
    { id: 12, subjectId: 9, textbookId: 71, status: 0, ready: true },
    { id: 13, subjectId: 9, textbookId: 72, status: 1, ready: true },
    { id: 14, subjectId: 8, textbookId: 73, status: 1, ready: true },
    { id: 15, subjectId: null, textbookId: null, status: 1, ready: true },
    { id: 16, subjectId: 9, textbookId: 71, status: 1, ready: false },
  ]
  let offered: number[] = []
  const service = new PromptAdminService({
    knowledgePrompt: {
      findMany: async () => instructions,
      findFirst: async (query: { where: { id: number } }) => instructions.find(row => row.id === query.where.id),
    },
    knowledgeBase: {
      findMany: async (query: { where: { id: { in: number[] }; isActive: number; status?: number; totalChunks?: { gt: number } } }) => {
        const { id, isActive, status, totalChunks } = query.where
        assert.equal(isActive, 1)
        return catalogue.filter(row => id.in.includes(row.id)
          && (status === undefined || row.status === status)
          && (!totalChunks || row.ready))
      },
    },
  } as any, {
    complete: async (request: { messages: { content: string }[] }) => {
      offered = JSON.parse(request.messages[1].content).candidates.map((row: { instructionId: number }) => row.instructionId)
      return { content: JSON.stringify({ action: 'select', instructionId: offered[0] }) }
    },
  } as any)

  for (const [authorizedKnowledgeBaseIds, instructionId] of [
    [[11, 11], 4],
    [[12], 3],
    [[11, 12], 3],
    [[11, 13], 3],
    [[11, 14], 2],
    [[11, 15], 2],
    [[11, 16], 2],
    [[11, 999], 2],
  ] as const) {
    const result = await service.resolve({ question: '练习', subject: '客户端教材文字不确定范围',
      authorizedKnowledgeBaseIds: [...authorizedKnowledgeBaseIds], modelAlias: 'coach', requireKnowledgeBase: true })
    assert.deepEqual(offered, [instructionId])
    assert.equal(result.kind === 'selected' && result.instruction.instructionId, instructionId)
  }
  instructions.splice(1, 1)
  const result = await service.resolve({ question: '练习', subject: '数学', authorizedKnowledgeBaseIds: [14],
    modelAlias: 'coach', requireKnowledgeBase: true })
  assert.deepEqual(offered, [1])
  assert.equal(result.kind === 'selected' && result.instruction.instructionId, 1)
})

test('教练范围发布新版本后，旧对话仍使用已固定的指令版本与范围', async () => {
  const old = publishedInstruction(4, { subjectId: 9, materialId: 11 })
  const current = publishedInstruction(4, { subjectId: 9, materialId: 12 })
  current.currentVersion.id = 41
  const service = new PromptAdminService({
    knowledgePromptVersion: { findUnique: async () => ({ ...old.currentVersion, prompt: current }) },
    knowledgePrompt: { findMany: async () => [current], findFirst: async () => current },
    knowledgeBase: { findMany: async () => [{ id: 11, subjectId: 9, textbookId: 71 }] },
  } as any, {
    complete: async (request: { messages: { content: string }[] }) => {
      const payload = JSON.parse(request.messages[1].content)
      assert.equal(payload.current.instructionId, 4)
      assert.deepEqual(payload.candidates, [])
      return { content: '{"action":"keep"}' }
    },
  } as any)
  const result = await service.resolve({ question: '继续', subject: '数学', currentVersionId: 40,
    authorizedKnowledgeBaseIds: [11], modelAlias: 'coach', requireKnowledgeBase: true })
  assert.equal(result.kind === 'selected' && result.instruction.versionId, 40)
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

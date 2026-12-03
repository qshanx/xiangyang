import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentV2Service } from '../src/student-v2/student-v2.service'
import { LegacyTutorLearningUnit } from '../src/learning-core/adapters/legacy/legacy-tutor-learning-unit'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'

test('LearningUnit V2 semantic Ask consumes ContentSupply and preserves source compatibility', async () => {
  let messageId = 0
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    chatSessionV2: {
      findUnique: async () => ({ id: 1, userId: 8, knowledgeBaseId: 46, subject: '地理' }),
      update: async () => ({}),
    },
    chatMessageV2: {
      findFirst: async () => null,
      findMany: async () => [],
      create: async ({ data }: any) => ({
        id: ++messageId,
        ...data,
        createdAt: new Date('2026-08-24T10:00:00.000Z'),
      }),
    },
    aiModel: {
      findMany: async () => [{
        id: 4,
        displayName: 'Seven 地理老师',
        name: 'DeepSeek',
        usageTag: null,
        isDefault: 1,
        fallbackModelId: null,
        provider: 'deepseek',
        modelCode: 'deepseek-chat',
        maxTokensLimit: 8192,
      }],
    },
    userRole: { findMany: async () => assert.fail('ContentSupply must own access checks') },
    knowledgeBase: { findMany: async () => assert.fail('ContentSupply must own content identity') },
    knowledgeDocument: { findMany: async () => assert.fail('ContentSupply must own document scope') },
  }
  const retrieval: any = {
    isDeterministicOutlineRequest: () => assert.fail('ContentSupply must own retrieval mode'),
    isDeterministicSectionLocationResult: () => assert.fail('ContentSupply must own retrieval mode'),
    retrieve: async () => assert.fail('LearningUnit caller must not bypass ContentSupply retrieval'),
  }
  let modelChunks: unknown[] = []
  const llm: any = {
    answerWithGatewayModel: async (_question: string, chunks: any[]) => {
      modelChunks = chunks
      return { content: '南方地区的气候特征是湿热。[S1]' }
    },
  }
  const citations: any = {
    resolve: async () => assert.fail('LearningUnit caller must not rebuild ContentSupply sources'),
    selectForAnswer: (_answer: string, sources: any[]) => sources,
  }
  const embedder: any = {
    areKnowledgeBasesReady: async () => assert.fail('ContentSupply must own readiness'),
  }
  let supplyResult: any = {
      status: 'ready',
      contentRef: 'knowledge-base:46',
      retrievalMode: 'semantic',
      sources: [{
        sourceRef: 'chunk:11',
        contentRef: 'knowledge-base:46',
        contentTitle: '七年级下册地理',
        documentRef: 'document:382',
        documentVersionId: 29,
        documentVersionRef: 'document-version:382:4',
        revisionRef: 'sha256:book-hash',
        title: '七年级下册地理.pdf',
        mediaType: 'pdf',
        citationLabel: 'S1',
        pageStart: 13,
        pageEnd: 14,
        snippet: '南方地区气候湿热。',
      }],
      excerpts: [{
        excerptRef: 'chunk:11',
        contentRef: 'knowledge-base:46',
        documentRef: 'document:382',
        documentVersionId: 29,
        score: 0.91,
        title: '七年级下册地理.pdf',
        text: '南方地区气候湿热。',
        pageStart: 13,
        pageEnd: 14,
      }],
  }
  let supplyCalls = 0
  const contentSupply = {
    resolve: async () => {
      supplyCalls++
      return supplyResult
    },
  }
  const service = new StudentV2Service(
    prisma,
    retrieval,
    llm,
    citations,
    embedder,
    new ChatGatewayRouting(true, { 'deepseek:deepseek-chat': 'teacher-primary' }),
    contentSupply,
  )
  const learningUnit = new LegacyTutorLearningUnit({} as any, service)

  const command = {
    type: 'ask',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-content-supply-1',
      idempotencyKey: 'ask-content-supply-1',
      correlationId: 'cycle-content-supply-1',
      occurredAt: '2026-08-24T10:00:00.000Z',
    },
    conversationRef: 'student-v2:1',
    content: '南方地区的气候有什么特征？',
    modelRef: 'model:4',
  } as const
  const outcome = await learningUnit.execute(command)

  assert.deepEqual(modelChunks, [{
    chunkId: 11,
    documentId: 382,
    documentVersionId: 29,
    fileName: '七年级下册地理.pdf',
    content: '南方地区气候湿热。',
    score: 0.91,
    knowledgeBaseId: 46,
    pageStart: 13,
    pageEnd: 14,
  }])
  assert.equal(outcome.answer.content, '南方地区的气候特征是湿热。[S1]')
  assert.deepEqual(outcome.answer.sources, [{
    citationLabel: 'S1',
    knowledgeBaseRef: 'knowledge-base:46',
    knowledgeBaseName: '七年级下册地理',
    documentRef: 'document:382',
    documentVersionId: 29,
    documentVersionRef: 'document-version:382:4',
    chunkRef: 'chunk:11',
    documentName: '七年级下册地理.pdf',
    fileType: 'pdf',
    fileHash: 'book-hash',
    pageStart: 13,
    pageEnd: 14,
    snippet: '南方地区气候湿热。',
  }])
  assert.deepEqual(outcome.retrieval, {
    performed: true,
    knowledgeBaseRef: 'knowledge-base:46',
    totalFound: 1,
    mode: 'semantic',
  })

  supplyResult = {
    ...supplyResult,
    retrievalMode: 'outline',
    sources: [{
      ...supplyResult.sources[0],
      sourceRef: 'document:382',
      snippet: '第七章 南方地区\n  第一节 自然特征与农业',
    }],
    excerpts: [{
      ...supplyResult.excerpts[0],
      excerptRef: 'document:382',
      text: '第七章 南方地区\n  第一节 自然特征与农业',
    }],
  }
  const outline = await learningUnit.execute({
    ...command,
    content: '请列出这本书的完整目录',
    context: {
      ...command.context,
      requestId: 'request-content-supply-outline',
      idempotencyKey: 'ask-content-supply-outline',
    },
  })
  assert.equal(outline.retrieval?.mode, 'outline')
  assert.match(outline.answer.content, /第七章 南方地区/)
  assert.equal(supplyCalls, 2)

  supplyResult = {
    status: 'not_ready',
    contentRef: 'knowledge-base:46',
    code: 'CONTENT_INDEX_NOT_READY',
  }
  const notReady = await learningUnit.execute({
    ...command,
    context: {
      ...command.context,
      requestId: 'request-content-supply-2',
      idempotencyKey: 'ask-content-supply-2',
    },
  })
  assert.equal(notReady.answer.content, '这本教材还在准备中，本次回答没有引用教材。')
  assert.equal(notReady.retrieval, undefined)

  supplyResult = {
    status: 'failed',
    contentRef: 'knowledge-base:46',
    code: 'CONTENT_PROCESSING_FAILED',
  }
  const failed = await learningUnit.execute({
    ...command,
    context: {
      ...command.context,
      requestId: 'request-content-supply-3',
      idempotencyKey: 'ask-content-supply-3',
    },
  })
  assert.equal(failed.answer.content, '教材检索或 AI 老师暂时不可用，请稍后再试。')
  assert.equal(failed.retrieval, undefined)

  supplyResult = {
    status: 'not_accessible',
    contentRef: 'knowledge-base:46',
    code: 'CONTENT_ACCESS_DENIED',
  }
  await assert.rejects(
    () => learningUnit.execute({
      ...command,
      context: {
        ...command.context,
        requestId: 'request-content-supply-4',
        idempotencyKey: 'ask-content-supply-4',
      },
    }),
    /您当前没有权限使用该知识库进行查询/,
  )

  let legacyBypassCalls = 0
  let unavailableMessageId = 100
  const unavailablePrisma: any = {
    $transaction: async (work: any) => work(unavailablePrisma),
    chatSessionV2: {
      findUnique: async () => ({ id: 2, userId: 8, knowledgeBaseId: 46, subject: '地理' }),
      update: async () => ({}),
    },
    chatMessageV2: {
      findFirst: async () => null,
      findMany: async () => [],
      create: async ({ data }: any) => ({
        id: ++unavailableMessageId,
        ...data,
        createdAt: new Date('2026-08-24T10:00:00.000Z'),
      }),
    },
    aiModel: prisma.aiModel,
    userRole: {
      findMany: async () => {
        legacyBypassCalls++
        return [{ role: { name: 'admin_super' } }]
      },
    },
    knowledgeBase: {
      findMany: async () => {
        legacyBypassCalls++
        return [{ id: 46 }]
      },
    },
    knowledgeDocument: {
      findMany: async () => {
        legacyBypassCalls++
        return [{ id: 382 }]
      },
    },
  }
  const unavailableRetrieval = {
    retrieve: async () => {
      legacyBypassCalls++
      return []
    },
  }
  const unavailableService = new StudentV2Service(
    unavailablePrisma,
    unavailableRetrieval as any,
    llm,
    citations,
    embedder,
    new ChatGatewayRouting(true, { 'deepseek:deepseek-chat': 'teacher-primary' }),
  )
  const unavailableLearningUnit = new LegacyTutorLearningUnit({} as any, unavailableService)
  const unavailable = await unavailableLearningUnit.execute({
    ...command,
    conversationRef: 'student-v2:2',
    content: '请列出这本书的完整目录',
    context: {
      ...command.context,
      requestId: 'request-content-supply-unavailable',
      idempotencyKey: 'ask-content-supply-unavailable',
    },
  })
  assert.equal(unavailable.answer.content, '教材检索或 AI 老师暂时不可用，请稍后再试。')
  assert.equal(unavailable.retrieval, undefined)
  assert.equal(legacyBypassCalls, 0)
})

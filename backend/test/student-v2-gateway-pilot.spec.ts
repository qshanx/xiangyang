import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentV2Service } from '../src/student-v2/student-v2.service'
import { LegacyTutorLearningUnit } from '../src/learning-core/adapters/legacy/legacy-tutor-learning-unit'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { PrismaContentSupplyAdapter } from '../src/learning-core/content/adapters/prisma-content-supply'

function createGatewayPilotFixture() {
  let messageId = 0
  let transactionCount = 0
  let directCalls = 0
  const gatewayCalls: any[] = []
  const createdMessages: any[] = []
  const source = {
    citationLabel: 'S1',
    knowledgeBaseId: 1,
    knowledgeBaseName: '数学·七年级下册',
    documentId: 9,
    chunkId: 11,
    documentName: '数学七年级下册.pdf',
    fileType: 'pdf',
    fileHash: 'book-hash',
    pageStart: 13,
    pageEnd: 14,
    snippet: '代入消元法可以把二元一次方程组转化为一元一次方程。',
  }
  const prisma: any = {
    $transaction: async (work: any) => {
      transactionCount++
      return work(prisma)
    },
    chatSessionV2: {
      findUnique: async () => ({ id: 1, userId: 8, knowledgeBaseId: 1, subject: '数学' }),
      update: async () => ({}),
    },
    chatMessageV2: {
      findFirst: async () => null,
      findMany: async () => [],
      create: async ({ data }: any) => {
        createdMessages.push(data)
        return { id: ++messageId, ...data, createdAt: new Date('2026-08-24T02:00:00.000Z') }
      },
    },
    userRole: {
      findMany: async () => [{ roleId: 1, role: { name: 'admin_super' } }],
    },
    knowledgeBase: {
      findMany: async () => [{ id: 1 }],
    },
    knowledgeDocument: {
      findMany: async () => [{ id: 9 }],
    },
    aiModel: {
      findMany: async ({ where, select }: any) => {
        assert.deepEqual(where, { isActive: 1, allowStudentSelect: 1, id: 4 })
        assert.equal(select.modelCode, true)
        assert.equal(select.maxTokensLimit, true)
        assert.equal(select.encryptedApiKey, undefined)
        return [{
          id: 4,
          displayName: 'Seven 数学老师',
          name: 'DeepSeek',
          usageTag: null,
          isDefault: 1,
          fallbackModelId: 7,
          provider: 'deepseek',
          modelCode: 'deepseek-chat',
          maxTokensLimit: 8192,
        }]
      },
    },
  }
  const retrieval: any = {
    retrieve: async () => [{
      chunkId: 11,
      documentId: 9,
      fileName: '数学七年级下册.pdf',
      content: source.snippet,
      score: 0.91,
      knowledgeBaseId: 1,
    }],
  }
  const llm: any = {
    answerWithGatewayModel: async (...args: any[]) => {
      gatewayCalls.push(args)
      return { content: '通过 Gateway 回答：先使用代入消元法。[S1]' }
    },
    answerWithModel: async () => {
      directCalls++
      throw new Error('Gateway 试点开启时不得调用国内直连')
    },
  }
  const citations: any = {
    resolve: async () => [source],
    selectForAnswer: (_answer: string, sources: any[]) => sources,
  }
  const embedder: any = { areKnowledgeBasesReady: async () => true }
  const routing = new ChatGatewayRouting(true, {
    'deepseek:deepseek-chat': 'teacher-primary',
  })
  const contentSupply = new PrismaContentSupplyAdapter({
    store: {
      knowledgeBase: {
        findUnique: async () => ({ id: 1, isActive: 1, parseStatus: 2, embeddingStatus: 2 }),
      },
      knowledgeDocument: prisma.knowledgeDocument,
    },
    canRead: async () => true,
    isReady: ids => embedder.areKnowledgeBasesReady(ids),
    retrieval,
    citations,
  })
  const service = new StudentV2Service(
    prisma,
    retrieval,
    llm,
    citations,
    embedder,
    routing,
    contentSupply,
  )

  return {
    service,
    llm,
    gatewayCalls,
    createdMessages,
    getDirectCalls: () => directCalls,
    getTransactionCount: () => transactionCount,
  }
}

test('LearningUnit V2 Ask uses the configured Gateway alias without provider credentials', async () => {
  const fixture = createGatewayPilotFixture()
  const learningUnit = new LegacyTutorLearningUnit({} as any, fixture.service)

  const outcome = await learningUnit.execute({
    type: 'ask',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-gateway-1',
      idempotencyKey: 'ask-gateway-1',
      correlationId: 'cycle-gateway-1',
      occurredAt: '2026-08-24T02:00:00.000Z',
    },
    conversationRef: 'student-v2:1',
    content: '二元一次方程组怎么解？',
    modelRef: 'model:4',
  })

  assert.equal(outcome.answer.content, '通过 Gateway 回答：先使用代入消元法。[S1]')
  assert.equal(fixture.getDirectCalls(), 0)
  assert.equal(fixture.gatewayCalls.length, 1)
  assert.equal(fixture.gatewayCalls[0][2], 'teacher-primary')
  assert.equal(fixture.gatewayCalls[0][3], 8192)
  assert.equal(fixture.getTransactionCount(), 1)
  assert.equal(fixture.createdMessages.length, 2)
})

test('a Gateway-routed V2 request never falls back to the domestic direct provider', async () => {
  const fixture = createGatewayPilotFixture()
  fixture.llm.answerWithGatewayModel = async () => {
    throw new Error('upstream_timeout')
  }

  const result = await fixture.service.sendMessage(1, 8, {
    content: '再讲一次',
    modelId: 4,
  })

  assert.match(result.assistantMessage.content, /暂时不可用/)
  assert.equal(fixture.getDirectCalls(), 0)
  assert.equal(fixture.getTransactionCount(), 1)
  assert.equal(fixture.createdMessages.length, 2)
})

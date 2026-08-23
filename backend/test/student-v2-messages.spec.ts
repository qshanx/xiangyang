import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentV2Service } from '../src/student-v2/student-v2.service'

test('student V2 greets the user without searching the selected textbook', async () => {
  let messageId = 0
  let knowledgeQueryCount = 0
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    chatSessionV2: {
      findUnique: async () => ({ id: 1, userId: 8, knowledgeBaseId: 1 }),
      update: async () => ({}),
    },
    chatMessageV2: {
      findFirst: async () => null,
      create: async ({ data }: any) => ({
        id: ++messageId,
        ...data,
        createdAt: new Date('2026-07-17T00:00:00.000Z'),
      }),
    },
    userRole: {
      findMany: async () => [{ roleId: 1, role: { name: 'admin_super' } }],
    },
    knowledgeBase: {
      findUnique: async () => ({ id: 1, name: '数学·七年级下册', isActive: 1, totalChunks: 95 }),
      findMany: async () => [{ id: 1 }],
    },
    knowledgeDocument: {
      findMany: async () => [{ id: 9, fileName: '数学七年级下册.pdf' }],
    },
    knowledgeChunk: {
      findMany: async () => {
        knowledgeQueryCount++
        return []
      },
    },
  }
  const service = new StudentV2Service(prisma, {} as any, {} as any, {} as any, {} as any)

  const result = await service.sendMessage(1, 8, { content: '你好' })

  assert.equal(result.queryDetail, null)
  assert.equal(knowledgeQueryCount, 0)
  assert.match(result.assistantMessage.content, /你好/)
  assert.doesNotMatch(result.assistantMessage.content, /未匹配|未命中/)
})

test('完整的指代式教材问题不携带无关历史，简短追问仍保留上下文', () => {
  const service = new StudentV2Service({} as any, {} as any, {} as any, {} as any, {} as any)

  assert.equal((service as any).needsConversationHistory('这个教材的一元一次不等式定义是什么？'), false)
  assert.equal((service as any).needsConversationHistory('这个为什么？'), true)
  assert.equal((service as any).needsConversationHistory('继续'), true)
})

test('student V2 atomically persists semantic answers, sources and model failure replies', async () => {
  let messageId = 0
  let transactionCount = 0
  let fallbackEnabled = false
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
    chapter: '第七章 二元一次方程组',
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
        return { id: ++messageId, ...data, createdAt: new Date('2026-07-17T00:00:00.000Z') }
      },
    },
    userRole: {
      findMany: async () => [{ roleId: 1, role: { name: 'admin_super' } }],
    },
    knowledgeBase: {
      findUnique: async () => ({ id: 1, name: '数学·七年级下册', isActive: 1, totalChunks: 95 }),
      findMany: async () => [{ id: 1 }],
    },
    knowledgeDocument: {
      findMany: async () => [{ id: 9, fileName: '数学七年级下册.pdf' }],
    },
    aiModel: {
      findFirst: async ({ where }: any) => where?.id
        ? { id: 7, displayName: '本地Qwen', name: '本地Qwen' }
        : {
            id: 4,
            displayName: '主模型',
            name: '主模型',
            fallbackModelId: fallbackEnabled ? 7 : null,
          },
    },
  }
  const embedder: any = { areKnowledgeBasesReady: async () => true }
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
    answerWithModel: async (_question: string, _chunks: any[], _modelId: number, options: any) => {
      assert.equal(options.responseMode, 'direct_answer')
      assert.deepEqual(options.historyMessages, [])
      return { content: '可以先用代入消元法，把其中一个未知数表示出来。[S1]' }
    },
  }
  const citations: any = {
    resolve: async () => [source],
    selectForAnswer: (_answer: string, sources: any[]) => sources,
  }
  const service = new StudentV2Service(prisma, retrieval, llm, citations, embedder)

  const result = await service.sendMessage(1, 8, { content: '二元一次方程组怎么解？' })

  assert.equal(result.assistantMessage.content, '可以先用代入消元法，把其中一个未知数表示出来。[S1]')
  assert.deepEqual(result.assistantMessage.sources, [source])
  assert.deepEqual(createdMessages[1].sources, [source])
  assert.equal(transactionCount, 1)

  llm.answerWithModel = async () => { throw new Error('本地模型超时') }
  const failureResult = await service.sendMessage(1, 8, { content: '再讲一次' })

  assert.match(failureResult.assistantMessage.content, /暂时不可用/)
  assert.deepEqual(failureResult.assistantMessage.sources, [source])
  assert.deepEqual(createdMessages[3].sources, [source])
  assert.equal(transactionCount, 2)

  fallbackEnabled = true
  llm.answerWithModel = async (_question: string, _chunks: any[], modelId: number) => {
    if (modelId === 4) throw new Error('主模型余额不足')
    return { content: '已切换本地模型：相反数相加为零，所以可以消去未知数。[S1]' }
  }
  const fallbackResult = await service.sendMessage(1, 8, { content: '为什么能消元？' })

  assert.equal(fallbackResult.assistantMessage.content, '已切换本地模型：相反数相加为零，所以可以消去未知数。[S1]')
  assert.deepEqual(fallbackResult.assistantMessage.sources, [source])
  assert.deepEqual(createdMessages[5].sources, [source])
  assert.equal(transactionCount, 3)
})

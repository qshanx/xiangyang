process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET ||= 'test-learning-evidence-source-version-secret'
import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentV2Service } from '../src/student-v2/student-v2.service'
import { StudentService } from '../src/student/student.service'
import { LegacyTutorLearningUnit } from '../src/learning-core/adapters/legacy/legacy-tutor-learning-unit'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { PrismaLearningEvidenceAdapter } from '../src/learning-core/evidence/adapters/prisma-learning-evidence'
import { LearningCoreError } from '../src/learning-core/public/v1'

for (const temporaryLocation of [false, true]) {
test(`V1 LearningUnit Ask atomically writes and replays evidence${temporaryLocation ? ' with temporary RAG location citations' : ''}`, async () => {
  const citationSources: any[] = temporaryLocation ? [
    { knowledgeBaseId: 63, documentId: 522, chunkId: -522, snippet: '确定性教材定位' },
    { knowledgeBaseId: 63, documentId: 522, chunkId: -98, snippet: '未找到可核验图形，不猜图' },
    { knowledgeBaseId: 63, documentId: 522, chunkId: 72, snippet: '实际正文块' },
  ] : []
  let insideTransaction = false
  let transactionCount = 0
  let messageId = 0
  const messageRows: any[] = []
  const evidenceRows: any[] = []
  const outboxRows: any[] = []
  const session = {
    id: 41,
    userId: 8,
    subject: '数学',
    grade: '七年级',
    selectedKbIds: '[]',
    selectedModelId: 7,
    selectedModel: null,
  }
  const prisma: any = {
    $transaction: async (work: any) => {
      transactionCount++
      insideTransaction = true
      const messageCount = messageRows.length
      const evidenceCount = evidenceRows.length
      const outboxCount = outboxRows.length
      try {
        return await work(prisma)
      } catch (error) {
        messageRows.splice(messageCount)
        evidenceRows.splice(evidenceCount)
        outboxRows.splice(outboxCount)
        throw error
      } finally {
        insideTransaction = false
      }
    },
    chatSession: {
      findFirst: async () => session,
      updateMany: async () => ({ count: 1 }),
      update: async () => session,
    },
    chatMessage: {
      findFirst: async ({ where, orderBy }: any) => orderBy ? messageRows.at(-1) : messageRows.find(m => m.requestKey === where.requestKey) || null,
      findUniqueOrThrow: async ({ where }: any) => messageRows.find(m => m.id === where.id),
      updateMany: async ({ where, data }: any) => {
        const rows = messageRows.filter(m => m.id === where.id && m.contentType === where.contentType)
        rows.forEach(m => Object.assign(m, data)); return { count: rows.length }
      },
      count: async () => messageRows.length,
      create: async ({ data }: any) => {
        assert.equal(insideTransaction, true)
        const row = {
          id: ++messageId,
          ...data,
          createdAt: new Date('2026-08-24T06:00:00.000Z'),
        }
        messageRows.push(row)
        return row
      },
      findMany: async ({ where }: any) => messageRows.filter(row => (
        row.sessionId === where.sessionId && (!where.id?.in || where.id.in.includes(row.id))
      )),
    },
    aiModel: {
      findFirst: async () => ({ id: 7 }),
      findUnique: async () => ({ displayName: '测试老师', usageTag: 'test', provider: 'test', modelCode: 'test-model' }),
    },
    learningEvidenceRecord: {
      findUnique: async ({ where }: any) => evidenceRows.find(row => (
        row.idempotencyKey === where.idempotencyKey
      )) || null,
      createMany: async ({ data }: any) => {
        assert.equal(insideTransaction, true)
        if (data[0].idempotencyKey === 'v1-ask-evidence-failure') {
          throw new Error('evidence store unavailable')
        }
        evidenceRows.push({ id: evidenceRows.length + 1, ...data[0] })
        return { count: 1 }
      },
      findMany: async ({ where }: any) => evidenceRows.filter(row => (
        row.learnerId === where.learnerId
        && (!where.idempotencyKey || row.idempotencyKey === where.idempotencyKey)
      )),
    },
    learningEventOutbox: {
      createMany: async ({ data }: any) => {
        assert.equal(insideTransaction, true)
        outboxRows.push({ id: outboxRows.length + 1, ...data[0] })
        return { count: 1 }
      },
    },
  }
  const evidence = new PrismaLearningEvidenceAdapter(prisma)
  const service = new StudentService(
    prisma,
    {} as any,
    {
      answerWithModel: async () => ({ content: '测试老师的回答。', sources: [] }),
      answerWithModelStream: async () => ({
        stream: (async function* () { yield '测试老师的回答。' })(),
      }),
    } as any,
    {} as any,
    {} as any,
    { selectForAnswer: () => citationSources } as any,
  )
  ;(service as any).getMessages = async () => messageRows.map(row => ({ sequence: row.sequence }))
  const learningUnit = new LegacyTutorLearningUnit(
    service,
    {} as any,
    evidence,
    transaction => evidence.inTransaction(transaction),
  )
  const command = {
    type: 'ask',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-v1-ask-evidence-1',
      idempotencyKey: 'v1-ask-evidence-1',
      correlationId: 'cycle-v1-evidence-1',
      occurredAt: '2026-08-24T06:00:00.000Z',
    },
    conversationRef: 'student-v1:41',
    content: '你好',
  } as const

  const outcome = await learningUnit.execute(command)
  const replay = await learningUnit.execute(command)
  const streamCommand = {
    ...command,
    context: {
      ...command.context,
      requestId: 'request-v1-stream-evidence-1',
      idempotencyKey: 'v1-stream-evidence-1',
    },
  }
  const streamEvents: any[] = []
  for await (const event of learningUnit.stream(streamCommand)) streamEvents.push(event)
  const completed = streamEvents.find(event => event.type === 'completed')
  assert.ok(completed)
  const streamReplay = await learningUnit.execute(streamCommand)
  assert.deepEqual(completed.outcome, streamReplay)
  await assert.rejects(
    () => learningUnit.execute({ ...command, content: '不同的问题' }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'idempotency_conflict',
  )
  await assert.rejects(
    () => learningUnit.execute({
      ...command,
      context: {
        ...command.context,
        requestId: 'request-v1-ask-evidence-failure',
        idempotencyKey: 'v1-ask-evidence-failure',
      },
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )

  assert.equal(transactionCount, 4)
  assert.equal(messageRows.length, 4)
  assert.equal(evidenceRows.length, 2)
  assert.equal(outboxRows.length, 2)
  assert.equal(evidenceRows[0].behaviorType, 'tutor_answered')
  assert.equal(evidenceRows[0].sourceRef, 'student-v1:41')
  assert.deepEqual(evidenceRows[0].contentRefs, temporaryLocation ? ['knowledge-base:63', 'document:522', 'chunk:72'] : [])
  assert.deepEqual(messageRows[1].sources, citationSources, '对话定位来源保持，不能伪造正文chunk身份')
  assert.deepEqual(evidenceRows[0].evidence.refs, [
    'student-v1-message:1',
    'student-v1-message:2',
  ])
  assert.deepEqual(outcome.evidenceRefs, ['learning-evidence:1'])
  assert.deepEqual(completed.outcome.evidenceRefs, ['learning-evidence:2'])
  assert.deepEqual(replay, outcome)
})
}

test('concurrent V2 LearningUnit Ask writes one traceable evidence and replays the winning response', async () => {
  let insideTransaction = false
  let transactionCount = 0
  let messageId = 0
  const messageRows: any[] = []
  const evidenceRows: any[] = []
  const outboxRows: any[] = []
  let releaseInitialLookups!: () => void
  const initialLookupsReady = new Promise<void>(resolve => { releaseInitialLookups = resolve })
  let initialLookupCount = 0
  let transactionTail = Promise.resolve()
  const prisma: any = {
    $transaction: async (work: any) => {
      const previousTransaction = transactionTail
      let releaseTransaction!: () => void
      transactionTail = new Promise<void>(resolve => { releaseTransaction = resolve })
      await previousTransaction
      transactionCount++
      insideTransaction = true
      const messageCount = messageRows.length
      const evidenceCount = evidenceRows.length
      const outboxCount = outboxRows.length
      try {
        return await work(prisma)
      } catch (error) {
        messageRows.splice(messageCount)
        evidenceRows.splice(evidenceCount)
        outboxRows.splice(outboxCount)
        throw error
      } finally {
        insideTransaction = false
        releaseTransaction()
      }
    },
    chatSessionV2: {
      findUnique: async ({ where }: any) => ({
        id: where.id,
        userId: where.id === 2 ? 9 : 8,
        knowledgeBaseId: null,
        subject: '数学',
      }),
      update: async () => ({}),
    },
    chatMessageV2: {
      findFirst: async () => null,
      findMany: async ({ where }: any) => messageRows.filter(row => (
        row.sessionId === where.sessionId && (!where.id?.in || where.id.in.includes(row.id))
      )),
      create: async ({ data }: any) => {
        if (messageRows.some(row => (
          row.sessionId === data.sessionId && row.sequence === data.sequence
        ))) {
          throw Object.assign(new Error('unique message sequence'), { code: 'P2002' })
        }
        const row = {
          id: ++messageId,
          ...data,
          createdAt: new Date('2026-08-24T06:00:00.000Z'),
        }
        messageRows.push(row)
        return row
      },
    },
    learningEvidenceRecord: {
      findUnique: async ({ where }: any) => evidenceRows.find(row => (
        row.idempotencyKey === where.idempotencyKey
      )) || null,
      createMany: async ({ data }: any) => {
        assert.equal(insideTransaction, true)
        if (evidenceRows.some(row => row.idempotencyKey === data[0].idempotencyKey)) return { count: 0 }
        evidenceRows.push({ id: evidenceRows.length + 1, ...data[0] })
        return { count: 1 }
      },
      findMany: async ({ where }: any) => {
        if (evidenceRows.length === 0 && initialLookupCount < 2) {
          initialLookupCount++
          if (initialLookupCount === 2) releaseInitialLookups()
          await initialLookupsReady
        }
        return evidenceRows.filter(row => (
          row.learnerId === where.learnerId
          && (!where.idempotencyKey || row.idempotencyKey === where.idempotencyKey)
        ))
      },
    },
    learningEventOutbox: {
      createMany: async ({ data }: any) => {
        assert.equal(insideTransaction, true)
        if (outboxRows.some(row => row.eventId === data[0].eventId)) return { count: 0 }
        outboxRows.push({ id: outboxRows.length + 1, ...data[0] })
        return { count: 1 }
      },
    },
  }
  const evidence = new PrismaLearningEvidenceAdapter(prisma)
  const service = new StudentV2Service(
    prisma,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    ChatGatewayRouting.disabled(),
  )
  const learningUnit = new LegacyTutorLearningUnit(
    {} as any,
    service,
    evidence,
    transaction => evidence.inTransaction(transaction),
  )

  const command = {
    type: 'ask',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-ask-evidence-1',
      idempotencyKey: 'ask-evidence-1',
      correlationId: 'cycle-evidence-1',
      occurredAt: '2026-08-24T06:00:00.000Z',
    },
    conversationRef: 'student-v2:1',
    content: '你好',
  } as const
  const [outcome, concurrentReplay] = await Promise.all([
    learningUnit.execute(command),
    learningUnit.execute(command),
  ])
  const replay = await learningUnit.execute(command)
  await assert.rejects(
    () => learningUnit.execute({ ...command, content: '不同的问题' }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'idempotency_conflict',
  )
  await assert.rejects(
    () => learningUnit.execute({
      ...command,
      actor: { actorId: 'student:9', role: 'student' },
      conversationRef: 'student-v2:2',
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'idempotency_conflict',
  )

  assert.equal(transactionCount, 3)
  assert.equal(messageRows.length, 2)
  assert.equal(evidenceRows.length, 1)
  assert.equal(outboxRows.length, 1)
  assert.equal(evidenceRows[0].behaviorType, 'tutor_answered')
  assert.equal(evidenceRows[0].sourceRef, 'student-v2:1')
  assert.deepEqual(outcome.evidenceRefs, ['learning-evidence:1'])
  assert.deepEqual(concurrentReplay, outcome)
  assert.deepEqual(replay, outcome)
  assert.match(outcome.answer.content, /你好/)
})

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
import { PrismaClient } from '@prisma/client'
import { StudentChatSessionService } from '../src/student/student-chat-session.service'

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

const textbookEvidenceDatabaseUrl = process.env.ISSUE1074_DATABASE_URL

test('temporary textbook citations complete, replay and recover atomically in real PostgreSQL', { skip: !textbookEvidenceDatabaseUrl, timeout: 30000 }, async () => {
  const parsed = new URL(textbookEvidenceDatabaseUrl!)
  assert.equal(parsed.hostname, '127.0.0.1')
  assert.equal(parsed.pathname, '/issue1074_structured_rag')
  const db = new PrismaClient({ datasources: { db: { url: textbookEvidenceDatabaseUrl } } })
  const sources: any[] = [
    { knowledgeBaseId: 63, documentId: 522, chunkId: -98, snippet: '合成定位标记' },
    { knowledgeBaseId: 63, documentId: 522, chunkId: 72, snippet: '合成正文引用' },
  ]
  try {
    const student = await db.user.create({ data: { username: `textbook-evidence-${process.pid}-${Date.now()}`, password: 'synthetic-only', name: '合成教材引用学生' } })
    const model = await db.aiModel.create({ data: { name: '合成教材引用模型', provider: 'test', modelCode: 'synthetic', encryptedApiKey: '', maxTokensLimit: 100, connectionStatus: 1, allowStudentSelect: 1, isDefault: 1 } })
    const session = await db.chatSession.create({ data: { userId: student.id, subject: '数学', selectedKbIds: '[]', selectedModelId: model.id } })
    const adapter = new PrismaLearningEvidenceAdapter(db as any)
    let rejectAfterWrite = false, modelCalls = 0, injectedFailures = 0
    let failureWindow: { messages: number; facts: number; outbox: number } | undefined
    const service = new StudentService(db, {} as any, {
      answerWithModel: async () => { modelCalls++; return { content: '合成完整回答', sources: [] } },
      answerWithModelStream: async () => { modelCalls++; return { stream: (async function* () { yield '合成完整回答' })() } },
    } as any, {} as any, {} as any, { selectForAnswer: () => sources } as any,
    undefined, undefined, new StudentChatSessionService(db, {} as any))
    const unit = new LegacyTutorLearningUnit(service, {} as any, adapter, transaction => {
      const bound = adapter.inTransaction(transaction)
      return { record: async (facts: any, context: any) => {
        const receipt = await bound.record(facts, context)
        if (rejectAfterWrite) {
          const tx = transaction as PrismaClient
          failureWindow = {
            messages: await tx.chatMessage.count({ where: { sessionId: session.id } }),
            facts: await tx.learningEvidenceRecord.count({ where: { learnerId: student.id } }),
            outbox: await tx.learningEventOutbox.count({ where: { correlationId: `textbook-real-pg-${session.id}` } }),
          }
          injectedFailures++
          throw new Error('issue1074-injected-after-real-evidence-and-outbox-writes')
        }
        return receipt
      } } as any
    })
    const command: any = {
      type: 'ask', actor: { actorId: `student:${student.id}`, role: 'student' },
      context: { requestId: 'textbook-real-pg', idempotencyKey: `textbook-real-pg-${session.id}`, correlationId: `textbook-real-pg-${session.id}`, occurredAt: new Date().toISOString() },
      conversationRef: `student-v1:${session.id}`, content: '教材定位合成问题',
    }
    const messageRows = () => db.chatMessage.findMany({ where: { sessionId: session.id }, orderBy: { sequence: 'asc' } })
    const evidenceRows = () => db.learningEvidenceRecord.findMany({ where: { learnerId: student.id }, orderBy: { id: 'asc' } })
    const outboxRows = () => db.learningEventOutbox.findMany({ where: { correlationId: command.context.correlationId }, orderBy: { id: 'asc' } })
    const completed = await unit.execute(command)
    const saved = await messageRows(), facts = await evidenceRows()
    assert.equal(saved.length, 2)
    assert.deepEqual(saved[1].sources, sources)
    assert.deepEqual(facts[0].contentRefs, ['knowledge-base:63', 'document:522', 'chunk:72'])
    assert.equal((await outboxRows()).length, 1)
    assert.deepEqual(await unit.execute(command), completed)
    assert.equal(modelCalls, 1)
    assert.equal((await messageRows()).length, 2)
    const streamCommand = { ...command, context: { ...command.context, idempotencyKey: `${command.context.idempotencyKey}-stream` } }
    const events: any[] = []
    for await (const event of unit.stream(streamCommand)) events.push(event)
    const streamCompleted = events.find(event => event.type === 'completed')
    assert.ok(streamCompleted)
    assert.deepEqual(await unit.execute(streamCommand), streamCompleted.outcome)
    assert.equal((await evidenceRows()).length, 2)
    assert.equal((await outboxRows()).length, 2)
    assert.equal((await messageRows()).length, 4)
    const failing = { ...command, context: { ...command.context, idempotencyKey: `${command.context.idempotencyKey}-failure` } }
    rejectAfterWrite = true
    await assert.rejects(() => unit.execute(failing), (error: unknown) => error instanceof LearningCoreError
      && error.code === 'dependency_unavailable' && error.message === 'issue1074-injected-after-real-evidence-and-outbox-writes')
    assert.equal(injectedFailures, 1)
    assert.deepEqual(failureWindow, { messages: 6, facts: 3, outbox: 3 }, 'all three real writes reached the failure window before rollback')
    assert.equal((await messageRows()).length, 4, 'real transaction rolls back both message inserts')
    assert.equal((await evidenceRows()).length, 2, 'real evidence insert rolls back')
    assert.equal((await outboxRows()).length, 2, 'real outbox insert rolls back')
    rejectAfterWrite = false
    await unit.execute(failing)
    assert.equal((await messageRows()).length, 6)
    assert.equal((await evidenceRows()).length, 3)
    assert.equal((await outboxRows()).length, 3)
  } finally { await db.$disconnect() }
})

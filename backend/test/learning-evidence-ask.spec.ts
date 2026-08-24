import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentV2Service } from '../src/student-v2/student-v2.service'
import { LegacyTutorLearningUnit } from '../src/learning-core/adapters/legacy/legacy-tutor-learning-unit'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { PrismaLearningEvidenceAdapter } from '../src/learning-core/evidence/adapters/prisma-learning-evidence'

test('concurrent V2 LearningUnit Ask writes one traceable evidence and replays the winning response', async () => {
  let insideTransaction = false
  let transactionCount = 0
  let messageId = 0
  const messageRows: any[] = []
  const evidenceRows: any[] = []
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
      try {
        return await work(prisma)
      } catch (error) {
        messageRows.splice(messageCount)
        evidenceRows.splice(evidenceCount)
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
    (error: any) => error?.getResponse?.().code === 'LEARNING_EVIDENCE_IDEMPOTENCY_CONFLICT',
  )
  await assert.rejects(
    () => learningUnit.execute({
      ...command,
      actor: { actorId: 'student:9', role: 'student' },
      conversationRef: 'student-v2:2',
    }),
    (error: any) => error?.getResponse?.().code === 'LEARNING_EVIDENCE_IDEMPOTENCY_CONFLICT',
  )

  assert.equal(transactionCount, 3)
  assert.equal(messageRows.length, 2)
  assert.equal(evidenceRows.length, 1)
  assert.equal(evidenceRows[0].behaviorType, 'tutor_answered')
  assert.equal(evidenceRows[0].sourceRef, 'student-v2:1')
  assert.deepEqual(outcome.evidenceRefs, ['learning-evidence:1'])
  assert.deepEqual(concurrentReplay, outcome)
  assert.deepEqual(replay, outcome)
  assert.match(outcome.answer.content, /你好/)
})

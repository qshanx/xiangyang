import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningUnit } from '../src/learning-core/adapters/in-memory/in-memory-learning-unit'
import { PrismaCorrectionAttemptProcessor } from '../src/learning-core/adapters/prisma/prisma-correction-attempt-processor'
import { PrismaLearningEvidenceAdapter } from '../src/learning-core/evidence/adapters/prisma-learning-evidence'
import { LearningCoreError } from '../src/learning-core/public/v1'

test('LearningUnit atomically updates a correction, review and evidence, then replays it', async () => {
  let insideTransaction = false
  let wrongQuestion = {
    id: 9,
    userId: 8,
    questionId: 2,
    sourceType: 'practice',
    sourceId: 41,
    wrongCount: 1,
    isMastered: 0,
    masteredAt: null as Date | null,
    lastWrongAt: new Date('2026-08-23T10:00:00.000Z'),
    question: {
      id: 2,
      chapterId: 41,
      correctAnswer: 'B',
      analysis: '先移项，再合并同类项。',
      knowledgePointId: 12,
      knowledgePoints: [{ knowledgePointId: 13 }],
    },
  }
  const reviews: any[] = []
  const evidenceRows: any[] = []
  const outboxRows: any[] = []
  const prisma: any = {
    $transaction: async (work: any) => {
      const wrongQuestionSnapshot = { ...wrongQuestion }
      const reviewCount = reviews.length
      const evidenceCount = evidenceRows.length
      const outboxCount = outboxRows.length
      insideTransaction = true
      try {
        return await work(prisma)
      } catch (error) {
        wrongQuestion = { ...wrongQuestion, ...wrongQuestionSnapshot }
        reviews.splice(reviewCount)
        evidenceRows.splice(evidenceCount)
        outboxRows.splice(outboxCount)
        throw error
      } finally {
        insideTransaction = false
      }
    },
    wrongQuestion: {
      findFirst: async ({ where }: any) => (
        wrongQuestion.id === where.id && wrongQuestion.userId === where.userId
          ? wrongQuestion
          : null
      ),
      update: async ({ data }: any) => {
        assert.equal(insideTransaction, true)
        wrongQuestion = { ...wrongQuestion, ...data }
        return wrongQuestion
      },
    },
    wrongQuestionReview: {
      create: async ({ data }: any) => {
        assert.equal(insideTransaction, true)
        const row = { id: reviews.length + 1, ...data }
        reviews.push(row)
        return row
      },
    },
    question: {
      findFirst: async ({ where }: any) => {
        assert.deepEqual(where, {
          id: { not: 2 },
          chapterId: 41,
          status: 1,
          OR: [
            { knowledgePointId: { in: [12, 13] } },
            { knowledgePoints: { some: { knowledgePointId: { in: [12, 13] } } } },
          ],
        })
        return {
          id: 7,
          type: 'choice',
          title: '下列哪一步移项正确？',
          difficulty: 2,
          options: [
            { label: 'A', content: 'x + 2 = 5 变为 x = 5 + 2' },
            { label: 'B', content: 'x + 2 = 5 变为 x = 5 - 2' },
          ],
        }
      },
    },
    learningEvidenceRecord: {
      findUnique: async ({ where }: any) => evidenceRows.find(row => (
        row.idempotencyKey === where.idempotencyKey
      )) || null,
      createMany: async ({ data }: any) => {
        assert.equal(insideTransaction, true)
        if (data[0].idempotencyKey === 'correction-evidence-failure') {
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
  const processor = new PrismaCorrectionAttemptProcessor(
    prisma,
    evidence,
    transaction => evidence.inTransaction(transaction),
  )
  const learningUnit = new InMemoryLearningUnit(
    { content: '未使用' },
    { correctionAttemptProcessor: processor },
  )
  const command = {
    type: 'submit_correction',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-correction-1',
      idempotencyKey: 'correction-1',
      correlationId: 'cycle-1',
      occurredAt: '2026-08-24T10:00:00.000Z',
    },
    wrongQuestionRef: 'wrong-question:9',
    answer: ' b ',
    durationSeconds: 35,
  } as const

  const outcome = await learningUnit.execute(command)
  const replay = await learningUnit.execute(command)
  await assert.rejects(
    () => learningUnit.execute({ ...command, answer: 'A' }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'idempotency_conflict',
  )
  await assert.rejects(
    () => learningUnit.execute({
      ...command,
      context: {
        ...command.context,
        requestId: 'request-correction-evidence-failure',
        idempotencyKey: 'correction-evidence-failure',
      },
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )

  assert.deepEqual(replay, outcome)
  assert.equal(outcome.correction.resolved, true)
  assert.deepEqual(outcome.variantPractice, {
    questionRef: 'question:7',
    type: 'choice',
    title: '下列哪一步移项正确？',
    difficulty: 2,
    options: [
      { label: 'A', content: 'x + 2 = 5 变为 x = 5 + 2' },
      { label: 'B', content: 'x + 2 = 5 变为 x = 5 - 2' },
    ],
  })
  assert.deepEqual(outcome.evidenceRefs, ['learning-evidence:1'])
  assert.equal(wrongQuestion.wrongCount, 0)
  assert.equal(wrongQuestion.isMastered, 1)
  assert.equal(reviews.length, 1)
  assert.deepEqual(reviews[0], {
    id: 1,
    wrongQuestionId: 9,
    userId: 8,
    reviewResult: 1,
    durationSeconds: 35,
    createdAt: new Date('2026-08-24T10:00:00.000Z'),
  })
  assert.equal(evidenceRows.length, 1)
  assert.equal(outboxRows.length, 1)
  assert.equal(evidenceRows[0].behaviorType, 'correction_completed')
  assert.deepEqual(evidenceRows[0].contentRefs, ['lesson:41', 'question:2'])
  assert.deepEqual(evidenceRows[0].knowledgePointRefs, [
    'knowledge-point:12',
    'knowledge-point:13',
  ])
  assert.deepEqual(evidenceRows[0].evidence.refs, [
    'question:2',
    'wrong-question-review:1',
  ])
})

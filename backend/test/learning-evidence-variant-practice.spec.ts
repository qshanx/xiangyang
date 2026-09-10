process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET ||= 'test-learning-evidence-source-version-secret'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningUnit } from '../src/learning-core/adapters/in-memory/in-memory-learning-unit'
import { PrismaVariantPracticeAttemptProcessor } from '../src/learning-core/adapters/prisma/prisma-variant-practice-attempt-processor'
import { PrismaLearningEvidenceAdapter } from '../src/learning-core/evidence/adapters/prisma-learning-evidence'
import { LearningCoreError } from '../src/learning-core/public/v1'

test('LearningUnit atomically records a variant practice and evidence, then replays it', async () => {
  let insideTransaction = false
  const studyRecords: any[] = []
  const evidenceRows: any[] = []
  const outboxRows: any[] = []
  const originalWrongQuestion = {
    id: 9,
    userId: 8,
    questionId: 2,
    sourceId: 41,
    isMastered: 1,
    question: {
      id: 2,
      knowledgePointId: 12,
      knowledgePoints: [{ knowledgePointId: 13 }],
    },
  }
  const variantQuestion = {
    id: 7,
    chapterId: 41,
    correctAnswer: 'B',
    analysis: '移项后符号要改变。',
    knowledgePointId: 12,
    knowledgePoints: [{ knowledgePointId: 13 }],
  }
  const prisma: any = {
    $transaction: async (work: any) => {
      const studyRecordCount = studyRecords.length
      const evidenceCount = evidenceRows.length
      const outboxCount = outboxRows.length
      insideTransaction = true
      try {
        return await work(prisma)
      } catch (error) {
        studyRecords.splice(studyRecordCount)
        evidenceRows.splice(evidenceCount)
        outboxRows.splice(outboxCount)
        throw error
      } finally {
        insideTransaction = false
      }
    },
    wrongQuestion: {
      findFirst: async ({ where }: any) => (
        where.id === 9 && where.userId === 8 ? originalWrongQuestion : null
      ),
      create: async () => assert.fail('correct variant must not create a wrong question'),
      update: async () => assert.fail('correct variant must not update a wrong question'),
    },
    question: {
      findFirst: async ({ where }: any) => (
        where.id === 7 && where.chapterId === 41 ? variantQuestion : null
      ),
    },
    studyRecord: {
      create: async ({ data }: any) => {
        assert.equal(insideTransaction, true)
        const row = { id: studyRecords.length + 1, ...data }
        studyRecords.push(row)
        return row
      },
    },
    learningEvidenceRecord: {
      findUnique: async ({ where }: any) => evidenceRows.find(row => (
        row.idempotencyKey === where.idempotencyKey
      )) || null,
      createMany: async ({ data }: any) => {
        assert.equal(insideTransaction, true)
        if (data[0].idempotencyKey === 'variant-evidence-failure') {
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
  const processor = new PrismaVariantPracticeAttemptProcessor(
    prisma,
    evidence,
    transaction => evidence.inTransaction(transaction),
  )
  const learningUnit = new InMemoryLearningUnit(
    { content: '未使用' },
    { variantPracticeAttemptProcessor: processor },
  )
  const command = {
    type: 'submit_variant_practice',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-variant-1',
      idempotencyKey: 'variant-1',
      correlationId: 'cycle-1',
      causationId: 'wrong-question-review:1',
      occurredAt: '2026-08-24T10:05:00.000Z',
    },
    unitRef: 'lesson:41',
    wrongQuestionRef: 'wrong-question:9',
    questionRef: 'question:7',
    answer: ' b ',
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
        requestId: 'request-variant-evidence-failure',
        idempotencyKey: 'variant-evidence-failure',
      },
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )

  assert.deepEqual(replay, outcome)
  assert.equal(outcome.nextAction, 'repeat_micro_assessment')
  assert.deepEqual(outcome.evidenceRefs, ['learning-evidence:1'])
  assert.equal(studyRecords.length, 1)
  assert.deepEqual(studyRecords[0].result, {
    total: 1,
    correct: 1,
    accuracy: 100,
    practiceType: 'variant',
    wrongQuestionRef: 'wrong-question:9',
    questionRef: 'question:7',
  })
  assert.equal(evidenceRows.length, 1)
  assert.equal(outboxRows.length, 1)
  assert.equal(evidenceRows[0].sourceRef, 'variant-practice:wrong-question:9:question:7')
  assert.deepEqual(evidenceRows[0].evidence.refs, ['question:7', 'study-record:1'])
})

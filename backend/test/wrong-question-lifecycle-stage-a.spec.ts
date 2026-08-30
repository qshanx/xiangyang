import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { PrismaWrongQuestionLifecycleProcessor } from '../src/learning-core/correction/adapters/prisma-wrong-question-lifecycle-processor'
import { LearningCoreError } from '../src/learning-core/public/v1'

test('Stage A refuses an uninitialized legacy wrong-question instead of inventing pending/count=1', async () => {
  const processor = new PrismaWrongQuestionLifecycleProcessor({
    wrongQuestion: { findFirst: async () => ({
      id: 9, userId: 8, wrongCount: 7, correctionStatus: null, stateVersion: null,
      errorOccurrenceCount: null, lastOccurredAt: null, resolvedAt: null,
      sourceVersion: null, sourceContextRef: null, sourceContentVersion: null,
      createdAt: new Date('2026-08-30T00:00:00.000Z'), question: { title: '旧题', subject: null },
    }) },
    transaction: async () => assert.fail('uninitialized rows must not start a lifecycle write'),
  } as any)

  await assert.rejects(
    () => processor.read({ actorRef: 'student:8', wrongQuestionRef: 'wrong-question:9' }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )
})

test('Related to #78: lifecycle source fence follows the approved question and formal knowledge-point links', async () => {
  const row: any = {
    id: 9, userId: 8, wrongCount: 1, correctionStatus: 'pending', stateVersion: 1,
    errorOccurrenceCount: 1, lastOccurredAt: new Date('2026-08-30T00:00:00.000Z'), resolvedAt: null,
    sourceVersion: 'a'.repeat(64), sourceContextRef: 'lesson:41', sourceContentVersion: 'b'.repeat(64),
    createdAt: new Date('2026-08-30T00:00:00.000Z'),
    question: {
      id: 2, chapterId: 41, reviewStatus: 'approved', reviewVersion: 3, contentHash: 'c'.repeat(64),
      knowledgePointId: 12, knowledgePoints: [{ knowledgePointId: 13 }], title: '新题', type: 'single_choice', options: [], subject: null,
    },
  }
  const processor = new PrismaWrongQuestionLifecycleProcessor({
    wrongQuestion: { findFirst: async () => row },
    wrongQuestionLifecycleReceipt: { findUnique: async () => null },
    transaction: async (work: any) => work({ wrongQuestion: { findFirst: async () => row }, wrongQuestionLifecycleReceipt: { findUnique: async () => null } }),
  } as any)

  const first = await processor.read({ actorRef: 'student:8', wrongQuestionRef: 'wrong-question:9' })
  assert.equal(first.questionRef, 'question:2')
  assert.deepEqual(first.contentRefs, ['lesson:41', 'question:2'])
  assert.deepEqual(first.knowledgePointRefs, ['knowledge-point:12', 'knowledge-point:13'])

  row.question.knowledgePoints.push({ knowledgePointId: 14 })
  const changed = await processor.read({ actorRef: 'student:8', wrongQuestionRef: 'wrong-question:9' })
  assert.notEqual(changed.sourceVersion, first.sourceVersion)
  await assert.rejects(
    () => processor.recordCorrection({ learnerRef: 'student:8', wrongQuestionRef: 'wrong-question:9', expectedSourceVersion: first.sourceVersion, expectedStateVersion: 1, correct: true, reviewRef: 'd'.repeat(64), idempotencyKey: 'related-to-78-source-fence', occurredAt: '2026-08-30T00:01:00.000Z' }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state',
  )
})

test('a retired question remains readable from historical wrong-question state but cannot accept another correction', async () => {
  const row: any = {
    id: 9, userId: 8, wrongCount: 1, correctionStatus: 'pending', stateVersion: 1,
    errorOccurrenceCount: 1, lastOccurredAt: new Date('2026-08-30T00:00:00.000Z'), resolvedAt: null,
    sourceVersion: 'a'.repeat(64), sourceContextRef: 'lesson:41', sourceContentVersion: 'b'.repeat(64),
    createdAt: new Date('2026-08-30T00:00:00.000Z'),
    question: { id: 2, chapterId: 41, reviewStatus: 'retired', reviewVersion: 4, contentHash: 'c'.repeat(64), knowledgePointId: 12, knowledgePoints: [], title: '已停用题', type: 'single_choice', options: [], subject: null },
  }
  const processor = new PrismaWrongQuestionLifecycleProcessor({
    wrongQuestion: { findFirst: async () => row },
    transaction: async (work: any) => work({
      wrongQuestion: { findFirst: async () => row, updateMany: async () => assert.fail('retired history must not write') },
      wrongQuestionLifecycleReceipt: { findUnique: async () => null, create: async () => assert.fail('retired history must not create a receipt') },
      wrongQuestionBookRevision: { upsert: async () => assert.fail('retired history must not revise the book') },
    }),
  } as any)

  const view = await processor.read({ actorRef: 'student:8', wrongQuestionRef: 'wrong-question:9' })
  assert.equal(view.action, 'none')
  assert.match(view.sourceVersion, /^[a-f0-9]{64}$/)
  await assert.rejects(
    () => processor.recordCorrection({ learnerRef: 'student:8', wrongQuestionRef: 'wrong-question:9', expectedSourceVersion: view.sourceVersion, expectedStateVersion: 1, correct: true, reviewRef: 'd'.repeat(64), idempotencyKey: 'retired-history-correction', occurredAt: '2026-08-30T00:01:00.000Z' }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state',
  )
})

test('lifecycle receipt rejects a reused idempotency key when its source or state fence differs', async () => {
  const row: any = {
    id: 9, userId: 8, wrongCount: 1, correctionStatus: 'pending', stateVersion: 1,
    errorOccurrenceCount: 1, lastOccurredAt: new Date('2026-08-30T00:00:00.000Z'), resolvedAt: null,
    sourceVersion: 'a'.repeat(64), sourceContextRef: 'lesson:41', sourceContentVersion: 'b'.repeat(64),
    createdAt: new Date('2026-08-30T00:00:00.000Z'), question: { id: 2, chapterId: 41, reviewStatus: 'approved', reviewVersion: 3, contentHash: 'c'.repeat(64), knowledgePointId: null, knowledgePoints: [], title: '题目', type: 'single_choice', options: [], subject: null },
  }
  const original = {
    learnerRef: 'student:8', wrongQuestionRef: 'wrong-question:9', expectedSourceVersion: 'd'.repeat(64), expectedStateVersion: 1,
    correct: true, reviewRef: 'e'.repeat(64), idempotencyKey: 'lifecycle-fence-replay', occurredAt: '2026-08-30T00:01:00.000Z',
  }
  const inputHash = createHash('sha256').update(JSON.stringify(original)).digest('hex')
  let writes = 0
  const transaction = {
    wrongQuestion: { findFirst: async () => row, updateMany: async () => { writes += 1; return { count: 1 } } },
    wrongQuestionLifecycleReceipt: { findUnique: async () => ({ inputHash, reviewRef: original.reviewRef }), create: async () => { writes += 1 } },
    wrongQuestionBookRevision: { upsert: async () => { writes += 1 } },
  }
  const processor = new PrismaWrongQuestionLifecycleProcessor({
    ...transaction,
    transaction: async (work: any) => work(transaction),
  } as any)

  await assert.rejects(
    () => processor.recordCorrection({ ...original, expectedStateVersion: 2 }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'idempotency_conflict',
  )
  await assert.rejects(
    () => processor.recordCorrection({ ...original, expectedSourceVersion: 'f'.repeat(64) }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'idempotency_conflict',
  )
  await assert.rejects(
    () => processor.recordCorrection({ ...original, expectedStateVersion: 2, reviewRef: 'f'.repeat(64) }, { replayReceipt: true }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'idempotency_conflict',
  )
  await processor.recordCorrection({ ...original, expectedStateVersion: 2 }, { replayReceipt: true })
  assert.equal(writes, 0)
})

import { test } from 'node:test'
import * as assert from 'node:assert/strict'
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
      knowledgePointId: 12, knowledgePoints: [{ knowledgePointId: 13 }], title: '新题', subject: null,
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

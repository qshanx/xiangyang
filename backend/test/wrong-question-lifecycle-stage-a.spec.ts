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

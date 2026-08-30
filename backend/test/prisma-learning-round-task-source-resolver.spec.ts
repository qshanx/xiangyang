import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LearningCoreError } from '../src/learning-core/public/v1'
import { PrismaLearningRoundTaskSourceResolver } from '../src/learning-core/intervention/adapters/prisma/prisma-learning-round-task-source-resolver'

const occurredAt = new Date('2026-08-28T00:00:00.000Z')

function evidence(causationId = 'learning-evidence:12') {
  return [
    {
      id: 8, behaviorType: 'teachback_submitted', sourceRef: 'lesson:10', contentRefs: ['lesson:10'], knowledgePointRefs: ['knowledge-point:7'],
      result: { status: 'completed', correct: true, score: 100 }, occurredAt, idempotencyKey: 'cycle-key', correlationId: 'correlation:9', causationId: null,
    },
    {
      id: 12, behaviorType: 'retest_scheduled', sourceRef: 'daily-task:44', contentRefs: ['lesson:10'], knowledgePointRefs: ['knowledge-point:7'],
      result: { earliestAt: '2026-08-27T00:00:00.000Z', latestAt: '2026-09-03T00:00:00.000Z' }, occurredAt, idempotencyKey: 'schedule-key', correlationId: 'correlation:9', causationId: 'learning-evidence:8',
    },
    {
      id: 18, behaviorType: 'retest_submitted', sourceRef: 'daily-task:44', contentRefs: ['lesson:10'], knowledgePointRefs: ['knowledge-point:7'],
      result: { status: 'completed' }, occurredAt, idempotencyKey: 'effect-key', correlationId: 'correlation:9', causationId,
    },
  ]
}

function resolver(causationId?: string) {
  return new PrismaLearningRoundTaskSourceResolver({
    studyTasksDaily: {
      findFirst: async () => ({ id: 44, userId: 1, sourceType: 'spaced_retest', sourceId: 8, status: 'completed', updatedAt: occurredAt }),
    },
    learningEvidenceRecord: { findMany: async () => evidence(causationId) },
  } as any)
}

test('retest effect binding accepts only evidence causally tied to the current cycle, schedule, target and correlation', async () => {
  const accepted = await resolver().acceptSpacedRetestEffect({
    actorRef: 'student:1', taskRef: 'daily-task:44', cycleRef: 'learning-evidence:8',
    lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:7', correlationId: 'correlation:9', effectRef: 'learning-evidence:18',
  })
  assert.match(accepted.afterSourceRevision, /^[a-f0-9]{64}$/)

  await assert.rejects(
    () => resolver('learning-evidence:999').acceptSpacedRetestEffect({
      actorRef: 'student:1', taskRef: 'daily-task:44', cycleRef: 'learning-evidence:8',
      lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:7', correlationId: 'correlation:9', effectRef: 'learning-evidence:18',
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state',
  )
})

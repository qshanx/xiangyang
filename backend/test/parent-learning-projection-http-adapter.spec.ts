import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HttpException } from '@nestjs/common'
import type {
  LearningProjection,
  LearningProjectionQuery,
  LearningProjectionResult,
} from '../src/learning-core/public/v1'
import { ParentLearningProjectionController } from '../src/parent/parent-learning-projection.controller'

test('a parent reads one bound child through the authorized projection seam', async () => {
  const queries: LearningProjectionQuery[] = []
  const projectionResult: LearningProjectionResult = {
    view: 'learner_insight',
    learnerRef: 'student:8',
    scope: 'guardian_summary',
    status: 'observed',
    sourceVersion: 4,
    asOf: '2026-08-25T02:00:00.000Z',
    correlationId: 'cycle-parent-projection-1',
    freshness: 'current',
    accessAuditRef: 'audit:parent-101',
    activity: {
      tutorAnswers: 2,
      assessmentSubmissions: 1,
      corrections: 1,
      teachbacks: 1,
      completedTasks: 1,
    },
    knowledgePoints: [{
      knowledgePointRef: 'knowledge-point:31',
      stage: 'needs_reinforcement',
      lastObservedAt: '2026-08-25T02:00:00.000Z',
    }],
  }
  const projection: LearningProjection = {
    read: async query => {
      queries.push(query)
      return projectionResult
    },
  }
  const controller = new ParentLearningProjectionController(projection)

  const result = await controller.getChildLearningInsight(8, {
    user: { id: 3, roles: ['parent'] },
    headers: {
      'x-request-id': 'request-parent-projection-1',
      'x-correlation-id': 'cycle-parent-projection-1',
    },
  })

  assert.deepEqual(queries, [{
    view: 'learner_insight',
    actor: { actorId: 'parent:3', role: 'parent' },
    learnerRef: 'student:8',
    context: {
      requestId: 'request-parent-projection-1',
      correlationId: 'cycle-parent-projection-1',
      occurredAt: queries[0].context.occurredAt,
    },
  }])
  assert.deepEqual(result, projectionResult)
})

test('the parent projection Adapter rejects a non-parent before reading a child projection', async () => {
  let readCount = 0
  const projection: LearningProjection = {
    read: async () => {
      readCount += 1
      throw new Error('must not be called')
    },
  }
  const controller = new ParentLearningProjectionController(projection)

  await assert.rejects(
    () => controller.getChildLearningInsight(8, {
      user: { id: 21, roles: ['teacher'] },
      headers: {},
    }),
    (error: unknown) => {
      if (!(error instanceof HttpException)) return false
      assert.equal(error.getStatus(), 403)
      assert.deepEqual(error.getResponse(), {
        code: 'forbidden',
        message: '仅家长可读取孩子学习画像',
      })
      return true
    },
  )
  assert.equal(readCount, 0)
})

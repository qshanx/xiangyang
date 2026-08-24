import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HttpException } from '@nestjs/common'
import type {
  LearningProjection,
  LearningProjectionQuery,
  LearningProjectionResult,
} from '../src/learning-core/public/v1'
import { LearningCoreError } from '../src/learning-core/public/v1'
import { StudentLearningProjectionController } from '../src/student/student-learning-projection.controller'

test('a student reads their authorized learning insight through the role HTTP Adapter', async () => {
  const queries: LearningProjectionQuery[] = []
  const projectionResult: LearningProjectionResult = {
    view: 'learner_insight',
    learnerRef: 'student:8',
    scope: 'learner_full',
    status: 'observed',
    sourceVersion: 3,
    asOf: '2026-08-25T01:00:00.000Z',
    correlationId: 'cycle-projection-http-1',
    freshness: 'current',
    accessAuditRef: 'audit:91',
    activity: {
      tutorAnswers: 2,
      assessmentSubmissions: 1,
      corrections: 0,
      teachbacks: 1,
      completedTasks: 1,
    },
    knowledgePoints: [],
    evidenceRefs: ['learning-evidence:31'],
  }
  const projection: LearningProjection = {
    read: async query => {
      queries.push(query)
      return projectionResult
    },
  }
  const controller = new StudentLearningProjectionController(projection)

  const result = await controller.getLearningInsight({
    user: { id: 8, roles: ['student'] },
    headers: {
      'x-request-id': 'request-projection-http-1',
      'x-correlation-id': 'cycle-projection-http-1',
    },
  })

  assert.deepEqual(queries, [{
    view: 'learner_insight',
    actor: { actorId: 'student:8', role: 'student' },
    learnerRef: 'student:8',
    context: {
      requestId: 'request-projection-http-1',
      correlationId: 'cycle-projection-http-1',
      occurredAt: queries[0].context.occurredAt,
    },
  }])
  assert.deepEqual(result, projectionResult)
})

test('the student projection HTTP Adapter preserves stable Learning Core errors', async () => {
  const projection: LearningProjection = {
    read: async () => {
      throw new LearningCoreError('forbidden', '无权读取该学习画像')
    },
  }
  const controller = new StudentLearningProjectionController(projection)

  await assert.rejects(
    () => controller.getLearningInsight({
      user: { id: 8, roles: ['student'] },
      headers: {},
    }),
    (error: unknown) => {
      if (!(error instanceof HttpException)) return false
      assert.equal(error.getStatus(), 403)
      assert.deepEqual(error.getResponse(), {
        code: 'forbidden',
        message: '无权读取该学习画像',
      })
      return true
    },
  )
})

test('the student projection HTTP Adapter rejects a non-student before reading a projection', async () => {
  let readCount = 0
  const projection: LearningProjection = {
    read: async () => {
      readCount += 1
      throw new Error('must not be called')
    },
  }
  const controller = new StudentLearningProjectionController(projection)

  await assert.rejects(
    () => controller.getLearningInsight({
      user: { id: 12, roles: ['parent'] },
      headers: {},
    }),
    (error: unknown) => {
      if (!(error instanceof HttpException)) return false
      assert.equal(error.getStatus(), 403)
      assert.deepEqual(error.getResponse(), {
        code: 'forbidden',
        message: '仅学生可读取本人学习画像',
      })
      return true
    },
  )
  assert.equal(readCount, 0)
})

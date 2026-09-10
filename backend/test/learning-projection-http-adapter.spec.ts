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
    masteryStatus: 'current',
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

test('the student activity HTTP Adapter accepts only the canonical timeline query and hides audit metadata', async () => {
  const queries: LearningProjectionQuery[] = []
  const controller = new StudentLearningProjectionController({ read: async query => {
    queries.push(query)
    return { view: 'learner_activity_timeline', scope: 'learner_full', learnerRef: 'student:8', accessAuditRef: 'learning-access-audit:hidden', timezone: 'Asia/Shanghai', freshness: 'current', items: [{ kind: 'lesson', occurredAt: '2026-08-29T01:00:00.000Z', localDate: '2026-08-29', title: '完成课时学习', summary: '已完成 15 分钟学习', detailStatus: 'not_applicable' }] }
  } } as LearningProjection)
  const result = await controller.getLearningActivity({ view: 'timeline', filter: 'all', limit: '20' }, { user: { id: 8, activeRole: 'student' }, headers: { 'x-request-id': 'request:activity', 'x-correlation-id': 'correlation:activity' } })
  assert.deepEqual(result, { schemaVersion: 1, view: 'timeline', filter: 'all', timezone: 'Asia/Shanghai', freshness: 'current', items: [{ kind: 'lesson', occurredAt: '2026-08-29T01:00:00.000Z', localDate: '2026-08-29', title: '完成课时学习', summary: '已完成 15 分钟学习', detailStatus: 'not_applicable' }] })
  assert.equal(queries[0].view, 'learner_activity_timeline')
  await assert.rejects(() => controller.getLearningActivity({ view: 'calendar' }, { user: { id: 8, activeRole: 'student' }, headers: {} }), (error: unknown) => error instanceof HttpException && error.getStatus() === 400)
  await assert.rejects(() => controller.getLearningActivity({ view: 'timeline' }, { user: { id: 8, activeRole: 'parent', roles: ['student'] }, headers: {} }), (error: unknown) => error instanceof HttpException && error.getStatus() === 403)
})

test('the student activity HTTP Adapter exposes a whitelisted calendar and a safe detail only through LearningProjection', async () => {
  const queries: LearningProjectionQuery[] = []
  const controller = new StudentLearningProjectionController({ read: async query => {
    queries.push(query)
    if (query.view === 'learner_activity_calendar') return { view: 'learner_activity_calendar', scope: 'learner_full', learnerRef: 'student:8', accessAuditRef: 'hidden', timezone: 'Asia/Shanghai', freshness: 'current', month: '2026-08', monthActiveDays: 1, currentStreakDays: 1, days: [{ localDate: '2026-08-01', activities: [] }] }
    return { view: 'learner_activity_detail', scope: 'learner_full', learnerRef: 'student:8', accessAuditRef: 'hidden', item: { activityRef: 'learning-activity-demo.v1.opaque', kind: 'practice', occurredAt: '2026-08-29T02:00:00.000Z', localDate: '2026-08-29', title: '完成一次练习', summary: '已提交练习结果', detailStatus: 'summary_only', detail: 'summary_only' } }
  } } as LearningProjection)
  const request = { user: { id: 8, activeRole: 'student' }, headers: {} }
  assert.deepEqual(await controller.getLearningActivity({ view: 'calendar', month: '2026-08' }, request), { schemaVersion: 1, view: 'calendar', month: '2026-08', timezone: 'Asia/Shanghai', freshness: 'current', monthActiveDays: 1, currentStreakDays: 1, days: [{ localDate: '2026-08-01', activities: [] }] })
  assert.deepEqual(await controller.getLearningActivityDetail('learning-activity-demo.v1.opaque', {}, request), { schemaVersion: 1, view: 'detail', item: { activityRef: 'learning-activity-demo.v1.opaque', kind: 'practice', occurredAt: '2026-08-29T02:00:00.000Z', localDate: '2026-08-29', title: '完成一次练习', summary: '已提交练习结果', detailStatus: 'summary_only', detail: 'summary_only' } })
  assert.equal(queries[0].view, 'learner_activity_calendar')
  assert.equal(queries[1].view, 'learner_activity_detail')
  await assert.rejects(() => controller.getLearningActivityDetail('learning-activity-demo.v1.opaque', { month: '2026-08' }, request), (error: unknown) => error instanceof HttpException && error.getStatus() === 400)
})

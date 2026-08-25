import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HttpException } from '@nestjs/common'
import type {
  LearningAccess,
  LearningProjection,
  LearningProjectionQuery,
  LearningProjectionResult,
} from '../src/learning-core/public/v1'
import { TeacherLearningProjectionController } from '../src/teacher/teacher-learning-projection.controller'

const UNUSED_ACCESS: LearningAccess = {
  authorize: async () => { throw new Error('not_used') },
  listAuthorizedLearners: async () => { throw new Error('not_used') },
  listBoundLearners: async () => { throw new Error('not_used') },
  changeRelation: async () => { throw new Error('not_used') },
}

test('a teacher reads one assigned student through the authorized projection seam', async () => {
  const queries: LearningProjectionQuery[] = []
  const projectionResult: LearningProjectionResult = {
    view: 'learner_insight',
    learnerRef: 'student:8',
    scope: 'instructor_summary',
    status: 'observed',
    sourceVersion: 4,
    asOf: '2026-08-25T03:00:00.000Z',
    correlationId: 'cycle-teacher-projection-1',
    freshness: 'current',
    accessAuditRef: 'audit:teacher-21',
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
      evidenceCount: 3,
      assessmentSubmissions: 1,
      perfectAssessments: 0,
      corrections: 1,
      resolvedCorrections: 1,
      teachbacks: 1,
      passedTeachbacks: 0,
      lastObservedAt: '2026-08-25T03:00:00.000Z',
    }],
    evidenceRefs: ['learning-evidence:201'],
    teachingScope: {
      assignments: [{ classRef: 'class:5', coverage: 'class_summary' }],
      fieldPolicy: 'learning_summary_without_private_content',
    },
  }
  const projection: LearningProjection = {
    read: async query => {
      queries.push(query)
      return projectionResult
    },
  }
  const controller = new TeacherLearningProjectionController(projection, UNUSED_ACCESS)

  const result = await controller.getStudentLearningInsight(8, {
    user: { id: 21, roles: ['teacher'] },
    headers: {
      'x-request-id': 'request-teacher-projection-1',
      'x-correlation-id': 'cycle-teacher-projection-1',
    },
  })

  assert.deepEqual(queries, [{
    view: 'learner_insight',
    actor: { actorId: 'teacher:21', role: 'teacher' },
    learnerRef: 'student:8',
    context: {
      requestId: 'request-teacher-projection-1',
      correlationId: 'cycle-teacher-projection-1',
      occurredAt: queries[0].context.occurredAt,
    },
  }])
  assert.deepEqual(result, projectionResult)
})

test('the teacher projection Adapter rejects a non-teacher before reading a student projection', async () => {
  let readCount = 0
  const projection: LearningProjection = {
    read: async () => {
      readCount += 1
      throw new Error('must not be called')
    },
  }
  const controller = new TeacherLearningProjectionController(projection, UNUSED_ACCESS)

  await assert.rejects(
    () => controller.getStudentLearningInsight(8, {
      user: { id: 3, roles: ['parent'] },
      headers: {},
    }),
    (error: unknown) => {
      if (!(error instanceof HttpException)) return false
      assert.equal(error.getStatus(), 403)
      assert.deepEqual(error.getResponse(), {
        code: 'forbidden',
        message: '仅教师可读取学生学习画像',
      })
      return true
    },
  )
  assert.equal(readCount, 0)
})

test('a teacher reads one authorized class worklist through the projection seam', async () => {
  const queries: LearningProjectionQuery[] = []
  const projection: LearningProjection = {
    read: async query => {
      queries.push(query)
      return {
        view: 'teacher_worklist',
        scope: 'instructor_summary',
        classRef: 'class:5',
        className: '五年级一班',
        accessAuditRef: 'learning-access-audit:51',
        learners: [],
      }
    },
  }
  const controller = new TeacherLearningProjectionController(projection, UNUSED_ACCESS)

  const result = await controller.getClassLearningWorklist(5, {
    user: { id: 21, roles: ['teacher'] },
    headers: {
      'x-request-id': 'request-teacher-worklist-1',
      'x-correlation-id': 'cycle-teacher-worklist-1',
    },
  })

  assert.deepEqual(queries, [{
    view: 'teacher_worklist',
    actor: { actorId: 'teacher:21', role: 'teacher' },
    classRef: 'class:5',
    context: {
      requestId: 'request-teacher-worklist-1',
      correlationId: 'cycle-teacher-worklist-1',
      occurredAt: queries[0].context.occurredAt,
    },
  }])
  assert.deepEqual(result, {
    view: 'teacher_worklist',
    scope: 'instructor_summary',
    classRef: 'class:5',
    className: '五年级一班',
    accessAuditRef: 'learning-access-audit:51',
    learners: [],
  })
})

test('the teacher worklist Adapter rejects a non-teacher before reading a class', async () => {
  let readCount = 0
  const projection: LearningProjection = {
    read: async () => {
      readCount += 1
      throw new Error('must_not_read')
    },
  }
  const controller = new TeacherLearningProjectionController(projection, UNUSED_ACCESS)

  await assert.rejects(
    () => controller.getClassLearningWorklist(5, { user: { id: 3, roles: ['parent'] }, headers: {} }),
    (error: unknown) => error instanceof HttpException && error.getStatus() === 403,
  )
  assert.equal(readCount, 0)
})

test('a teacher lists only the learners returned by the authorized access seam', async () => {
  const queries: Parameters<LearningAccess['listAuthorizedLearners']>[0][] = []
  const access: LearningAccess = {
    ...UNUSED_ACCESS,
    listAuthorizedLearners: async query => {
      queries.push(query)
      return {
        learners: [{
          learnerRef: 'student:8',
          displayName: '小林',
          assignments: [{ classRef: 'class:5', className: '五年级一班' }],
        }],
        auditRef: 'learning-access-audit:51',
      }
    },
  }
  const projection: LearningProjection = {
    read: async () => { throw new Error('not_used') },
  }
  const controller = new TeacherLearningProjectionController(projection, access)

  const result = await controller.listAuthorizedLearners({
    user: { id: 21, roles: ['teacher'] },
    headers: {
      'x-request-id': 'request-teacher-roster-1',
      'x-correlation-id': 'cycle-teacher-roster-1',
    },
  })

  assert.deepEqual(queries, [{
    actor: { actorId: 'teacher:21', role: 'teacher' },
    capability: 'learner_insight.read',
    context: {
      requestId: 'request-teacher-roster-1',
      correlationId: 'cycle-teacher-roster-1',
      occurredAt: queries[0].context.occurredAt,
    },
  }])
  assert.deepEqual(result, {
    learners: [{
      learnerRef: 'student:8',
      displayName: '小林',
      assignments: [{ classRef: 'class:5', className: '五年级一班' }],
    }],
    auditRef: 'learning-access-audit:51',
  })
})

test('the teacher roster Adapter rejects a non-teacher before reading access relations', async () => {
  let listCount = 0
  const access: LearningAccess = {
    ...UNUSED_ACCESS,
    listAuthorizedLearners: async () => {
      listCount += 1
      throw new Error('must_not_list')
    },
  }
  const projection: LearningProjection = {
    read: async () => { throw new Error('not_used') },
  }
  const controller = new TeacherLearningProjectionController(projection, access)

  await assert.rejects(
    () => controller.listAuthorizedLearners({ user: { id: 12, roles: ['parent'] }, headers: {} }),
    (error: unknown) => error instanceof HttpException && error.getStatus() === 403,
  )
  assert.equal(listCount, 0)
})

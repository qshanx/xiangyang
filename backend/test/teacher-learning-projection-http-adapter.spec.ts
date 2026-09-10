import { TeacherTaskQuestionsHandler } from '../src/learning-core/teacher-task/implementation/teacher-task-questions-handler'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HttpException } from '@nestjs/common'
import type {
  LearningAccess,
  ContentCatalog,
  LearningProjection,
  LearningProjectionQuery,
  LearningProjectionResult,
  Intervention,
} from '../src/learning-core/public/v1'
import { InMemoryLearningAccessAudit } from '../src/learning-core/access/adapters/in-memory/in-memory-learning-access-audit'
import { InMemoryLearningAccessRelations } from '../src/learning-core/access/adapters/in-memory/in-memory-learning-access-relations'
import { LearningAccessHandler } from '../src/learning-core/access/implementation/learning-access-handler'
import { TeacherLearningProjectionController } from '../src/teacher/teacher-learning-projection.controller'

const UNUSED_ACCESS: LearningAccess = {
  authorize: async () => { throw new Error('not_used') },
  listAuthorizedLearners: async () => { throw new Error('not_used') },
  listAuthorizedClasses: async () => { throw new Error('not_used') },
  listBoundLearners: async () => { throw new Error('not_used') },
  listGuardianRelationManagement: async () => { throw new Error('not_used') },
  unbindGuardianRelation: async () => { throw new Error('not_used') },
  changeRelation: async () => { throw new Error('not_used') },
}

const UNUSED_RELATION_CHANGES = {
  change: async (): Promise<never> => { throw new Error('not_used') },
  unbindManaged: async (): Promise<never> => { throw new Error('not_used') },
}

test('a teacher lists authorized classes through the access seam', async () => {
  const queries: Parameters<LearningAccess['listAuthorizedClasses']>[0][] = []
  const access: LearningAccess = {
    ...UNUSED_ACCESS,
    listAuthorizedClasses: async query => {
      queries.push(query)
      return { classes: [], auditRef: 'learning-access-audit:91' }
    },
  }
  const controller = new TeacherLearningProjectionController(
    { read: async () => { throw new Error('not_used') } },
    access,
    UNUSED_INTERVENTION,
  )

  assert.deepEqual(await controller.listAuthorizedClasses({
    user: { id: 21, roles: ['teacher'] },
    headers: { 'x-request-id': 'request:classes', 'x-correlation-id': 'correlation:classes' },
  }), { classes: [], auditRef: 'learning-access-audit:91' })
  assert.equal(queries[0].capability, 'teacher_class_context.read')
  assert.deepEqual(queries[0].actor, { actorId: 'teacher:21', role: 'teacher' })
})

test('the authorized-class Adapter rejects a non-teacher before reading LearningAccess', async () => {
  let accessReads = 0
  const access: LearningAccess = {
    ...UNUSED_ACCESS,
    listAuthorizedClasses: async () => {
      accessReads += 1
      throw new Error('must_not_read')
    },
  }
  const controller = new TeacherLearningProjectionController(
    { read: async () => { throw new Error('not_used') } },
    access,
    UNUSED_INTERVENTION,
  )

  await assert.rejects(
    () => controller.listAuthorizedClasses({ user: { id: 3, roles: ['parent'] }, headers: {} }),
    (error: unknown) => error instanceof HttpException && error.getStatus() === 403,
  )
  assert.equal(accessReads, 0)
})

test('the authorized-class HTTP Adapter maps invalid input to invalid_command', async () => {
  const controller = new TeacherLearningProjectionController(
    { read: async () => { throw new Error('not_used') } },
    new LearningAccessHandler(
      new InMemoryLearningAccessRelations(),
      new InMemoryLearningAccessAudit(),
      UNUSED_RELATION_CHANGES,
    ),
    UNUSED_INTERVENTION,
  )

  await assert.rejects(
    () => controller.listAuthorizedClasses({
      user: { id: 0, roles: ['teacher'] },
      headers: { 'x-request-id': 'request:invalid-actor', 'x-correlation-id': 'correlation:invalid-actor' },
    }),
    (error: unknown) => error instanceof HttpException
      && error.getStatus() === 400
      && assert.deepEqual(error.getResponse(), {
        code: 'invalid_command',
        message: 'Teacher class context query is invalid',
      }) === undefined,
  )
})

test('the authorized-class HTTP Adapter maps relation failure to dependency_unavailable', async () => {
  const relations = new InMemoryLearningAccessRelations()
  relations.listAuthorizedClasses = async () => { throw new Error('database details must not escape') }
  const controller = new TeacherLearningProjectionController(
    { read: async () => { throw new Error('not_used') } },
    new LearningAccessHandler(
      relations,
      new InMemoryLearningAccessAudit(),
      UNUSED_RELATION_CHANGES,
    ),
    UNUSED_INTERVENTION,
  )

  await assert.rejects(
    () => controller.listAuthorizedClasses({
      user: { id: 21, roles: ['teacher'] },
      headers: { 'x-request-id': 'request:dependency', 'x-correlation-id': 'correlation:dependency' },
    }),
    (error: unknown) => error instanceof HttpException
      && error.getStatus() === 503
      && assert.deepEqual(error.getResponse(), {
        code: 'dependency_unavailable',
        message: 'Teacher class context is unavailable',
      }) === undefined,
  )
})

const UNUSED_INTERVENTION = {
  dispatch: async () => { throw new Error('not_used') },
  progress: async () => { throw new Error('not_used') },
} as Intervention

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
    masteryStatus: 'current',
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
  const controller = new TeacherLearningProjectionController(projection, UNUSED_ACCESS, UNUSED_INTERVENTION)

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
  const controller = new TeacherLearningProjectionController(projection, UNUSED_ACCESS, UNUSED_INTERVENTION)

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
  const controller = new TeacherLearningProjectionController(projection, UNUSED_ACCESS, UNUSED_INTERVENTION)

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
  const controller = new TeacherLearningProjectionController(projection, UNUSED_ACCESS, UNUSED_INTERVENTION)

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
  const controller = new TeacherLearningProjectionController(projection, access, UNUSED_INTERVENTION)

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
  const controller = new TeacherLearningProjectionController(projection, access, UNUSED_INTERVENTION)

  await assert.rejects(
    () => controller.listAuthorizedLearners({ user: { id: 12, roles: ['parent'] }, headers: {} }),
    (error: unknown) => error instanceof HttpException && error.getStatus() === 403,
  )
  assert.equal(listCount, 0)
})

test('teacher task routes delegate publication and worklist reads to the Intervention seam', async () => {
  const dispatched: any[] = []
  const progressed: any[] = []
  const intervention = {
    dispatch: async (command: any) => {
      dispatched.push(command)
      return {
        publicationRef: 'teacher-task-publication:9',
        classRef: command.classRef,
        title: command.title,
        taskType: command.taskType,
        scheduledFor: command.scheduledFor,
        dueAt: command.dueAt || null,
        learnerCount: 2,
        correlationId: command.context.correlationId,
        stateVersion: 1,
        createdAt: command.context.occurredAt,
        replayed: false,
      }
    },
    progress: async (query: any) => {
      progressed.push(query)
      return { view: 'teacher_task_worklist', classRef: query.classRef, publications: [] }
    },
  } as unknown as Intervention
  const projection: LearningProjection = { read: async () => { throw new Error('not_used') } }
  const controller = new TeacherLearningProjectionController(projection, UNUSED_ACCESS, intervention)
  const req = {
    user: { id: 21, roles: ['teacher'] },
    headers: {
      'x-request-id': 'request-teacher-task-1',
      'x-correlation-id': 'cycle-teacher-task-1',
      'idempotency-key': 'publish-teacher-task-1',
    },
  }

  await controller.publishTeacherTask(5, {
    title: '完成第一章练习',
    taskType: 'practice',
    reason: '巩固第一章基础',
    estimatedMinutes: 20,
    completionCriteria: '独立完成并提交',
    nextStep: '完成后进入微测',
    scheduledFor: '2026-08-26T00:00:00.000Z',
    documentId: 382,
    chapterId: 101,
    learnerIds: [8, 9],
  }, req)
  await controller.getTeacherTaskWorklist(5, req)

  assert.deepEqual(dispatched.map(command => ({
    type: command.type,
    actor: command.actor,
    classRef: command.classRef,
    learnerRefs: command.learnerRefs,
    contentScope: command.contentScope,
    guidance: command.guidance,
    idempotencyKey: command.context.idempotencyKey,
    correlationId: command.context.correlationId,
  })), [{
    type: 'assign',
    actor: { actorId: 'teacher:21', role: 'teacher' },
    classRef: 'class:5',
    learnerRefs: ['student:8', 'student:9'],
    contentScope: { documentRef: 'document:382', chapterRef: 'document-outline:101' },
    guidance: {
      reason: '巩固第一章基础',
      estimatedMinutes: 20,
      completionCriteria: '独立完成并提交',
      nextStep: '完成后进入微测',
    },
    idempotencyKey: 'publish-teacher-task-1',
    correlationId: 'cycle-teacher-task-1',
  }])
  assert.deepEqual(progressed.map(query => ({
    view: query.view,
    actor: query.actor,
    classRef: query.classRef,
    correlationId: query.context.correlationId,
  })), [{
    view: 'teacher_task_worklist',
    actor: { actorId: 'teacher:21', role: 'teacher' },
    classRef: 'class:5',
    correlationId: 'cycle-teacher-task-1',
  }])
})

test('teacher task V2 body uses the current-teacher content scope while V1 fields cannot be mixed', async () => {
  const dispatched: any[] = []
  const intervention = { dispatch: async (command: any) => { dispatched.push(command); return {} }, progress: async () => ({}) } as unknown as Intervention
  const catalog = {
    listTeacherAssignableScopes: async () => ({
      items: [{
        bindingRef: 'course-content-binding:11111111-1111-1111-1111-111111111111',
        documentVersionRef: 'document-version:382:1',
        knowledgePoints: [{ knowledgePointRef: 'knowledge-point:7' }],
      }],
    }),
  } as unknown as ContentCatalog
  const controller = new TeacherLearningProjectionController(
    { read: async () => { throw new Error('not_used') } } as LearningProjection,
    UNUSED_ACCESS,
    intervention,
    undefined,
    catalog,
  )
  const request = {
    user: { id: 21, roles: ['teacher'], activeRole: 'teacher' },
    headers: { 'x-request-id': 'request-v2-task', 'x-correlation-id': 'correlation-v2-task', 'idempotency-key': 'publish-v2-task' },
    res: { setHeader: () => undefined },
  }

  await controller.publishTeacherTask(5, {
    bindingRef: 'course-content-binding:11111111-1111-1111-1111-111111111111',
    knowledgePointRef: 'knowledge-point:7',
    title: '完成第一章练习', taskType: 'practice', reason: '巩固第一章基础', estimatedMinutes: 20,
    completionCriteria: '独立完成并提交', nextStep: '完成后进入微测', scheduledFor: '2026-08-26T00:00:00.000Z',
  }, request)

  assert.equal(dispatched[0].contractVersion, 2)
  assert.deepEqual(dispatched[0].knowledgePointTargets, [{
    bindingRef: 'course-content-binding:11111111-1111-1111-1111-111111111111', knowledgePointRef: 'knowledge-point:7',
  }])
  await assert.rejects(
    () => controller.publishTeacherTask(5, {
      bindingRef: 'course-content-binding:11111111-1111-1111-1111-111111111111', knowledgePointRef: 'knowledge-point:7', documentId: 382,
      title: '完成第一章练习', taskType: 'practice', reason: '巩固第一章基础', estimatedMinutes: 20,
      completionCriteria: '独立完成并提交', nextStep: '完成后进入微测', scheduledFor: '2026-08-26T00:00:00.000Z',
    }, request),
    (error: unknown) => error instanceof HttpException && error.getStatus() === 400 && (error.getResponse() as any).code === 'invalid_command',
  )
})

test('teacher lists only usable fixed-five question sets from an authorized task scope', async () => {
  const calls: any[] = []
  const catalog = {
    listTeacherAssignableScopes: async () => ({
      items: [{
        bindingRef: 'course-content-binding:11111111-1111-1111-1111-111111111111', courseRef: 'course:3', lessonRef: 'lesson:7',
        documentVersionRef: 'document-version:382:1', knowledgePoints: [{ knowledgePointRef: 'knowledge-point:8' }],
      }],
    }),
  } as unknown as ContentCatalog
  const rows = (count: number) => Array.from({ length: count }, (_, index) => ({
    ordinal: index + 1, questionContentVersion: 1, questionContentHash: `hash-${index + 1}`,
    question: { contentVersion: 1, contentHash: `hash-${index + 1}` },
  }))
  const prisma = {
    questionImportBatch: {
      findMany: async (input: any) => {
        calls.push(input)
        return [
          { batchRef: 'question-import-batch:11111111-1111-1111-1111-111111111111', title: '分数单元测试', kind: 'unit_test', createdAt: new Date('2026-09-06T00:00:00.000Z'), items: rows(5), questionSetVersions: [{ questionSet: { setRef: 'question-set:11111111-1111-1111-1111-111111111111' } }] },
          { batchRef: 'question-import-batch:22222222-2222-2222-2222-222222222222', title: '不完整题组', kind: 'custom', createdAt: new Date('2026-09-05T00:00:00.000Z'), items: rows(4), questionSetVersions: [{ questionSet: { setRef: 'question-set:22222222-2222-2222-2222-222222222222' } }] },
        ]
      },
    },
  }
  const controller = new TeacherLearningProjectionController(
    { read: async () => { throw new Error('not_used') } } as LearningProjection,
    UNUSED_ACCESS,
    UNUSED_INTERVENTION,
    undefined,
    catalog,
    new TeacherTaskQuestionsHandler(prisma as never, catalog, UNUSED_ACCESS, { selectForTeacherTask: async () => { throw new Error('not_used') } }),
  )
  const result = await controller.listTeacherTaskQuestionSets(4, {
    bindingRef: 'course-content-binding:11111111-1111-1111-1111-111111111111', knowledgePointRef: 'knowledge-point:8',
  }, {
    user: { id: 21, roles: ['teacher'], activeRole: 'teacher' },
    headers: { 'x-request-id': 'request-question-sets', 'x-correlation-id': 'correlation-question-sets' },
    res: { setHeader: () => undefined },
  })
  assert.deepEqual(result, { items: [{
    importBatchRef: 'question-import-batch:11111111-1111-1111-1111-111111111111', questionSetRef: 'question-set:11111111-1111-1111-1111-111111111111',
    title: '分数单元测试', kind: 'unit_test', questionCount: 5, createdAt: '2026-09-06T00:00:00.000Z',
  }] })
  assert.deepEqual(calls[0].where, { courseId: 3, lessonId: 7, primaryKnowledgePointId: 8, classificationStatus: 'confirmed', questionSetVersions: { some: { status: 'published' } } })
})

test('teacher task feedback route delegates one student-visible feedback command to Intervention', async () => {
  const dispatched: any[] = []
  const intervention = {
    dispatch: async (command: any) => {
      dispatched.push(command)
      return { kind: 'teacher_task_feedback', taskRef: command.taskRef }
    },
    progress: async () => { throw new Error('not_used') },
  } as unknown as Intervention
  const projection: LearningProjection = { read: async () => { throw new Error('not_used') } }
  const controller = new TeacherLearningProjectionController(projection, UNUSED_ACCESS, intervention)

  await controller.sendTeacherTaskFeedback(78, {
    message: '解题步骤完整，下一步做三题微测。',
  }, {
    user: { id: 21, roles: ['teacher'] },
    headers: {
      'x-request-id': 'request-teacher-feedback-1',
      'x-correlation-id': 'cycle-teacher-feedback-1',
      'idempotency-key': 'teacher-feedback-1',
    },
  })

  assert.deepEqual(dispatched.map(command => ({
    type: command.type,
    actor: command.actor,
    taskRef: command.taskRef,
    message: command.message,
    idempotencyKey: command.context.idempotencyKey,
    correlationId: command.context.correlationId,
  })), [{
    type: 'send_teacher_task_feedback',
    actor: { actorId: 'teacher:21', role: 'teacher' },
    taskRef: 'daily-task:78',
    message: '解题步骤完整，下一步做三题微测。',
    idempotencyKey: 'teacher-feedback-1',
    correlationId: 'cycle-teacher-feedback-1',
  }])
})

test('teacher task worklist forwards only explicit V2 query fields and disables caching', async () => {
  const progressed: any[] = []
  const intervention = { dispatch: async () => ({}), progress: async (query: any) => { progressed.push(query); return {} } } as unknown as Intervention
  const controller = new TeacherLearningProjectionController({ read: async () => { throw new Error('not_used') } } as LearningProjection, UNUSED_ACCESS, intervention)
  const headers: Record<string, string> = {}
  await controller.getTeacherTaskWorklist(5, {
    user: { id: 21, roles: ['teacher'] }, headers: {}, res: { setHeader: (key: string, value: string) => { headers[key] = value } },
  }, { contract: 'v2', bucket: 'active', cursor: 'opaque', limit: '20' })
  assert.deepEqual(progressed[0].contractVersion, 2)
  assert.equal(progressed[0].bucket, 'active')
  assert.equal(progressed[0].cursor, 'opaque')
  assert.equal(progressed[0].limit, 20)
  assert.equal(headers['Cache-Control'], 'private, no-store')
})

test('teacher task worklist rejects unknown, repeated, blank and mixed-version query fields before Intervention', async () => {
  let progressCalls = 0
  const intervention = { dispatch: async () => ({}), progress: async () => { progressCalls++; return {} } } as unknown as Intervention
  const controller = new TeacherLearningProjectionController({ read: async () => { throw new Error('not_used') } } as LearningProjection, UNUSED_ACCESS, intervention)
  const request = { user: { id: 21, roles: ['teacher'] }, headers: {} }
  for (const query of [
    { contract: 'v2', unexpected: 'x' }, { contract: ['v2', 'v2'] }, { contract: 'v2', cursor: ' ' }, { bucket: 'active' }, { contract: 'v1' },
  ]) {
    await assert.rejects(
      () => controller.getTeacherTaskWorklist(5, request, query as any),
      (error: unknown) => error instanceof HttpException && error.getStatus() === 400 && (error.getResponse() as any).code === 'invalid_command',
    )
  }
  assert.equal(progressCalls, 0)
})

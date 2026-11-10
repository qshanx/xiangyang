import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { LearningProjectionHandler } from '../src/learning-core/projection/implementation/learning-projection-handler'
import { LearningCoreError } from '../src/learning-core/public/v1'
import { PrismaLearnerPracticeSource } from '../src/learning-core/projection/adapters/prisma/prisma-learner-practice-source'
import { PrismaLearnerSyncPracticeSource } from '../src/learning-core/projection/adapters/prisma/prisma-learner-sync-practice-source'
import { PrismaLearnerDashboardSource } from '../src/learning-core/projection/adapters/prisma/prisma-learner-dashboard-source'
import { LearningCalendarPolicyHandler } from '../src/learning-core/plan/implementation/learning-calendar-policy-handler'
import { StudentController } from '../src/student/student.controller'

const dashboard = {
  profile: { greeting: '早上好', name: '小满', gradeName: '七年级', learningGoal: null, userId: 8, avatar: '' },
  summary: { learningIndex: 72, learningIndexText: '学习状态良好', weekStudyMinutes: 90, totalPracticeQuestions: 30, accuracy: 80, streakDays: 2 },
  today: { studyMinutes: 90, completedLessons: 2, practiceQuestions: 30, correctQuestions: 24, wrongQuestions: 6, aiChats: 0 },
  quickEntries: {},
  recentCourses: [],
  weakPoints: [],
  trends: { last7Days: [] },
}

const analysis = {
  stats: { totalMinutes: 90, lessonCount: 2, completionRate: 40, accuracy: 80 },
  accuracyTrend: [{ date: '08-25', accuracy: 80 }],
  courseProgress: [{ courseId: 3, courseName: '代数基础', completed: 2, total: 5, percent: 40 }],
  weakKnowledge: [{ subject: '数学', count: 2 }],
  suggestions: ['数学 错误较多（2次），建议优先复习该科目。'],
}

const smartPractice = [{
  lessonId: 9,
  lessonTitle: '整式加减',
  unitTitle: '第一单元',
  courseName: '代数基础',
  subjectName: '数学',
  totalQuestions: 10,
  wrongCount: 5,
  correctCount: 5,
  accuracy: 50,
  availableQuestions: 12,
  lastPractice: new Date('2026-08-25T00:00:00.000Z'),
  reason: '薄弱项优先推荐 — 正确率仅 50%',
}]

const syncPractice = [{
  courseRef: 'course:3',
  courseName: '代数基础',
  subjectName: '数学',
  gradeName: '七年级',
  projectRef: 'project:6',
  projectName: '秋季班',
  units: [{ unitRef: 'chapter:10', title: '第一单元' }],
  lessons: [{
    lessonRef: 'lesson:9',
    title: '整式加减',
    unitRef: 'chapter:10',
    unitTitle: '第一单元',
    hasQuestions: true,
    questionCount: 12,
    completedCount: 13,
    totalAnswered: 20,
    accuracy: 65,
    lastPractice: new Date('2026-08-25T00:00:00.000Z'),
  }],
}]

test('the dashboard source reports today study minutes from the Shanghai calendar day', async () => {
  const aggregateQueries: any[] = []
  const calendar = new LearningCalendarPolicyHandler({ readCalendarRevision: async () => 1 })
  const calls: unknown[] = []
  const source = new PrismaLearnerDashboardSource({
    user: { findUnique: async () => ({ id: 8, name: '小满', avatar: '', studentProfile: { grade: { name: '七年级' }, learningGoal: null } }) },
    studyRecord: {
      aggregate: async (query: any) => {
        aggregateQueries.push(query)
        return { _sum: { durationMinutes: aggregateQueries.length === 1 ? 90 : 25 } }
      },
      findMany: async () => [],
      groupBy: async () => [],
    },
    wrongQuestion: { groupBy: async () => [] },
    $queryRaw: async () => [{ correct: 0, total: 0 }],
  }, {
    localDate: async (input: any) => { calls.push(input); return calendar.localDate(input) },
    range: async (input: any) => { calls.push(input); return calendar.range(input) },
  })

  const result = await source.read({ learnerRef: 'student:8', occurredAt: '2026-09-22T00:30:00.000Z' })

  assert.equal(result.summary.weekStudyMinutes, 90)
  assert.equal(result.today.studyMinutes, 25)
  assert.deepEqual(calls, [
    { learnerRef: 'student:8', occurredAt: '2026-09-22T00:30:00.000Z' },
    { startDate: '2026-09-22', endDate: '2026-09-22' },
  ])
  assert.deepEqual(aggregateQueries[1].where.recordDate, {
    gte: new Date('2026-09-21T16:00:00.000Z'),
    lt: new Date('2026-09-22T16:00:00.000Z'),
  })
  aggregateQueries.length = 0
  await source.read({ learnerRef: 'student:8', occurredAt: '2026-09-21T15:59:59.999Z' })
  assert.deepEqual(aggregateQueries[1].where.recordDate, {
    gte: new Date('2026-09-20T16:00:00.000Z'), lt: new Date('2026-09-21T16:00:00.000Z'),
  })
  aggregateQueries.length = 0
  await source.read({ learnerRef: 'student:8', occurredAt: '2026-09-21T16:00:00.000Z' })
  assert.deepEqual(aggregateQueries[1].where.recordDate, {
    gte: new Date('2026-09-21T16:00:00.000Z'), lt: new Date('2026-09-22T16:00:00.000Z'),
  })
})
test('the dashboard source summarizes practice and streak without loading every history row', async () => {
  const practiceQueries: any[] = []
  const streakQueries: any[] = []
  const calendar = new LearningCalendarPolicyHandler({ readCalendarRevision: async () => 1 })
  const source = new PrismaLearnerDashboardSource({
    user: { findUnique: async () => ({ id: 8, name: '小满', avatar: '', studentProfile: null }) },
    studyRecord: {
      aggregate: async () => ({ _sum: { durationMinutes: 0 } }),
      findMany: async (query: any) => {
        if (query.where.activityType === 'practice') practiceQueries.push(query)
        return []
      },
      groupBy: async (query: any) => {
        streakQueries.push(query)
        return [
          { recordDate: new Date('2026-09-21T16:30:00.000Z') },
          { recordDate: new Date('2026-09-20T16:30:00.000Z') },
        ]
      },
    },
    wrongQuestion: { groupBy: async () => [] },
    $queryRaw: async () => [{ correct: 24, total: 30 }],
    chapter: { findMany: async () => [] },
    course: { findMany: async () => [] },
  }, {
    localDate: input => calendar.localDate(input),
    range: input => calendar.range(input),
  })

  const result = await source.read({ learnerRef: 'student:8', occurredAt: '2026-09-22T00:30:00.000Z' })

  assert.equal(practiceQueries.length, 0)
  assert.equal(result.summary.totalPracticeQuestions, 30)
  assert.equal(result.summary.accuracy, 80)
  assert.equal(result.summary.streakDays, 2)
  assert.equal(streakQueries.length, 1)
  assert.deepEqual(streakQueries[0].by, ['recordDate'])
  assert.equal(streakQueries[0].where.recordDate.gte.toISOString(), '2025-09-20T16:00:00.000Z')
})

test('a learner reads the dashboard only through the authorized LearningProjection view', async () => {
  const calls: any[] = []
  const projection = new LearningProjectionHandler(
    {
      authorize: async () => ({
        decision: 'allow',
        reason: 'self',
        capability: 'learner_insight.read',
        learnerRef: 'student:8',
        projectionScope: 'learner_full',
        auditRef: 'learning-access-audit:9',
      }),
    } as any,
    {} as any,
    {} as any,
    undefined,
    { read: async (query: any) => { calls.push(query); return dashboard } },
  )

  const result = await projection.read({
    view: 'learner_dashboard',
    actor: { actorId: 'student:8', role: 'student' },
    learnerRef: 'student:8',
    context: {
      requestId: 'request:dashboard-1',
      correlationId: 'correlation:dashboard-1',
      occurredAt: '2026-08-25T01:00:00.000Z',
    },
  })

  assert.deepEqual(calls, [{ learnerRef: 'student:8', occurredAt: '2026-08-25T01:00:00.000Z' }])
  assert.deepEqual(result, {
    view: 'learner_dashboard',
    scope: 'learner_full',
    learnerRef: 'student:8',
    accessAuditRef: 'learning-access-audit:9',
    dashboard,
  })
})

test('a dashboard query cannot impersonate another learner', async () => {
  const projection = new LearningProjectionHandler({} as any, {} as any, {} as any)
  await assert.rejects(
    () => projection.read({
      view: 'learner_dashboard',
      actor: { actorId: 'student:8', role: 'student' },
      learnerRef: 'student:9',
      context: {
        requestId: 'request:dashboard-2',
        correlationId: 'correlation:dashboard-2',
        occurredAt: '2026-08-25T01:00:00.000Z',
      },
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
  )
})

test('a learner reads study analysis only through the authorized LearningProjection view', async () => {
  const calls: any[] = []
  const projection = new LearningProjectionHandler(
    {
      authorize: async () => ({
        decision: 'allow', reason: 'self', capability: 'learner_insight.read', learnerRef: 'student:8',
        projectionScope: 'learner_full', auditRef: 'learning-access-audit:10',
      }),
    } as any,
    {} as any,
    {} as any,
    undefined,
    undefined,
    { read: async (query: any) => { calls.push(query); return analysis } },
  )

  const result = await projection.read({
    view: 'learner_study_analysis',
    actor: { actorId: 'student:8', role: 'student' },
    learnerRef: 'student:8',
    context: {
      requestId: 'request:analysis-1', correlationId: 'correlation:analysis-1', occurredAt: '2026-08-25T01:00:00.000Z',
    },
  })

  assert.deepEqual(calls, [{ learnerRef: 'student:8', occurredAt: '2026-08-25T01:00:00.000Z' }])
  assert.deepEqual(result, {
    view: 'learner_study_analysis', scope: 'learner_full', learnerRef: 'student:8',
    accessAuditRef: 'learning-access-audit:10', analysis,
  })
})

test('a learner reads practice recommendations only through the authorized LearningProjection view', async () => {
  const calls: any[] = []
  const projection = new LearningProjectionHandler(
    {
      authorize: async () => ({
        decision: 'allow', reason: 'self', capability: 'learner_insight.read', learnerRef: 'student:8',
        projectionScope: 'learner_full', auditRef: 'learning-access-audit:11',
      }),
    } as any,
    {} as any,
    {} as any,
    undefined,
    undefined,
    undefined,
    { read: async (query: any) => { calls.push(query); return smartPractice } },
  )

  const result = await projection.read({
    view: 'learner_practice',
    kind: 'smart',
    actor: { actorId: 'student:8', role: 'student' },
    learnerRef: 'student:8',
    context: {
      requestId: 'request:practice-1', correlationId: 'correlation:practice-1', occurredAt: '2026-08-25T01:00:00.000Z',
    },
  })

  assert.deepEqual(calls, [{ learnerRef: 'student:8', kind: 'smart' }])
  assert.deepEqual(result, {
    view: 'learner_practice', kind: 'smart', scope: 'learner_full', learnerRef: 'student:8',
    accessAuditRef: 'learning-access-audit:11', items: smartPractice,
  })
})

test('the practice source preserves each legacy route shape while owning the shared aggregation', async () => {
  const source = new PrismaLearnerPracticeSource({
    studyRecord: {
      findMany: async () => [{
        contentId: 9,
        recordDate: new Date('2026-08-25T00:00:00.000Z'),
        result: { total: 10, correct: 5 },
      }],
    },
    chapter: {
      findMany: async () => [{
        id: 9,
        title: '整式加减',
        parent: { title: '第一单元' },
        course: { id: 3, name: '代数基础', grade: { name: '七年级' }, subject: { name: '数学' } },
      }],
    },
    question: { groupBy: async () => [{ chapterId: 9, _count: 12 }] },
  })

  const smart = await source.read({ learnerRef: 'student:8', kind: 'smart' })
  assert.deepEqual(smart, smartPractice)
  assert.equal('courseId' in smart[0], false)
  assert.equal('gradeName' in smart[0], false)

  const special = await source.read({ learnerRef: 'student:8', kind: 'special' })
  assert.equal(special[0].courseId, 3)
  assert.equal(special[0].gradeName, '七年级')
  assert.equal('reason' in special[0], false)
})

test('the sync-practice source owns project access, catalogue and practice aggregation', async () => {
  const source = new PrismaLearnerSyncPracticeSource({
    projectStudent: { findMany: async () => [{ projectId: 6, assignedAt: new Date('2026-08-01T00:00:00.000Z') }] },
    classStudent: { findMany: async () => [] },
    projectClass: { findMany: async () => [] },
    projectCourse: {
      findMany: async () => [{
        projectId: 6,
        courseId: 3,
        project: { id: 6, name: '秋季班', status: 1 },
        course: { id: 3, name: '代数基础', status: 1, grade: { name: '七年级' }, subject: { name: '数学' } },
      }],
    },
    chapter: {
      findMany: async (query: any) => query.where.parentId === null
        ? [{ id: 10, courseId: 3, title: '第一单元' }]
        : [{ id: 9, courseId: 3, parentId: 10, title: '整式加减' }],
    },
    question: { groupBy: async () => [{ chapterId: 9, _count: 12 }] },
    studyRecord: {
      findMany: async () => [
        { contentId: 9, recordDate: new Date('2026-08-20T00:00:00.000Z'), result: { total: 10, correct: 6 } },
        { contentId: 9, recordDate: new Date('2026-08-25T00:00:00.000Z'), result: { total: 10, correct: 7 } },
      ],
    },
  })

  assert.deepEqual(await source.read({ learnerRef: 'student:8' }), syncPractice)
})

test('a learner reads sync practice only through the authorized LearningProjection view', async () => {
  const calls: any[] = []
  const projection = new LearningProjectionHandler(
    {
      authorize: async () => ({
        decision: 'allow', reason: 'self', capability: 'learner_insight.read', learnerRef: 'student:8',
        projectionScope: 'learner_full', auditRef: 'learning-access-audit:12',
      }),
    } as any,
    {} as any,
    {} as any,
    undefined,
    undefined,
    undefined,
    undefined,
    { read: async (query: any) => { calls.push(query); return syncPractice } },
  )

  const result = await projection.read({
    view: 'learner_sync_practice',
    actor: { actorId: 'student:8', role: 'student' },
    learnerRef: 'student:8',
    context: {
      requestId: 'request:sync-practice-1', correlationId: 'correlation:sync-practice-1', occurredAt: '2026-08-25T01:00:00.000Z',
    },
  })

  assert.deepEqual(calls, [{ learnerRef: 'student:8' }])
  assert.deepEqual(result, {
    view: 'learner_sync_practice', scope: 'learner_full', learnerRef: 'student:8',
    accessAuditRef: 'learning-access-audit:12', courses: syncPractice,
  })
})

test('the Student HTTP adapter only returns the dashboard payload from LearningProjection', async () => {
  const queries: any[] = []
  const controller = new StudentController(
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    undefined,
    undefined,
    {
      read: async (query: any) => {
        queries.push(query)
        return {
          view: 'learner_dashboard',
          scope: 'learner_full',
          learnerRef: 'student:8',
          accessAuditRef: 'learning-access-audit:9',
          dashboard,
        }
      },
    } as any,
  )

  assert.deepEqual(await controller.getDashboard({
    user: { id: 8, roles: ['student'] },
    headers: { 'x-request-id': 'request:dashboard-http', 'x-correlation-id': 'correlation:dashboard-http' },
  }), dashboard)
  assert.deepEqual(queries[0].actor, { actorId: 'student:8', role: 'student' })
  assert.equal(queries[0].view, 'learner_dashboard')
})

test('the Student HTTP adapter only returns the study analysis payload from LearningProjection', async () => {
  const queries: any[] = []
  const controller = new StudentController(
    {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, undefined, undefined,
    {
      read: async (query: any) => {
        queries.push(query)
        return {
          view: 'learner_study_analysis', scope: 'learner_full', learnerRef: 'student:8',
          accessAuditRef: 'learning-access-audit:10', analysis,
        }
      },
    } as any,
  )

  assert.deepEqual(await controller.getStudyAnalysis({
    user: { id: 8, roles: ['student'] },
    headers: { 'x-request-id': 'request:analysis-http', 'x-correlation-id': 'correlation:analysis-http' },
  }), analysis)
  assert.deepEqual(queries[0].actor, { actorId: 'student:8', role: 'student' })
  assert.equal(queries[0].view, 'learner_study_analysis')
})

test('the Student HTTP adapter keeps smart-practice JSON as a projection compatibility payload', async () => {
  const queries: any[] = []
  const controller = new StudentController(
    {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, undefined, undefined,
    {
      read: async (query: any) => {
        queries.push(query)
        return {
          view: 'learner_practice', kind: 'smart', scope: 'learner_full', learnerRef: 'student:8',
          accessAuditRef: 'learning-access-audit:11', items: smartPractice,
        }
      },
    } as any,
  )

  assert.deepEqual(await controller.getSmartPractice({
    user: { id: 8, roles: ['student'] },
    headers: { 'x-request-id': 'request:practice-http', 'x-correlation-id': 'correlation:practice-http' },
  }), smartPractice)
  assert.equal(queries[0].view, 'learner_practice')
  assert.equal(queries[0].kind, 'smart')
  assert.deepEqual(queries[0].actor, { actorId: 'student:8', role: 'student' })
})

test('the Student HTTP adapter keeps sync-practice JSON as a projection compatibility payload', async () => {
  const controller = new StudentController(
    {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, undefined, undefined,
    {
      read: async () => ({
        view: 'learner_sync_practice', scope: 'learner_full', learnerRef: 'student:8',
        accessAuditRef: 'learning-access-audit:12', courses: syncPractice,
      }),
    } as any,
  )

  assert.deepEqual(await controller.getSyncPractice({ user: { id: 8, roles: ['student'] }, headers: {} }), [{
    courseId: 3,
    courseName: '代数基础',
    subjectName: '数学',
    gradeName: '七年级',
    projectId: 6,
    projectName: '秋季班',
    units: [{ unitId: 10, title: '第一单元' }],
    lessons: [{
      lessonId: 9,
      title: '整式加减',
      unitId: 10,
      unitTitle: '第一单元',
      hasQuestions: true,
      questionCount: 12,
      completedCount: 13,
      totalAnswered: 20,
      accuracy: 65,
      lastPractice: new Date('2026-08-25T00:00:00.000Z'),
    }],
  }])
})

test('the dashboard source uses unresolved correction state, not legacy isMastered', () => {
  const source = readFileSync(resolve(__dirname, '../src/learning-core/projection/adapters/prisma/prisma-learner-dashboard-source.ts'), 'utf8')
  const analysisSource = readFileSync(resolve(__dirname, '../src/learning-core/projection/adapters/prisma/prisma-learner-study-analysis-source.ts'), 'utf8')
  const studentService = readFileSync(resolve(__dirname, '../src/student/student.service.ts'), 'utf8')
  assert.match(source, /wrongCount: \{ gt: 0 \}/)
  assert.doesNotMatch(source, /isMastered/)
  assert.match(analysisSource, /wrongCount: \{ gt: 0 \}/)
  assert.doesNotMatch(analysisSource, /isMastered/)
  assert.doesNotMatch(studentService, /async getDashboard\(/)
  assert.doesNotMatch(studentService, /async getStudyAnalysis\(/)
  assert.doesNotMatch(studentService, /async getSmartPractice\(/)
  assert.doesNotMatch(studentService, /async getSpecialPractice\(/)
  assert.doesNotMatch(studentService, /async getSyncPractice\(/)
  assert.match(studentService, /readSpecialPracticeForReport/)
})

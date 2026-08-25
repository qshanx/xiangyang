import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { LearningProjectionHandler } from '../src/learning-core/projection/implementation/learning-projection-handler'
import { LearningCoreError } from '../src/learning-core/public/v1'
import { StudentController } from '../src/student/student.controller'

const dashboard = {
  profile: { greeting: '早上好', name: '小满', gradeName: '七年级', learningGoal: null, userId: 8, avatar: '' },
  summary: { learningIndex: 72, learningIndexText: '学习状态良好', weekStudyMinutes: 90, totalPracticeQuestions: 30, accuracy: 80, streakDays: 2 },
  today: { studyMinutes: 90, completedLessons: 2, practiceQuestions: 30, correctQuestions: 24, wrongQuestions: 6, aiChats: 0 },
  quickEntries: {},
  todayPlan: { items: [], emptyText: '暂无学习计划' },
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
})

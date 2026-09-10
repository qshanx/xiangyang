import { test, after } from 'node:test'
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as assert from 'node:assert/strict'
process.env.JWT_SECRET ??= 'learning-core-nest-assembly-secret'
process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET ||= 'test-learning-evidence-source-version-secret'
process.env.COLLABORATION_REMINDER_CURSOR_SECRET ||= 'test-collaboration-reminder-cursor-secret'
process.env.PARENT_NOTIFICATION_FEED_CURSOR_SECRET ||= 'test-parent-notification-feed-cursor-secret'
const assetTestRoot = mkdtempSync(join(tmpdir(), 'learning-core-assembly-'))
const assetEnvironment = { storage: process.env.LEARNING_ASSET_STORAGE_ROOT, ingress: process.env.LEARNING_ASSET_INGRESS_ROOT }
process.env.LEARNING_ASSET_STORAGE_ROOT = join(assetTestRoot, 'storage')
process.env.LEARNING_ASSET_INGRESS_ROOT = join(assetTestRoot, 'ingress')
mkdirSync(process.env.LEARNING_ASSET_STORAGE_ROOT, { mode: 0o700 })
mkdirSync(process.env.LEARNING_ASSET_INGRESS_ROOT, { mode: 0o700 })
after(() => {
  for (const [key, value] of Object.entries({ LEARNING_ASSET_STORAGE_ROOT: assetEnvironment.storage, LEARNING_ASSET_INGRESS_ROOT: assetEnvironment.ingress })) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  rmSync(assetTestRoot, { recursive: true, force: true })
})
import { Global, Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { LearningCoreNestModule } from '../src/learning-core/learning-core.nest-module'
import { LearningRoundHandler } from '../src/learning-core/round/implementation/learning-round-handler'
import {
  CONTENT_CATALOG,
  CONTENT_SUPPLY,
  INTERVENTION,
  PARENT_TASK_SUMMARY,
  LEARNING_PLAN,
  LEARNING_CALENDAR_POLICY,
  LEARNER_COURSE_PROGRESS,
  LEARNER_COURSE_JOURNEY,
  WRONG_QUESTION_BOOK,
  type ContentCatalog,
  type ContentSupply,
  type Intervention,
  type ParentTaskSummary,
  type LearningPlan,
  type LearningCalendarPolicy,
  type LearnerCourseProgress,
  type LearnerCourseJourney,
  type WrongQuestionBook,
} from '../src/learning-core/public/v1'

const FUTURE_MODULE_INTERVENTION = Symbol('FUTURE_MODULE_INTERVENTION')
const FUTURE_MODULE_CONTENT_SUPPLY = Symbol('FUTURE_MODULE_CONTENT_SUPPLY')
const FUTURE_MODULE_CONTENT_CATALOG = Symbol('FUTURE_MODULE_CONTENT_CATALOG')
const FUTURE_MODULE_COURSE_PROGRESS = Symbol('FUTURE_MODULE_COURSE_PROGRESS')
const FUTURE_MODULE_COURSE_JOURNEY = Symbol('FUTURE_MODULE_COURSE_JOURNEY')
const FUTURE_MODULE_WRONG_QUESTION_BOOK = Symbol('FUTURE_MODULE_WRONG_QUESTION_BOOK')
const FUTURE_MODULE_LEARNING_PLAN = Symbol('FUTURE_MODULE_LEARNING_PLAN')
const FUTURE_MODULE_LEARNING_CALENDAR_POLICY = Symbol('FUTURE_MODULE_LEARNING_CALENDAR_POLICY')
const FUTURE_MODULE_PARENT_TASK_SUMMARY = Symbol('FUTURE_MODULE_PARENT_TASK_SUMMARY')

let task = {
  id: 77,
  userId: 8,
  taskType: 'review',
  sourceType: 'auto_generate',
  sourceId: 41,
  status: 'pending',
  completedAt: null as Date | null,
}
const evidenceRows: any[] = []
const outboxRows: any[] = []
const lessonCompletions: any[] = []
let choiceCandidateReads = 0
const prisma: any = {
  $transaction: async (work: (transaction: unknown) => Promise<unknown>) => work(prisma),
  $executeRawUnsafe: async () => undefined,
  $queryRawUnsafe: async () => [],
  studyTasksDaily: {
    findFirst: async ({ where }: any) => (
      task.id === where.id && task.userId === where.userId ? { ...task } : null
    ),
    findMany: async () => [],
    updateMany: async ({ where, data }: any) => {
      if (task.id !== where.id || task.userId !== where.userId || task.status !== where.status) {
        return { count: 0 }
      }
      task = { ...task, ...data }
      return { count: 1 }
    },
  },
  learningCalendarRevision: { upsert: async () => ({ learnerId: 8, revision: 2 }) },
  learningPlanVersion: {
    findFirst: async () => null,
    create: async ({ data }: any) => ({
      id: 901,
      learnerId: data.learnerId,
      localDate: data.localDate,
      timezone: data.timezone,
      version: data.version,
      changeReason: data.changeReason,
      items: [],
    }),
  },
  learningPlanItem: {
    findUnique: async () => null,
    findMany: async () => [],
    update: async () => ({}),
  },
  familyAgreement: {
    create: async () => { throw new Error('must not create agreement in assembly test') },
    findFirst: async () => null,
    findUnique: async () => null,
    findMany: async () => [],
    updateMany: async () => ({ count: 0 }),
    update: async () => ({}),
  },
  studentPlanChoice: {
    findMany: async () => {
      choiceCandidateReads += 1
      return []
    },
    findUnique: async () => null,
    create: async () => { throw new Error('must not create choice in assembly test') },
    update: async () => ({}),
  },
  teacherTaskPublication: { findMany: async () => [] },
  knowledgePoint: { findMany: async () => [] },
  learnerInsightSnapshot: { findUnique: async () => null },
  learnerInsightProcessedEvent: {
    createMany: async () => ({ count: 1 }),
    findUnique: async () => null,
    deleteMany: async () => ({ count: 0 }),
  },
  learningEvidenceRecord: {
    findUnique: async ({ where }: any) => evidenceRows.find(row => (
      (where.id && row.id === where.id)
      || (where.idempotencyKey && row.idempotencyKey === where.idempotencyKey)
    )) || null,
    createMany: async ({ data }: any) => {
      evidenceRows.push({ id: evidenceRows.length + 1, ...data[0] })
      return { count: 1 }
    },
    findMany: async ({ where, take }: any) => evidenceRows
      .filter(row => row.learnerId === where.learnerId)
      .filter(row => !where.idempotencyKey || row.idempotencyKey === where.idempotencyKey)
      .filter(row => !where.sourceRef || row.sourceRef === where.sourceRef)
      .filter(row => !where.behaviorType || where.behaviorType.in.includes(row.behaviorType))
      .slice(0, take),
  },
  learningEventOutbox: {
    createMany: async ({ data }: any) => {
      outboxRows.push({ id: outboxRows.length + 1, ...data[0] })
      return { count: 1 }
    },
    findMany: async () => [],
    updateMany: async () => ({ count: 0 }),
  },
  learningAssetStageReceipt: {
    findMany: async () => [],
    update: async () => ({}),
  },
  learningAsset: {
    findMany: async () => [],
    update: async () => ({}),
  },
  periodicLearningSummaryJob: {
    findMany: async () => [],
  },
  wrongQuestion: { findMany: async () => [] },
  question: { findMany: async () => [] },
  subject: { findMany: async () => [] },
  course: { findMany: async () => [] },
  actionCard: { findFirst: async () => null },
  chapter: {
    findUnique: async () => ({
      id: 21,
      courseId: 3,
      type: 'lesson',
      course: { status: 1 },
    }),
    findMany: async () => [{ id: 21 }],
  },
  projectStudent: {
    findMany: async () => [{ projectId: 5, assignedAt: new Date('2026-08-20T00:00:00.000Z') }],
  },
  classStudent: { findMany: async () => [] },
  projectClass: { findMany: async () => [] },
  projectCourse: {
    findFirst: async () => ({ courseId: 3 }),
    findMany: async () => [],
  },
  studyRecord: {
    findFirst: async () => null,
    findMany: async () => [],
    create: async ({ data }: any) => {
      lessonCompletions.push({ id: lessonCompletions.length + 1, ...data })
      return lessonCompletions[lessonCompletions.length - 1]
    },
    update: async () => { throw new Error('must not update') },
  },
}

@Global()
@Module({
  providers: [{ provide: 'PRISMA', useValue: prisma }],
  exports: ['PRISMA'],
})
class TestDatabaseModule {}

@Module({
  imports: [LearningCoreNestModule],
  providers: [
    {
      provide: FUTURE_MODULE_COURSE_PROGRESS,
      useFactory: (progress: LearnerCourseProgress) => progress,
      inject: [LEARNER_COURSE_PROGRESS],
    },
    {
      provide: FUTURE_MODULE_COURSE_JOURNEY,
      useFactory: (journey: LearnerCourseJourney) => journey,
      inject: [LEARNER_COURSE_JOURNEY],
    },
    {
      provide: FUTURE_MODULE_INTERVENTION,
      useFactory: (intervention: Intervention) => intervention,
      inject: [INTERVENTION],
    },
    {
      provide: FUTURE_MODULE_CONTENT_SUPPLY,
      useFactory: (contentSupply: ContentSupply) => contentSupply,
      inject: [CONTENT_SUPPLY],
    },
    {
      provide: FUTURE_MODULE_CONTENT_CATALOG,
      useFactory: (contentCatalog: ContentCatalog) => contentCatalog,
      inject: [CONTENT_CATALOG],
    },
    {
      provide: FUTURE_MODULE_WRONG_QUESTION_BOOK,
      useFactory: (book: WrongQuestionBook) => book,
      inject: [WRONG_QUESTION_BOOK],
    },
    {
      provide: FUTURE_MODULE_LEARNING_PLAN,
      useFactory: (plan: LearningPlan) => plan,
      inject: [LEARNING_PLAN],
    },
    {
      provide: FUTURE_MODULE_LEARNING_CALENDAR_POLICY,
      useFactory: (policy: LearningCalendarPolicy) => policy,
      inject: [LEARNING_CALENDAR_POLICY],
    },
    {
      provide: FUTURE_MODULE_PARENT_TASK_SUMMARY,
      useFactory: (summary: ParentTaskSummary) => summary,
      inject: [PARENT_TASK_SUMMARY],
    },
  ],
})
class FutureModule {}

@Module({
  imports: [TestDatabaseModule, FutureModule],
})
class TestApplicationModule {}

test('a future Nest Module resolves ParentTaskSummary from LearningCoreNestModule', async () => {
  const application = await NestFactory.createApplicationContext(TestApplicationModule, { logger: ['error'], abortOnError: false })
  try {
    const summary = application.get<ParentTaskSummary>(FUTURE_MODULE_PARENT_TASK_SUMMARY)
    assert.equal(typeof summary.list, 'function')
    assert.equal(typeof summary.read, 'function')
    assert.equal(typeof summary.calendarMonth, 'function')
    assert.equal(typeof summary.calendarDay, 'function')
    assert.equal(typeof summary.calendarFuture, 'function')
    assert.equal(typeof summary.calendarFutureDay, 'function')
    assert.equal(typeof summary.calendarFutureOverdue, 'function')
  } finally {
    await application.close()
  }
})

test('a future Nest Module completes a lesson through LearnerCourseProgress', async () => {
  const application = await NestFactory.createApplicationContext(TestApplicationModule, { logger: ['error'], abortOnError: false })
  try {
    const progress = application.get<LearnerCourseProgress>(FUTURE_MODULE_COURSE_PROGRESS)
    const outcome = await progress.complete({
      actor: { actorId: 'student:8', role: 'student' },
      context: {
        requestId: 'request-progress-assembly',
        idempotencyKey: 'complete-progress-assembly',
        correlationId: 'cycle-progress-assembly',
        occurredAt: '2026-08-25T07:00:00.000Z',
      },
      lessonRef: 'lesson:21',
      durationMinutes: 12,
    })
    assert.equal(outcome.status, 'completed')
    assert.equal(outcome.courseRef, 'course:3')
    assert.equal(lessonCompletions.length, 1)
    assert.equal(evidenceRows.some(row => row.behaviorType === 'lesson_completed'), true)
    assert.equal(outboxRows.some(row => row.eventType === 'learning-evidence.recorded.v1'), true)
  } finally {
    await application.close()
  }
})

test('a future Nest Module resolves LearnerCourseJourney from LearningCoreNestModule', async () => {
  const application = await NestFactory.createApplicationContext(TestApplicationModule, { logger: ['error'], abortOnError: false })
  try {
    const journey = application.get<LearnerCourseJourney>(FUTURE_MODULE_COURSE_JOURNEY)
    assert.deepEqual(await journey.read({ view: 'courses', actorRef: 'student:8' }), {
      view: 'courses',
      courses: [],
    })
  } finally {
    await application.close()
  }
})

test('a future Nest Module resolves WrongQuestionBook from LearningCoreNestModule', async () => {
  const application = await NestFactory.createApplicationContext(TestApplicationModule, { logger: ['error'], abortOnError: false })
  try {
    const book = application.get<WrongQuestionBook>(FUTURE_MODULE_WRONG_QUESTION_BOOK)
    assert.equal(typeof book.readLifecycle, 'function')
  } finally {
    await application.close()
  }
})

test('a future Nest Module resolves Intervention from LearningCoreNestModule', async () => {
  const application = await NestFactory.createApplicationContext(TestApplicationModule, { logger: ['error'], abortOnError: false })
  try {
    const evidenceCount = evidenceRows.length
    const outboxCount = outboxRows.length
    const intervention = application.get<Intervention>(FUTURE_MODULE_INTERVENTION)
    assert.equal(typeof intervention.dispatch, 'function')
    const outcome = await intervention.dispatch({
      type: 'complete_task',
      actor: { actorId: 'student:8', role: 'student' },
      context: {
        requestId: 'request-core-assembly',
        idempotencyKey: 'complete-core-assembly',
        correlationId: 'cycle-core-assembly',
        occurredAt: '2026-08-25T00:00:00.000Z',
      },
      taskRef: 'daily-task:77',
    })
    assert.equal(outcome.status, 'completed')
    assert.equal(evidenceRows.length, evidenceCount + 1)
    assert.equal(outboxRows.length, outboxCount + 1)
  } finally {
    await application.close()
  }
})

test('a future Nest Module resolves ContentSupply from LearningCoreNestModule', async () => {
  const application = await NestFactory.createApplicationContext(TestApplicationModule, { logger: ['error'], abortOnError: false })
  try {
    const contentSupply = application.get<ContentSupply>(FUTURE_MODULE_CONTENT_SUPPLY)
    assert.equal(typeof contentSupply.resolve, 'function')
  } finally {
    await application.close()
  }
})

test('a future Nest Module resolves ContentCatalog from LearningCoreNestModule', async () => {
  const application = await NestFactory.createApplicationContext(TestApplicationModule, { logger: ['error'], abortOnError: false })
  try {
    const contentCatalog = application.get<ContentCatalog>(FUTURE_MODULE_CONTENT_CATALOG)
    assert.equal(typeof contentCatalog.listAvailable, 'function')
  } finally {
    await application.close()
  }
})

test('LearningCoreNestModule assembles the real learning-round owner capability', async () => {
  const application = await NestFactory.createApplicationContext(TestApplicationModule, { logger: ['error'], abortOnError: false })
  try {
    const rounds = application.get(LearningRoundHandler)
    assert.equal(typeof rounds.read, 'function')
    assert.equal(typeof rounds.execute, 'function')
  } finally {
    await application.close()
  }
})

test('a future Nest Module reads the learner today plan with the Prisma student choice source', async () => {
  const application = await NestFactory.createApplicationContext(TestApplicationModule, { logger: ['error'], abortOnError: false })
  try {
    choiceCandidateReads = 0
    const plan = application.get<LearningPlan>(FUTURE_MODULE_LEARNING_PLAN)
    const projection = await plan.read({
      view: 'learner_today_plan',
      actor: { actorId: 'student:8', role: 'student' },
      context: {
        requestId: 'request-plan-assembly',
        correlationId: 'correlation-plan-assembly',
        occurredAt: '2026-08-25T07:00:00.000Z',
      },
    })
    assert.equal(projection.view, 'learner_today_plan')
    assert.equal(projection.learnerRef, 'student:8')
    assert.equal(projection.version, 1)
    assert.equal(projection.changeReason, 'initial')
    assert.equal(projection.mainItem, null)
    assert.deepEqual(projection.optionalItems, [])
    assert.equal(choiceCandidateReads > 0, true)
  } finally {
    await application.close()
  }
})

test('a future Nest Module resolves the calendar policy token and closed-period capability', async () => {
  const application = await NestFactory.createApplicationContext(TestApplicationModule, { logger: ['error'], abortOnError: false })
  try {
    const policy = application.get<LearningCalendarPolicy>(FUTURE_MODULE_LEARNING_CALENDAR_POLICY)
    assert.equal((await policy.range({ startDate: '2026-08-28', endDate: '2026-08-28' })).timezone, 'Asia/Shanghai')
    assert.equal((await policy.normalizeClosedPeriod({ selector: { type: 'week', anchorDate: '2026-08-12' } })).localEnd, '2026-08-16')
  } finally {
    await application.close()
  }
})

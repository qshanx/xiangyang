import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { Global, Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { LearningCoreNestModule } from '../src/learning-core/learning-core.nest-module'
import {
  INTERVENTION,
  LEARNER_COURSE_JOURNEY,
  WRONG_QUESTION_BOOK,
  type Intervention,
  type LearnerCourseJourney,
  type WrongQuestionBook,
} from '../src/learning-core/public/v1'

const FUTURE_MODULE_INTERVENTION = Symbol('FUTURE_MODULE_INTERVENTION')
const FUTURE_MODULE_COURSE_JOURNEY = Symbol('FUTURE_MODULE_COURSE_JOURNEY')
const FUTURE_MODULE_WRONG_QUESTION_BOOK = Symbol('FUTURE_MODULE_WRONG_QUESTION_BOOK')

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
const prisma: any = {
  $transaction: async (work: (transaction: unknown) => Promise<unknown>) => work(prisma),
  studyTasksDaily: {
    findFirst: async ({ where }: any) => (
      task.id === where.id && task.userId === where.userId ? { ...task } : null
    ),
    updateMany: async ({ where, data }: any) => {
      if (task.id !== where.id || task.userId !== where.userId || task.status !== where.status) {
        return { count: 0 }
      }
      task = { ...task, ...data }
      return { count: 1 }
    },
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
  wrongQuestion: { findMany: async () => [] },
  question: { findMany: async () => [] },
  subject: { findMany: async () => [] },
  projectStudent: { findMany: async () => [] },
  classStudent: { findMany: async () => [] },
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
      provide: FUTURE_MODULE_WRONG_QUESTION_BOOK,
      useFactory: (book: WrongQuestionBook) => book,
      inject: [WRONG_QUESTION_BOOK],
    },
  ],
})
class FutureModule {}

@Module({
  imports: [TestDatabaseModule, FutureModule],
})
class TestApplicationModule {}

test('a future Nest Module resolves LearnerCourseJourney from LearningCoreNestModule', async () => {
  const application = await NestFactory.createApplicationContext(TestApplicationModule, { logger: false })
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
  const application = await NestFactory.createApplicationContext(TestApplicationModule, { logger: false })
  try {
    const book = application.get<WrongQuestionBook>(FUTURE_MODULE_WRONG_QUESTION_BOOK)
    assert.deepEqual(await book.list({ actorRef: 'student:8' }), { items: [] })
  } finally {
    await application.close()
  }
})

test('a future Nest Module resolves Intervention from LearningCoreNestModule', async () => {
  const application = await NestFactory.createApplicationContext(TestApplicationModule, { logger: false })
  try {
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
    assert.equal(evidenceRows.length, 1)
    assert.equal(outboxRows.length, 1)
  } finally {
    await application.close()
  }
})

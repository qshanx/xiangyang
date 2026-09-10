process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET ||= 'test-learning-evidence-source-version-secret'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import { PrismaLearningEvidenceAdapter } from '../src/learning-core/evidence/adapters/prisma-learning-evidence'
import {
  createPrismaLearnerCourseProgressStore,
  PrismaLearnerCourseProgressProcessor,
} from '../src/learning-core/progress/adapters/prisma-learner-course-progress-processor'
import { LearnerCourseProgressHandler } from '../src/learning-core/progress/implementation/learner-course-progress-handler'

test('the Prisma progress Adapter atomically creates an authorized lesson completion and evidence', async () => {
  const studyRecords: any[] = []
  const queries: string[] = []
  const store: any = {
    $transaction: async (work: (transaction: unknown) => Promise<unknown>) => work(store),
    $executeRawUnsafe: async (query: string) => { queries.push(query) },
    chapter: {
      findUnique: async () => ({
        id: 21,
        courseId: 3,
        type: 'lesson',
        course: { status: 1 },
      }),
      findMany: async () => [
        { id: 21, courseId: 3 },
        { id: 22, courseId: 3 },
      ],
    },
    projectStudent: {
      findMany: async ({ where }: any) => {
        assert.deepEqual(where, {
          studentId: 8,
          status: 1,
          project: { status: 1 },
        })
        return [{ projectId: 5 }]
      },
    },
    classStudent: { findMany: async () => [] },
    projectClass: { findMany: async () => [] },
    projectCourse: { findFirst: async () => ({ courseId: 3 }) },
    studyRecord: {
      findFirst: async ({ where }: any) => {
        assert.deepEqual(where, {
          userId: 8,
          contentType: 'lesson',
          contentId: 21,
          activityType: 'lesson_complete',
        })
        return null
      },
      findMany: async () => [],
      create: async ({ data }: any) => {
        studyRecords.push({ id: 91, ...data })
        return studyRecords[0]
      },
      update: async () => { throw new Error('must not update') },
    },
  }
  const evidence = new InMemoryLearningEvidence()
  const progress = new LearnerCourseProgressHandler(
    new PrismaLearnerCourseProgressProcessor(
      createPrismaLearnerCourseProgressStore(store),
      evidence,
      () => evidence,
    ),
  )

  const outcome = await progress.complete({
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-complete-21',
      idempotencyKey: 'complete-21',
      correlationId: 'cycle-21',
      occurredAt: '2026-08-25T08:00:00.000Z',
    },
    lessonRef: 'lesson:21',
    durationMinutes: 12,
  })

  assert.deepEqual(outcome, {
    learnerRef: 'student:8',
    courseRef: 'course:3',
    lessonRef: 'lesson:21',
    correlationId: 'cycle-21',
    stateVersion: 1,
    status: 'completed',
    completion: 'created',
    completedAt: '2026-08-25T08:00:00.000Z',
    durationMinutes: 12,
    lessonSourceVersion: outcome.lessonSourceVersion,
    progressVersion: outcome.progressVersion,
    progress: { completedLessons: 1, totalLessons: 2, percent: 50 },
    nextLessonRef: 'lesson:22',
    evidenceRefs: ['learning-evidence:1'],
  })
  assert.deepEqual(studyRecords, [{
    id: 91,
    userId: 8,
    activityType: 'lesson_complete',
    contentType: 'lesson',
    contentId: 21,
    durationMinutes: 12,
    recordDate: new Date('2026-08-25T08:00:00.000Z'),
  }])
  assert.deepEqual(queries, ['SELECT pg_advisory_xact_lock($1, $2)'])
  const facts = await evidence.query({
    learnerRef: 'student:8',
    behaviorTypes: ['lesson_completed'],
    limit: 1,
  })
  assert.deepEqual(facts.records.map(record => ({
    behaviorType: record.behaviorType,
    source: record.source,
    contentRefs: record.contentRefs,
    result: record.result,
  })), [{
    behaviorType: 'lesson_completed',
    source: { type: 'lesson', ref: 'lesson:21' },
    contentRefs: ['course:3', 'lesson:21'],
    result: {
      status: 'completed',
      stateVersion: 1,
      completion: 'created',
      durationMinutes: 12,
      lessonSourceVersion: outcome.lessonSourceVersion,
      progressVersion: outcome.progressVersion,
      completedLessons: 1,
      totalLessons: 2,
      nextLessonRef: 'lesson:22',
    },
  }])
})

test('the Prisma progress Adapter reauthorizes before replaying the same completion and rejects conflicting input', async () => {
  let transactionCount = 0
  let createCount = 0
  const prisma: any = {
    $transaction: async (work: (transaction: unknown) => Promise<unknown>) => {
      transactionCount += 1
      return work(prisma)
    },
    $executeRawUnsafe: async () => undefined,
    chapter: {
      findUnique: async () => ({
        id: 21,
        courseId: 3,
        type: 'lesson',
        course: { status: 1 },
      }),
      findMany: async () => [{ id: 21 }],
    },
    projectStudent: { findMany: async () => [{ projectId: 5 }] },
    classStudent: { findMany: async () => [] },
    projectClass: { findMany: async () => [] },
    projectCourse: { findFirst: async () => ({ courseId: 3 }) },
    studyRecord: {
      findFirst: async () => null,
      findMany: async () => [],
      create: async () => { createCount += 1 },
      update: async () => { throw new Error('must not update') },
    },
  }
  const evidence = new InMemoryLearningEvidence()
  const progress = new LearnerCourseProgressHandler(
    new PrismaLearnerCourseProgressProcessor(
      createPrismaLearnerCourseProgressStore(prisma),
      evidence,
      () => evidence,
    ),
  )
  const command = {
    actor: { actorId: 'student:8', role: 'student' as const },
    context: {
      requestId: 'request-complete-21',
      idempotencyKey: 'complete-21',
      correlationId: 'cycle-21',
      occurredAt: '2026-08-25T08:00:00.000Z',
    },
    lessonRef: 'lesson:21',
    durationMinutes: 12,
  }

  const first = await progress.complete(command)
  const replay = await progress.complete({
    ...command,
    context: {
      ...command.context,
      requestId: 'request-complete-21-retry',
      correlationId: 'cycle-21-retry',
      occurredAt: '2026-08-25T08:01:00.000Z',
    },
  })

  assert.deepEqual(replay, first)
  assert.equal(transactionCount, 2)
  assert.equal(createCount, 1)
  await assert.rejects(
    progress.complete({ ...command, durationMinutes: 13 }),
    (error: any) => error?.code === 'idempotency_conflict',
  )
  assert.equal(transactionCount, 3)
  assert.equal(createCount, 1)
})

test('the Prisma progress Adapter updates an existing completion authorized through an active class project', async () => {
  const updates: any[] = []
  const prisma: any = {
    $transaction: async (work: (transaction: unknown) => Promise<unknown>) => work(prisma),
    $executeRawUnsafe: async () => undefined,
    chapter: {
      findUnique: async () => ({
        id: 21,
        courseId: 3,
        type: 'lesson',
        course: { status: 1 },
      }),
      findMany: async () => [{ id: 21 }, { id: 22 }],
    },
    projectStudent: { findMany: async () => [] },
    classStudent: {
      findMany: async ({ where }: any) => {
        assert.deepEqual(where, {
          studentId: 8,
          status: 1,
          class: { status: 1 },
        })
        return [{ classId: 4 }]
      },
    },
    projectClass: {
      findMany: async ({ where }: any) => {
        assert.deepEqual(where, {
          classId: { in: [4] },
          status: 1,
          class: { status: 1 },
          project: { status: 1 },
        })
        return [{ projectId: 5 }]
      },
    },
    projectCourse: { findFirst: async () => ({ courseId: 3 }) },
    studyRecord: {
      findFirst: async () => ({
        id: 91,
        durationMinutes: 12,
        recordDate: new Date('2026-08-25T08:00:00.000Z'),
      }),
      findMany: async () => [{ contentId: 21 }],
      create: async () => { throw new Error('must not create') },
      update: async (input: any) => { updates.push(input) },
    },
  }
  const evidence = new InMemoryLearningEvidence()
  const progress = new LearnerCourseProgressHandler(
    new PrismaLearnerCourseProgressProcessor(
      createPrismaLearnerCourseProgressStore(prisma),
      evidence,
      () => evidence,
    ),
  )

  const outcome = await progress.complete({
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-repeat-21',
      idempotencyKey: 'repeat-21',
      correlationId: 'cycle-21',
      occurredAt: '2026-08-25T09:00:00.000Z',
    },
    lessonRef: 'lesson:21',
    durationMinutes: 18,
  })

  assert.equal(outcome.completion, 'updated')
  assert.deepEqual(outcome.progress, { completedLessons: 1, totalLessons: 2, percent: 50 })
  assert.deepEqual(updates, [{
    where: { id: 91 },
    data: {
      durationMinutes: 18,
      recordDate: new Date('2026-08-25T09:00:00.000Z'),
    },
  }])
})

test('the Prisma progress Adapter rejects inactive project and disabled class grants without writes', async () => {
  let writeCount = 0
  const prisma: any = {
    $transaction: async (work: (transaction: unknown) => Promise<unknown>) => work(prisma),
    $executeRawUnsafe: async () => undefined,
    chapter: {
      findUnique: async () => ({
        id: 21,
        courseId: 3,
        type: 'lesson',
        course: { status: 1 },
      }),
      findMany: async () => { throw new Error('must not list lessons') },
    },
    projectStudent: {
      findMany: async ({ where }: any) => {
        assert.deepEqual(where, {
          studentId: 8,
          status: 1,
          project: { status: 1 },
        })
        return []
      },
    },
    classStudent: {
      findMany: async ({ where }: any) => {
        assert.deepEqual(where, {
          studentId: 8,
          status: 1,
          class: { status: 1 },
        })
        return []
      },
    },
    projectClass: { findMany: async () => [] },
    projectCourse: { findFirst: async () => { throw new Error('must not query assignment') } },
    studyRecord: {
      findFirst: async () => { throw new Error('must not read completion') },
      findMany: async () => [],
      create: async () => { writeCount += 1 },
      update: async () => { writeCount += 1 },
    },
  }
  const evidence = new InMemoryLearningEvidence()
  const progress = new LearnerCourseProgressHandler(
    new PrismaLearnerCourseProgressProcessor(
      createPrismaLearnerCourseProgressStore(prisma),
      evidence,
      () => evidence,
    ),
  )

  await assert.rejects(
    progress.complete({
      actor: { actorId: 'student:8', role: 'student' },
      context: {
        requestId: 'request-hidden-21',
        idempotencyKey: 'hidden-21',
        correlationId: 'cycle-hidden-21',
        occurredAt: '2026-08-25T10:00:00.000Z',
      },
      lessonRef: 'lesson:21',
      durationMinutes: 12,
    }),
    (error: any) => error?.code === 'not_found',
  )
  assert.equal(writeCount, 0)
  assert.deepEqual(await evidence.query({ learnerRef: 'student:8' }), { records: [] })
})

test('concurrent completion commands for one learner and lesson serialize into one create and one update', async () => {
  let completion: { id: number; durationMinutes: number } | null = null
  let createCount = 0
  let updateCount = 0
  let lockCount = 0
  let transactionTail = Promise.resolve()
  const transaction: any = {
    lockLesson: async () => { lockCount += 1 },
    findLesson: async () => ({ id: 21, courseId: 3, type: 'lesson', courseStatus: 1 }),
    isCourseAuthorized: async () => true,
    listLessonIds: async () => [21],
    findCompletion: async () => completion ? { id: completion.id } : null,
    listCompletedLessonIds: async () => completion ? [21] : [],
    createCompletion: async ({ durationMinutes }: any) => {
      createCount += 1
      completion = { id: 91, durationMinutes }
    },
    updateCompletion: async ({ durationMinutes }: any) => {
      updateCount += 1
      completion = { id: 91, durationMinutes }
    },
  }
  const store: any = {
    $transaction: async (work: (tx: unknown, raw: unknown) => Promise<unknown>) => {
      const previous = transactionTail
      let release!: () => void
      transactionTail = new Promise<void>(resolve => { release = resolve })
      await previous
      try {
        return await work(transaction, transaction)
      } finally {
        release()
      }
    },
  }
  const evidence = new InMemoryLearningEvidence()
  const progress = new LearnerCourseProgressHandler(
    new PrismaLearnerCourseProgressProcessor(store, evidence, () => evidence),
  )
  const command = {
    actor: { actorId: 'student:8', role: 'student' as const },
    context: {
      requestId: 'request-concurrent-a',
      idempotencyKey: 'concurrent-a',
      correlationId: 'cycle-concurrent-a',
      occurredAt: '2026-08-25T11:00:00.000Z',
    },
    lessonRef: 'lesson:21',
    durationMinutes: 12,
  }

  const outcomes = await Promise.all([
    progress.complete(command),
    progress.complete({
      ...command,
      context: {
        ...command.context,
        requestId: 'request-concurrent-b',
        idempotencyKey: 'concurrent-b',
        correlationId: 'cycle-concurrent-b',
      },
      durationMinutes: 18,
    }),
  ])

  assert.deepEqual(outcomes.map(outcome => outcome.completion).sort(), ['created', 'updated'])
  assert.equal(createCount, 1)
  assert.equal(updateCount, 1)
  assert.equal(lockCount, 2)
  assert.deepEqual(completion, { id: 91, durationMinutes: 18 })
  const facts = await evidence.query({
    learnerRef: 'student:8',
    behaviorTypes: ['lesson_completed'],
  })
  assert.equal(facts.records.length, 2)
})

test('an Outbox insertion failure rolls back StudyRecord, evidence and Outbox together', async () => {
  const studyRecords: any[] = []
  const evidenceRows: any[] = []
  const outboxRows: any[] = []
  const prisma: any = {
    $transaction: async (work: (transaction: unknown) => Promise<unknown>) => {
      const studySnapshot = studyRecords.map(row => ({ ...row }))
      const evidenceSnapshot = evidenceRows.map(row => ({ ...row }))
      const outboxSnapshot = outboxRows.map(row => ({ ...row }))
      try {
        return await work(prisma)
      } catch (error) {
        studyRecords.splice(0, studyRecords.length, ...studySnapshot)
        evidenceRows.splice(0, evidenceRows.length, ...evidenceSnapshot)
        outboxRows.splice(0, outboxRows.length, ...outboxSnapshot)
        throw error
      }
    },
    $executeRawUnsafe: async () => undefined,
    chapter: {
      findUnique: async () => ({
        id: 21,
        courseId: 3,
        type: 'lesson',
        course: { status: 1 },
      }),
      findMany: async () => [{ id: 21 }],
    },
    projectStudent: { findMany: async () => [{ projectId: 5 }] },
    classStudent: { findMany: async () => [] },
    projectClass: { findMany: async () => [] },
    projectCourse: { findFirst: async () => ({ courseId: 3 }) },
    studyRecord: {
      findFirst: async () => null,
      findMany: async () => [],
      create: async ({ data }: any) => {
        studyRecords.push({ id: 91, ...data })
      },
      update: async () => { throw new Error('must not update') },
    },
    learningEvidenceRecord: {
      findUnique: async ({ where }: any) => {
        if (where.id !== undefined) return evidenceRows.find(row => row.id === where.id) ?? null
        return evidenceRows.find(row => row.idempotencyKey === where.idempotencyKey) ?? null
      },
      findMany: async () => evidenceRows,
      createMany: async ({ data }: any) => {
        evidenceRows.push({ id: 101, ...data[0] })
        return { count: 1 }
      },
    },
    learningEventOutbox: {
      createMany: async ({ data }: any) => {
        outboxRows.push({ id: 201, ...data[0] })
        return { count: 0 }
      },
    },
  }
  const evidence = new PrismaLearningEvidenceAdapter(prisma)
  const progress = new LearnerCourseProgressHandler(
    new PrismaLearnerCourseProgressProcessor(
      createPrismaLearnerCourseProgressStore(prisma),
      evidence,
      transaction => evidence.inTransaction(transaction),
    ),
  )

  await assert.rejects(
    progress.complete({
      actor: { actorId: 'student:8', role: 'student' },
      context: {
        requestId: 'request-rollback-21',
        idempotencyKey: 'rollback-21',
        correlationId: 'cycle-rollback-21',
        occurredAt: '2026-08-25T12:00:00.000Z',
      },
      lessonRef: 'lesson:21',
      durationMinutes: 12,
    }),
    (error: any) => error?.code === 'dependency_unavailable',
  )
  assert.deepEqual(studyRecords, [])
  assert.deepEqual(evidenceRows, [])
  assert.deepEqual(outboxRows, [])
})

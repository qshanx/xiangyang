import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import {
  LearningRoundHandler,
  type LearningRoundGoalCatalog,
  type LearningRoundGoalContent,
  type LearningRoundLessonSource,
  type LearningRoundStore,
  type LearningRoundTransaction,
  type StoredLearningRound,
} from '../src/learning-core/round/implementation/learning-round-handler'
import { PrismaLearningRoundStore } from '../src/learning-core/round/adapters/prisma-learning-round-store'
import type { LearningRoundCommandResult } from '../src/learning-core/public/v1'
import { LearningCoreError } from '../src/learning-core/public/v1'

const testDatabaseUrl = validatedTestDatabaseUrl()
const learnerId = 700000 + (process.pid % 10000)

function validatedTestDatabaseUrl(): string | undefined {
  const value = process.env.TEST_DATABASE_URL
  if (!value) return undefined
  const parsed = new URL(value)
  if (parsed.protocol !== 'postgresql:' || parsed.hostname !== '127.0.0.1' || !/^\/issue70$/.test(parsed.pathname)) {
    throw new Error('TEST_DATABASE_URL must name the dedicated local issue70 PostgreSQL database')
  }
  return value
}

function context(key: string) {
  return {
    requestId: `pg-request-${key}`,
    correlationId: `pg-correlation-${key}`,
    idempotencyKey: key,
    occurredAt: '2026-08-28T00:00:00.000Z',
  }
}

function asRound(result: LearningRoundCommandResult) {
  assert.equal('view' in result, false, 'this command should not require switch confirmation')
  return result as Exclude<LearningRoundCommandResult, { view: string }>
}

function createHandler(store: LearningRoundStore) {
  const lessons: Record<string, { courseRef: string; knowledgePointRef: string; title: string }> = {
    'lesson:21': { courseRef: 'course:3', knowledgePointRef: 'knowledge-point:7', title: '分数表示的意义' },
    'lesson:22': { courseRef: 'course:3', knowledgePointRef: 'knowledge-point:8', title: '分子与分母' },
  }
  const lessonSource: LearningRoundLessonSource = {
    async readGoalSource({ lessonRef }) {
      const lesson = lessons[lessonRef]
      if (!lesson) throw new Error('unexpected lesson')
      return {
        lessonRef,
        courseRef: lesson.courseRef,
        lessonTitle: lesson.title,
        contentRefs: ['knowledge-base:4'],
        lessonEligibilityRevision: `eligibility-${lessonRef}`,
      }
    },
    async checkBoundSource() { return 'authorized' },
  }
  const content: LearningRoundGoalContent = {
    async resolveGoalContent() { return [{ contentRef: 'knowledge-base:4', revisionRef: 'content-v1' }] },
  }
  const catalog: LearningRoundGoalCatalog = {
    async listLessonKnowledgePoints({ lessonRef }) {
      const lesson = lessons[lessonRef]
      if (!lesson) throw new Error('unexpected lesson')
      return {
        membershipRevision: `membership-${lessonRef}`,
        candidates: [{ knowledgePointRef: lesson.knowledgePointRef, title: lesson.title, revision: `revision-${lesson.knowledgePointRef}` }],
      }
    },
  }
  return new LearningRoundHandler({
    store, lessonSource, content, catalog,
    calendar: { async localDate({ occurredAt }) {
      const localDate = new Date(new Date(occurredAt).getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)
      return { localDate, timezone: 'Asia/Shanghai', dayStartAt: `${localDate}T00:00:00.000+08:00` }
    } },
    isEnabled: () => true,
  })
}

class FailOnceOnCreateStore implements LearningRoundStore {
  failNextCreate = false
  constructor(private readonly delegate: PrismaLearningRoundStore) {}

  transaction<T>(learnerRef: string, work: (transaction: LearningRoundTransaction) => Promise<T>): Promise<T> {
    return this.delegate.transaction(learnerRef, transaction => work({
      ...transaction,
      createRound: async round => {
        if (this.failNextCreate) {
          this.failNextCreate = false
          throw new Error('injected_pg_create_failure')
        }
        return transaction.createRound(round)
      },
    }))
  }

  readRound(learnerRef: string, roundRef: string): Promise<StoredLearningRound | null> { return this.delegate.readRound(learnerRef, roundRef) }
  readActive(learnerRef: string): Promise<StoredLearningRound | null> { return this.delegate.readActive(learnerRef) }
  readCompletedTeacherKnowledgeTask(learnerRef: string, taskRef: string): Promise<StoredLearningRound | null> {
    return this.delegate.readCompletedTeacherKnowledgeTask(learnerRef, taskRef)
  }
  readLatestCompletedLesson(learnerRef: string): Promise<Pick<StoredLearningRound, 'lessonRef' | 'knowledgePointRef' | 'updatedAt'> | null> {
    return this.delegate.readLatestCompletedLesson(learnerRef)
  }
}

test('opt-in dedicated PostgreSQL integration serializes durable round commands and rolls back a failed switch', { skip: !testDatabaseUrl }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: testDatabaseUrl } } })
  const receiptPrefix = `issue70-pg-${process.pid}-`
  try {
    await prisma.learningRoundCommandReceipt.deleteMany({ where: { learnerId, idempotencyKey: { startsWith: receiptPrefix } } })
    await prisma.learningRound.deleteMany({ where: { learnerId } })
    const store = new PrismaLearningRoundStore(prisma as any)
    const handler = createHandler(store)
    const actor = { actorId: `student:${learnerId}`, role: 'student' as const }
    const firstPreview = await handler.read({ view: 'learning_round_preview', actor, context: context(`${receiptPrefix}preview`), lessonRef: 'lesson:21' })
    const start = {
      type: 'start_learning_round' as const, actor, context: context(`${receiptPrefix}same`), lessonRef: 'lesson:21', expectedGoalVersion: firstPreview.goalVersion,
    }
    const [sameA, sameB] = await Promise.all([handler.execute(start), handler.execute(start)])
    assert.deepEqual(sameA, sameB)
    assert.equal((await prisma.learningRound.count({ where: { learnerId, state: 'active' } })), 1)
    assert.equal((await prisma.learningRoundCommandReceipt.count({ where: { learnerId, idempotencyKey: `${receiptPrefix}same` } })), 1)

    const different = asRound(await handler.execute({ ...start, context: context(`${receiptPrefix}different`) }))
    assert.equal(different.roundRef, asRound(sameA).roundRef)
    assert.equal((await prisma.learningRoundCommandReceipt.count({ where: { learnerId } })), 2)

    const secondPreview = await handler.read({ view: 'learning_round_preview', actor, context: context(`${receiptPrefix}second-preview`), lessonRef: 'lesson:22' })
    const confirmation = await handler.execute({
      type: 'start_learning_round', actor, context: context(`${receiptPrefix}switch-query`), lessonRef: 'lesson:22', expectedGoalVersion: secondPreview.goalVersion,
    })
    assert.equal('view' in confirmation, true)
    const failingStore = new FailOnceOnCreateStore(store)
    failingStore.failNextCreate = true
    const failingHandler = createHandler(failingStore)
    await assert.rejects(
      failingHandler.execute({
        type: 'start_learning_round', actor, context: context(`${receiptPrefix}switch-failure`), lessonRef: 'lesson:22', expectedGoalVersion: secondPreview.goalVersion,
        confirmSwitch: (confirmation as any).action,
      }),
      (error: unknown) => error instanceof LearningCoreError
        && error.code === 'dependency_unavailable',
    )
    const active = await prisma.learningRound.findMany({ where: { learnerId, state: 'active' } })
    assert.equal(active.length, 1)
    assert.equal(active[0].lessonId, 21)
    assert.equal((await prisma.learningRound.count({ where: { learnerId } })), 1)
    assert.equal((await prisma.learningRoundCommandReceipt.count({ where: { learnerId, idempotencyKey: `${receiptPrefix}switch-failure` } })), 0)
  } finally {
    await prisma.learningRoundCommandReceipt.deleteMany({ where: { learnerId, idempotencyKey: { startsWith: receiptPrefix } } })
    await prisma.learningRound.deleteMany({ where: { learnerId } })
    await prisma.$disconnect()
  }
})

test('opt-in PostgreSQL integration proves cross-target and resume races plus database constraints', { skip: !testDatabaseUrl }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: testDatabaseUrl } } })
  const raceLearnerId = learnerId + 1
  const constraintLearnerIds = [learnerId + 2, learnerId + 3, learnerId + 4]
  const allLearnerIds = [raceLearnerId, ...constraintLearnerIds]
  const receiptPrefix = `issue70-pg-race-${process.pid}-`
  try {
    await prisma.learningRoundCommandReceipt.deleteMany({ where: { learnerId: { in: allLearnerIds } } })
    await prisma.learningRound.deleteMany({ where: { learnerId: { in: allLearnerIds } } })
    const handler = createHandler(new PrismaLearningRoundStore(prisma as any))
    const actor = { actorId: `student:${raceLearnerId}`, role: 'student' as const }
    const firstPreview = await handler.read({ view: 'learning_round_preview', actor, context: context(`${receiptPrefix}first-preview`), lessonRef: 'lesson:21' })
    const secondPreview = await handler.read({ view: 'learning_round_preview', actor, context: context(`${receiptPrefix}second-preview`), lessonRef: 'lesson:22' })

    const crossTarget = await Promise.all([
      handler.execute({ type: 'start_learning_round', actor, context: context(`${receiptPrefix}cross-a`), lessonRef: 'lesson:21', expectedGoalVersion: firstPreview.goalVersion }),
      handler.execute({ type: 'start_learning_round', actor, context: context(`${receiptPrefix}cross-b`), lessonRef: 'lesson:22', expectedGoalVersion: secondPreview.goalVersion }),
    ])
    assert.equal(crossTarget.filter(result => !('view' in result)).length, 1)
    assert.equal(crossTarget.filter(result => 'view' in result).length, 1)
    assert.equal(await prisma.learningRound.count({ where: { learnerId: raceLearnerId, state: 'active' } }), 1)

    const active = await prisma.learningRound.findFirstOrThrow({ where: { learnerId: raceLearnerId, state: 'active' } })
    const activeLessonRef = `lesson:${active.lessonId}`
    const pausedLessonRef = active.lessonId === 21 ? 'lesson:22' : 'lesson:21'
    const pausedPreview = pausedLessonRef === 'lesson:21' ? firstPreview : secondPreview
    const switchConfirmation = await handler.execute({
      type: 'start_learning_round', actor, context: context(`${receiptPrefix}switch-query`), lessonRef: pausedLessonRef, expectedGoalVersion: pausedPreview.goalVersion,
    }) as Extract<LearningRoundCommandResult, { view: string }>
    const switched = asRound(await handler.execute({
      type: 'start_learning_round', actor, context: context(`${receiptPrefix}switch-confirm`), lessonRef: pausedLessonRef, expectedGoalVersion: pausedPreview.goalVersion,
      confirmSwitch: switchConfirmation.action,
    }))
    assert.equal(switched.target.lessonRef, pausedLessonRef)
    const paused = await prisma.learningRound.findFirstOrThrow({ where: { learnerId: raceLearnerId, lessonId: active.lessonId } })
    assert.equal(paused.state, 'paused')
    const current = await prisma.learningRound.findFirstOrThrow({ where: { learnerId: raceLearnerId, state: 'active' } })
    const resumeAction = {
      code: 'confirm_switch' as const,
      activeRoundRef: `learning-round:${current.id}`,
      expectedRoundVersion: current.roundVersion,
    }
    const resumeRace = await Promise.allSettled([
      handler.execute({
        type: 'resume_learning_round', actor, context: context(`${receiptPrefix}resume-a`), roundRef: `learning-round:${paused.id}`,
        expectedRoundVersion: paused.roundVersion, confirmSwitch: resumeAction,
      }),
      handler.execute({
        type: 'resume_learning_round', actor, context: context(`${receiptPrefix}resume-b`), roundRef: `learning-round:${paused.id}`,
        expectedRoundVersion: paused.roundVersion, confirmSwitch: resumeAction,
      }),
    ])
    assert.equal(resumeRace.filter(result => result.status === 'fulfilled').length, 1)
    assert.equal(resumeRace.filter(result => result.status === 'rejected'
      && result.reason instanceof LearningCoreError && result.reason.code === 'invalid_state').length, 1)
    assert.equal(await prisma.learningRound.count({ where: { learnerId: raceLearnerId, state: 'active' } }), 1)
    await assert.rejects(
      handler.execute({
        type: 'pause_learning_round', actor, context: context(`${receiptPrefix}stale-round`), roundRef: `learning-round:${paused.id}`,
        expectedRoundVersion: paused.roundVersion,
      }),
      (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state',
    )
    await assert.rejects(
      handler.execute({
        type: 'start_learning_round', actor, context: context(`${receiptPrefix}stale-goal`), lessonRef: activeLessonRef,
        expectedGoalVersion: 'f'.repeat(64),
      }),
      (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state',
    )

    const validGoal = 'a'.repeat(64)
    const insertRound = (targetLearnerId: number, state: string, version: number, goalVersion = validGoal, knowledgePointId = 7) => prisma.$executeRawUnsafe(
      'INSERT INTO learning_rounds (learner_id, source, lesson_id, course_id, knowledge_point_id, goal_version, state, phase, round_version, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())',
      targetLearnerId, 'self_lesson', 21, 3, knowledgePointId, goalVersion, state, 'explanation', version,
    )
    await assert.rejects(() => insertRound(constraintLearnerIds[0], 'invalid-state', 1))
    await assert.rejects(() => insertRound(constraintLearnerIds[1], 'active', 0))
    await assert.rejects(() => insertRound(constraintLearnerIds[2], 'active', 1, 'not-a-hash'))
    await assert.rejects(() => insertRound(raceLearnerId, 'active', 1, validGoal, 99))
    const activeRound = await prisma.learningRound.findFirstOrThrow({ where: { learnerId: raceLearnerId, state: 'active' } })
    await assert.rejects(() => prisma.$executeRawUnsafe(
      'INSERT INTO learning_round_command_receipts (learner_id, idempotency_key, command_fingerprint, round_id, result_snapshot, created_at) VALUES ($1, $2, $3, $4, $5::jsonb, NOW())',
      raceLearnerId, `${receiptPrefix}invalid-snapshot`, validGoal, activeRound.id, '{}',
    ))
  } finally {
    await prisma.learningRoundCommandReceipt.deleteMany({ where: { learnerId: { in: allLearnerIds } } })
    await prisma.learningRound.deleteMany({ where: { learnerId: { in: allLearnerIds } } })
    await prisma.$disconnect()
  }
})

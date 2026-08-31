import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Prisma } from '@prisma/client'
import { PrismaLearningRoundStore } from '../src/learning-core/round/adapters/prisma-learning-round-store'
import { LearningCoreError } from '../src/learning-core/public/v1'

const now = new Date('2026-08-28T00:00:00.000Z')

function round(id: number, learnerId: number) {
  return {
    id, learnerId, source: 'self_lesson', lessonId: 21, courseId: 3, knowledgePointId: 7,
    goalVersion: 'a'.repeat(64), state: 'paused', phase: 'explanation', roundVersion: 2,
    createdAt: now, updatedAt: now,
  }
}

function fixture() {
  const rows = [round(9, 9)]
  const locks: unknown[][] = []
  let updates = 0
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    $executeRawUnsafe: async (...args: unknown[]) => { locks.push(args) },
    learningRound: {
      findFirst: async ({ where }: any) => rows.find(row => (
        (where.id === undefined || row.id === where.id)
        && (where.learnerId === undefined || row.learnerId === where.learnerId)
        && (where.state === undefined || row.state === where.state)
        && (where.lessonId === undefined || row.lessonId === where.lessonId)
        && (where.knowledgePointId === undefined || row.knowledgePointId === where.knowledgePointId)
      )) || null,
      create: async () => { throw new Error('not used') },
      update: async ({ where }: any) => { updates += 1; return rows.find(row => row.id === where.id) },
    },
    learningRoundCommandReceipt: { findFirst: async () => null, create: async () => ({}) },
  }
  return { store: new PrismaLearningRoundStore(prisma), locks, updates: () => updates }
}

test('Prisma round store takes a learner advisory lock and never updates another learner round', async () => {
  const { store, locks, updates } = fixture()
  await assert.rejects(
    () => store.transaction('student:8', transaction => transaction.updateRound({
      roundRef: 'learning-round:9', learnerRef: 'student:8', source: 'self_lesson',
      lessonRef: 'lesson:21', courseRef: 'course:3', knowledgePointRef: 'knowledge-point:7',
      goalVersion: 'a'.repeat(64), state: 'paused', phase: 'explanation', roundVersion: 3,
      createdAt: now.toISOString(), updatedAt: now.toISOString(),
    })),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found',
  )
  assert.deepEqual(locks, [['SELECT pg_advisory_xact_lock($1::integer, $2::integer)', 20260828, 8]])
  assert.equal(updates(), 0)
})

test('Prisma round store maps persistence errors without discarding their diagnostic cause', async () => {
  const { store } = fixture()
  const cause = new Error('injected_postgres_failure')
  ;(store as any).prisma.$transaction = async () => { throw cause }
  await assert.rejects(
    () => store.transaction('student:8', async () => undefined),
    (error: unknown) => error instanceof LearningCoreError
      && error.code === 'dependency_unavailable'
      && (error as Error & { cause?: unknown }).cause === cause,
  )
})

test('Prisma round store persists an absent self-lesson task receipt as database NULL', async () => {
  let create: any
  const row: any = {
    ...round(11, 8), taskRef: null, wrongQuestionRef: null, sourceRevision: null, cycleRef: null, taskEffectReceipt: null,
    microAssessmentSelectionRef: null, microAssessmentSnapshot: null, pendingMicroAssessment: null, pendingCorrection: null,
    pendingVariantPractice: null, pendingTeachback: null, lowScoreRecovery: null,
  }
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    $executeRawUnsafe: async () => undefined,
    learningRound: { create: async (input: any) => { create = input; return row }, findFirst: async () => null, update: async () => row },
    learningRoundCommandReceipt: { findFirst: async () => null, create: async () => ({}) },
  }
  const store = new PrismaLearningRoundStore(prisma)
  await store.transaction('student:8', transaction => transaction.createRound({
    learnerRef: 'student:8', source: 'self_lesson', lessonRef: 'lesson:21', courseRef: 'course:3', knowledgePointRef: 'knowledge-point:7',
    goalVersion: 'a'.repeat(64), state: 'active', phase: 'explanation', roundVersion: 1,
    createdAt: now.toISOString(), updatedAt: now.toISOString(),
  }))
  assert.equal(create.data.taskEffectReceipt, Prisma.DbNull)
})

test('Prisma round store keeps the durable round ref at the wrapper root for outcome receipts', async () => {
  let create: any
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    $executeRawUnsafe: async () => undefined,
    learningRound: { findFirst: async () => null, create: async () => { throw new Error('not used') }, update: async () => { throw new Error('not used') } },
    learningRoundCommandReceipt: { findFirst: async () => null, create: async (input: any) => { create = input; return { learnerId: 8 } } },
  }
  const store = new PrismaLearningRoundStore(prisma)
  await store.transaction('student:8', transaction => transaction.writeReceipt({
    learnerRef: 'student:8', idempotencyKey: 'micro-outcome', fingerprint: 'a'.repeat(64), roundRef: 'learning-round:11',
    binding: { kind: 'knowledge_point', lessonRef: 'lesson:21', courseRef: 'course:3', knowledgePointRef: 'knowledge-point:7', goalVersion: 'b'.repeat(64) },
    result: {
      roundRef: 'learning-round:11', goalVersion: 'b'.repeat(64), roundVersion: 3, state: 'active', phase: 'teachback', correlationId: 'correlation',
      target: { kind: 'knowledge_point', lessonRef: 'lesson:21', courseRef: 'course:3', knowledgePointRef: 'knowledge-point:7' },
      primaryAction: { code: 'submit_teachback' }, recoveryAction: { code: 'return_to_lesson', lessonRef: 'lesson:21' },
    } as any,
    microOutcome: {
      unitId: 'lesson:21', correlationId: 'correlation', stateVersion: 1, state: 'checking',
      assessment: { assessmentRef: 'learning-round:11', total: 3, correct: 3, score: 100, items: [] },
      mastery: 'awaiting_teachback', wrongQuestionRefs: [], evidenceRefs: ['learning-evidence:1'], nextAction: 'explain_reasoning',
    },
  }))
  assert.equal(create.data.resultSnapshot.roundRef, 'learning-round:11')
  assert.equal(create.data.resultSnapshot.result.roundRef, 'learning-round:11')
})

test('Prisma round store rejects malformed command receipts without returning a stale result', async () => {
  const { store } = fixture()
  ;(store as any).prisma.learningRoundCommandReceipt.findFirst = async () => ({
    learnerId: 8, idempotencyKey: 'key', commandFingerprint: 'fingerprint', roundId: 1, resultSnapshot: { roundRef: 'learning-round:1' },
  })
  await assert.rejects(
    () => store.transaction('student:8', transaction => transaction.readReceipt({ learnerRef: 'student:8', idempotencyKey: 'key' })),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )
})

test('Prisma round store rejects a receipt whose nested target no longer satisfies the public contract', async () => {
  const { store } = fixture()
  ;(store as any).prisma.learningRoundCommandReceipt.findFirst = async () => ({
    learnerId: 8,
    idempotencyKey: 'key',
    commandFingerprint: 'fingerprint',
    roundId: 1,
    resultSnapshot: {
      roundRef: 'learning-round:1',
      goalVersion: 'a'.repeat(64),
      roundVersion: 1,
      state: 'active',
      phase: 'explanation',
      correlationId: 'correlation',
      target: { lessonRef: 'lesson:21' },
      primaryAction: { code: 'pause_learning' },
      recoveryAction: { code: 'return_to_lesson', lessonRef: 'lesson:21' },
    },
  })
  await assert.rejects(
    () => store.transaction('student:8', transaction => transaction.readReceipt({ learnerRef: 'student:8', idempotencyKey: 'key' })),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )
})

test('Prisma receipt rejects a snapshot whose round ref disagrees with its durable round id', async () => {
  const { store } = fixture()
  ;(store as any).prisma.learningRoundCommandReceipt.findFirst = async () => ({
    learnerId: 8,
    idempotencyKey: 'key',
    commandFingerprint: 'f'.repeat(64),
    roundId: 9,
    resultSnapshot: { roundRef: 'learning-round:8' },
  })
  await assert.rejects(
    () => store.transaction('student:8', transaction => transaction.readReceipt({ learnerRef: 'student:8', idempotencyKey: 'key' })),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )
})

test('additive migration constrains round enums, versions, hashes and receipt snapshot/round identity in PostgreSQL', () => {
  const migration = readFileSync(join(process.cwd(), 'prisma/migrations/20260828010000_add_learning_rounds/migration.sql'), 'utf8')
  const taskBindingMigration = readFileSync(join(process.cwd(), 'prisma/migrations/20260830370000_add_learning_round_task_bindings/migration.sql'), 'utf8')
  assert.match(migration, /CHECK \("source" = 'self_lesson'\)/)
  assert.match(migration, /CHECK \("state" IN \('active', 'paused', 'completed'\)\)/)
  assert.match(migration, /CHECK \("phase" = 'explanation'\)/)
  assert.match(migration, /CHECK \("round_version" > 0\)/)
  assert.match(migration, /CHECK \("goal_version" ~ '\^\[a-f0-9\]\{64\}\$'\)/)
  assert.match(migration, /result_snapshot.*roundRef/)
  assert.match(taskBindingMigration, /learning_rounds_learner_id_source_lesson_id_knowledge_point_id_idx/)
})

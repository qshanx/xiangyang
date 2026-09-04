import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaQuestionAuthoringDraftStore } from '../src/learning-core/content/adapters/prisma-question-authoring-draft-store'

const command = {
  actor: { actorId: 'teacher:7' as const, role: 'teacher' as const },
  classRef: 'class:2',
  bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111',
  courseRef: 'course:3',
  questionRef: 'question:9',
  expectedContentVersion: 1,
  context: { idempotencyKey: 'publish-9-v1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-30T00:00:00.000Z' },
}

const completeDraft = {
  id: 9, questionBankId: 11, createdById: 7, type: 'fill_blank', title: '填空题', correctAnswer: '答案', analysis: '解析', difficulty: 2,
  chapterId: null, knowledgePointId: null, origin: 'manual', sourceLabel: '手工题', reviewStatus: 'pending_review', reviewVersion: 0,
  authoringState: 'draft', contentVersion: 1, placementVersion: 0, status: 0, options: [], knowledgePoints: [],
}

test('question authoring publishes a complete owned draft in one locked transaction', async () => {
  let transactions = 0
  let updates: any
  const events: any[] = []
  const audits: any[] = []
  const locks: Array<{ sql: string; values: unknown[] }> = []
  const store = new PrismaQuestionAuthoringDraftStore({
    $transaction: async work => { transactions += 1; return work({
      question: { findUnique: async () => completeDraft, updateMany: async args => { updates = args; return { count: 1 } } },
      questionBank: { findUnique: async () => ({ id: 11, courseId: 3 }), create: async () => assert.fail('not used') },
      questionReviewEvent: { findUnique: async () => null, create: async args => { events.push(args); return {} } },
      auditLog: { create: async args => { audits.push(args); return {} } },
      $queryRawUnsafe: async (sql: string, ...values: unknown[]) => { locks.push({ sql, values }); return [] },
    } as any) },
  } as any, authorizedGuard())
  const outcome = await store.publishDraft({ command })
  assert.equal(transactions, 1)
  assert.deepEqual(outcome, { questionRef: 'question:9', authoringState: 'published_unbound', contentVersion: 1, reviewVersion: 1, contentHash: outcome.contentHash })
  assert.match(outcome.contentHash, /^[a-f0-9]{64}$/)
  assert.deepEqual(updates.data, { reviewStatus: 'approved', status: 1, reviewedById: 7, reviewedAt: updates.data.reviewedAt, reviewVersion: { increment: 1 }, contentHash: outcome.contentHash, authoringState: 'published_unbound' })
  assert.equal('chapterId' in updates.data, false)
  assert.equal('placementVersion' in updates.data, false)
  assert.equal(events.length, 1)
  assert.equal(events[0].data.idempotencyKey, command.context.idempotencyKey)
  assert.equal(audits.length, 1)
  assert.deepEqual(locks.map(item => item.sql), ['SELECT id FROM question_banks WHERE id = $1 FOR UPDATE', 'SELECT id FROM questions WHERE id = $1 FOR UPDATE'])
})

test('question authoring rejects an incomplete draft without a state, event, or audit write', async () => {
  let writes = 0
  const store = new PrismaQuestionAuthoringDraftStore({
    $transaction: async work => work({
      question: { findUnique: async () => ({ ...completeDraft, sourceLabel: null }), updateMany: async () => { writes += 1; return { count: 1 } } },
      questionBank: { findUnique: async () => ({ id: 11, courseId: 3 }), create: async () => assert.fail('not used') },
      questionReviewEvent: { findUnique: async () => null, create: async () => { writes += 1; return {} } },
      auditLog: { create: async () => { writes += 1; return {} } },
      $queryRawUnsafe: async () => [],
    } as any),
  } as any, authorizedGuard())
  await assert.rejects(() => store.publishDraft({ command }), (error: any) => error?.code === 'invalid_state')
  assert.equal(writes, 0)
})

test('question authoring publishes a complete written-response draft with scoring criteria', async () => {
  const writtenDraft = {
    ...completeDraft,
    type: 'written_response',
    title: '说明勾股定理的使用步骤',
    correctAnswer: '先列出 a²+b²=c²，再代入计算并写出结论。',
    analysis: '识别直角边与斜边后，依据勾股定理求解。',
    content: {
      scoringRubric: [
        { criterion: '写出勾股定理', points: 2 },
        { criterion: '正确代入并计算', points: 2 },
        { criterion: '写出结论', points: 1 },
      ],
    },
    options: [],
  }
  let updates = 0
  const store = new PrismaQuestionAuthoringDraftStore({
    $transaction: async work => work({
      question: { findUnique: async () => writtenDraft, updateMany: async () => { updates += 1; return { count: 1 } } },
      questionBank: { findUnique: async () => ({ id: 11, courseId: 3 }), create: async () => assert.fail('not used') },
      questionReviewEvent: { findUnique: async () => null, create: async () => ({}) },
      auditLog: { create: async () => ({}) },
      $queryRawUnsafe: async () => [],
    } as any),
  } as any, authorizedGuard())

  const outcome = await store.publishDraft({ command })
  assert.equal(updates, 1)
  assert.match(outcome.contentHash, /^[a-f0-9]{64}$/)
})

test('question authoring replays the immutable teacher publish receipt and rejects a reused key with a different payload', async () => {
  let receipt: any
  let updates = 0
  const store = new PrismaQuestionAuthoringDraftStore({
    $transaction: async work => work({
      question: { findUnique: async () => completeDraft, updateMany: async () => { updates += 1; return { count: 1 } } },
      questionBank: { findUnique: async () => ({ id: 11, courseId: 3 }), create: async () => assert.fail('not used') },
      questionReviewEvent: {
        findUnique: async () => receipt,
        create: async args => { receipt = args.data; return {} },
      },
      auditLog: { create: async () => ({}) },
      $queryRawUnsafe: async () => [],
    } as any),
  } as any, authorizedGuard())
  const first = await store.publishDraft({ command })
  const replay = await store.publishDraft({ command })
  assert.deepEqual(replay, first)
  assert.equal(updates, 1)
  await assert.rejects(
    () => store.publishDraft({ command: { ...command, expectedContentVersion: 2 } }),
    (error: any) => error?.code === 'idempotency_conflict',
  )
})

function authorizedGuard() {
  return {
    authorizeContentScopeInTransaction: async (_tx: unknown, scope: typeof command) => ({
      teacherRef: scope.actor.actorId, classRef: scope.classRef, bindingRef: scope.bindingRef, courseRef: scope.courseRef,
    }),
  } as any
}

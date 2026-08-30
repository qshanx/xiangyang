import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaQuestionAuthoringDraftStore } from '../src/learning-core/content/adapters/prisma-question-authoring-draft-store'

const scope = {
  actor: { actorId: 'teacher:7' as const, role: 'teacher' as const },
  classRef: 'class:2', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:3',
}
const context = { idempotencyKey: 'copy-9-v1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-30T00:00:00.000Z' }
const published = {
  id: 9, questionBankId: 11, createdById: 7, type: 'choice', title: '原题', content: { format: 'rich-text', blocks: ['题干'] }, correctAnswer: 'A', analysis: '原解析', difficulty: 2,
  chapterId: 8, knowledgePointId: 13, origin: 'manual', sourceLabel: '教师手工录入', reviewStatus: 'approved', reviewVersion: 1, contentHash: 'a'.repeat(64),
  authoringState: 'published_ready', contentVersion: 3, placementVersion: 1, status: 1,
  options: [{ label: 'A', content: '选项 A', isCorrect: 1, sortOrder: 1 }, { label: 'B', content: '选项 B', isCorrect: 0, sortOrder: 2 }], knowledgePoints: [{ knowledgePointId: 13 }],
}

test('question authoring copies a published owned question into an unplaced draft without touching its history', async () => {
  let created: any
  let options: any
  let receipt: any
  const audits: any[] = []
  const store = new PrismaQuestionAuthoringDraftStore({
    $transaction: async work => work({
      question: { findUnique: async () => published, create: async (args: any) => { created = args.data; return { id: 19 } } },
      questionBank: { findUnique: async () => ({ id: 11, courseId: 3 }) },
      questionAuthoringDraftReceipt: { findUnique: async () => null, create: async (args: any) => { receipt = args.data; return {} }, update: async (args: any) => { receipt = { ...receipt, ...args.data }; return {} } },
      questionOption: { createMany: async (args: any) => { options = args.data; return { count: args.data.length } } },
      auditLog: { create: async (args: any) => { audits.push(args.data); return {} } },
      $queryRawUnsafe: async () => [],
    } as any),
  } as any, guard())

  const copied = await store.copyAsDraft({ command: { ...scope, questionRef: 'question:9', context } })
  assert.deepEqual(copied, { bankRef: 'question-bank:11', questionRef: 'question:19', authoringState: 'draft', contentVersion: 1, placementVersion: 0 })
  assert.deepEqual(created, {
    questionBankId: 11, type: 'choice', title: '原题', content: { format: 'rich-text', blocks: ['题干'] }, analysis: '原解析', correctAnswer: 'A', difficulty: 2,
    status: 0, origin: 'manual', sourceLabel: '教师手工录入', reviewStatus: 'pending_review', authoringState: 'draft', contentVersion: 1, placementVersion: 0,
    chapterId: null, knowledgePointId: null, createdById: 7,
  })
  assert.deepEqual(options, [{ questionId: 19, label: 'A', content: '选项 A', isCorrect: 1, sortOrder: 1 }, { questionId: 19, label: 'B', content: '选项 B', isCorrect: 0, sortOrder: 2 }])
  assert.equal(receipt.questionId, 19)
  assert.deepEqual(audits, [{
    userId: 7, auditType: 'question_authoring', targetType: 'question', targetId: 19, action: 'copy_as_draft',
    beforeValue: { questionId: 9, authoringState: 'published_ready', contentVersion: 3, placementVersion: 1 },
    afterValue: { questionId: 19, authoringState: 'draft', contentVersion: 1, placementVersion: 0 }, isSuspicious: 0,
  }])
})

test('question authoring copy rechecks scope and rejects a reused key with another source', async () => {
  let authorizations = 0
  const store = new PrismaQuestionAuthoringDraftStore({
    $transaction: async work => work({
      questionAuthoringDraftReceipt: { findUnique: async () => ({ questionId: 19, commandHash: 'different', question: { questionBankId: 11, createdById: 7, origin: 'manual' } }) },
      question: { findUnique: async () => assert.fail('must not read source after receipt conflict') },
    } as any),
  } as any, { authorizeContentScopeInTransaction: async (_tx: unknown, command: any) => { authorizations += 1; return { teacherRef: command.actor.actorId, classRef: command.classRef, bindingRef: command.bindingRef, courseRef: command.courseRef } } } as any)
  await assert.rejects(() => store.copyAsDraft({ command: { ...scope, questionRef: 'question:9', context } }), (error: any) => error?.code === 'idempotency_conflict')
  assert.equal(authorizations, 1)
})

test('question authoring retires an owned published question by version without deleting the historical row', async () => {
  let update: any
  let event: any
  const store = new PrismaQuestionAuthoringDraftStore({
    $transaction: async work => work({
      question: { findUnique: async () => published, updateMany: async (args: any) => { update = args; return { count: 1 } } },
      questionBank: { findUnique: async () => ({ id: 11, courseId: 3 }) },
      questionReviewEvent: { findUnique: async () => null, create: async (args: any) => { event = args.data; return {} } },
      auditLog: { create: async () => ({}) },
      $queryRawUnsafe: async () => [],
    } as any),
  } as any, guard())

  const retired = await store.retirePublished({ command: { ...scope, questionRef: 'question:9', expectedContentVersion: 3, reason: '题干需要重写', context: { ...context, idempotencyKey: 'retire-9-v1' } } })
  assert.deepEqual(retired, { questionRef: 'question:9', authoringState: 'retired', contentVersion: 3, placementVersion: 1 })
  assert.deepEqual(update.data, { authoringState: 'retired', reviewStatus: 'retired', status: 2, reviewedById: 7, reviewedAt: update.data.reviewedAt, reviewVersion: { increment: 1 } })
  assert.equal('delete' in update, false)
  assert.equal(event.toStatus, 'retired')
  assert.equal(event.contentHash, 'a'.repeat(64))
})

test('question authoring refuses a stale retire version before it can create a review receipt', async () => {
  let events = 0
  const store = new PrismaQuestionAuthoringDraftStore({
    $transaction: async work => work({
      question: { findUnique: async () => published, updateMany: async () => ({ count: 0 }) },
      questionBank: { findUnique: async () => ({ id: 11, courseId: 3 }) },
      questionReviewEvent: { findUnique: async () => null, create: async () => { events += 1; return {} } },
      auditLog: { create: async () => ({}) },
      $queryRawUnsafe: async () => [],
    } as any),
  } as any, guard())
  await assert.rejects(() => store.retirePublished({ command: { ...scope, questionRef: 'question:9', expectedContentVersion: 2, reason: '题干需要重写', context: { ...context, idempotencyKey: 'retire-9-v2' } } }), (error: any) => error?.code === 'invalid_state')
  assert.equal(events, 0)
})

function guard() {
  return { authorizeContentScopeInTransaction: async (_tx: unknown, command: any) => ({ teacherRef: command.actor.actorId, classRef: command.classRef, bindingRef: command.bindingRef, courseRef: command.courseRef }) } as any
}

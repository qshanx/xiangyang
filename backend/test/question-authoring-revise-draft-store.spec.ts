import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaQuestionAuthoringDraftStore } from '../src/learning-core/content/adapters/prisma-question-authoring-draft-store'

const outsideTransaction = {
  questionBank: { findUnique: async () => assert.fail('unexpected non-transactional bank read'), create: async () => assert.fail('bank writes require a transaction'), update: async () => assert.fail('bank writes require a transaction') },
  question: { create: async () => assert.fail('question writes require a transaction'), findUnique: async () => assert.fail('unexpected non-transactional read'), findFirst: async () => assert.fail('unexpected non-transactional read'), findMany: async () => assert.fail('unexpected non-transactional read'), updateMany: async () => assert.fail('question writes require a transaction') },
}

const draft = { type: 'choice' as const, title: '修订题干', content: { format: 'rich-text' }, analysis: '修订解析', correctAnswer: 'B', difficulty: 3 as const, sourceLabel: '手工题' }
const command = {
  actor: { actorId: 'teacher:7' as const, role: 'teacher' as const },
  classRef: 'class:2', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:3',
  permission: 'question:edit' as const, questionRef: 'question:9', expectedContentVersion: 1,
  context: { idempotencyKey: 'revise-9-v1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-30T00:00:00.000Z' },
  draft,
}

const currentDraft = {
  id: 9, questionBankId: 11, createdById: 7, type: 'choice', title: '旧题干', correctAnswer: 'A', analysis: null, difficulty: 2,
  chapterId: null, knowledgePointId: null, origin: 'manual', sourceLabel: '手工题', reviewStatus: 'pending_review', reviewVersion: 0,
  authoringState: 'draft', contentVersion: 1, placementVersion: 0, status: 0, options: [], knowledgePoints: [],
}

test('question authoring revises an owned unplaced draft once and replays its receipt stably', async () => {
  let receipt: any
  let updates: any[] = []
  let authorization: any
  const store = new PrismaQuestionAuthoringDraftStore({
    ...outsideTransaction,
    $transaction: async work => work({
      question: {
        findUnique: async (args: any) => args.select.createdById ? currentDraft : { id: 9, questionBankId: 11 },
        updateMany: async args => { updates.push(args); return { count: 1 } },
      },
      questionBank: { findUnique: async () => ({ id: 11, courseId: 3 }) },
      questionAuthoringDraftReceipt: {
        findUnique: async () => receipt,
        create: async (args: any) => { receipt = { ...args.data, question: { questionBankId: 11, createdById: 7, origin: 'manual' } }; return {} },
      },
    } as any),
  }, {
    authorizeContentScopeInTransaction: async (_tx: unknown, value: unknown) => {
      authorization = value
      return { teacherRef: 'teacher:7', classRef: 'class:2', bindingRef: command.bindingRef, courseRef: 'course:3' }
    },
  } as any)

  const first = await store.reviseDraft({ command, draft })
  assert.deepEqual(first, { questionRef: 'question:9', authoringState: 'draft', contentVersion: 2, placementVersion: 0 })
  assert.equal(authorization.permission, 'question:edit')
  assert.equal(updates.length, 1)
  assert.deepEqual(updates[0].where, {
    id: 9, questionBankId: 11, createdById: 7, origin: 'manual', authoringState: 'draft', contentVersion: 1,
    placementVersion: 0, status: 0, reviewStatus: 'pending_review', reviewVersion: 0,
  })
  assert.deepEqual(updates[0].data, {
    type: 'choice', title: '修订题干', content: { format: 'rich-text' }, analysis: '修订解析', correctAnswer: 'B', difficulty: 3,
    sourceLabel: '手工题', contentVersion: { increment: 1 },
  })
  assert.deepEqual(await store.reviseDraft({ command, draft }), first)
  assert.equal(updates.length, 1)
  await assert.rejects(
    () => store.reviseDraft({ command: { ...command, draft: { ...draft, title: '漂移题干' } }, draft: { ...draft, title: '漂移题干' } }),
    (error: any) => error?.code === 'idempotency_conflict',
  )
})

test('question authoring fails closed when the draft content version has drifted at its write CAS', async () => {
  let writes = 0
  const store = new PrismaQuestionAuthoringDraftStore({
    ...outsideTransaction,
    $transaction: async work => work({
      question: {
        findUnique: async (args: any) => args.select.createdById ? currentDraft : { id: 9, questionBankId: 11 },
        updateMany: async () => { writes += 1; return { count: 0 } },
      },
      questionBank: { findUnique: async () => ({ id: 11, courseId: 3 }) },
      questionAuthoringDraftReceipt: { findUnique: async () => null, create: async () => ({}) },
    } as any),
  }, { authorizeContentScopeInTransaction: async () => ({ teacherRef: 'teacher:7', classRef: 'class:2', bindingRef: command.bindingRef, courseRef: 'course:3' }) } as any)
  await assert.rejects(() => store.reviseDraft({ command, draft }), (error: any) => error?.code === 'invalid_state')
  assert.equal(writes, 1)
})

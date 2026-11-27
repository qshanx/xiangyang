import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaQuestionAuthoringDraftStore } from '../src/learning-core/content/adapters/prisma-question-authoring-draft-store'
import { PRIVATE_COACH_CARD_ORIGIN } from '../src/learning-core/correction/public/v1'
import { LearningCoreError } from '../src/learning-core/public/v1/errors'

const outsideTransaction = {
  questionBank: { findUnique: async () => assert.fail('unexpected non-transactional bank read'), create: async () => assert.fail('bank writes require a transaction'), update: async () => assert.fail('bank writes require a transaction') },
  question: { create: async () => assert.fail('question writes require a transaction'), findUnique: async () => assert.fail('unexpected non-transactional read'), findFirst: async () => assert.fail('unexpected non-transactional read'), findMany: async () => assert.fail('unexpected non-transactional read'), updateMany: async () => assert.fail('question writes require a transaction') },
}

const draft = { type: 'choice' as const, title: '题干', content: { format: 'rich-text' }, analysis: '解析', correctAnswer: 'A', difficulty: 2 as const, sourceLabel: '手工题' }
const input = {
  command: {
    actor: { actorId: 'teacher:7' as const, role: 'teacher' as const },
    classRef: 'class:2',
    bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111',
    courseRef: 'course:3',
    context: { idempotencyKey: 'create-19-v1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-30T00:00:00.000Z' },
    draft,
  },
  draft,
}

test('question authoring creates an unplaced manual draft without updating bank counts', async () => {
  let transactions = 0
  let questionData: any
  const bank = { id: 11 }
  const store = new PrismaQuestionAuthoringDraftStore({
    ...outsideTransaction,
    $transaction: async work => { transactions += 1; return work({
      questionBank: { findUnique: async () => null, create: async () => bank },
      question: { create: async args => { questionData = (args as any).data; return { id: 19 } } },
      questionAuthoringDraftReceipt: { findUnique: async () => null, create: async () => ({}), update: async () => ({}) },
    } as any) },
  }, authorizedGuard())
  const result = await store.createDraft(input)
  assert.equal(transactions, 1)
  assert.deepEqual(result, { bankRef: 'question-bank:11', questionRef: 'question:19', authoringState: 'draft', contentVersion: 1, placementVersion: 0 })
  assert.deepEqual(questionData, {
    questionBankId: 11, type: 'choice', title: '题干', content: { format: 'rich-text' }, analysis: '解析', correctAnswer: 'A', difficulty: 2,
    status: 0, origin: 'manual', sourceLabel: '手工题', reviewStatus: 'pending_review', authoringState: 'draft', contentVersion: 1, placementVersion: 0,
    chapterId: null, knowledgePointId: null, createdById: 7,
  })
  assert.equal('totalQuestions' in questionData, false)
  assert.equal('knowledgePoints' in questionData, false)
})

test('question authoring rereads the course bank after its concurrent create conflicts', async () => {
  let transactions = 0
  let questionData: any
  const store = new PrismaQuestionAuthoringDraftStore({
    ...outsideTransaction,
    $transaction: async work => {
      transactions += 1
      if (transactions === 1) throw { code: 'P2002' }
      return work({
        questionBank: { findUnique: async () => ({ id: 11 }), create: async () => assert.fail('must not create again') },
        question: { create: async args => { questionData = (args as any).data; return { id: 20 } } },
        questionAuthoringDraftReceipt: { findUnique: async () => null, create: async () => ({}), update: async () => ({}) },
      } as any)
    },
  }, authorizedGuard())
  const result = await store.createDraft(input)
  assert.equal(transactions, 2)
  assert.equal(result.questionRef, 'question:20')
  assert.equal(questionData.questionBankId, 11)
})

test('question authoring rejects inside its transaction before any bank or question write', async () => {
  let transactions = 0
  const store = new PrismaQuestionAuthoringDraftStore({
    ...outsideTransaction,
    $transaction: async work => { transactions += 1; return work({
      questionBank: { findUnique: async () => assert.fail('must not read bank'), create: async () => assert.fail('must not create bank') },
      question: { create: async () => assert.fail('must not create question') },
      questionAuthoringDraftReceipt: { findUnique: async () => assert.fail('must not read receipt'), create: async () => assert.fail('must not create receipt'), update: async () => assert.fail('must not update receipt') },
    } as any) },
  }, { authorizeContentScopeInTransaction: async () => { throw new LearningCoreError('access_revoked', '授权已撤销') } } as any)
  await assert.rejects(() => store.createDraft(input), (error: any) => error?.code === 'access_revoked')
  assert.equal(transactions, 1)
})

test('question authoring replays a create-draft receipt and rejects a reused key with a changed command', async () => {
  let receipt: any
  let creates = 0
  let authorizations = 0
  const store = new PrismaQuestionAuthoringDraftStore({
    ...outsideTransaction,
    $transaction: async work => work({
      questionBank: { findUnique: async () => ({ id: 11, courseId: 3 }), create: async () => assert.fail('not used') },
      question: { create: async () => { creates += 1; return { id: 19 } } },
      questionAuthoringDraftReceipt: {
        findUnique: async () => receipt,
        create: async (args: any) => {
          receipt = { ...args.data, question: null }
          return {}
        },
        update: async (args: any) => {
          receipt = { ...receipt, ...args.data, question: { questionBankId: 11, createdById: 7, origin: 'manual' } }
          return {}
        },
      },
    } as any),
  }, {
    authorizeContentScopeInTransaction: async (_tx: unknown, command: typeof input.command) => {
      authorizations += 1
      return { teacherRef: command.actor.actorId, classRef: command.classRef, bindingRef: command.bindingRef, courseRef: command.courseRef }
    },
  } as any)
  const first = await store.createDraft(input)
  assert.deepEqual(await store.createDraft(input), first)
  assert.equal(creates, 1)
  assert.equal(authorizations, 2)
  const changedDraft = { ...input.draft, title: '另一道题' }
  await assert.rejects(
    () => store.createDraft({
      command: { ...input.command, draft: changedDraft },
      draft: changedDraft,
    }),
    (error: any) => error?.code === 'idempotency_conflict',
  )
})

test('question authoring lists only the authorized course projection without selecting grading material', async () => {
  let query: any
  const store = new PrismaQuestionAuthoringDraftStore({
    questionBank: { findUnique: async () => ({ id: 11 }) },
    question: {
      findMany: async args => {
        query = args
        return [{
          id: 19, createdById: 7, type: 'choice', title: '题干摘要', difficulty: 2, origin: 'manual', sourceLabel: '手工题',
          authoringState: 'draft', contentVersion: 1, placementVersion: 0, chapterId: null, knowledgePointId: null,
        }]
      },
    },
  } as any, {
    authorizeContentScope: async () => ({ ...input.command, teacherRef: input.command.actor.actorId }),
  } as any)

  const result = await store.listQuestions({ command: input.command, state: 'draft', limit: 20 })
  assert.deepEqual(result, { items: [{
    questionRef: 'question:19', title: '题干摘要', type: 'choice', difficulty: 2, origin: 'manual', sourceLabel: '手工题',
    authoringState: 'draft', contentVersion: 1, placementVersion: 0, isOwner: true,
  }] })
  assert.deepEqual(query.where, { questionBankId: 11, origin: { not: PRIVATE_COACH_CARD_ORIGIN }, authoringState: 'draft' })
  assert.equal(query.take, 21)
  assert.equal('correctAnswer' in query.select, false)
  assert.equal('analysis' in query.select, false)
  assert.equal('content' in query.select, false)
  assert.equal('contentHash' in query.select, false)
})

test('question authoring list uses a stable id cursor instead of silently truncating a course bank', async () => {
  let query: any
  const row = (id: number) => ({
    id, createdById: 7, type: 'choice', title: `题干${id}`, difficulty: 2, origin: 'manual', sourceLabel: null,
    authoringState: 'draft', contentVersion: 1, placementVersion: 0, chapterId: null, knowledgePointId: null,
  })
  const store = new PrismaQuestionAuthoringDraftStore({
    questionBank: { findUnique: async () => ({ id: 11 }) },
    question: { findMany: async args => { query = args; return [row(19), row(18)] } },
  } as any, { authorizeContentScope: async () => ({ ...input.command, teacherRef: input.command.actor.actorId }) } as any)
  assert.deepEqual(await store.listQuestions({ command: input.command, limit: 1 }), {
    items: [{
      questionRef: 'question:19', title: '题干19', type: 'choice', difficulty: 2, origin: 'manual',
      authoringState: 'draft', contentVersion: 1, placementVersion: 0, isOwner: true,
    }],
    nextCursor: 'q1:19',
  })
  assert.deepEqual(query.orderBy, { id: 'desc' })
  await store.listQuestions({ command: input.command, cursor: 'q1:19', limit: 1 })
  assert.deepEqual(query.where, { questionBankId: 11, origin: { not: PRIVATE_COACH_CARD_ORIGIN }, id: { lt: 19 } })
})

test('question authoring reads a current-course management detail through a strict answer-bearing whitelist', async () => {
  let bankQuery: any
  let questionQuery: any
  const store = new PrismaQuestionAuthoringDraftStore({
    question: { findFirst: async args => {
      questionQuery = args
      return {
        id: 19, questionBankId: 11, createdById: 8, type: 'choice', title: '完整题干', correctAnswer: 'A', analysis: '解析', difficulty: 2,
        origin: 'manual', sourceLabel: '手工题', authoringState: 'draft', contentVersion: 1, placementVersion: 0, chapterId: null, knowledgePointId: null,
        options: [{ label: 'A', content: '选项 A', isCorrect: 1 }, { label: 'B', content: '选项 B', isCorrect: 0 }],
      }
    } },
    questionBank: { findUnique: async args => { bankQuery = args; return { id: 11 } } },
  } as any, { authorizeContentScope: async () => ({ ...input.command, teacherRef: input.command.actor.actorId }) } as any)

  assert.deepEqual(await store.readQuestion({ command: input.command, questionRef: 'question:19' }), {
    questionRef: 'question:19', title: '完整题干', type: 'choice', difficulty: 2, origin: 'manual', sourceLabel: '手工题',
    authoringState: 'draft', contentVersion: 1, placementVersion: 0, isOwner: false,
    options: [{ label: 'A', content: '选项 A', isCorrect: true }, { label: 'B', content: '选项 B', isCorrect: false }],
    correctAnswer: 'A', analysis: '解析',
  })
  assert.equal('content' in questionQuery.select, false)
  assert.equal('contentHash' in questionQuery.select, false)
  assert.equal('reviewedById' in questionQuery.select, false)
  assert.deepEqual(bankQuery.where, { courseId: 3 })
  assert.deepEqual(questionQuery.where, { id: 19, questionBankId: 11, origin: { not: PRIVATE_COACH_CARD_ORIGIN } })
})

test('question authoring hides a detail outside the currently authorized course', async () => {
  const store = new PrismaQuestionAuthoringDraftStore({
    question: { findFirst: async () => assert.fail('must not select answer-bearing detail outside the current course') },
    questionBank: { findUnique: async () => null },
  } as any, { authorizeContentScope: async () => ({ ...input.command, teacherRef: input.command.actor.actorId }) } as any)
  await assert.rejects(() => store.readQuestion({ command: input.command, questionRef: 'question:19' }), (error: any) => error?.code === 'not_found')
})

function authorizedGuard() {
  return {
    authorizeContentScope: async (command: typeof input.command) => ({
      teacherRef: command.actor.actorId,
      classRef: command.classRef,
      bindingRef: command.bindingRef,
      courseRef: command.courseRef,
    }),
    authorizeContentScopeInTransaction: async (_tx: unknown, command: typeof input.command) => ({
      teacherRef: command.actor.actorId,
      classRef: command.classRef,
      bindingRef: command.bindingRef,
      courseRef: command.courseRef,
    }),
  } as any
}

import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaQuestionAuthoringDraftStore } from '../src/learning-core/content/adapters/prisma-question-authoring-draft-store'
import { LearningCoreError } from '../src/learning-core/public/v1/errors'

const input = {
  command: {
    actor: { actorId: 'teacher:7' as const, role: 'teacher' as const },
    classRef: 'class:2',
    bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111',
    courseRef: 'course:3',
  },
  draft: { type: 'choice' as const, title: '题干', content: { format: 'rich-text' }, analysis: '解析', correctAnswer: 'A', difficulty: 2 as const, sourceLabel: '手工题' },
}

test('question authoring creates an unplaced manual draft without updating bank counts', async () => {
  let transactions = 0
  let questionData: any
  const bank = { id: 11 }
  const store = new PrismaQuestionAuthoringDraftStore({
    $transaction: async work => { transactions += 1; return work({
      questionBank: { findUnique: async () => null, create: async () => bank },
      question: { create: async args => { questionData = (args as any).data; return { id: 19 } },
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
    $transaction: async work => {
      transactions += 1
      if (transactions === 1) throw { code: 'P2002' }
      return work({
        questionBank: { findUnique: async () => ({ id: 11 }), create: async () => assert.fail('must not create again') },
        question: { create: async args => { questionData = (args as any).data; return { id: 20 } },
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
    $transaction: async work => { transactions += 1; return work({
      questionBank: { findUnique: async () => assert.fail('must not read bank'), create: async () => assert.fail('must not create bank') },
      question: { create: async () => assert.fail('must not create question') },
    } as any) },
  }, { authorizeContentScopeInTransaction: async () => { throw new LearningCoreError('access_revoked', '授权已撤销') } } as any)
  await assert.rejects(() => store.createDraft(input), (error: any) => error?.code === 'access_revoked')
  assert.equal(transactions, 1)
})

function authorizedGuard() {
  return {
    authorizeContentScopeInTransaction: async (_tx: unknown, command: typeof input.command) => ({
      teacherRef: command.actor.actorId,
      classRef: command.classRef,
      bindingRef: command.bindingRef,
      courseRef: command.courseRef,
    }),
  } as any
}

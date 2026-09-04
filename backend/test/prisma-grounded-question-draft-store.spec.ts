import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaGroundedQuestionDraftStore } from '../src/learning-core/content/adapters/prisma-grounded-question-draft-store'
import type { GroundedQuestionDraft } from '../src/learning-core/content/implementation/lesson-grounded-question-supply'

const draft: GroundedQuestionDraft = {
  lessonRef: 'lesson:31', knowledgePointRef: 'knowledge-point:801', actorId: 7,
  sourceType: 'textbook_aligned_ai_practice', generationLabel: '教材对齐 AI 练习',
  sourceRefs: ['document-version:459:1', 'document-content-version:document-version:459:1:74'],
  type: 'fill_blank', stem: '直角三角形两直角边为3、4，斜边为____。', answer: '5',
  answerValidation: { kind: 'exact', expected: '5' }, analysis: '3²+4²=5²。', difficulty: 1,
}

test('a grounded draft persists source refs and answer constraints, but remains pending review and unavailable to learners', async () => {
  let created: any
  const store = new PrismaGroundedQuestionDraftStore({
    user: { findUnique: async () => ({ id: 7, status: 1 }) },
    chapter: { findUnique: async () => ({ id: 31, course: { id: 58, name: '数学教材测试课程', gradeId: 8, subjectId: 2 } }) },
    knowledgePoint: { findUnique: async () => ({ id: 801, chapterId: 31 }) },
    questionBank: { upsert: async () => ({ id: 601 }) },
    question: { create: async ({ data }: any) => { created = data; return { id: 901 } } },
  } as any)

  assert.deepEqual(await store.saveDraft(draft), { questionRef: 'question:901' })
  assert.equal(created.questionBankId, 601)
  assert.equal(created.chapterId, 31)
  assert.equal(created.knowledgePointId, 801)
  assert.equal(created.origin, 'textbook_aligned_ai_practice')
  assert.equal(created.reviewStatus, 'pending_review')
  assert.equal(created.authoringState, 'draft')
  assert.equal(created.status, 0)
  assert.deepEqual(created.content.sourceRefs, draft.sourceRefs)
  assert.deepEqual(created.content.answerValidation, draft.answerValidation)
})

test('the draft writer rejects a knowledge point outside the lesson before creating a bank or question', async () => {
  let writes = 0
  const store = new PrismaGroundedQuestionDraftStore({
    user: { findUnique: async () => ({ id: 7, status: 1 }) },
    chapter: { findUnique: async () => ({ id: 31, course: { id: 58, name: '数学教材测试课程', gradeId: 8, subjectId: 2 } }) },
    knowledgePoint: { findUnique: async () => ({ id: 801, chapterId: 99 }) },
    questionBank: { upsert: async () => { writes += 1; return { id: 601 } } },
    question: { create: async () => { writes += 1; return { id: 901 } } },
  } as any)

  await assert.rejects(store.saveDraft(draft), { message: 'TEXTBOOK_QUESTION_DRAFT_SCOPE_INVALID' })
  assert.equal(writes, 0)
})

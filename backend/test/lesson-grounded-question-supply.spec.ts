import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  LessonGroundedQuestionSupply,
  type LessonTextbookEvidence,
} from '../src/learning-core/content/implementation/lesson-grounded-question-supply'

const pythagoreanEvidence: LessonTextbookEvidence = {
  status: 'ready',
  lessonRef: 'lesson:31',
  knowledgePointRef: 'knowledge-point:801',
  sourceRefs: [
    'document-version:459:1',
    'document-outline-version:document-version:459:1:3',
    'document-section-version:document-outline-version:document-version:459:1:3:1',
    'document-content-version:document-version:459:1:74',
  ],
  excerpts: [{
    excerptRef: 'document-content-version:document-version:459:1:74',
    text: '在直角三角形中，两条直角边的平方和等于斜边的平方。',
    pageNumber: 74,
  }],
}

function harness(evidence: LessonTextbookEvidence = pythagoreanEvidence, generated: unknown = {
  type: 'fill_blank',
  stem: '在直角三角形中，两条直角边长分别为3和4，斜边长为____。',
  answer: '5',
  answerValidation: { kind: 'exact', expected: '5' },
  analysis: '由 3² + 4² = 5²，斜边长为 5。',
  difficulty: 1,
}) {
  let generationCalls = 0
  const saved: any[] = []
  const service = new LessonGroundedQuestionSupply(
    { read: async () => evidence },
    { generate: async () => { generationCalls += 1; return generated } },
    { saveDraft: async draft => { saved.push(draft); return { questionRef: `question:${saved.length}` } } },
  )
  return { service, saved, generationCalls: () => generationCalls }
}

test('a reviewed Pythagorean knowledge point produces a labeled, source-grounded draft with a deterministic answer constraint', async () => {
  const f = harness()
  const result = await f.service.generate({
    lessonRef: 'lesson:31', knowledgePointRef: 'knowledge-point:801',
    sourceType: 'textbook_aligned_ai_practice', actorId: 7,
  })

  assert.deepEqual(result, { status: 'ready', questionRefs: ['question:1'] })
  assert.equal(f.generationCalls(), 1)
  assert.equal(f.saved.length, 1)
  assert.deepEqual(f.saved[0].sourceRefs, pythagoreanEvidence.sourceRefs)
  assert.equal(f.saved[0].generationLabel, '教材对齐 AI 练习')
  assert.equal(f.saved[0].answerValidation.kind, 'exact')
  assert.equal(f.saved[0].lessonRef, 'lesson:31')
  assert.equal(f.saved[0].knowledgePointRef, 'knowledge-point:801')
})

test('foreign or unavailable textbook evidence fails closed before a model call or draft write', async () => {
  const f = harness({ ...pythagoreanEvidence, status: 'scope_invalid' })
  const result = await f.service.generate({
    lessonRef: 'lesson:31', knowledgePointRef: 'knowledge-point:801',
    sourceType: 'textbook_variant', actorId: 7,
  })

  assert.deepEqual(result, { status: 'unavailable', code: 'TEXTBOOK_SCOPE_INVALID' })
  assert.equal(f.generationCalls(), 0)
  assert.equal(f.saved.length, 0)
})

test('a model response without a deterministic answer constraint is rejected and never becomes a question draft', async () => {
  const f = harness(pythagoreanEvidence, {
    type: 'fill_blank', stem: '请填写斜边长。', answer: '', answerValidation: { kind: 'exact', expected: '' }, difficulty: 1,
  })

  const result = await f.service.generate({
    lessonRef: 'lesson:31', knowledgePointRef: 'knowledge-point:801',
    sourceType: 'textbook_aligned_ai_practice', actorId: 7,
  })

  assert.deepEqual(result, { status: 'unavailable', code: 'GENERATED_QUESTION_INVALID' })
  assert.equal(f.saved.length, 0)
})

import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { InMemoryQuestionSupply, type InMemoryReviewedQuestion } from '../src/learning-core/content/adapters/in-memory-question-supply'
import { ReviewedWholePaperHandler } from '../src/learning-core/implementation/reviewed-whole-paper-handler'
import type { ReviewedWholePaperAggregate, ReviewedWholePaperStore } from '../src/learning-core/implementation/reviewed-whole-paper-store'
import { LearningCoreError } from '../src/learning-core/public/v1/errors'
import { TeacherPaperAssessmentController } from '../src/teacher/teacher-paper-assessment.controller'

const attemptRef = 'reviewed-whole-paper:11111111-1111-1111-1111-111111111111'
const bindingRef = 'course-content-binding:22222222-2222-4222-8222-222222222222' as const

function question(): InMemoryReviewedQuestion {
  return {
    questionRef: 'question:7', chapterRef: 'chapter:9', primaryKnowledgePointRef: 'knowledge-point:4',
    sourceLabel: '校本题库', type: 'single_choice', difficulty: 2, stem: '  1 + 1 等于几？ ',
    options: [{ label: 'A', content: '2' }, { label: 'B', content: '3' }], correctAnswer: 'A', analysis: '基础运算',
    origin: '校本', reviewStatus: 'approved', reviewVersion: 3,
  }
}

const scope = { learnerRef: 'student:2' as const, classRef: 'class:3' as const, courseRef: 'course:4' as const, bindingRef, lessonRef: 'lesson:9' as const }

function draft(): ReviewedWholePaperAggregate {
  return { attemptRef, privacyOwnerRef: 'teacher:1', state: 'review_required', attemptVersion: 1, activeRevision: 0, ocrGeneration: 1, items: [], revisions: [], pageBlocks: [] }
}

test('whole-paper QuestionSupply owner fixes a single safe snapshot without exposing its answer rule', async () => {
  const supply = new InMemoryQuestionSupply([question()])
  const result = await supply.matchReviewedWholePaperQuestion({ teacherRef: 'teacher:1', ...scope, questionText: '1 + 1 等于几？', studentAnswer: 'A' })
  assert.equal(result.kind, 'matched')
  if (result.kind !== 'matched') return
  assert.deepEqual({
    questionRef: result.questionRef, snapshotRef: result.snapshotRef, snapshotVersion: result.snapshotVersion,
    snapshotHash: result.snapshotHash, answerRuleHash: result.answerRuleHash, answerIsCorrect: result.answerIsCorrect,
  }, {
    questionRef: 'question:7', snapshotRef: 'question-snapshot:7:3', snapshotVersion: 3,
    snapshotHash: result.snapshotHash, answerRuleHash: result.answerRuleHash, answerIsCorrect: true,
  })
  assert.equal('correctAnswer' in result, false)
  assert.equal('answerRule' in result, false)
})

test('whole-paper QuestionSupply owner fails closed for ambiguity and malformed trusted scope', async () => {
  const duplicate = { ...question(), questionRef: 'question:8' }
  const supply = new InMemoryQuestionSupply([question(), duplicate])
  assert.deepEqual(await supply.matchReviewedWholePaperQuestion({ teacherRef: 'teacher:1', ...scope, questionText: '1 + 1 等于几？', studentAnswer: 'A' }), { kind: 'unmatched' })
  await assert.rejects(
    () => supply.matchReviewedWholePaperQuestion({ teacherRef: 'teacher:1', ...scope, bindingRef: 'course-content-binding:not-a-uuid' as never, questionText: '1 + 1 等于几？', studentAnswer: 'A' }),
    error => error instanceof LearningCoreError && error.code === 'invalid_command',
  )
})

test('manual whole-paper grading derives follow-up and wrong result from the immutable snapshot, otherwise remains score-only', async () => {
  let saved: any
  let current = draft()
  const store: ReviewedWholePaperStore = {
    createAttempt: async () => ({ attempt: current, replayed: false }),
    findAttempt: async () => current,
    readAttemptScope: async () => ({ attemptRef, privacyOwnerRef: 'teacher:1', ...scope, attemptVersion: 1 }),
    appendRevision: async input => {
      saved = input
      current = { ...current, attemptVersion: current.attemptVersion + 1, activeRevision: input.revision.revision, items: input.items, revisions: [...current.revisions, input.revision] }
      return current
    },
    abandon: async () => ({ ...draft(), state: 'abandoned', attemptVersion: 2 }),
    reservePublication: async () => ({ receiptRef: '11111111-1111-1111-1111-111111111111', publicationKey: `whole-paper:${attemptRef}:1`, state: 'pending', replayed: false }),
    preparePublicationCompletion: async () => { throw new Error('not used') }, finalizePublication: async () => { throw new Error('not used') },
    listPendingPublicationRecoveries: async () => [], beginRecognition: async () => draft(), completeRecognition: async () => { throw new Error('not used') }, failRecognition: async () => draft(),
  }
  const handler = new ReviewedWholePaperHandler(store, new InMemoryQuestionSupply([question()]))
  await handler.reviseManualGrades({
    actor: { actorId: 'teacher:1', role: 'teacher' }, attemptRef, expectedAttemptVersion: 1, matchingScope: scope,
    items: [
      { ordinal: 1, maxPointsCenti: 100, earnedPointsCenti: 0, questionText: '1 + 1 等于几？', studentAnswer: 'B' },
      { ordinal: 2, maxPointsCenti: 50, earnedPointsCenti: 50, questionText: '题库没有这道题', studentAnswer: '任意' },
    ],
  })
  assert.equal(saved.items[0].followUpDisposition, 'score_only')
  assert.equal(saved.items[0].snapshotBinding, undefined)
  await handler.reviseManualGrades({
    actor: { actorId: 'teacher:1', role: 'teacher' }, attemptRef, expectedAttemptVersion: 2, matchingScope: scope,
    items: saved.items.map((item: any) => ({ itemRef: item.itemRef, ordinal: item.ordinal, maxPointsCenti: item.maxPointsCenti, earnedPointsCenti: item.earnedPointsCenti })),
  })
  assert.equal(saved.items[0].followUpDisposition, 'follow_up')
  assert.equal(saved.items[0].snapshotBinding.questionRef, 'question:7')
  assert.equal(saved.items[0].snapshotBinding.answerIsCorrect, false)
  assert.equal(saved.items[1].followUpDisposition, 'score_only')
  assert.equal(saved.items[1].snapshotBinding, undefined)
  assert.equal(saved.revision.followUpItemCount, 1)
  assert.equal(JSON.stringify(saved).includes('correctAnswer'), false)
})

test('whole-paper HTTP parser rejects client-supplied correct answers and totals', () => {
  const controller = new TeacherPaperAssessmentController({} as any, {} as any, {} as any, {} as any) as any
  for (const item of [
    { ordinal: 1, maxPointsCenti: 100, earnedPointsCenti: 0, questionText: '题面', studentAnswer: 'B', correctAnswer: 'A' },
    { ordinal: 1, maxPointsCenti: 100, earnedPointsCenti: 0, questionText: '题面', studentAnswer: 'B', total: 100 },
    { ordinal: 1, maxPointsCenti: 100, earnedPointsCenti: 0, questionText: '题面', studentAnswer: 'B', followUpDisposition: 'follow_up' },
  ]) {
    assert.throws(
      () => controller.reviewedWholePaperItems({ expectedAttemptVersion: 1, items: [item] }),
      (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
    )
  }
})

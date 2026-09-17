import test from 'node:test'
import assert from 'node:assert/strict'
import { LessonFiveStepProgressHandler } from '../src/learning-core/five-step/implementation/lesson-five-step-progress-handler'
import { PrismaLessonFiveStepStore } from '../src/learning-core/five-step/adapters/prisma-lesson-five-step-store'

// Real handler + real Prisma adapter; only persistence is an in-memory stand-in.
// This is not a PostgreSQL transaction/concurrency integration test.
function fixture(statuses = ['incorrect', 'incorrect']) {
  const questionRefs = statuses.map((_, index) => `question:${index + 1}`)
  const assessment: any = {
    id: 90, assessmentRef: 'learning-assessment:test', learnerId: 7, lessonId: 11,
    kind: 'post_class', state: 'completed', knowledgePointId: 1, learningRoundId: null,
    questionSnapshot: { questions: questionRefs.map(questionRef => ({ questionRef })) },
    outcomeSnapshot: { objectiveScore: '0/2', writtenReviewRequired: statuses.includes('pending_rubric_review'), items: statuses.map((status, index) => ({ questionRef: questionRefs[index], status })) },
  }
  const learning = { id: 5, learnerId: 7, lessonId: 11, courseId: 1, attempt: 1, state: 'active', currentStep: 4, revision: 9, lastTransitionAt: new Date(), completedAt: null }
  const wrong: any[] = []
  const events: any[] = []
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    chapter: { findFirst: async () => ({ id: 11, title: 'Fixture lesson', courseId: 1 }) },
    lessonFiveStepLearning: { findFirst: async () => ({ ...learning }), update: async ({ data }: any) => Object.assign(learning, data) },
    lessonFiveStepLearningEvent: {
      findMany: async () => [...events],
      create: async ({ data }: any) => { const event = { id: events.length + 1, ...data }; events.push(event); return event },
    },
    learningRound: { findMany: async () => [], findFirst: async () => null },
    learningAssessment: {
      findFirst: async ({ where }: any) => Object.entries(where).every(([key, value]) => assessment[key] === value) ? { ...assessment } : null,
    },
    wrongQuestion: {
      findMany: async ({ where }: any) => wrong.filter(row => row.userId === where.userId
        && where.questionId.in.includes(row.questionId)
        && (where.sourceId === undefined || row.sourceId === where.sourceId)
        && (where.sourceType === undefined || row.sourceType === where.sourceType)),
    },
  }
  const store = new PrismaLessonFiveStepStore(prisma)
  const handler = new LessonFiveStepProgressHandler(store)
  const correct = (questionId: number, sourceId = 90, userId = 7) => wrong.push({ questionId, sourceId, userId, sourceType: 'learning_assessment', resolvedAt: new Date(), isMastered: 0, correctionStatus: 'resolved' })
  const complete = () => handler.completeStep({ learnerId: 7, lessonId: 11, step: 4, expectedRevision: 9 })
  const blocked = async () => {
    await assert.rejects(complete(), (error: any) => error.code === 'invalid_state')
    assert.equal(learning.currentStep, 4)
    assert.equal(events.length, 0)
  }
  return { assessment, learning, wrong, events, store, handler, correct, complete, blocked }
}

test('all missing correction rows block completion', async () => { await fixture().blocked() })
test('partially missing correction rows block completion', async () => {
  const f = fixture(); f.correct(1); await f.blocked()
})
test('corrections from a different assessment do not satisfy this quiz', async () => {
  const f = fixture(); f.correct(1, 91); f.correct(2, 91); await f.blocked()
})
test('another learner cannot satisfy correction obligations', async () => {
  const f = fixture(); f.correct(1, 90, 8); f.correct(2, 90, 8); await f.blocked()
})
test('missing evidence can recover without changing the saved first score', async () => {
  const f = fixture(); const firstOutcome = JSON.stringify(f.assessment.outcomeSnapshot)
  await f.blocked(); f.correct(1); f.correct(2)
  const result = await f.complete()
  assert.equal(result.currentStep, 5)
  assert.equal(JSON.stringify(f.assessment.outcomeSnapshot), firstOutcome)
})
test('explicit unresolved and conflicting duplicate rows block completion', async () => {
  const f = fixture(); f.correct(1); f.correct(2)
  f.wrong.push({ questionId: 2, userId: 7, sourceId: 90, sourceType: 'learning_assessment', resolvedAt: null, isMastered: 0, correctionStatus: 'pending' })
  await f.blocked()
})
test('all-correct quizzes need no correction rows', async () => {
  const f = fixture(['correct', 'correct']); assert.equal((await f.complete()).currentStep, 5)
})
test('pending rubric review remains blocked', async () => {
  await fixture(['correct', 'pending_rubric_review']).blocked()
})
test('missing, empty and partial outcomes cannot masquerade as all correct', async () => {
  for (const outcome of [null, {}, { writtenReviewRequired: false, items: [] }, { writtenReviewRequired: false, items: [{ questionRef: 'question:1', status: 'correct' }] }]) {
    const f = fixture(); f.assessment.outcomeSnapshot = outcome; await f.blocked()
  }
})
test('unknown statuses, duplicate references and inconsistent pending flags are rejected', async () => {
  for (const mutate of [
    (f: any) => { f.assessment.outcomeSnapshot.items[0].status = 'unknown' },
    (f: any) => { f.assessment.outcomeSnapshot.items[1].questionRef = 'question:1' },
    (f: any) => { f.assessment.outcomeSnapshot.writtenReviewRequired = false; f.assessment.outcomeSnapshot.items[0].status = 'pending_rubric_review' },
  ]) { const f = fixture(); f.correct(1); f.correct(2); mutate(f); await f.blocked() }
})
test('invalid question identifiers are not silently removed', async () => {
  for (const ref of ['question:bad', 'question:9007199254740993']) {
    const f = fixture(); f.assessment.questionSnapshot.questions[0].questionRef = ref; f.assessment.outcomeSnapshot.items[0].questionRef = ref
    f.correct(2); await f.blocked()
  }
})
test('safe projections include missing correction obligations', async () => {
  const f = fixture(); f.correct(1)
  const result = await f.handler.readSafeProjection({ learnerId: 7, lessonId: 11 })
  assert.equal(result.postClass.unresolvedCorrectionCount, 1)
})
test('adapter rejects a missing assessment scope rather than using any wrong-question row', async () => {
  const f = fixture()
  await assert.rejects(f.store.transaction(tx => tx.findUnresolvedWrongQuestions({ learnerId: 7, questionIds: [1] } as any)), (error: any) => error.code === 'invalid_command')
})
test('handler still blocks missing rows from another port implementation', async () => {
  const f = fixture()
  const original = f.store.transaction.bind(f.store)
  f.store.transaction = work => original(tx => work({ ...tx, findUnresolvedWrongQuestions: async () => [{ questionId: 1, resolved: true }] }))
  await f.blocked()
})

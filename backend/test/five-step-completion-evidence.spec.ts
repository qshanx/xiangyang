import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { LessonFiveStepProgressHandler } from '../src/learning-core/five-step/implementation/lesson-five-step-progress-handler'
import { PrismaLessonFiveStepStore } from '../src/learning-core/five-step/adapters/prisma-lesson-five-step-store'

// Real handler + real Prisma adapter; only the persistence boundary is faked.
// This fixture does not claim to test PostgreSQL transactions or SQL execution.
function fixture() {
  const learning = { id: 7, learnerId: 11, lessonId: 21, courseId: 31, attempt: 1, state: 'active', currentStep: 4, revision: 4, lastTransitionAt: new Date(), completedAt: null }
  const assessment: any = {
    id: 41, learnerId: 11, lessonId: 21, assessmentRef: 'learning-assessment:41', kind: 'post_class', state: 'completed',
    knowledgePointId: 51, learningRoundId: null,
    questionSnapshot: { questions: [{ questionRef: 'question:61' }, { questionRef: 'question:62' }] },
    outcomeSnapshot: { objectiveScore: '0/2', writtenReviewRequired: false, items: [{ questionRef: 'question:61', status: 'incorrect' }, { questionRef: 'question:62', status: 'incorrect' }] },
  }
  const corrections: any[] = []
  const events: any[] = []
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    chapter: { findFirst: async () => ({ id: 21, title: '合成课时', courseId: 31 }) },
    lessonFiveStepLearning: {
      findFirst: async () => ({ ...learning }),
      update: async ({ data }: any) => Object.assign(learning, data),
    },
    lessonFiveStepLearningEvent: {
      findMany: async () => events,
      create: async ({ data }: any) => { const event = { id: events.length + 1, ...data }; events.push(event); return event },
    },
    learningRound: { findMany: async () => [], findFirst: async () => null },
    learningAssessment: { findFirst: async ({ where }: any) => {
      if (where.learnerId !== assessment.learnerId || (where.assessmentRef && where.assessmentRef !== assessment.assessmentRef)
        || where.kind !== assessment.kind || where.state !== assessment.state) return null
      return assessment
    } },
    wrongQuestion: { findMany: async ({ where }: any) => corrections.filter(row => row.userId === where.userId
      && where.questionId.in.includes(row.questionId)
      && (where.sourceId === undefined || row.sourceId === where.sourceId)
      && (where.sourceType === undefined || row.sourceType === where.sourceType)).sort((a, b) => b.id - a.id) },
  }
  const handler = new LessonFiveStepProgressHandler(new PrismaLessonFiveStepStore(prisma))
  const complete = () => handler.completeStep({ learnerId: 11, lessonId: 21, step: 4, expectedRevision: 4 })
  const resolveQuestion = (questionId: number, sourceId = 41) => corrections.push({
    id: corrections.length + 1, userId: 11, questionId, sourceId, sourceType: 'learning_assessment', resolvedAt: new Date(), isMastered: 0, correctionStatus: 'resolved',
  })
  const leaveUnresolved = (questionId: number, sourceId = 41) => corrections.push({
    id: corrections.length + 1, userId: 11, questionId, sourceId, sourceType: 'learning_assessment', resolvedAt: null, isMastered: 0, correctionStatus: 'pending',
  })
  return { learning, assessment, corrections, events, handler, complete, resolveQuestion, leaveUnresolved }
}

const rejectionCases: Array<{ name: string; prepare: (f: ReturnType<typeof fixture>) => void }> = [
  { name: 'all correction rows missing', prepare: () => {} },
  { name: 'only some correction rows exist', prepare: f => { f.resolveQuestion(61) } },
  { name: 'resolved rows from another assessment do not count', prepare: f => { f.resolveQuestion(61, 999); f.resolveQuestion(62, 999) } },
  { name: 'invalid snapshot entries cannot be silently filtered away', prepare: f => {
    f.assessment.questionSnapshot.questions.push({ questionRef: null })
    f.assessment.outcomeSnapshot.items.forEach((item: any) => { item.status = 'correct' })
  } },
  { name: 'null outcome is not all-correct evidence', prepare: f => { f.assessment.outcomeSnapshot = null } },
  { name: 'empty result items cannot complete a nonempty quiz', prepare: f => { f.assessment.outcomeSnapshot.items = [] } },
  { name: 'duplicate result items are rejected', prepare: f => { f.assessment.outcomeSnapshot.items = [f.assessment.outcomeSnapshot.items[0], f.assessment.outcomeSnapshot.items[0]]; f.resolveQuestion(61) } },
  { name: 'invalid question references cannot disappear from the obligation set', prepare: f => {
    f.assessment.questionSnapshot.questions = [{ questionRef: 'question:bad' }]
    f.assessment.outcomeSnapshot.items = [{ questionRef: 'question:bad', status: 'incorrect' }]
  } },
  { name: 'unsafe numeric references are rejected', prepare: f => {
    f.assessment.questionSnapshot.questions = [{ questionRef: 'question:9007199254740993' }]
    f.assessment.outcomeSnapshot.items = [{ questionRef: 'question:9007199254740993', status: 'correct' }]
  } },
  { name: 'pending written result blocks even if summary flag is false', prepare: f => {
    f.assessment.outcomeSnapshot.items = f.assessment.outcomeSnapshot.items.map((item: any) => ({ ...item, status: 'pending_rubric_review' }))
  } },
  { name: 'outcome for different questions is rejected', prepare: f => {
    f.assessment.outcomeSnapshot.items = [{ questionRef: 'question:81', status: 'correct' }, { questionRef: 'question:82', status: 'correct' }]
  } },
]
for (const c of rejectionCases) {
  test(`five-step evidence: ${c.name}`, async () => {
    const f = fixture(); c.prepare(f)
    await assert.rejects(f.complete, (error: any) => error.code === 'invalid_state')
    assert.equal(f.learning.currentStep, 4)
    assert.equal(f.learning.revision, 4)
    assert.equal(f.events.length, 0, 'rejection must not append a completion event')
  })
}

test('five-step evidence: all correct remains eligible without correction rows', async () => {
  const f = fixture()
  f.assessment.outcomeSnapshot.items.forEach((item: any) => { item.status = 'correct' })
  assert.equal((await f.complete()).currentStep, 5)
  assert.equal(f.events.length, 1)
})

test('five-step evidence: every same-assessment correction resolved unlocks reflection', async () => {
  const f = fixture(); f.resolveQuestion(61); f.resolveQuestion(62)
  assert.equal((await f.complete()).currentStep, 5)
})

test('five-step evidence: conflicting duplicate corrections remain unresolved', async () => {
  const f = fixture()
  f.resolveQuestion(61); f.leaveUnresolved(61); f.resolveQuestion(62)
  await assert.rejects(f.complete, (error: any) => error.code === 'invalid_state')
  const view = await f.handler.readSafeProjection({ learnerId: 11, lessonId: 21 })
  assert.equal(view.postClass.unresolvedCorrectionCount, 1)
})

test('five-step evidence: retry after missing obligations are repaired succeeds', async () => {
  const f = fixture()
  await assert.rejects(f.complete)
  f.resolveQuestion(61); f.resolveQuestion(62)
  assert.equal((await f.complete()).currentStep, 5)
})

test('five-step evidence: safe projection counts missing corrections', async () => {
  const f = fixture(); f.resolveQuestion(61)
  const view = await f.handler.readSafeProjection({ learnerId: 11, lessonId: 21 })
  assert.equal(view.postClass.unresolvedCorrectionCount, 1)
  assert.equal(view.currentStep, 4)
  assert.ok(!JSON.stringify(view).includes('correctAnswer'))
})

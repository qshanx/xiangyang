import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import { PrismaLearningAssessmentStore } from '../src/learning-core/assessment/adapters/prisma-learning-assessment-store'
import { LearningAssessmentHandler } from '../src/learning-core/assessment/implementation/learning-assessment-handler'
import { ensurePostClassWrongQuestions } from '../src/learning-core/correction/adapters/prisma/post-class-wrong-questions'
import { createPrismaWrongQuestionLifecycleStore, PrismaWrongQuestionLifecycleProcessor } from '../src/learning-core/correction/adapters/prisma-wrong-question-lifecycle-processor'
import { PrismaLessonFiveStepStore } from '../src/learning-core/five-step/adapters/prisma-lesson-five-step-store'
import { LessonFiveStepProgressHandler } from '../src/learning-core/five-step/implementation/lesson-five-step-progress-handler'

const databaseUrl = process.env.ISSUE693_DATABASE_URL
if (databaseUrl) {
  const parsed = new URL(databaseUrl)
  if (parsed.protocol !== 'postgresql:' || parsed.hostname !== '127.0.0.1'
    || !['/issue693', '/xiangyang_regression'].includes(parsed.pathname)) {
    throw new Error('ISSUE693_DATABASE_URL must use an isolated local regression database')
  }
}

test('PostgreSQL: step 4 requires every correction to belong to the current assessment', { skip: !databaseUrl, timeout: 30_000 }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const suffix = `${process.pid}-${Date.now()}`
  const shortSuffix = process.pid.toString(36)
  try {
    const user = await prisma.user.create({ data: { username: `issue693-${suffix}`, password: 'test-only', name: 'Issue 693' } })
    const grade = await prisma.grade.create({ data: { code: `i693g-${shortSuffix}`, name: 'Issue 693 Grade' } })
    const subject = await prisma.subject.create({ data: { code: `i693s-${shortSuffix}`, name: 'Issue 693 Subject' } })
    const course = await prisma.course.create({ data: { name: 'Issue 693 Course', gradeId: grade.id, subjectId: subject.id } })
    const lesson = await prisma.chapter.create({ data: { courseId: course.id, title: 'Issue 693 Lesson', type: 'lesson' } })
    const knowledgePoint = await prisma.knowledgePoint.create({ data: { chapterId: lesson.id, name: 'Issue 693 Point' } })
    const bank = await prisma.questionBank.create({ data: { name: 'Issue 693 Bank', courseId: course.id, createdById: user.id } })
    const question1 = await prisma.question.create({ data: {
      questionBankId: bank.id, type: 'choice', title: 'Question 1', content: { stem: 'Q1' }, correctAnswer: 'A',
      chapterId: lesson.id, knowledgePointId: knowledgePoint.id, gradeId: grade.id, subjectId: subject.id, createdById: user.id,
      reviewStatus: 'approved', reviewVersion: 1, contentHash: 'a'.repeat(64),
    } })
    const question2 = await prisma.question.create({ data: {
      questionBankId: bank.id, type: 'choice', title: 'Question 2', content: { stem: 'Q2' }, correctAnswer: 'B',
      chapterId: lesson.id, knowledgePointId: knowledgePoint.id, gradeId: grade.id, subjectId: subject.id, createdById: user.id,
      reviewStatus: 'approved', reviewVersion: 1, contentHash: 'b'.repeat(64),
    } })
    const refs = [`question:${question1.id}`, `question:${question2.id}`]
    const outcome = {
      objectiveScore: '0/2', writtenReviewRequired: false,
      items: refs.map((questionRef, index) => ({ questionRef, status: 'incorrect', correctAnswer: index === 0 ? 'A' : 'B' })),
    }
    const currentAssessment = await prisma.learningAssessment.create({ data: {
      assessmentRef: `learning-assessment:${Date.now()}`,
      learnerId: user.id, lessonId: lesson.id, courseId: course.id, knowledgePointId: knowledgePoint.id, kind: 'post_class', state: 'completed',
      businessKey: `issue693-current-${suffix}`, selectionRef: `selection:${suffix}`,
      questionSnapshot: {
        policyVersion: 'learning-assessment.v1',
        questions: refs.map((questionRef, index) => ({ questionRef, type: 'choice', stem: `Question ${index + 1}`, options: [] })),
        grading: refs.map((questionRef, index) => ({ questionRef, kind: 'objective', correctAnswer: index === 0 ? 'A' : 'B' })),
      },
      answerSnapshot: refs.map((questionRef, index) => ({ questionRef, answer: index === 0 ? 'wrong-a' : 'wrong-b' })),
      outcomeSnapshot: outcome, completedAt: new Date(), stateVersion: 2,
    } })
    const otherAssessment = await prisma.learningAssessment.create({ data: {
      assessmentRef: `learning-assessment:${Date.now() + 1}`,
      learnerId: user.id, lessonId: lesson.id, courseId: course.id, kind: 'post_class', state: 'completed',
      businessKey: `issue693-other-${suffix}`, questionSnapshot: { questions: [] },
      outcomeSnapshot: { objectiveScore: '0/0', writtenReviewRequired: false, items: [] }, completedAt: new Date(0),
    } })
    await prisma.lessonFiveStepLearning.create({ data: {
      learnerId: user.id, courseId: course.id, lessonId: lesson.id, attempt: 1, state: 'active', currentStep: 4, revision: 4,
    } })
    await Promise.all([
      ensurePostClassWrongQuestions(prisma as any, user.id, currentAssessment.assessmentRef, outcome.items),
      ensurePostClassWrongQuestions(prisma as any, user.id, currentAssessment.assessmentRef, outcome.items),
    ])
    const concurrentRows = await prisma.wrongQuestion.findMany({ where: { userId: user.id }, orderBy: { questionId: 'asc' } })
    assert.deepEqual(concurrentRows.map(row => row.questionId), [question1.id, question2.id])
    assert.deepEqual(concurrentRows.map(row => row.wrongCount), [1, 1])
    assert.equal((await prisma.wrongQuestionBookRevision.findUniqueOrThrow({ where: { userId: user.id } })).revision, 1)
    await prisma.wrongQuestion.deleteMany({ where: { userId: user.id } })
    await prisma.wrongQuestionBookRevision.delete({ where: { userId: user.id } })
    await prisma.wrongQuestion.createMany({ data: [
      { userId: user.id, questionId: question1.id, sourceType: 'learning_assessment', sourceId: currentAssessment.id, userAnswer: 'x', correctAnswer: 'A', correctionStatus: 'resolved', resolvedAt: new Date(), stateVersion: 1, errorOccurrenceCount: 1, lastOccurredAt: new Date(), sourceVersion: 'c'.repeat(64), sourceContextRef: currentAssessment.assessmentRef, sourceContentVersion: 'd'.repeat(64) },
      { userId: user.id, questionId: question2.id, sourceType: 'learning_assessment', sourceId: otherAssessment.id, userAnswer: 'y', correctAnswer: 'B', correctionStatus: 'resolved', resolvedAt: new Date(), stateVersion: 1, errorOccurrenceCount: 1, lastOccurredAt: new Date(), sourceVersion: 'e'.repeat(64), sourceContextRef: otherAssessment.assessmentRef, sourceContentVersion: 'f'.repeat(64) },
    ] })

    const handler = new LessonFiveStepProgressHandler(new PrismaLessonFiveStepStore(prisma))
    const command = { learnerId: user.id, lessonId: lesson.id, step: 4 as const, expectedRevision: 4 }
    await assert.rejects(() => handler.completeStep(command), (error: any) => {
      assert.equal(error.code, 'invalid_state')
      assert.deepEqual(error.details?.unresolvedQuestionIds, [question2.id])
      return true
    })
    const projection = await handler.readSafeProjection({ learnerId: user.id, lessonId: lesson.id })
    assert.equal(projection.postClass.unresolvedCorrectionCount, 1)

    const assessmentHandler = new LearningAssessmentHandler(new PrismaLearningAssessmentStore(prisma), {} as any)
    const replay = await assessmentHandler.submit({
      learnerRef: `student:${user.id}`,
      assessmentRef: currentAssessment.assessmentRef,
      answers: refs.map(questionRef => ({ questionRef, answer: 'must-not-overwrite' })),
    })
    assert.equal(replay.objectiveScore, '0/2')
    const afterReplay = await prisma.learningAssessment.findUniqueOrThrow({ where: { id: currentAssessment.id } })
    assert.deepEqual(afterReplay.answerSnapshot, currentAssessment.answerSnapshot)
    assert.equal(afterReplay.stateVersion, 2)

    await ensurePostClassWrongQuestions(prisma as any, user.id, currentAssessment.assessmentRef, outcome.items)
    const repaired = await prisma.wrongQuestion.findUniqueOrThrow({
      where: { userId_questionId: { userId: user.id, questionId: question2.id } },
    })
    assert.equal(repaired.sourceId, currentAssessment.id)
    assert.equal(repaired.correctionStatus, 'pending')
    assert.equal(repaired.resolvedAt, null)
    assert.equal(repaired.stateVersion, 2)
    assert.equal(repaired.errorOccurrenceCount, 2)
    assert.match(repaired.sourceVersion ?? '', /^[a-f0-9]{64}$/)
    const lifecycle = new PrismaWrongQuestionLifecycleProcessor(createPrismaWrongQuestionLifecycleStore(prisma))
    const pending = await lifecycle.read({ actorRef: `student:${user.id}`, wrongQuestionRef: `wrong-question:${repaired.id}` })
    assert.equal(pending.status, 'pending')
    const resolved = await lifecycle.recordCorrection({
      learnerRef: `student:${user.id}`,
      wrongQuestionRef: `wrong-question:${repaired.id}`,
      expectedSourceVersion: pending.sourceVersion,
      expectedStateVersion: pending.stateVersion,
      correct: true,
      reviewRef: '9'.repeat(64),
      idempotencyKey: `issue693-correction-${suffix}`,
      occurredAt: new Date().toISOString(),
    })
    assert.equal(resolved.status, 'resolved')
    const completed = await handler.completeStep(command)
    assert.equal(completed.currentStep, 5)
    assert.equal(completed.revision, 5)
  } finally {
    await prisma.$disconnect()
  }
})

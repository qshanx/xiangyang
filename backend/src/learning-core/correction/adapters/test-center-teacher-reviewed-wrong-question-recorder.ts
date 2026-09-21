import { createHash } from 'node:crypto'
import type { Prisma } from '@prisma/client'

type ReviewedQuestion = { id: string; questionId: number; answer: string }

/**
 * Learning-core owns the canonical wrong-question record. The test center may
 * call this adapter only after a teacher has reviewed every final score and
 * explicitly published the student's result.
 */
export async function recordTeacherReviewedTestCenterWrongQuestion(
  tx: Prisma.TransactionClient,
  input: {
    attemptId: string
    attemptRevision: number
    studentId: number
    question: ReviewedQuestion
    answer?: { text: string; imageIds: string[] }
    reviewComment: string
  },
) {
  const { attemptId, attemptRevision, studentId, question, answer, reviewComment } = input
  const sourceVersion = createHash('sha256').update(`${attemptId}:${question.id}:${attemptRevision}`).digest('hex')
  const sourceContentVersion = createHash('sha256').update(JSON.stringify(question)).digest('hex')
  const userAnswer = answer?.text || (answer?.imageIds.length ? '手写作答，请查看测试结果原图' : '未作答')
  await tx.wrongQuestion.upsert({
    where: { userId_questionId: { userId: studentId, questionId: question.questionId } },
    create: {
      userId: studentId,
      questionId: question.questionId,
      sourceType: 'test_center',
      sourceContextRef: `test-attempt:${attemptId}`,
      sourceVersion,
      sourceContentVersion,
      userAnswer,
      correctAnswer: question.answer,
      errorReason: '测试未得满分',
      errorReasonDetail: reviewComment,
      correctionStatus: 'pending',
      stateVersion: 1,
      errorOccurrenceCount: 1,
      lastOccurredAt: new Date(),
      lastWrongAt: new Date(),
    },
    update: {
      wrongCount: { increment: 1 },
      errorOccurrenceCount: { increment: 1 },
      isMastered: 0,
      resolvedAt: null,
      correctionStatus: 'pending',
      stateVersion: { increment: 1 },
      sourceContextRef: `test-attempt:${attemptId}`,
      sourceVersion,
      sourceContentVersion,
      userAnswer: answer?.text || '手写作答或未作答，请查看测试结果',
      errorReasonDetail: reviewComment,
      lastWrongAt: new Date(),
      lastOccurredAt: new Date(),
    },
  })
}

export function bumpTeacherReviewedWrongQuestionBookRevision(tx: Prisma.TransactionClient, studentId: number) {
  return tx.wrongQuestionBookRevision.upsert({
    where: { userId: studentId },
    create: { userId: studentId, revision: 1 },
    update: { revision: { increment: 1 } },
  })
}

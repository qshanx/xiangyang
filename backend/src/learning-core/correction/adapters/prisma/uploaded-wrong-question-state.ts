import { Prisma } from '@prisma/client'
import { withProgressHistory } from '../../implementation/wrong-question-progress-history'

type Store = Pick<Prisma.TransactionClient, 'wrongQuestion'>
type OwnedQuestion = { id: number; userId: number }
type CoachingChange = { expected: Prisma.JsonValue | null; next: Prisma.InputJsonValue }

export function createUploadedWrongQuestion(store: Store, input: {
  userId: number; questionId: number; userAnswer: string; correctAnswer: string
  errorReason: string; remediation: string; analysis: string; difficulty: number
  sourceVersion: string; sourceContextRef?: string; card: Prisma.InputJsonValue; coaching: Prisma.InputJsonValue
}) {
  const now = new Date()
  return store.wrongQuestion.create({ data: {
    userId: input.userId, questionId: input.questionId, sourceType: 'student_upload',
    userAnswer: input.userAnswer, correctAnswer: input.correctAnswer,
    errorReason: input.errorReason.slice(0, 50),
    errorReasonDetail: `${input.remediation}\n\n${input.analysis}`.slice(0, 20_000),
    difficulty: input.difficulty, wrongCount: 1, isMastered: 0, lastWrongAt: now,
    correctionStatus: 'pending', stateVersion: 1, errorOccurrenceCount: 1, lastOccurredAt: now,
    ...(input.sourceContextRef ? { sourceContextRef: input.sourceContextRef } : {}),
    sourceVersion: input.sourceVersion, sourceContentVersion: input.sourceVersion,
    uploadCoachCard: input.card, coachingState: withProgressHistory(null, input.coaching, { created: true, now }),
  } })
}

/** Private persistence boundary for the already-authorized upload coach.
 * Callers supply their existing transaction so training claims and corrections
 * commit together. Every transition remains scoped to the learner.
 */
export async function saveUploadedCoaching(store: Store, question: OwnedQuestion, change: CoachingChange) {
  const coachingState = withProgressHistory(change.expected, change.next)
  const result = await store.wrongQuestion.updateMany({
    where: { ...question, coachingState: { equals: change.expected ?? Prisma.DbNull } },
    data: { coachingState },
  })
  return { ...result, coachingState }
}

export async function recordUploadedPracticeResult(
  store: Store,
  question: OwnedQuestion,
  result: { correct: boolean; fiveQuestionTraining: boolean; coaching?: CoachingChange },
) {
  const data = {
    wrongCount: result.correct ? 0 : 1,
    isMastered: result.fiveQuestionTraining && result.correct ? 1 : 0,
    masteredAt: result.fiveQuestionTraining && result.correct ? new Date() : null,
    correctionStatus: result.correct ? 'resolved' : 'pending',
    resolvedAt: result.correct ? new Date() : null,
  }
  if (result.coaching) {
    return store.wrongQuestion.updateMany({
      where: { ...question, coachingState: { equals: result.coaching.expected ?? Prisma.DbNull } },
      data: { ...data, coachingState: withProgressHistory(result.coaching.expected, result.coaching.next, { passed: result.correct }) },
    })
  }
  await store.wrongQuestion.update({ where: question, data })
  return { count: 1 }
}

export function saveUploadedCoachCard(store: Store, question: OwnedQuestion, card: Prisma.InputJsonValue) {
  return store.wrongQuestion.update({ where: question, data: { uploadCoachCard: card } })
}

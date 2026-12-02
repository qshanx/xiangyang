import { Prisma } from '@prisma/client'
import type { z } from 'zod'
import { type answersSchema, type gradesSchema, questionSchema, type TestQuestion, testQuestionContentHash } from './test-center.domain'

/**
 * Records first publication only, within the existing Test Center transaction.
 * Older attempts without verifiable frozen content can still be published.
 */
export async function recordPublishedTestCenterAttempts(
  tx: Prisma.TransactionClient,
  input: {
    attempt: {
      id: string
      studentId: number
      submittedAt: Date | null
      task: { version: { paperId: string; revision: number } }
    }
    questions: TestQuestion[]
    answers: z.infer<typeof answersSchema>
    grades: z.infer<typeof gradesSchema>
    reviewedAt: Date
  },
): Promise<number> {
  const { id, studentId, submittedAt, task } = input.attempt
  if (!submittedAt || submittedAt > input.reviewedAt) return 0

  const questionIds = input.questions.flatMap(({ questionId }) =>
    questionId && Number.isSafeInteger(questionId) && questionId > 0 ? [questionId] : [],
  )
  if (!questionIds.length) return 0

  const records = await tx.question.findMany({
    where: { id: { in: questionIds }, origin: 'test_center' },
    select: { id: true, sourceRef: true, contentVersion: true, contentHash: true, content: true },
  })
  const byQuestionId = new Map(records.map(record => [record.id, record]))
  const answers = new Map(input.answers.map(answer => [answer.questionId, answer]))
  const grades = new Map(input.grades.map(grade => [grade.questionId, grade]))
  const facts: Prisma.LearnerQuestionAttemptCreateManyInput[] = []
  for (const snapshot of input.questions) {
    const record = snapshot.questionId && byQuestionId.get(snapshot.questionId)
    const grade = grades.get(snapshot.id)
    if (!record || !grade || record.contentVersion !== 1 || !record.contentHash) continue
    if (record.sourceRef !== `test:${task.version.paperId}:${task.version.revision}:${snapshot.id}`) continue

    // Reparse the JSONB copies in their original field order before verifying
    // the hash. The published snapshot replaces the draft's optional bank ID.
    const authored = questionSchema.safeParse(record.content)
    const frozen = questionSchema.safeParse(snapshot)
    if (!authored.success || !frozen.success || testQuestionContentHash(authored.data) !== record.contentHash) continue
    const authoredSnapshot = { ...authored.data, questionId: record.id }
    if (testQuestionContentHash(authoredSnapshot) !== testQuestionContentHash(frozen.data)) continue

    const answer = answers.get(snapshot.id)
    facts.push({
      attemptRef: `test-attempt:${id}:question:${snapshot.id}`,
      sourceType: 'test_center',
      sourceRef: `test_center:${id}`,
      learnerId: studentId,
      questionId: record.id,
      questionContentVersion: record.contentVersion,
      questionContentHash: record.contentHash,
      submittedAnswer: answer ? { text: answer.text, imageIds: answer.imageIds } : Prisma.JsonNull,
      outcome: grade.earnedCenti === snapshot.maxCenti ? 'correct' : grade.earnedCenti === 0 ? 'incorrect' : 'partial',
      earnedScore: new Prisma.Decimal(grade.earnedCenti).div(100),
      maxScore: new Prisma.Decimal(snapshot.maxCenti).div(100),
      knowledgePointCount: 0,
      submittedAt,
      gradedAt: input.reviewedAt,
    })
  }
  if (!facts.length) return 0
  return (await tx.learnerQuestionAttempt.createMany({ data: facts })).count
}

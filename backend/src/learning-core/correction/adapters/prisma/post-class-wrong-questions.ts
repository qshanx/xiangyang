import type { Prisma } from '@prisma/client'

/** Trusted assessment results enter the correction owner before reflection unlocks. */
export async function ensurePostClassWrongQuestions(prisma: Pick<Prisma.TransactionClient, 'learningAssessment' | 'wrongQuestion'>, learnerId: number, assessmentRef: string, items: Array<{ questionRef: string; status: string; correctAnswer?: string }>) {
  const incorrect = items.filter(item => item.status === 'incorrect')
  if (!incorrect.length) return
  const row = await prisma.learningAssessment.findFirst({ where: { learnerId, assessmentRef }, select: { id: true, kind: true, answerSnapshot: true } })
  if (!row || row.kind !== 'post_class') return
  const answers = new Map((Array.isArray(row.answerSnapshot) ? row.answerSnapshot as Array<{ questionRef: string; answer: string }> : []).map(answer => [answer.questionRef, answer.answer]))
  for (const item of incorrect) {
    const questionId = Number(/^question:([1-9]\d*)$/.exec(item.questionRef)?.[1] ?? 0)
    if (!questionId) continue
    const existing = await prisma.wrongQuestion.findFirst({ where: { userId: learnerId, questionId, sourceType: 'learning_assessment', sourceId: row.id }, select: { id: true } })
    if (existing) continue
    await prisma.wrongQuestion.create({ data: {
      userId: learnerId,
      questionId,
      sourceType: 'learning_assessment',
      sourceId: row.id,
      userAnswer: answers.get(item.questionRef) ?? '',
      correctAnswer: item.correctAnswer ?? '',
      wrongCount: 1,
      isMastered: 0,
      correctionStatus: 'pending',
      lastWrongAt: new Date(),
    } })
  }
}

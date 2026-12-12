import { z } from 'zod'

const frozenQuestions = z.object({
  questions: z.array(z.object({
    id: z.string().uuid(),
    questionId: z.number().int().positive().optional(),
    maxCenti: z.number().int().positive(),
    type: z.enum(['single', 'multiple', 'boolean', 'blank', 'written']),
    answer: z.string(),
    analysis: z.string().default(''),
  })).min(1),
})
const publishedGrades = z.array(z.object({
  questionId: z.string().uuid(),
  earnedCenti: z.number().int().nonnegative(),
}))

/** Scope comes from the frozen paper and the first published grades, never from a mutable wrong-book source. */
export function readTestCenterFrozenQuestions(snapshot: unknown) {
  const parsed = frozenQuestions.safeParse(snapshot)
  if (!parsed.success) return null
  const { questions } = parsed.data
  return new Set(questions.map(question => question.id)).size === questions.length ? questions : null
}

export type TestCenterCorrectionQuestion = NonNullable<ReturnType<typeof readTestCenterFrozenQuestions>>[number]

export function normalizeFrozenCorrectionAnswer(question: TestCenterCorrectionQuestion, answer: string): string {
  const normalized = answer.normalize('NFKC').trim()
  if (question.type === 'blank' || question.type === 'written') return normalized
  const labels = normalized.toUpperCase()
  if (question.type !== 'multiple') return labels
  return [...new Set(labels.split(/[,，、\s]+/).filter(Boolean))].sort().join(',')
}

export function readTestCenterRequiredCorrections(
  questions: ReturnType<typeof readTestCenterFrozenQuestions>,
  finalGrades: unknown,
) {
  if (!questions) return null
  const parsed = publishedGrades.safeParse(finalGrades)
  if (!parsed.success || parsed.data.length !== questions.length) return null
  const scores = new Map(parsed.data.map(grade => [grade.questionId, grade.earnedCenti]))
  if (scores.size !== questions.length || questions.some(question => {
    const earnedCenti = scores.get(question.id)
    return earnedCenti === undefined || earnedCenti > question.maxCenti
  })) return null
  return questions.filter(question => scores.get(question.id)! < question.maxCenti)
}

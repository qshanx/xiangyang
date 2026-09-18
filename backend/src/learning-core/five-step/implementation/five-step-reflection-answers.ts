export type FiveStepReflectionAnswers = { stuckPoints: string; errorPatterns: string; nextAction: string }

/** Card existence is not evidence that the student's answers were persisted. */
export function hasCompleteFiveStepReflectionAnswers(value: unknown): value is FiveStepReflectionAnswers {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const answers = value as Record<string, unknown>
  return ['stuckPoints', 'errorPatterns', 'nextAction'].every(key =>
    typeof answers[key] === 'string' && answers[key].trim().length > 0 && answers[key].length <= 2_000,
  )
}

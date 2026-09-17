/** Valid persisted answers, rather than a template row, are five-step evidence. */
export function hasCompleteLessonReflectionAnswers(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const answers = value as Record<string, unknown>
  return ['stuckPoints', 'errorPatterns', 'nextAction'].every(key =>
    Object.prototype.hasOwnProperty.call(answers, key)
    && typeof answers[key] === 'string'
    && (answers[key] as string).trim().length > 0
    && (answers[key] as string).length <= 2_000,
  )
}

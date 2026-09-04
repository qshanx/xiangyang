export type WrittenResponseScoringCriterion = {
  criterion: string
  points: number
}

export type WrittenResponseContent = {
  scoringRubric: WrittenResponseScoringCriterion[]
}

/**
 * The import contract for a subjective question. Reference answer and full
 * analysis remain in the existing Question fields; this JSON stores only the
 * auditable scoring criteria used by later manual or rule-based grading.
 */
export function isWrittenResponseContent(value: unknown): value is WrittenResponseContent {
  if (!plainObject(value) || Object.keys(value).length !== 1 || !Array.isArray(value.scoringRubric)
    || value.scoringRubric.length < 1 || value.scoringRubric.length > 20) return false
  return value.scoringRubric.every(item => (
    plainObject(item)
    && Object.keys(item).length === 2
    && typeof item.criterion === 'string'
    && item.criterion.trim().length > 0
    && item.criterion.length <= 2_000
    && typeof item.points === 'number'
    && Number.isSafeInteger(item.points)
    && item.points >= 1
    && item.points <= 1_000
  ))
}

function plainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype
}

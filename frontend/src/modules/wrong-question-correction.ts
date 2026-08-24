export type WrongQuestionView = Record<string, unknown> & {
  isResolved: boolean
}

export type CorrectionResult = Record<string, unknown> & {
  resolved: boolean
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function invalidResponse(): never {
  throw new Error('wrong_question_invalid_response')
}

export function toWrongQuestionView(value: unknown): WrongQuestionView {
  if (!isRecord(value) || typeof value.resolved !== 'boolean') invalidResponse()

  const { isMastered: _legacyMastery, resolved, ...question } = value
  return { ...question, isResolved: resolved }
}

export function toCorrectionResult(value: unknown): CorrectionResult {
  if (!isRecord(value)) invalidResponse()

  let resolved: boolean
  if ('resolved' in value) {
    if (typeof value.resolved !== 'boolean') invalidResponse()
    resolved = value.resolved
  } else if (value.isMastered === 0 || value.isMastered === 1) {
    resolved = value.isMastered === 1
  } else {
    invalidResponse()
  }

  const { isMastered: _legacyMastery, ...result } = value
  return { ...result, resolved }
}

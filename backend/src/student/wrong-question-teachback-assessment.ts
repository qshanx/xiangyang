export const TEACH_BACK_PROTOCOL_VERSION = 'wrong-question-teachback.v2'
export const TEACH_BACK_QUOTE_KEYS = ['stepsQuote', 'reasonQuote', 'correctionQuote'] as const

export type WrongQuestionTeachBack = {
  verdict: 'ready' | 'incomplete' | 'incorrect'
  stepsQuote: string
  reasonQuote: string
  correctionQuote: string
  gap: string
}

// Source validation is not a semantic grader: the model still evaluates correctness.
export function readTeachBack(value: unknown, responses: string[]):
  { ok: true; assessment: WrongQuestionTeachBack } | { ok: false; reason: string } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, reason: 'assessment_missing' }
  const item = value as Record<string, unknown>
  if (typeof item.verdict !== 'string' || !['ready', 'incomplete', 'incorrect'].includes(item.verdict)
    || ![...TEACH_BACK_QUOTE_KEYS, 'gap'].every(key => typeof item[key] === 'string' && (item[key] as string).length <= 1000)) {
    return { ok: false, reason: 'assessment_format' }
  }
  const assessment: WrongQuestionTeachBack = {
    verdict: item.verdict as WrongQuestionTeachBack['verdict'],
    stepsQuote: (item.stepsQuote as string).trim(), reasonQuote: (item.reasonQuote as string).trim(),
    correctionQuote: (item.correctionQuote as string).trim(), gap: (item.gap as string).trim(),
  }
  if (TEACH_BACK_QUOTE_KEYS.some(key => assessment[key] && !responses.some(text => text.includes(assessment[key])))) {
    return { ok: false, reason: 'assessment_quote_source' }
  }
  if (assessment.verdict === 'ready') {
    if (TEACH_BACK_QUOTE_KEYS.some(key => !assessment[key]) || assessment.gap) return { ok: false, reason: 'assessment_ready_evidence' }
  } else if (!assessment.gap) return { ok: false, reason: 'assessment_gap_missing' }
  return { ok: true, assessment }
}

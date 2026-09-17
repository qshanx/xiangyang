import { LearningCoreError } from '../../public/v1'
import type { CompletedAssessmentEvidence, WrongQuestionResolution } from './lesson-five-step-store.port'

/** Shared by the transition gate and its privacy-safe progress projection. */
export function postClassCompletionEvidence(assessment: CompletedAssessmentEvidence): {
  pendingRubricReview: boolean
  incorrectQuestionIds: number[]
} {
  const invalid = (): never => { throw new LearningCoreError('invalid_state', '课后小测结果证据不完整，暂不能确认完成') }
  const outcome = assessment.outcome
  const refs = assessment.questionRefs
  if (!outcome || typeof outcome !== 'object' || typeof outcome.writtenReviewRequired !== 'boolean'
    || !Array.isArray(refs) || refs.length === 0 || !Array.isArray(outcome.items)
    || outcome.items.length !== refs.length) return invalid()
  const questionIds = new Map<string, number>()
  for (const ref of refs) {
    const id = typeof ref === 'string' ? Number(/^question:([1-9]\d*)$/.exec(ref)?.[1]) : NaN
    if (!Number.isSafeInteger(id) || id < 1 || questionIds.has(ref)) return invalid()
    questionIds.set(ref, id)
  }
  const seen = new Set<string>()
  const incorrectQuestionIds: number[] = []
  let pendingRubricReview = outcome.writtenReviewRequired
  for (const item of outcome.items) {
    if (!item || typeof item !== 'object' || !questionIds.has(item.questionRef) || seen.has(item.questionRef)
      || !['correct', 'incorrect', 'pending_rubric_review'].includes(item.status)) return invalid()
    seen.add(item.questionRef)
    if (item.status === 'incorrect') incorrectQuestionIds.push(questionIds.get(item.questionRef)!)
    if (item.status === 'pending_rubric_review') pendingRubricReview = true
  }
  return { pendingRubricReview, incorrectQuestionIds }
}

/** An omitted/ambiguous row is not positive evidence of a resolved obligation. */
export function unresolvedCorrectionIds(requiredIds: number[], resolutions: WrongQuestionResolution[]): number[] {
  return [...new Set(requiredIds)].filter(questionId => {
    const matches = resolutions.filter(item => item.questionId === questionId)
    return matches.length !== 1 || matches[0].resolved !== true
  })
}

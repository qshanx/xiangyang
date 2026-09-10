export const FIVE_STEP_SUMMARY = Symbol('FIVE_STEP_SUMMARY')
type FiveStepStepStatus = 'pending' | 'in_progress' | 'completed' | 'not_applicable'
export type FiveStepSafeProjection = {
  lessonRef: string
  lessonTitle: string
  attempt: number
  state: 'active' | 'completed'
  currentStep: number
  currentStepTitle: string
  nextAction: string
  lastTransitionAt: string
  completedAt: string | null
  preClass: { status: FiveStepStepStatus; objectiveScore: string | null }
  postClass: { status: FiveStepStepStatus; objectiveScore: string | null; pendingRubricReview: boolean; unresolvedCorrectionCount: number }
}

/** Callers must authorize learner_insight.read before reading this safe projection. */
export interface FiveStepSummary {
  readSafeProjection(input: { learnerId: number; lessonId: number }): Promise<FiveStepSafeProjection>
}

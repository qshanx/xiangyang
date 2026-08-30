import type { ReviewedQuestionPresentation } from '../content/public/v1/question-supply.interface'

export type TaskBoundTargetedPracticeStage =
  | 'first_five'
  | 'awaiting_recheck'
  | 'last_three'
  | 'completion_recovery'
  | 'completed'

/** The recovered identity is private: callers receive only the safe projection built from it. */
export type RecoveredReinforcementCycle = {
  taskRef: string
  practiceTaskRef: string
  retestTaskRef?: string
  selectionRef: string
  selectionBusinessKey: string
  lessonRef: string
  chapterRef: string
  knowledgePointRef: string
  /** Opaque revision of the persisted task/selection/plan/evidence recovery chain. */
  sourceRevision: string
  stage: TaskBoundTargetedPracticeStage
  items: ReviewedQuestionPresentation[]
  /** Recovery-only evidence links. They never cross the LearningUnit public seam. */
  practiceEvidenceRef?: string
  scheduleEvidenceRef?: string
  recheckEvidenceRef?: string
  recheckCorrect?: number
}

export interface ReinforcementCycleRecoverySource {
  recover(input: { learnerRef: string; taskRef: string; occurredAt: string }): Promise<RecoveredReinforcementCycle>
}

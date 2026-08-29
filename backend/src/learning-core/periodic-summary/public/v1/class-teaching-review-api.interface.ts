import type { LearningAccessContext } from '../../../access/public/v1'

export type ClassTeachingReviewSelector =
  | { type: 'week'; anchorDate: string }
  | { type: 'month'; yearMonth: string }
  | { type: 'stage'; startDate: string; endDate: string }

export type ClassTeachingReviewGenerateCommand = {
  actor: { actorId: string; role: 'teacher' }
  classRef: string
  selector: ClassTeachingReviewSelector
  context: LearningAccessContext & { idempotencyKey: string }
}

export type ClassTeachingReviewJobReceipt = { jobRef: string; status: 'pending' | 'processing' | 'completed' | 'failed'; reviewRef?: string }
export type ClassTeachingReviewSummaryView = { reviewRef: string; localStart: string; localEnd: string; timezone: string; revision: number; revisedFromRef?: string; summary: { schemaVersion: 1; reducerVersion: number; roster: { count: number; coveredCount: number; insufficientDataCount: number }; learning: { activityCount: number; contentCoverageCount: number; knowledgePointCoverageCount: number }; tasks: { completedCount: number; pendingCount: number; skippedCount: number; totalCount: number; cohortAtClose?: { denominator: number; completedEarly: number; completedOnTime: number; completedLateInPeriod: number; pendingAtClose: number; skipped: number }; effectAtClose?: { denominator: number; notMeasurable: number; pending: number; inProgress: number; needsReinforcement: number; verifiedEffective: number; incompleteFollowUp: number; notApplicable: number; temporarilyUnavailable: number } } } }

export interface ClassTeachingReviewApi {
  generate(command: ClassTeachingReviewGenerateCommand): Promise<ClassTeachingReviewJobReceipt>
  latest(input: { actor: { actorId: string; role: 'teacher' }; classRef: string; context: LearningAccessContext }): Promise<ClassTeachingReviewSummaryView | null>
  history(input: { actor: { actorId: string; role: 'teacher' }; classRef: string; context: LearningAccessContext }): Promise<ClassTeachingReviewSummaryView[]>
}

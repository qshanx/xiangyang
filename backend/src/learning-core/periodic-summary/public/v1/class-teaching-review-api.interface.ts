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
export type ClassTeachingReviewAggregateSuggestionCandidate = { actionType: 'needs_reinforcement' | 'incomplete_follow_up'; evidence: { numerator: number; denominator: number } }
export type ClassTeachingReviewKnowledgePointTargetView = { knowledgePointRef: string; displayName: string; effectAtClose: { denominator: number; notMeasurable: number; pending: number; inProgress: number; needsReinforcement: number; verifiedEffective: number; incompleteFollowUp: number; notApplicable: number; temporarilyUnavailable: number } }
export type ClassTeachingReviewKnowledgePointSuggestionCandidate = ClassTeachingReviewAggregateSuggestionCandidate & { knowledgePointRef: string; displayName: string }
export type ClassTeachingReviewSuggestionCandidate = ClassTeachingReviewAggregateSuggestionCandidate | ClassTeachingReviewKnowledgePointSuggestionCandidate
export type ClassTeachingReviewDetailView = ClassTeachingReviewSummaryView & { metadata: { generatedAt: string; inputCompleteness: { rosterCount: number; coveredLearnerCount: number; insufficientDataCount: number }; knowledgePointTargets: ClassTeachingReviewKnowledgePointTargetView[]; suggestionCandidates: ClassTeachingReviewSuggestionCandidate[] } }
export type ClassTeachingReviewReadJobQuery = { actor: { actorId: string; role: 'teacher' }; jobRef: string; context: LearningAccessContext }
export type ClassTeachingReviewDetailQuery = { actor: { actorId: string; role: 'teacher' }; classRef: string; reviewRef: string; context: LearningAccessContext }
export type ClassTeachingReviewPeriodReadQuery = { actor: { actorId: string; role: 'teacher' }; classRef: string; selector: Extract<ClassTeachingReviewSelector, { type: 'week' | 'month' }>; context: LearningAccessContext }

export interface ClassTeachingReviewApi {
  generate(command: ClassTeachingReviewGenerateCommand): Promise<ClassTeachingReviewJobReceipt>
  latest(input: { actor: { actorId: string; role: 'teacher' }; classRef: string; context: LearningAccessContext }): Promise<ClassTeachingReviewSummaryView | null>
  history(input: { actor: { actorId: string; role: 'teacher' }; classRef: string; context: LearningAccessContext }): Promise<ClassTeachingReviewSummaryView[]>
  readPeriod(input: ClassTeachingReviewPeriodReadQuery): Promise<ClassTeachingReviewSummaryView | null>
  readJob(input: ClassTeachingReviewReadJobQuery): Promise<ClassTeachingReviewJobReceipt>
  readReview(input: ClassTeachingReviewDetailQuery): Promise<ClassTeachingReviewDetailView>
  readRevisions(input: ClassTeachingReviewDetailQuery): Promise<ClassTeachingReviewDetailView[]>
}

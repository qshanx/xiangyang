import type { ActorContext } from '../../../public/v1/learning-unit.interface'
import type { InstructorTeachingScope, LearningAccessContext } from '../../../access/public/v1'
import type { LearnerDashboardData } from './learner-dashboard-projection'
import type { LearnerStudyAnalysisData } from './learner-study-analysis-projection'
import type { LearnerPracticeItem, LearnerPracticeKind } from './learner-practice-projection'
import type { LearnerSyncPracticeCourse } from './learner-sync-practice-projection'
import type { GuardianWrongQuestionSummary } from './guardian-wrong-question-summary-projection'
import type { ClassTeachingReviewDetailView, ClassTeachingReviewJobReceipt, ClassTeachingReviewSummaryView } from '../../../periodic-summary/public/v1/class-teaching-review-api.interface'

export type PeriodicSummaryProjectionAudience = 'student' | 'guardian' | 'teacher'
export type PeriodicSummaryType = 'stage' | 'week' | 'month'
export type PeriodicSummaryHistoryProjectionQuery = {
  view: 'periodic_learning_summary_history'
  actor: ActorContext
  learnerRef: string
  type: PeriodicSummaryType
  cursor?: string
  limit?: number
  context: LearningAccessContext
}
export type PeriodicSummaryDetailProjectionQuery = {
  view: 'periodic_learning_summary_detail'
  actor: ActorContext
  learnerRef: string
  summaryRef: string
  context: LearningAccessContext
}
export type PeriodicSummaryRevisionsProjectionQuery = {
  view: 'periodic_learning_summary_revisions'
  actor: ActorContext
  learnerRef: string
  summaryRef: string
  context: LearningAccessContext
}

export type LearningProjectionStage =
  | 'insufficient_data'
  | 'needs_reinforcement'
  | 'awaiting_teachback'
  | 'initial_mastery'
  | 'stable_mastery'

export type IndividualProjectionQuery = {
  view: 'learner_insight'
  actor: ActorContext
  learnerRef: string
  context: LearningAccessContext
}

export type LearnerDashboardProjectionQuery = {
  view: 'learner_dashboard'
  actor: ActorContext
  learnerRef: string
  context: LearningAccessContext
}

export type LearnerStudyAnalysisProjectionQuery = {
  view: 'learner_study_analysis'
  actor: ActorContext
  learnerRef: string
  context: LearningAccessContext
}

export type LearnerPracticeProjectionQuery = {
  view: 'learner_practice'
  kind: LearnerPracticeKind
  actor: ActorContext
  learnerRef: string
  context: LearningAccessContext
}

export type LearnerSyncPracticeProjectionQuery = {
  view: 'learner_sync_practice'
  actor: ActorContext
  learnerRef: string
  context: LearningAccessContext
}

/** Minimal read-only activity timeline. Persistent identity/indexing waits for the #45 migration. */
export type LearnerActivityTimelineProjectionQuery = {
  view: 'learner_activity_timeline'
  actor: ActorContext
  learnerRef: string
  filter: 'all' | 'practice'
  from?: string
  until?: string
  cursor?: string
  limit?: number
  context: LearningAccessContext
}

/** Minimal calendar slice; the calendar policy remains the only local-date owner. */
export type LearnerActivityCalendarProjectionQuery = {
  view: 'learner_activity_calendar'
  actor: ActorContext
  learnerRef: string
  month: string
  context: LearningAccessContext
}

/** The activity reference is an opaque, encrypted short-lived demo continuation, not the #45 UUID identity. */
export type LearnerActivityDetailProjectionQuery = {
  view: 'learner_activity_detail'
  actor: ActorContext
  learnerRef: string
  activityRef: string
  context: LearningAccessContext
}

export type GuardianLearningOverviewProjectionQuery = {
  view: 'guardian_learning_overview'
  actor: ActorContext
  learnerRef: string
  context: LearningAccessContext
}

export type GuardianWrongQuestionSummaryProjectionQuery = {
  view: 'guardian_wrong_question_summary'
  actor: ActorContext
  learnerRef: string
  context: LearningAccessContext
}

export type TeacherWorklistProjectionQuery = {
  view: 'teacher_worklist'
  actor: ActorContext
  classRef: string
  context: LearningAccessContext
}

export type TeacherClassCourseProgressProjectionQuery = {
  view: 'teacher_class_course_progress'
  actor: ActorContext
  classRef: string
  context: LearningAccessContext
}

export type TeacherPreparationWorkspaceProjectionQuery = {
  view: 'teacher_preparation_workspace'
  actor: ActorContext
  classRef: string
  context: LearningAccessContext
}

type TeacherClassTeachingReviewProjectionBase = {
  actor: { actorId: string; role: 'teacher' }
  context: LearningAccessContext
}

export type TeacherClassTeachingReviewLatestProjectionQuery = TeacherClassTeachingReviewProjectionBase & {
  view: 'teacher_class_teaching_review_latest'
  classRef: string
}

export type TeacherClassTeachingReviewHistoryProjectionQuery = TeacherClassTeachingReviewProjectionBase & {
  view: 'teacher_class_teaching_review_history'
  classRef: string
}

export type TeacherClassTeachingReviewDetailProjectionQuery = TeacherClassTeachingReviewProjectionBase & {
  view: 'teacher_class_teaching_review_detail'
  classRef: string
  reviewRef: string
}

export type TeacherClassTeachingReviewRevisionsProjectionQuery = TeacherClassTeachingReviewProjectionBase & {
  view: 'teacher_class_teaching_review_revisions'
  classRef: string
  reviewRef: string
}

export type TeacherClassTeachingReviewJobProjectionQuery = TeacherClassTeachingReviewProjectionBase & {
  view: 'teacher_class_teaching_review_job'
  jobRef: string
}

/** Availability-only #95 teacher projection; learner, attempt, evidence, OCR, and scoring data never cross this seam. */
export type TeacherPaperBatchResultProjectionQuery = {
  view: 'teacher_paper_batch_result'
  actor: { actorId: string; role: 'teacher' }
  batchRef: string
  context: LearningAccessContext
}

export type LearnerAttentionTab = 'requires_response' | 'unread' | 'resolved'
export type LearnerAttentionSource = 'family_agreements' | 'collaboration' | 'periodic_reports' | 'parent_support'
export type LearnerAttentionCenterProjectionQuery = {
  view: 'learner_attention_center'
  actor: ActorContext
  learnerRef: string
  tab: LearnerAttentionTab
  source?: LearnerAttentionSource
  cursor?: string
  limit?: number
  context: LearningAccessContext
}

export type LearnerAttentionSummaryProjectionQuery = {
  view: 'learner_attention_summary'
  actor: ActorContext
  learnerRef: string
  context: LearningAccessContext
}

export type LearningProjectionQuery =
  | (Omit<GuardianWrongQuestionSummaryProjectionQuery, 'view'> & { view: 'guardian_progress_report'; dates?: import('./guardian-progress-report').GuardianReportDates })
  | (Omit<GuardianWrongQuestionSummaryProjectionQuery, 'view'> & { view: 'guardian_practice_report' })
  | IndividualProjectionQuery
  | LearnerDashboardProjectionQuery
  | LearnerStudyAnalysisProjectionQuery
  | LearnerPracticeProjectionQuery
  | LearnerSyncPracticeProjectionQuery
  | LearnerActivityTimelineProjectionQuery
  | LearnerActivityCalendarProjectionQuery
  | LearnerActivityDetailProjectionQuery
  | GuardianLearningOverviewProjectionQuery
  | GuardianWrongQuestionSummaryProjectionQuery
  | TeacherWorklistProjectionQuery
  | TeacherClassCourseProgressProjectionQuery
  | TeacherPreparationWorkspaceProjectionQuery
  | TeacherClassTeachingReviewLatestProjectionQuery
  | TeacherClassTeachingReviewHistoryProjectionQuery
  | TeacherClassTeachingReviewDetailProjectionQuery
  | TeacherClassTeachingReviewRevisionsProjectionQuery
  | TeacherClassTeachingReviewJobProjectionQuery
  | TeacherPaperBatchResultProjectionQuery
  | LearnerAttentionCenterProjectionQuery
  | LearnerAttentionSummaryProjectionQuery
  | PeriodicSummaryHistoryProjectionQuery
  | PeriodicSummaryDetailProjectionQuery
  | PeriodicSummaryRevisionsProjectionQuery

export type LearningProjectionActivity = {
  tutorAnswers: number
  assessmentSubmissions: number
  corrections: number
  teachbacks: number
  completedTasks: number
}

export type LearnerKnowledgePointProjection = {
  knowledgePointRef: string
  stage: LearningProjectionStage
  masteryIndex?: number | null
  masteryBand?: 'insufficient_data' | 'needs_foundation' | 'needs_consolidation' | 'initial_mastery' | 'stable_mastery'
  evidenceSummary?: {
    hasCurrentAssessment: boolean
    hasPassedTeachback: boolean
    hasStableRetest: boolean
  }
  evidenceCount: number
  assessmentSubmissions: number
  perfectAssessments: number
  corrections: number
  resolvedCorrections: number
  teachbacks: number
  passedTeachbacks: number
  lastObservedAt: string
}

type LearningProjectionBase = {
  view: 'learner_insight'
  learnerRef: string
  status: 'insufficient_data' | 'observed'
  sourceVersion: number
  asOf: string | null
  correlationId: string | null
  freshness: 'current' | 'updating'
  /** A legacy Insight without the Evidence fence must be rebuilt before scoring is trusted. */
  masteryStatus: 'current' | 'rebuild_required' | 'insufficient_data'
  accessAuditRef: string
  activity: LearningProjectionActivity
}

export type LearnerFullProjection = LearningProjectionBase & {
  scope: 'learner_full'
  knowledgePoints: LearnerKnowledgePointProjection[]
  evidenceRefs: string[]
}

export type LearnerDashboardProjection = {
  view: 'learner_dashboard'
  scope: 'learner_full'
  learnerRef: string
  accessAuditRef: string
  dashboard: LearnerDashboardData
}

export type LearnerStudyAnalysisProjection = {
  view: 'learner_study_analysis'
  scope: 'learner_full'
  learnerRef: string
  accessAuditRef: string
  analysis: LearnerStudyAnalysisData
}

export type LearnerPracticeProjection = {
  view: 'learner_practice'
  kind: LearnerPracticeKind
  scope: 'learner_full'
  learnerRef: string
  accessAuditRef: string
  items: LearnerPracticeItem[]
}

export type LearnerSyncPracticeProjection = {
  view: 'learner_sync_practice'
  scope: 'learner_full'
  learnerRef: string
  accessAuditRef: string
  courses: LearnerSyncPracticeCourse[]
}

export type LearnerActivityTimelineItem = {
  activityRef: string
  kind: 'ai_learning' | 'lesson' | 'practice' | 'correction' | 'teachback' | 'retest' | 'task' | 'other'
  occurredAt: string
  localDate: string
  title: string
  summary: string
  detailStatus: 'summary_only' | 'not_applicable'
}

export type LearnerActivityTimelineProjection = {
  view: 'learner_activity_timeline'
  scope: 'learner_full'
  learnerRef: string
  accessAuditRef: string
  timezone: string
  freshness: 'current'
  nextCursor?: string
  currentStreakDays?: number
  items: LearnerActivityTimelineItem[]
}

export type LearnerActivityCalendarItem = Pick<LearnerActivityTimelineItem,
  'kind' | 'occurredAt' | 'title' | 'summary' | 'detailStatus'
> & { activityRef: string }

export type LearnerActivityCalendarDay = {
  localDate: string
  activities: LearnerActivityCalendarItem[]
}

export type LearnerActivityCalendarProjection = {
  view: 'learner_activity_calendar'
  scope: 'learner_full'
  learnerRef: string
  accessAuditRef: string
  timezone: string
  freshness: 'current'
  month: string
  monthActiveDays: number
  currentStreakDays: number
  days: LearnerActivityCalendarDay[]
}

export type LearnerActivityDetailProjection = {
  view: 'learner_activity_detail'
  scope: 'learner_full'
  learnerRef: string
  accessAuditRef: string
  item: LearnerActivityCalendarItem & { localDate: string; detail: 'summary_only' | 'not_applicable' }
}

export type GuardianKnowledgePointProjection = Pick<
  LearnerKnowledgePointProjection,
  'knowledgePointRef' | 'stage' | 'masteryIndex' | 'masteryBand' | 'evidenceSummary' | 'lastObservedAt'
>

export type GuardianSummaryProjection = LearningProjectionBase & {
  scope: 'guardian_summary'
  knowledgePoints: GuardianKnowledgePointProjection[]
}

export type InstructorSummaryProjection = LearningProjectionBase & {
  scope: 'instructor_summary'
  knowledgePoints: LearnerKnowledgePointProjection[]
  evidenceRefs: string[]
  teachingScope: InstructorTeachingScope
}

export type TeacherWorklistAttention =
  | 'needs_reinforcement'
  | 'awaiting_teachback'
  | 'insufficient_data'
  | 'none'

export type TeacherWorklistLearnerProjection = {
  learnerRef: string
  displayName: string
  attention: TeacherWorklistAttention
  freshness: 'current' | 'updating'
  asOf: string | null
  stages: {
    needsReinforcement: number
    awaitingTeachback: number
    initialMastery: number
    stableMastery: number
  }
}

export type TeacherWorklistProjection = {
  view: 'teacher_worklist'
  scope: 'instructor_summary'
  classRef: string
  className: string
  accessAuditRef: string
  learners: TeacherWorklistLearnerProjection[]
}

export type TeacherClassCourseProgressProjection = {
  view: 'teacher_class_course_progress'
  scope: 'instructor_summary'
  classRef: string
  className: string
  accessAuditRef: string
  courses: Array<{
    courseRef: string
    courseTitle: string
    learnerCount: number
    totalLessons: number
    totalLessonSlots: number
    completedLessonSlots: number
    completionRate: number
  }>
}

export type TeacherPreparationWorkspaceProjection = {
  view: 'teacher_preparation_workspace'
  scope: 'instructor_summary'
  classRef: string
  className: string
  accessAuditRef: string
  courses: Array<{
    courseRef: string
    courseTitle: string
    learnerCount: number
    totalLessons: number
    totalLessonSlots: number
    completedLessonSlots: number
    completionRate: number
    lessons: Array<{
      lessonRef: string
      lessonTitle: string
      totalLessonSlots: number
      completedLessonSlots: number
      completionRate: number
      availableQuestionCount: number
    }>
  }>
}

export type TeacherClassTeachingReviewLatestProjection = {
  view: 'teacher_class_teaching_review_latest'
  scope: 'instructor_summary'
  classRef: string
  accessAuditRef: string
  review: ClassTeachingReviewSummaryView | null
}

export type TeacherClassTeachingReviewHistoryProjection = {
  view: 'teacher_class_teaching_review_history'
  scope: 'instructor_summary'
  classRef: string
  accessAuditRef: string
  reviews: ClassTeachingReviewSummaryView[]
}

export type TeacherClassTeachingReviewDetailProjection = {
  view: 'teacher_class_teaching_review_detail'
  scope: 'instructor_summary'
  classRef: string
  accessAuditRef: string
  review: ClassTeachingReviewDetailView
}

export type TeacherClassTeachingReviewRevisionsProjection = {
  view: 'teacher_class_teaching_review_revisions'
  scope: 'instructor_summary'
  classRef: string
  accessAuditRef: string
  reviews: ClassTeachingReviewDetailView[]
}

export type TeacherClassTeachingReviewJobProjection = {
  view: 'teacher_class_teaching_review_job'
  scope: 'instructor_summary'
  accessAuditRef: string
  job: ClassTeachingReviewJobReceipt
}

export type TeacherPaperBatchResultProjection = {
  view: 'teacher_paper_batch_result'
  batchRef: string
  stateVersion: number
  fixedItemCount: number
  availability: {
    finalizedItemCount: number
    unconfirmedItemCount: number
    unavailableItemCount: number
    failedItemCount: number
    abandonedItemCount: number
    expiredItemCount: number
    redactedItemCount: number
  }
}

export type GuardianLearningOverviewProjection = {
  view: 'guardian_learning_overview'
  scope: 'guardian_summary'
  learnerRef: string
  child: {
    displayName: string
    gradeName: string
  }
  summary: {
    pendingTasks: number
    completedTasks: number
    recentMicroAssessments: number
    initialMasteryCount: number
  }
  tasks: Array<{
    taskRef: string
    title: string
    description: string | null
    status: 'pending' | 'completed' | 'skipped'
    scheduledFor: string
  }>
  weakKnowledgePoints: Array<{
    knowledgePointRef: string
    displayName: string
    chapterTitle: string
    attempts: number
    latestScore: number
    initialMastery: boolean
  }>
  privacyBoundary: 'learning_summary_without_private_content'
  accessAuditRef: string
}

export type GuardianWrongQuestionSummaryProjection = GuardianWrongQuestionSummary & {
  view: 'guardian_wrong_question_summary'
  scope: 'guardian_summary'
  learnerRef: string
  accessAuditRef: string
}

export type LearningProjectionResult =
  | { view: 'guardian_progress_report'; scope: 'guardian_summary'; learnerRef: string; report: import('./guardian-progress-report').GuardianProgressReport }
  | { view: 'guardian_practice_report'; scope: 'guardian_summary'; learnerRef: string; report: import('./guardian-practice-report').GuardianPracticeReport }
  | LearnerFullProjection
  | LearnerDashboardProjection
  | LearnerStudyAnalysisProjection
  | LearnerPracticeProjection
  | LearnerSyncPracticeProjection
  | LearnerActivityTimelineProjection
  | LearnerActivityCalendarProjection
  | LearnerActivityDetailProjection
  | GuardianSummaryProjection
  | InstructorSummaryProjection
  | GuardianLearningOverviewProjection
  | GuardianWrongQuestionSummaryProjection
  | TeacherWorklistProjection
  | TeacherClassCourseProgressProjection
  | TeacherPreparationWorkspaceProjection
  | TeacherClassTeachingReviewLatestProjection
  | TeacherClassTeachingReviewHistoryProjection
  | TeacherClassTeachingReviewDetailProjection
  | TeacherClassTeachingReviewRevisionsProjection
  | TeacherClassTeachingReviewJobProjection
  | TeacherPaperBatchResultProjection
  | PeriodicSummaryHistoryProjection
  | PeriodicSummaryDetailProjection
  | PeriodicSummaryRevisionsProjection
  | LearnerAttentionCenterProjection
  | LearnerAttentionSummaryProjection

export type PeriodicSummaryCard = {
  summaryRef: string
  generatedAt: string
  revision: number
  type: PeriodicSummaryType
  status: 'completed' | 'insufficient_data'
  localStart: string
  localEnd: string
  timezone: string
  payload: Record<string, unknown>
}
export type PeriodicSummaryHistoryProjection = { view: 'periodic_learning_summary_history'; scope: 'learner_full' | 'guardian_summary' | 'instructor_summary'; learnerRef: string; accessAuditRef: string; items: PeriodicSummaryCard[]; nextCursor: string | null }
export type PeriodicSummaryDetailProjection = { view: 'periodic_learning_summary_detail'; scope: 'learner_full' | 'guardian_summary' | 'instructor_summary'; learnerRef: string; accessAuditRef: string; summary: PeriodicSummaryCard }
export type PeriodicSummaryRevisionsProjection = { view: 'periodic_learning_summary_revisions'; scope: 'learner_full' | 'guardian_summary' | 'instructor_summary'; learnerRef: string; accessAuditRef: string; revisions: Array<Omit<PeriodicSummaryCard, 'payload'>> }

export type LearnerAttentionItem = {
  source: 'family_agreement' | 'collaboration_reminder' | 'periodic_summary' | 'parent_support'
  itemRef: string
  occurredAt: string
  status: LearnerAttentionTab
  title: string
}
export type LearnerAttentionSourcePage = { items: LearnerAttentionItem[]; nextCursor: string | null; count: number; partial: boolean }
export type LearnerAttentionCenterProjection = {
  view: 'learner_attention_center'
  scope: 'learner_full'
  learnerRef: string
  accessAuditRef: string
  tab: LearnerAttentionTab
  sources: Record<'familyAgreements' | 'collaboration' | 'periodicReports' | 'parentSupport', LearnerAttentionSourcePage>
}

export type LearnerAttentionSummaryProjection = {
  view: 'learner_attention_summary'
  scope: 'learner_full'
  learnerRef: string
  accessAuditRef: string
  countStatus: 'complete' | 'partial'
  requiresResponseCount: number | null
  unreadNotificationCount: number | null
  totalAttentionCount: number | null
  unavailableSources: LearnerAttentionSource[]
  asOf: string
}

export interface LearningProjection {
  read(query: LearningProjectionQuery): Promise<LearningProjectionResult>
}

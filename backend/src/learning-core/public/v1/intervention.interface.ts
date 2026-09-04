import type { ActorContext, CommandContext } from './learning-unit.interface'
import type { ContentScope, TeacherTaskContentSelection } from '../../content/public/v1'

export type CompleteTaskCommand = {
  type: 'complete_task'
  actor: ActorContext
  context: CommandContext
  taskRef: string
  /** Internal owner bridge marker; legacy HTTP never supplies it. */
  managedCompletion?: 'learning_round' | 'spaced_retest'
}

export type ParentSupportShortcut = 'start_now' | 'need_help' | 'talk_tonight'

export type ParentSupportReply = '知道了' | '马上开始' | '需要帮助'

export type SendParentSupportCommand = {
  type: 'send_parent_support'
  actor: ActorContext
  context: CommandContext
  learnerRef: string
  taskRef: string
  shortcut: ParentSupportShortcut
  message?: string
}

export type ReplyParentSupportCommand = {
  type: 'reply_parent_support'
  actor: ActorContext
  context: CommandContext
  supportRef: string
  reply: ParentSupportReply
}

export type ReplyParentSupportByRefCommand = {
  type: 'reply_parent_support_by_ref'
  actor: ActorContext
  context: CommandContext
  supportRef: string
  reply: ParentSupportReply
  expectedStateVersion: number
}

export type TeacherTaskType = 'practice' | 'review' | 'lesson' | 'daily'

export type TaskGuidance = {
  reason: string
  estimatedMinutes: number
  completionCriteria: string
  nextStep: string
}

export type AssignTaskCommand = {
  type: 'assign'
  actor: ActorContext
  context: CommandContext
  classRef: string
  learnerRefs?: string[]
  title: string
  description?: string
  taskType: TeacherTaskType
  guidance: TaskGuidance
  scheduledFor: string
  dueAt?: string
  contentScope?: ContentScope
  /** V2 uses an immutable ContentCatalog receipt; V1 contentScope remains unchanged. */
  contractVersion?: 1 | 2
  kind?: 'content_only' | 'knowledge_targets'
  contentSelection?: TeacherTaskContentSelection
  knowledgePointTargets?: Array<{ knowledgePointRef: string; bindingRef: string }>
  /** 发布时认领的教师题组预览收据；同一收据只能发布一次。 */
  questionPreviewRef?: string
}

export type SendTeacherTaskFeedbackCommand = {
  type: 'send_teacher_task_feedback'
  actor: ActorContext
  context: CommandContext
  taskRef: string
  message: string
}

/** #23 的新能力与 #11 发布/反馈兼容命令分开，避免旧调用方误入新状态机。 */
export type TeacherTaskFollowUpStep =
  | 'awaiting_completion'
  | 'awaiting_assessment'
  | 'awaiting_teachback'
  | 'awaiting_retest'
  | 'finished'

export type TeacherTaskEffect =
  | 'not_measurable'
  | 'pending'
  | 'in_progress'
  | 'needs_reinforcement'
  | 'verified_effective'
  | 'incomplete_follow_up'
  | 'not_applicable'
  | 'temporarily_unavailable'

export type CancelTeacherTaskPublicationCommand = {
  type: 'cancel_teacher_task_publication'
  actor: ActorContext
  publicationRef: string
  reason: string
  context: CommandContext
}

export type AddTeacherTaskPrivateNoteCommand = {
  type: 'add_teacher_task_private_note'
  actor: ActorContext
  publicationRef: string
  learnerRef?: string
  message: string
  supersedesNoteRef?: string
  context: CommandContext
}

export type AdvanceTeacherTaskFollowUpCommand = {
  type:
    | 'submit_teacher_task_assessment'
    | 'submit_teacher_task_teachback'
    | 'submit_teacher_task_retest'
    | 'restart_teacher_task_follow_up'
  actor: ActorContext
  targetRef: string
  knowledgePointRef: string
  expectedStateVersion: number
  context: CommandContext
}

export type TeacherTaskV2Command =
  | CancelTeacherTaskPublicationCommand
  | AddTeacherTaskPrivateNoteCommand
  | AdvanceTeacherTaskFollowUpCommand

export type TeacherTaskPrivateNote = {
  noteRef: string
  learnerRef: string | null
  message: string
  createdAt: string
  supersedesNoteRef: string | null
}

export type TeacherTaskFollowUpItem = {
  knowledgePointRef: string
  attemptRef: string | null
  cycleRef: string | null
  stateVersion: number | null
  step: TeacherTaskFollowUpStep
  effect: TeacherTaskEffect
  allowedCommands: Array<AdvanceTeacherTaskFollowUpCommand['type']>
  retestWindow: { startsAt: string; endsAt: string } | null
}

export type TeacherTaskV2Outcome =
  | {
      kind: 'teacher_task_publication_cancelled'
      publicationRef: string
      cancelledAt: string
      replayed: boolean
    }
  | {
      kind: 'teacher_task_private_note_added'
      publicationRef: string
      note: TeacherTaskPrivateNote
      replayed: boolean
    }
  | {
      kind: 'teacher_task_follow_up_advanced'
      targetRef: string
      followUp: TeacherTaskFollowUpItem
      replayed: boolean
    }

/**
 * 已确认计划项物化窄命令（ADR-0009）：只接收 LearningPlan 已验证的
 * 计划项/约定来源引用、快照与幂等上下文；排序与约定规则留在 LearningPlan。
 */
export type MaterializePlanItemCommand = {
  type: 'materialize_plan_item'
  actor: ActorContext
  context: CommandContext
  learnerRef: string
  planSourceRef: string
  taskType: TeacherTaskType
  title: string
  description?: string
  scheduledFor: string
}

/**
 * A trusted LearningUnit-side adapter may request the one retest task for an
 * already accepted 3/3 micro-assessment and teachback cycle.  Scheduling
 * policy, task state and the receipt remain owned by Intervention.
 */
export type ScheduleSpacedRetestCommand = {
  type: 'schedule_spaced_retest'
  actor: ActorContext
  context: CommandContext
  learnerRef: string
  lessonRef: string
  knowledgePointRefs: string[]
  microAssessmentRef: string
  teachbackRef: string
}

/** Private-cycle bridges: Intervention remains the only StudyTasksDaily writer. */
export type ScheduleReinforcementPracticeCommand = {
  type: 'schedule_reinforcement_practice'
  actor: ActorContext
  context: CommandContext
  learnerRef: string
  lessonRef: string
  knowledgePointRef: string
  selectionRef: string
}
export type ScheduleReinforcementRetestCommand = {
  type: 'schedule_reinforcement_retest'
  actor: ActorContext
  context: CommandContext
  learnerRef: string
  lessonRef: string
  knowledgePointRef: string
  practiceTaskRef: string
  selectionRef: string
  practiceEvidenceRef: string
}
export type ReinforcementCycleScheduleOutcome = { taskRef: string; replayed: boolean; earliestAt?: string; latestAt?: string }

export type InterventionCommand =
  | CompleteTaskCommand
  | SendParentSupportCommand
  | ReplyParentSupportCommand
  | ReplyParentSupportByRefCommand
  | AssignTaskCommand
  | SendTeacherTaskFeedbackCommand
  | TeacherTaskV2Command
  | MaterializePlanItemCommand
  | ScheduleSpacedRetestCommand
  | ScheduleReinforcementPracticeCommand
  | ScheduleReinforcementRetestCommand

export type TaskCompletionOutcome = {
  taskRef: string
  learnerRef: string
  correlationId: string
  stateVersion: number
  status: 'completed'
  completedAt: string
  evidenceRefs: string[]
}

export type ParentSupportOutcome = {
  kind: 'parent_support'
  supportRef: string
  learnerRef: string
  taskRef: string
  status: 'sent' | 'replied'
  correlationId: string
  stateVersion: number
  sentAt?: string
  repliedAt?: string
  reply?: ParentSupportReply
}

export type TeacherTaskPublication = {
  publicationRef: string
  classRef: string
  title: string
  taskType: TeacherTaskType
  guidance: TaskGuidance
  scheduledFor: string
  dueAt: string | null
  learnerCount: number
  correlationId: string
  stateVersion: number
  createdAt: string
  replayed: boolean
}

export type TeacherTaskFeedback = {
  feedbackRef: string
  teacherRef: string
  taskRef: string
  message: string
  correlationId: string
  stateVersion: number
  createdAt: string
}

export type TeacherTaskFeedbackOutcome = TeacherTaskFeedback & {
  kind: 'teacher_task_feedback'
  learnerRef: string
  replayed: boolean
}

export type InterventionOutcome = TaskCompletionOutcome | ParentSupportOutcome | TeacherTaskPublication | TeacherTaskFeedbackOutcome | TeacherTaskV2Outcome | PlanItemMaterializationOutcome | SpacedRetestScheduleOutcome | ReinforcementCycleScheduleOutcome

export type PlanItemMaterializationOutcome = {
  kind: 'plan_item_materialization'
  taskRef: string
  learnerRef: string
  correlationId: string
  stateVersion: number
  created: boolean
  replayed: boolean
}

export type SpacedRetestScheduleOutcome = {
  kind: 'spaced_retest_scheduled'
  taskRef: string
  cycleRef: string
  earliestAt: string
  latestAt: string
  created: boolean
  recovered: boolean
}

export type ParentSupportReminder = {
  supportRef: string
  parentRef: string
  learnerRef: string
  taskRef: string
  taskTitle: string
  correlationId: string
  shortcut: ParentSupportShortcut
  message: string | null
  status: 'sent' | 'replied'
  sentAt: string
  repliedAt: string | null
  reply: ParentSupportReply | null
}

export type LearnerSupportInboxQuery = {
  view: 'learner_support_inbox'
  actor: ActorContext
  context: Omit<CommandContext, 'idempotencyKey'>
}

export type LearnerSupportInboxPageQuery = {
  view: 'learner_support_inbox_page'
  actor: ActorContext
  cursor?: string
  status?: 'requires_response' | 'resolved'
  limit?: number
  context: Omit<CommandContext, 'idempotencyKey'>
}

export type LearnerSupportInboxCountQuery = {
  view: 'learner_support_inbox_count'
  actor: ActorContext
  context: Omit<CommandContext, 'idempotencyKey'>
}

export type ParentSupportOutboxQuery = {
  view: 'parent_support_outbox'
  actor: ActorContext
  context: Omit<CommandContext, 'idempotencyKey'>
}

export type LearnerTodayTasksQuery = {
  view: 'learner_today_tasks'
  actor: ActorContext
  context: Omit<CommandContext, 'idempotencyKey'>
}

export type TeacherTaskWorklistQueryV1 = {
  view: 'teacher_task_worklist'
  actor: ActorContext
  classRef: string
  contractVersion?: 1
  context: Omit<CommandContext, 'idempotencyKey'>
}

export type TeacherTaskWorklistBucket = 'active' | 'needs_action' | 'ended'
export type ProjectionCompleteness = 'complete' | 'partial' | 'unavailable'

export type TeacherTaskWorklistQueryV2 = {
  view: 'teacher_task_worklist'
  actor: ActorContext
  classRef: string
  contractVersion: 2
  bucket?: TeacherTaskWorklistBucket
  cursor?: string
  limit?: number
  context: Omit<CommandContext, 'idempotencyKey'>
}

export type TeacherTaskWorklistQuery = TeacherTaskWorklistQueryV1 | TeacherTaskWorklistQueryV2

export type TeacherTaskRecoveryQuery = {
  view: 'teacher_task_recovery'
  actor: ActorContext
  publicationRef: string
  context: Omit<CommandContext, 'idempotencyKey'>
}

export type AuthorizedTeacherTaskHistoryQuery = {
  view: 'authorized_teacher_task_history'
  actor: ActorContext
  learnerRef: string
  cursor?: string
  limit?: number
  from?: string
  until?: string
  context: Omit<CommandContext, 'idempotencyKey'>
}

export type TeacherTaskFollowUpQuery = {
  view: 'teacher_task_follow_up'
  actor: ActorContext
  targetRef: string
  context: Omit<CommandContext, 'idempotencyKey'>
}

export type ParentSharedFeedbackDeliveriesQuery = {
  view: 'parent_shared_feedback_deliveries'
  actor: ActorContext
  learnerRef: string
  cursor?: string
  limit?: number
  context: Omit<CommandContext, 'idempotencyKey'>
}

export type AuthorizedTeacherTaskHistoryDetailQuery = {
  view: 'authorized_teacher_task_history_detail'
  actor: ActorContext
  learnerRef: string
  taskRef: string
  context: Omit<CommandContext, 'idempotencyKey'>
}

export type InterventionProgressQuery =
  | LearnerSupportInboxQuery
  | LearnerSupportInboxPageQuery
  | LearnerSupportInboxCountQuery
  | ParentSupportOutboxQuery
  | LearnerTodayTasksQuery
  | TeacherTaskWorklistQuery
  | TeacherTaskRecoveryQuery
  | AuthorizedTeacherTaskHistoryQuery
  | TeacherTaskFollowUpQuery
  | ParentSharedFeedbackDeliveriesQuery
  | AuthorizedTeacherTaskHistoryDetailQuery

export type LearnerSupportInboxProgress = {
  view: 'learner_support_inbox'
  learnerRef: string
  reminders: ParentSupportReminder[]
}

export type LearnerSupportInboxPageProgress = {
  view: 'learner_support_inbox_page'
  learnerRef: string
  reminders: ParentSupportReminder[]
  nextCursor: string | null
  count: { requiresResponse: number; resolved: number }
}

export type LearnerSupportInboxCountProgress = {
  view: 'learner_support_inbox_count'
  learnerRef: string
  count: { requiresResponse: number; resolved: number }
}

export type ParentSupportOutboxProgress = {
  view: 'parent_support_outbox'
  parentRef: string
  reminders: ParentSupportReminder[]
}

export type LearnerTodayTask = {
  taskRef: string
  taskType: 'practice' | 'review' | 'lesson' | 'daily'
  title: string
  description: string | null
  status: 'pending' | 'completed' | 'skipped'
  scheduledFor: string
  correlationId?: string
  contentScope?: ContentScope
  taskOrigin?: { kind: 'teacher'; publicationRef: string }
  guidance?: TaskGuidance
  teacherFeedback?: TeacherTaskFeedback[]
}

export type LearnerTodayTasksProgress = {
  view: 'learner_today_tasks'
  learnerRef: string
  tasks: LearnerTodayTask[]
}

export type TeacherTaskWorklistProgressV1 = {
  view: 'teacher_task_worklist'
  classRef: string
  publications: Array<TeacherTaskPublication & {
    pendingCount: number
    completedCount: number
    skippedCount: number
    completionRate: number
    incompleteLearnerRefs: string[]
    effectEvidenceRefs: string[]
  }>
}

export type CountProjection<T> = {
  denominator: number | null
  values: T
  unknown: number | null
  completeness: ProjectionCompleteness
}

export type TeacherTaskBatchCardV2 = {
  publicationRef: string
  classRef: string
  title: string
  taskType: TeacherTaskType
  guidance: TaskGuidance
  scheduledFor: string
  dueAt: string | null
  stateVersion: number
  createdAt: string
  publisher: { displayName: string }
  targetSummary: { kind: 'class' | 'learners' | 'legacy'; learnerCount: number | null; provenance: 'fixed_target' | 'legacy_daily_task' | 'unavailable' }
  knowledgePointSummary: { total: number; items: Array<{ knowledgePointRef: string; displayName: string }>; truncated: boolean }
  publicationStatus: 'active' | 'cancelled'
  bucket: TeacherTaskWorklistBucket
  execution: CountProjection<{ pending: number; completed: number; skipped: number }>
  closure: CountProjection<{ unsubmitted: number; correctionPending: number; completed: number; skipped: number }>
  followUp: CountProjection<{ awaitingCompletion: number; awaitingAssessment: number; awaitingTeachback: number; awaitingRetest: number; finished: number }>
  effect: CountProjection<{ notMeasurable: number; pending: number; inProgress: number; needsReinforcement: number; verifiedEffective: number; incompleteFollowUp: number; notApplicable: number; temporarilyUnavailable: number }>
  feedbackPending: CountProjection<{ matching: number; notMatching: number }>
  completeness: ProjectionCompleteness
  updatedAt: string
  allowedActions: { readRecovery: boolean; cancel: boolean; reissue: boolean; sendFeedback: boolean; addPrivateNote: boolean }
}

export type TeacherTaskWorklistProgressV2 = {
  view: 'teacher_task_worklist'
  contractVersion: 2
  classRef: string
  asOf: string
  viewRevision: string
  summary: {
    batches: { active: number; needsAction: number; ended: number }
    targetDenominator: number | null
    targets: {
      pending: CountProjection<{ matching: number; notMatching: number }>
      correctionPending: CountProjection<{ matching: number; notMatching: number }>
      followUpInProgress: CountProjection<{ matching: number; notMatching: number }>
      needsReinforcement: CountProjection<{ matching: number; notMatching: number }>
      incompleteFollowUp: CountProjection<{ matching: number; notMatching: number }>
      temporarilyUnavailable: CountProjection<{ matching: number; notMatching: number }>
      feedbackPending: CountProjection<{ matching: number; notMatching: number }>
    }
    completeness: ProjectionCompleteness
    updatedAt: string | null
  }
  publications: TeacherTaskBatchCardV2[]
  nextCursor: string | null
}

export type TeacherTaskWorklistProgress = TeacherTaskWorklistProgressV1 | TeacherTaskWorklistProgressV2

export type TeacherTaskRecoveryProgress = {
  view: 'teacher_task_recovery'
  publicationRef: string
  targets: Array<{
    targetRef: string
    learnerRef: string
    execution: 'pending' | 'completed' | 'skipped'
    followUpStep: TeacherTaskFollowUpStep
    effect: TeacherTaskEffect
    feedback: TeacherTaskFeedback[]
    privateNotes: TeacherTaskPrivateNote[]
  }>
}

export type AuthorizedTeacherTaskHistoryProgress = {
  view: 'authorized_teacher_task_history'
  learnerRef: string
  items: Array<{
    targetRef: string
    publicationRef: string
    title: string
    execution: 'pending' | 'completed' | 'skipped'
    followUpStep: TeacherTaskFollowUpStep
    effect: TeacherTaskEffect
  }>
  nextCursor: string | null
}

export type TeacherTaskFollowUpProgress = {
  view: 'teacher_task_follow_up'
  targetRef: string
  items: TeacherTaskFollowUpItem[]
}

export type ParentSharedFeedbackDeliveriesProgress = {
  view: 'parent_shared_feedback_deliveries'
  contractVersion: 1
  learnerRef: string
  items: Array<{
    feedbackRef: string
    taskRef: string
    deliveredAt: string
    parentDestination: { kind: 'teacher_task_feedback_detail'; learnerRef: string; taskRef: string }
  }>
  nextCursor: string | null
}

export type AuthorizedTeacherTaskHistoryDetailProgress = {
  view: 'authorized_teacher_task_history_detail'
  contractVersion: 1
  learnerRef: string
  taskRef: string
  title: string
  execution: 'pending' | 'completed' | 'skipped'
  effect: TeacherTaskEffect
  sharedFeedback?: { feedbackRef: string; message: string; deliveredAt: string }
}

export type InterventionProgress =
  | LearnerSupportInboxProgress
  | LearnerSupportInboxPageProgress
  | LearnerSupportInboxCountProgress
  | ParentSupportOutboxProgress
  | LearnerTodayTasksProgress
  | TeacherTaskWorklistProgress
  | TeacherTaskRecoveryProgress
  | AuthorizedTeacherTaskHistoryProgress
  | TeacherTaskFollowUpProgress
  | ParentSharedFeedbackDeliveriesProgress
  | AuthorizedTeacherTaskHistoryDetailProgress

export interface Intervention {
  dispatch(command: CompleteTaskCommand): Promise<TaskCompletionOutcome>
  dispatch(command: SendParentSupportCommand): Promise<ParentSupportOutcome>
  dispatch(command: ReplyParentSupportCommand): Promise<ParentSupportOutcome>
  dispatch(command: ReplyParentSupportByRefCommand): Promise<ParentSupportOutcome>
  dispatch(command: AssignTaskCommand): Promise<TeacherTaskPublication>
  dispatch(command: SendTeacherTaskFeedbackCommand): Promise<TeacherTaskFeedbackOutcome>
  dispatch(command: CancelTeacherTaskPublicationCommand): Promise<Extract<TeacherTaskV2Outcome, { kind: 'teacher_task_publication_cancelled' }>>
  dispatch(command: AddTeacherTaskPrivateNoteCommand): Promise<Extract<TeacherTaskV2Outcome, { kind: 'teacher_task_private_note_added' }>>
  dispatch(command: AdvanceTeacherTaskFollowUpCommand): Promise<Extract<TeacherTaskV2Outcome, { kind: 'teacher_task_follow_up_advanced' }>>
  dispatch(command: MaterializePlanItemCommand): Promise<PlanItemMaterializationOutcome>
  dispatch(command: ScheduleSpacedRetestCommand): Promise<SpacedRetestScheduleOutcome>
  dispatch(command: ScheduleReinforcementPracticeCommand): Promise<ReinforcementCycleScheduleOutcome>
  dispatch(command: ScheduleReinforcementRetestCommand): Promise<ReinforcementCycleScheduleOutcome>
  dispatch(command: InterventionCommand): Promise<InterventionOutcome>
  progress(query: LearnerSupportInboxQuery): Promise<LearnerSupportInboxProgress>
  progress(query: LearnerSupportInboxCountQuery): Promise<LearnerSupportInboxCountProgress>
  progress(query: ParentSupportOutboxQuery): Promise<ParentSupportOutboxProgress>
  progress(query: LearnerTodayTasksQuery): Promise<LearnerTodayTasksProgress>
  progress(query: TeacherTaskWorklistQueryV1): Promise<TeacherTaskWorklistProgressV1>
  progress(query: TeacherTaskWorklistQueryV2): Promise<TeacherTaskWorklistProgressV2>
  progress(query: TeacherTaskWorklistQuery): Promise<TeacherTaskWorklistProgress>
  progress(query: TeacherTaskRecoveryQuery): Promise<TeacherTaskRecoveryProgress>
  progress(query: AuthorizedTeacherTaskHistoryQuery): Promise<AuthorizedTeacherTaskHistoryProgress>
  progress(query: TeacherTaskFollowUpQuery): Promise<TeacherTaskFollowUpProgress>
  progress(query: ParentSharedFeedbackDeliveriesQuery): Promise<ParentSharedFeedbackDeliveriesProgress>
  progress(query: AuthorizedTeacherTaskHistoryDetailQuery): Promise<AuthorizedTeacherTaskHistoryDetailProgress>
  progress(query: InterventionProgressQuery): Promise<InterventionProgress>
}

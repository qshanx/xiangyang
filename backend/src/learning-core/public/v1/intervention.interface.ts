import type { ActorContext, CommandContext } from './learning-unit.interface'
import type { ContentScope } from '../../content/public/v1'

export type CompleteTaskCommand = {
  type: 'complete_task'
  actor: ActorContext
  context: CommandContext
  taskRef: string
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
}

export type SendTeacherTaskFeedbackCommand = {
  type: 'send_teacher_task_feedback'
  actor: ActorContext
  context: CommandContext
  taskRef: string
  message: string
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

export type InterventionCommand =
  | CompleteTaskCommand
  | SendParentSupportCommand
  | ReplyParentSupportCommand
  | AssignTaskCommand
  | SendTeacherTaskFeedbackCommand
  | MaterializePlanItemCommand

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

export type InterventionOutcome = TaskCompletionOutcome | ParentSupportOutcome | TeacherTaskPublication | TeacherTaskFeedbackOutcome | PlanItemMaterializationOutcome

export type PlanItemMaterializationOutcome = {
  kind: 'plan_item_materialization'
  taskRef: string
  learnerRef: string
  correlationId: string
  stateVersion: number
  created: boolean
  replayed: boolean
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

export type TeacherTaskWorklistQuery = {
  view: 'teacher_task_worklist'
  actor: ActorContext
  classRef: string
  context: Omit<CommandContext, 'idempotencyKey'>
}

export type InterventionProgressQuery =
  | LearnerSupportInboxQuery
  | ParentSupportOutboxQuery
  | LearnerTodayTasksQuery
  | TeacherTaskWorklistQuery

export type LearnerSupportInboxProgress = {
  view: 'learner_support_inbox'
  learnerRef: string
  reminders: ParentSupportReminder[]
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

export type TeacherTaskWorklistProgress = {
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

export type InterventionProgress =
  | LearnerSupportInboxProgress
  | ParentSupportOutboxProgress
  | LearnerTodayTasksProgress
  | TeacherTaskWorklistProgress

export interface Intervention {
  dispatch(command: CompleteTaskCommand): Promise<TaskCompletionOutcome>
  dispatch(command: SendParentSupportCommand): Promise<ParentSupportOutcome>
  dispatch(command: ReplyParentSupportCommand): Promise<ParentSupportOutcome>
  dispatch(command: AssignTaskCommand): Promise<TeacherTaskPublication>
  dispatch(command: SendTeacherTaskFeedbackCommand): Promise<TeacherTaskFeedbackOutcome>
  dispatch(command: MaterializePlanItemCommand): Promise<PlanItemMaterializationOutcome>
  dispatch(command: InterventionCommand): Promise<InterventionOutcome>
  progress(query: LearnerSupportInboxQuery): Promise<LearnerSupportInboxProgress>
  progress(query: ParentSupportOutboxQuery): Promise<ParentSupportOutboxProgress>
  progress(query: LearnerTodayTasksQuery): Promise<LearnerTodayTasksProgress>
  progress(query: TeacherTaskWorklistQuery): Promise<TeacherTaskWorklistProgress>
  progress(query: InterventionProgressQuery): Promise<InterventionProgress>
}

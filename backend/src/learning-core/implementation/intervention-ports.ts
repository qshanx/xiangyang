import type {
  AssignTaskCommand,
  TeacherTaskV2Command,
  TeacherTaskV2Outcome,
  TeacherTaskRecoveryProgress,
  TeacherTaskRecoveryQuery,
  AuthorizedTeacherTaskHistoryProgress,
  AuthorizedTeacherTaskHistoryQuery,
  TeacherTaskFollowUpProgress,
  TeacherTaskFollowUpQuery,
  ParentSharedFeedbackDeliveriesProgress,
  ParentSharedFeedbackDeliveriesQuery,
  AuthorizedTeacherTaskHistoryDetailProgress,
  AuthorizedTeacherTaskHistoryDetailQuery,
  CommandContext,
  LearnerTodayTask,
  ParentSupportReminder,
  ParentSupportReply,
  ParentSupportShortcut,
  TeacherTaskPublication,
  TeacherTaskFeedbackOutcome,
  SendTeacherTaskFeedbackCommand,
  TeacherTaskWorklistProgress,
  TeacherTaskWorklistQuery,
  ScheduleSpacedRetestCommand,
  SpacedRetestScheduleOutcome,
  ReinforcementCycleScheduleOutcome,
  ScheduleReinforcementPracticeCommand,
  ScheduleReinforcementRetestCommand,
} from '../public/v1'
import type { LearningTaskType } from '../evidence/public/v1'

export type TaskCompletionRequest = {
  learnerRef: string
  taskRef: string
  context: CommandContext
  /** Only trusted owner bridges may complete managed teacher/retest tasks. */
  managedCompletion?: 'learning_round' | 'spaced_retest'
  completionProof?: { kind: 'learning_closure'; roundRef: string; microEvidenceRef: string; teachbackEvidenceRef: string }
}

export type TaskCompletionResult = {
  stateVersion: number
  completedAt: string
  taskType: LearningTaskType
  evidenceRefs: string[]
  correlationId: string
}

export interface TaskCompletionProcessor {
  complete(request: TaskCompletionRequest): Promise<TaskCompletionResult>
}

export type LearnerTodayTasksRequest = {
  learnerRef: string
  scheduledFor: string
}

export interface LearnerTaskReader {
  listToday(request: LearnerTodayTasksRequest): Promise<LearnerTodayTask[]>
}

export type ParentSupportRequest = {
  parentRef: string
  learnerRef: string
  taskRef: string
  shortcut: ParentSupportShortcut
  message: string | null
  context: CommandContext
}

export type ParentSupportReplyRequest = {
  learnerRef: string
  supportRef: string
  reply: ParentSupportReply
  expectedStateVersion?: number
  context: CommandContext
}

export type ParentSupportResult = {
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

export interface ParentSupportProcessor {
  send(request: ParentSupportRequest): Promise<ParentSupportResult>
  reply(request: ParentSupportReplyRequest): Promise<ParentSupportResult>
  listForLearner(learnerRef: string): Promise<ParentSupportReminder[]>
  listForLearnerPage(input: { learnerRef: string; after?: { sentAt: string; supportId: number }; take: number; status?: 'requires_response' | 'resolved' }): Promise<ParentSupportReminder[]>
  countForLearner(learnerRef: string): Promise<{ requiresResponse: number; resolved: number }>
  listForParent(parentRef: string, learnerRefs: string[]): Promise<ParentSupportReminder[]>
}

export interface TeacherTaskProcessor {
  assign(command: AssignTaskCommand): Promise<TeacherTaskPublication>
  sendFeedback(command: SendTeacherTaskFeedbackCommand): Promise<TeacherTaskFeedbackOutcome>
  worklist(query: TeacherTaskWorklistQuery): Promise<TeacherTaskWorklistProgress>
}

/**
 * #23 的持久任务目标与验证链由同一个 teacher-task 深模块实现。
 * Intervention Handler 仅经这个窄 Port 调用，绝不读取其 Prisma 行或 LearningUnit 私有状态。
 */
export interface TeacherTaskV2Processor {
  dispatch(command: TeacherTaskV2Command): Promise<TeacherTaskV2Outcome>
  recovery(query: TeacherTaskRecoveryQuery): Promise<TeacherTaskRecoveryProgress>
  history(query: AuthorizedTeacherTaskHistoryQuery): Promise<AuthorizedTeacherTaskHistoryProgress>
  followUp(query: TeacherTaskFollowUpQuery): Promise<TeacherTaskFollowUpProgress>
  parentSharedFeedbackDeliveries(query: ParentSharedFeedbackDeliveriesQuery): Promise<ParentSharedFeedbackDeliveriesProgress>
  historyDetail(query: AuthorizedTeacherTaskHistoryDetailQuery): Promise<AuthorizedTeacherTaskHistoryDetailProgress>
}

/**
 * 已确认计划项物化端口：按来源引用幂等创建正式任务；
 * 同一来源重放返回同一 taskRef，同来源不同快照返回冲突。
 */
export type PlanItemMaterializationRequest = {
  learnerRef: string
  planSourceRef: string
  taskType: LearningTaskType
  title: string
  description: string | null
  scheduledFor: string
  context: CommandContext
}

export type PlanItemMaterializationResult = {
  taskRef: string
  correlationId: string
  stateVersion: number
  created: boolean
}

export interface PlanItemMaterializationProcessor {
  materialize(request: PlanItemMaterializationRequest): Promise<PlanItemMaterializationResult>
}

/** Intervention is the only task-state owner for accepted spaced-retest cycles. */
export interface SpacedRetestSchedulerProcessor {
  schedule(command: ScheduleSpacedRetestCommand): Promise<SpacedRetestScheduleOutcome>
}

export interface ReinforcementCycleSchedulerProcessor {
  schedulePractice(command: ScheduleReinforcementPracticeCommand): Promise<ReinforcementCycleScheduleOutcome>
  scheduleRetest(command: ScheduleReinforcementRetestCommand): Promise<ReinforcementCycleScheduleOutcome>
}

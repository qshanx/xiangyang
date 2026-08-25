import type { ActorContext, CommandContext } from './learning-unit.interface'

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

export type InterventionCommand =
  | CompleteTaskCommand
  | SendParentSupportCommand
  | ReplyParentSupportCommand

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

export type InterventionOutcome = TaskCompletionOutcome | ParentSupportOutcome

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

export type InterventionProgressQuery =
  | LearnerSupportInboxQuery
  | ParentSupportOutboxQuery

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

export type InterventionProgress =
  | LearnerSupportInboxProgress
  | ParentSupportOutboxProgress

export interface Intervention {
  dispatch(command: CompleteTaskCommand): Promise<TaskCompletionOutcome>
  dispatch(command: SendParentSupportCommand): Promise<ParentSupportOutcome>
  dispatch(command: ReplyParentSupportCommand): Promise<ParentSupportOutcome>
  dispatch(command: InterventionCommand): Promise<InterventionOutcome>
  progress(query: LearnerSupportInboxQuery): Promise<LearnerSupportInboxProgress>
  progress(query: ParentSupportOutboxQuery): Promise<ParentSupportOutboxProgress>
  progress(query: InterventionProgressQuery): Promise<InterventionProgress>
}

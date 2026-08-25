import type {
  AssignTaskCommand,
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
} from '../public/v1'
import type { LearningTaskType } from '../evidence/public/v1'

export type TaskCompletionRequest = {
  learnerRef: string
  taskRef: string
  context: CommandContext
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
  listForParent(parentRef: string, learnerRefs: string[]): Promise<ParentSupportReminder[]>
}

export interface TeacherTaskProcessor {
  assign(command: AssignTaskCommand): Promise<TeacherTaskPublication>
  sendFeedback(command: SendTeacherTaskFeedbackCommand): Promise<TeacherTaskFeedbackOutcome>
  worklist(query: TeacherTaskWorklistQuery): Promise<TeacherTaskWorklistProgress>
}

import type { CommandContext, LearningTaskType } from '../public/v1'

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

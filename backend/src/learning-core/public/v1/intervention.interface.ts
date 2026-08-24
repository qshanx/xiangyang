import type { ActorContext, CommandContext } from './learning-unit.interface'

export type CompleteTaskCommand = {
  type: 'complete_task'
  actor: ActorContext
  context: CommandContext
  taskRef: string
}

export type InterventionCommand = CompleteTaskCommand

export type TaskCompletionOutcome = {
  taskRef: string
  learnerRef: string
  correlationId: string
  stateVersion: number
  status: 'completed'
  completedAt: string
  evidenceRefs: string[]
}

export interface Intervention {
  dispatch(command: CompleteTaskCommand): Promise<TaskCompletionOutcome>
}

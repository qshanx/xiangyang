import type { ActorContext, CommandContext } from '../../../public/v1/learning-unit.interface'

export type LearningCoachTodayAction = {
  actionRef: string
  title: string
  description: string
  status: 'needs_execution'
  scheduledForLocalDate: string
  missedStreak: number
  reminder: '需要执行行动计划' | null
}

export type SubmitLearningRoundReflectionCommand = {
  actor: ActorContext
  context: CommandContext
  roundRef: string
  answers: { learned: string; uncertain: string }
}

export interface LearningCoachAction {
  submitReflection(command: SubmitLearningRoundReflectionCommand): Promise<{
    reflection: { reflectionRef: string; status: 'completed' }
    action: LearningCoachTodayAction
  }>
  readTodayAction(input: { learnerRef: string; occurredAt: string }): Promise<LearningCoachTodayAction | null>
  completeAction(input: { actor: ActorContext; context: CommandContext; actionRef: string }): Promise<{
    actionRef: string
    status: 'completed'
    completedAt: string
  }>
}

export const LEARNING_COACH_ACTION = Symbol('LEARNING_COACH_ACTION')

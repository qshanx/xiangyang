import { LearningCoreError } from '../public/v1'
import type { AskLearningCommand } from '../public/v1'

export function validateAskCommand(command: AskLearningCommand): void {
  if (command.actor.role !== 'student') {
    throw new LearningCoreError('forbidden', '只有学生可以执行学习问答')
  }
}

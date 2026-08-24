import type {
  CompleteTaskCommand,
  Intervention,
  TaskCompletionOutcome,
} from '../public/v1'
import { LearningCoreError } from '../public/v1'
import type { TaskCompletionProcessor } from './intervention-ports'

export class InterventionHandler implements Intervention {
  constructor(private readonly taskCompletion: TaskCompletionProcessor) {}

  async dispatch(command: CompleteTaskCommand): Promise<TaskCompletionOutcome> {
    this.validate(command)
    const result = await this.taskCompletion.complete({
      learnerRef: command.actor.actorId,
      taskRef: command.taskRef,
      context: command.context,
    })
    return {
      taskRef: command.taskRef,
      learnerRef: command.actor.actorId,
      correlationId: result.correlationId,
      stateVersion: result.stateVersion,
      status: 'completed',
      completedAt: result.completedAt,
      evidenceRefs: result.evidenceRefs,
    }
  }

  private validate(command: CompleteTaskCommand): void {
    if (command.type !== 'complete_task') {
      throw new LearningCoreError('invalid_command', '不支持的干预命令')
    }
    if (command.actor.role !== 'student' || !this.isNumericRef(command.actor.actorId, 'student')) {
      throw new LearningCoreError('forbidden', '只有学生可以完成自己的学习任务')
    }
    if (!this.isNumericRef(command.taskRef, 'daily-task')) {
      throw new LearningCoreError('invalid_command', '每日任务引用格式错误')
    }
    if (!command.context.requestId.trim()
      || !command.context.idempotencyKey.trim()
      || !command.context.correlationId.trim()
      || !Number.isFinite(Date.parse(command.context.occurredAt))) {
      throw new LearningCoreError('invalid_command', '任务完成追踪上下文无效')
    }
  }

  private isNumericRef(ref: string, prefix: string): boolean {
    const value = Number(ref.slice(prefix.length + 1))
    return ref.startsWith(`${prefix}:`) && Number.isInteger(value) && value > 0
  }
}

import type { Intervention, LearningTaskType } from '../../public/v1'
import { LearningCoreError } from '../../public/v1'
import { InterventionHandler } from '../../implementation/intervention-handler'
import type {
  TaskCompletionProcessor,
  TaskCompletionRequest,
  TaskCompletionResult,
} from '../../implementation/intervention-ports'

export type InMemoryLearningTask = {
  taskRef: string
  learnerRef: string
  taskType: LearningTaskType
  status?: 'pending' | 'completed' | 'skipped'
  completedAt?: string
}

type Completion = {
  taskRef: string
  result: TaskCompletionResult
}

class InMemoryTaskCompletionProcessor implements TaskCompletionProcessor {
  private readonly tasks = new Map<string, InMemoryLearningTask>()
  private readonly byIdempotencyKey = new Map<string, Completion>()
  private readonly byTaskRef = new Map<string, Completion>()
  private nextEvidenceId = 1

  constructor(tasks: InMemoryLearningTask[]) {
    for (const task of tasks) this.tasks.set(task.taskRef, { status: 'pending', ...task })
  }

  async complete(request: TaskCompletionRequest): Promise<TaskCompletionResult> {
    const byKey = this.byIdempotencyKey.get(request.context.idempotencyKey)
    if (byKey) {
      if (byKey.taskRef !== request.taskRef) {
        throw new LearningCoreError('idempotency_conflict', '任务完成幂等键与已有记录冲突')
      }
      return byKey.result
    }
    const existing = this.byTaskRef.get(request.taskRef)
    if (existing) {
      this.byIdempotencyKey.set(request.context.idempotencyKey, existing)
      return existing.result
    }

    const task = this.tasks.get(request.taskRef)
    if (!task || task.learnerRef !== request.learnerRef) {
      throw new LearningCoreError('not_found', '学习任务不存在')
    }
    if (task.status === 'skipped') {
      throw new LearningCoreError('invalid_state', '当前任务状态不允许完成')
    }
    const completedAt = task.completedAt || request.context.occurredAt
    task.status = 'completed'
    task.completedAt = completedAt
    const completion: Completion = {
      taskRef: request.taskRef,
      result: {
        stateVersion: 1,
        completedAt,
        taskType: task.taskType,
        evidenceRefs: [`learning-evidence:${this.nextEvidenceId++}`],
        correlationId: request.context.correlationId,
      },
    }
    this.byTaskRef.set(request.taskRef, completion)
    this.byIdempotencyKey.set(request.context.idempotencyKey, completion)
    return completion.result
  }
}

export class InMemoryIntervention implements Intervention {
  private readonly handler: InterventionHandler

  constructor(tasks: InMemoryLearningTask[] = []) {
    this.handler = new InterventionHandler(new InMemoryTaskCompletionProcessor(tasks))
  }

  dispatch: Intervention['dispatch'] = command => this.handler.dispatch(command)
}

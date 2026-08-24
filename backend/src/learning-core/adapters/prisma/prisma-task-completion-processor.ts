import { createHash } from 'node:crypto'
import type { LearningEvidence, LearningEvidenceRecord } from '../../evidence/public/v1'
import type { LearningTaskType } from '../../public/v1'
import { LearningCoreError } from '../../public/v1'
import type {
  TaskCompletionProcessor,
  TaskCompletionRequest,
  TaskCompletionResult,
} from '../../implementation/intervention-ports'

type DailyTask = {
  id: number
  userId: number
  taskType: LearningTaskType
  sourceType: string | null
  sourceId: number | null
  status: string
  completedAt: Date | string | null
}

type TaskStore = {
  $transaction<T>(work: (transaction: TaskStore) => Promise<T>): Promise<T>
  studyTasksDaily: {
    findFirst(args: unknown): Promise<DailyTask | null>
    updateMany(args: unknown): Promise<{ count: number }>
  }
}

type BindEvidenceTransaction = (transaction: unknown) => LearningEvidence

export class PrismaTaskCompletionProcessor implements TaskCompletionProcessor {
  constructor(
    private readonly store: TaskStore,
    private readonly evidence: LearningEvidence,
    private readonly bindEvidenceTransaction: BindEvidenceTransaction,
  ) {}

  async complete(request: TaskCompletionRequest): Promise<TaskCompletionResult> {
    const inputHash = this.inputHash(request)
    const existing = await this.findByIdempotencyKey(this.evidence, request)
    if (existing) return this.replay(request, inputHash, existing)

    try {
      return await this.store.$transaction(async transaction => {
        const task = await this.loadTask(transaction, request)
        if (task.status !== 'pending' && task.status !== 'completed') {
          throw new LearningCoreError('invalid_state', '当前任务状态不允许完成')
        }

        const completedAt = task.status === 'completed' && task.completedAt
          ? new Date(task.completedAt)
          : new Date(request.context.occurredAt)
        const locked = await transaction.studyTasksDaily.updateMany({
          where: {
            id: task.id,
            userId: task.userId,
            status: task.status,
            completedAt: task.completedAt,
          },
          data: { status: 'completed', completedAt },
        })
        const currentTask = locked.count === 1
          ? { ...task, status: 'completed', completedAt }
          : await this.loadTask(transaction, request)
        if (currentTask.status !== 'completed') {
          throw new LearningCoreError('invalid_state', '当前任务状态不允许完成')
        }

        const transactionEvidence = this.bindEvidenceTransaction(transaction)
        const sourceRecord = await this.findByTaskRef(transactionEvidence, request)
        if (sourceRecord) return this.replay(request, inputHash, sourceRecord)

        const contentRefs = this.contentRefs(currentTask, request.taskRef)
        const receipt = await transactionEvidence.record([{
          idempotencyKey: request.context.idempotencyKey,
          learnerRef: request.learnerRef,
          behaviorType: 'task_completed',
          source: { type: 'task', ref: request.taskRef },
          contentRefs,
          knowledgePointRefs: [],
          occurredAt: completedAt.toISOString(),
          result: {
            status: 'completed',
            stateVersion: 1,
            taskType: currentTask.taskType,
          },
          evidence: {
            refs: contentRefs.slice(1),
            inputHash,
          },
        }], {
          requestId: request.context.requestId,
          correlationId: request.context.correlationId,
          ...(request.context.causationId
            ? { causationId: request.context.causationId }
            : {}),
        })
        if (receipt.results[0].status === 'conflict') {
          throw new LearningCoreError('idempotency_conflict', '任务完成幂等键与已有记录冲突')
        }
        if (receipt.results[0].status === 'duplicate') {
          const replay = await this.findByIdempotencyKey(transactionEvidence, request)
          if (replay) return this.replay(request, inputHash, replay)
        }
        return {
          stateVersion: 1,
          completedAt: completedAt.toISOString(),
          taskType: currentTask.taskType,
          evidenceRefs: [receipt.results[0].evidenceRef],
          correlationId: request.context.correlationId,
        }
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '任务完成结果暂时无法保存')
    }
  }

  private async loadTask(store: TaskStore, request: TaskCompletionRequest): Promise<DailyTask> {
    const id = this.readNumericRef(request.taskRef, 'daily-task')
    const userId = this.readNumericRef(request.learnerRef, 'student')
    const task = await store.studyTasksDaily.findFirst({ where: { id, userId } })
    if (!task) throw new LearningCoreError('not_found', '学习任务不存在')
    return task
  }

  private async findByIdempotencyKey(evidence: LearningEvidence, request: TaskCompletionRequest) {
    const result = await evidence.query({
      learnerRef: request.learnerRef,
      idempotencyKey: request.context.idempotencyKey,
      limit: 1,
    })
    return result.records[0]
  }

  private async findByTaskRef(evidence: LearningEvidence, request: TaskCompletionRequest) {
    const result = await evidence.query({
      learnerRef: request.learnerRef,
      behaviorTypes: ['task_completed'],
      sourceRef: request.taskRef,
      limit: 1,
    })
    return result.records[0]
  }

  private replay(
    request: TaskCompletionRequest,
    inputHash: string,
    existing: LearningEvidenceRecord,
  ): TaskCompletionResult {
    if (existing.behaviorType !== 'task_completed'
      || existing.source.ref !== request.taskRef
      || existing.evidence?.inputHash !== inputHash
      || existing.result.status !== 'completed') {
      throw new LearningCoreError('idempotency_conflict', '任务完成幂等键与已有记录冲突')
    }
    return {
      stateVersion: existing.result.stateVersion || 1,
      completedAt: existing.occurredAt,
      taskType: existing.result.taskType,
      evidenceRefs: [existing.evidenceRef],
      correlationId: existing.correlationId,
    }
  }

  private contentRefs(task: DailyTask, taskRef: string): string[] {
    return [
      taskRef,
      ...(task.sourceType === 'auto_generate' && task.sourceId
        ? [`lesson:${task.sourceId}`]
        : []),
    ]
  }

  private inputHash(request: TaskCompletionRequest): string {
    return createHash('sha256')
      .update(JSON.stringify({ learnerRef: request.learnerRef, taskRef: request.taskRef }))
      .digest('hex')
  }

  private readNumericRef(ref: string, prefix: string): number {
    const value = Number(ref.slice(prefix.length + 1))
    if (!ref.startsWith(`${prefix}:`) || !Number.isInteger(value) || value <= 0) {
      throw new LearningCoreError('invalid_command', `无效的 ${prefix} 引用`)
    }
    return value
  }
}

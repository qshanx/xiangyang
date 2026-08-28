import type { PrismaClient } from '@prisma/client'
import type { LearningEvidence } from '../../evidence/public/v1'
import { LearningCoreError } from '../../public/v1'
import type {
  PlanItemMaterializationProcessor,
  PlanItemMaterializationRequest,
  PlanItemMaterializationResult,
} from '../../implementation/intervention-ports'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'
import type { LearningCalendarPolicy } from '../../plan/public/v1'

type DailyTaskRow = {
  id: number
  userId: number
  taskType: string
  sourceType: string | null
  sourceId: number | null
  title: string
  description: string | null
  status: string
  taskDate: Date | string
  createdAt: Date | string
}

type MaterializationTransaction = {
  studyTasksDaily: {
    findFirst(args: {
      where: {
        userId: number
        taskDate: Date
        sourceType: string
        sourceId: number
      }
    }): Promise<DailyTaskRow | null>
    create(args: {
      data: {
        userId: number
        taskType: string
        sourceType: string
        sourceId: number
        title: string
        description: string | null
        status: string
        taskDate: Date
        learningLocalDate: string
        learningTimezone: string
      }
    }): Promise<DailyTaskRow>
  }
}

type MaterializationStore = MaterializationTransaction & {
  $transaction<T>(
    work: (transaction: MaterializationTransaction, rawTransaction: unknown) => Promise<T>,
  ): Promise<T>
}

type BindEvidenceTransaction = (transaction: unknown) => LearningEvidence

export function createPrismaPlanItemMaterializationStore(
  prisma: PrismaClient,
): MaterializationStore {
  const bindTransaction = (
    transaction: Pick<PrismaClient, 'studyTasksDaily'>,
  ): MaterializationTransaction => ({
    studyTasksDaily: {
      findFirst: args => transaction.studyTasksDaily.findFirst(args),
      create: args => transaction.studyTasksDaily.create(args),
    },
  })
  return {
    ...bindTransaction(prisma),
    $transaction: work => prisma.$transaction(transaction => (
      work(bindTransaction(transaction), transaction)
    )),
  }
}

/**
 * 已确认计划项物化：教师任务与到期复测已是正式任务不经过这里；
 * 普通候选只在学生承诺后经此窄命令按来源引用幂等创建一条 StudyTasksDaily。
 */
export class PrismaPlanItemMaterializationProcessor implements PlanItemMaterializationProcessor {
  constructor(
    private readonly store: MaterializationStore,
    private readonly evidence: LearningEvidence,
    private readonly bindEvidenceTransaction: BindEvidenceTransaction,
    private readonly calendarPolicy: LearningCalendarPolicy,
  ) {}

  async materialize(
    request: PlanItemMaterializationRequest,
  ): Promise<PlanItemMaterializationResult> {
    const userId = requireCanonicalNumericLearningRef(request.learnerRef, 'student')
    const source = this.parsePlanSource(request.planSourceRef)
    const taskDate = new Date(request.scheduledFor)
    if (!Number.isFinite(taskDate.getTime())) {
      throw new LearningCoreError('invalid_command', '计划项物化日期无效')
    }
    const calendarDate = await this.calendarPolicy.localDate({ learnerRef: request.learnerRef as `student:${number}`, occurredAt: taskDate.toISOString() })
    try {
      return await this.store.$transaction(async (transaction, rawTransaction) => {
        const existing = await transaction.studyTasksDaily.findFirst({
          where: { userId, taskDate, sourceType: source.sourceType, sourceId: source.sourceId },
        })
        const task = existing || await transaction.studyTasksDaily.create({
          data: {
            userId,
            taskType: request.taskType,
            sourceType: source.sourceType,
            sourceId: source.sourceId,
            title: request.title,
            description: request.description,
            status: 'pending',
            taskDate,
            learningLocalDate: calendarDate.localDate,
            learningTimezone: calendarDate.timezone,
          },
        })
        const result = existing
          ? this.replay(request, task)
          : this.toResult(request, task, true)
        await this.recordCommittedEvidence(rawTransaction, request, result, task)
        return result
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      // 并发创建撞上唯一约束时回读同一来源，保证重放返回同一 taskRef。
      try {
        return await this.store.$transaction(async (transaction, rawTransaction) => {
          const raced = await transaction.studyTasksDaily.findFirst({
            where: { userId, taskDate, sourceType: source.sourceType, sourceId: source.sourceId },
          })
          if (!raced) throw error
          const result = this.replay(request, raced)
          await this.recordCommittedEvidence(rawTransaction, request, result, raced)
          return result
        })
      } catch (recoveryError) {
        if (recoveryError instanceof LearningCoreError) throw recoveryError
        throw new LearningCoreError('dependency_unavailable', '计划项物化结果暂时无法保存')
      }
    }
  }

  private async recordCommittedEvidence(
    rawTransaction: unknown,
    request: PlanItemMaterializationRequest,
    result: PlanItemMaterializationResult,
    task: DailyTaskRow,
  ): Promise<void> {
    const receipt = await this.bindEvidenceTransaction(rawTransaction).record([{
      idempotencyKey: `plan-item-commit:${request.planSourceRef}`,
      learnerRef: request.learnerRef,
      behaviorType: 'plan_item_committed',
      source: { type: 'plan_item', ref: request.planSourceRef },
      contentRefs: [result.taskRef],
      knowledgePointRefs: [],
      occurredAt: this.createdAt(task),
      result: {
        status: 'observed',
        stateVersion: result.stateVersion,
        taskType: request.taskType,
        taskRef: result.taskRef,
      },
    }], {
      requestId: request.context.requestId,
      correlationId: request.context.correlationId,
      ...(request.context.causationId ? { causationId: request.context.causationId } : {}),
    })
    if (receipt.results[0].status === 'conflict') {
      throw new LearningCoreError('idempotency_conflict', '计划项物化事实与已有记录冲突')
    }
  }

  private replay(
    request: PlanItemMaterializationRequest,
    existing: DailyTaskRow,
  ): PlanItemMaterializationResult {
    if (existing.title !== request.title
      || existing.description !== request.description
      || existing.taskType !== request.taskType
      || new Date(existing.taskDate).getTime() !== new Date(request.scheduledFor).getTime()) {
      throw new LearningCoreError('idempotency_conflict', '计划项物化来源与已有任务冲突')
    }
    return this.toResult(request, existing, false)
  }

  private createdAt(task: DailyTaskRow): string {
    const createdAt = new Date(task.createdAt)
    if (!Number.isFinite(createdAt.getTime())) {
      throw new LearningCoreError('invalid_state', '物化任务创建时间无效')
    }
    return createdAt.toISOString()
  }

  private toResult(
    request: PlanItemMaterializationRequest,
    task: DailyTaskRow,
    created: boolean,
  ): PlanItemMaterializationResult {
    if (!Number.isSafeInteger(task.id) || task.id <= 0) {
      throw new LearningCoreError('invalid_state', '物化任务数据无效')
    }
    return {
      taskRef: `daily-task:${task.id}`,
      correlationId: request.context.correlationId,
      stateVersion: 1,
      created,
    }
  }

  private parsePlanSource(planSourceRef: string): { sourceType: string; sourceId: number } {
    if (isPlanRef(planSourceRef, 'plan-item')) {
      return {
        sourceType: 'learning_plan_item',
        sourceId: requireCanonicalNumericLearningRef(planSourceRef, 'plan-item'),
      }
    }
    return {
      sourceType: 'family_agreement',
      sourceId: requireCanonicalNumericLearningRef(planSourceRef, 'family-agreement'),
    }
  }
}

function isPlanRef(ref: string, prefix: string): boolean {
  return new RegExp(`^${prefix}:[1-9]\\d*$`).test(ref)
}

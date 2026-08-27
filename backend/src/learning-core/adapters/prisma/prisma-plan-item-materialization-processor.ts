import type { PrismaClient } from '@prisma/client'
import { LearningCoreError } from '../../public/v1'
import type {
  PlanItemMaterializationProcessor,
  PlanItemMaterializationRequest,
  PlanItemMaterializationResult,
} from '../../implementation/intervention-ports'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'

type DailyTaskRow = {
  id: number
  userId: number
  taskType: string
  sourceType: string | null
  sourceId: number | null
  title: string
  status: string
  taskDate: Date | string
}

type MaterializationStore = {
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
      }
    }): Promise<DailyTaskRow>
  }
}

export function createPrismaPlanItemMaterializationStore(
  prisma: PrismaClient,
): MaterializationStore {
  return prisma as unknown as MaterializationStore
}

/**
 * 已确认计划项物化：教师任务与到期复测已是正式任务不经过这里；
 * 普通候选只在学生承诺后经此窄命令按来源引用幂等创建一条 StudyTasksDaily。
 */
export class PrismaPlanItemMaterializationProcessor implements PlanItemMaterializationProcessor {
  constructor(private readonly store: MaterializationStore) {}

  async materialize(
    request: PlanItemMaterializationRequest,
  ): Promise<PlanItemMaterializationResult> {
    const userId = requireCanonicalNumericLearningRef(request.learnerRef, 'student')
    const source = this.parsePlanSource(request.planSourceRef)
    const taskDate = new Date(request.scheduledFor)
    if (!Number.isFinite(taskDate.getTime())) {
      throw new LearningCoreError('invalid_command', '计划项物化日期无效')
    }
    try {
      const existing = await this.store.studyTasksDaily.findFirst({
        where: { userId, taskDate, sourceType: source.sourceType, sourceId: source.sourceId },
      })
      if (existing) return this.replay(request, existing)
      const created = await this.store.studyTasksDaily.create({
        data: {
          userId,
          taskType: request.taskType,
          sourceType: source.sourceType,
          sourceId: source.sourceId,
          title: request.title,
          description: request.description,
          status: 'pending',
          taskDate,
        },
      })
      return this.toResult(request, created, true)
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      // 并发创建撞上唯一约束时回读同一来源，保证重放返回同一 taskRef。
      const raced = await this.store.studyTasksDaily
        .findFirst({
          where: { userId, taskDate, sourceType: source.sourceType, sourceId: source.sourceId },
        })
        .catch(() => null)
      if (raced) return this.replay(request, raced)
      throw new LearningCoreError('dependency_unavailable', '计划项物化结果暂时无法保存')
    }
  }

  private replay(
    request: PlanItemMaterializationRequest,
    existing: DailyTaskRow,
  ): PlanItemMaterializationResult {
    if (existing.title !== request.title || existing.taskType !== request.taskType) {
      throw new LearningCoreError('idempotency_conflict', '计划项物化来源与已有任务冲突')
    }
    return this.toResult(request, existing, false)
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

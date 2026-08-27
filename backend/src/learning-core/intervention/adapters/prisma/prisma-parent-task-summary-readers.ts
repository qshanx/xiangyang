import type { PrismaClient } from '@prisma/client'
import { LearningCoreError } from '../../../public/v1/errors'
import { readCanonicalNumericLearningRef } from '../../../implementation/canonical-learning-ref'
import type {
  ParentTaskCurrentFact,
  ParentTaskReminderFact,
  ParentTaskSummaryReminderReader,
  ParentTaskSummaryTaskReader,
} from '../../public/v1'

type ReminderRow = { dailyTaskId: number; sentAt: Date }
type TaskRow = {
  id: number
  userId: number
  taskType: string
  status: string
  taskDate: Date
  sourceType: string | null
  sourceId: number | null
}
type PublicationRow = { scheduledFor: Date; dueAt: Date | null }

export class PrismaParentTaskSummaryReminderReader implements ParentTaskSummaryReminderReader {
  constructor(private readonly prisma: PrismaClient) {}

  async listForLearner(input: {
    learnerRef: `student:${number}`
    asOf: string
    after?: { sentAt: string; dailyTaskId: number }
    take: 20
  }): Promise<ParentTaskReminderFact[]> {
    const childId = this.id(input.learnerRef, 'student')
    const asOf = this.instant(input.asOf)
    const after = input.after && { sentAt: this.instant(input.after.sentAt), dailyTaskId: input.after.dailyTaskId }
    if (input.take !== 20 || (after && (!Number.isSafeInteger(after.dailyTaskId) || after.dailyTaskId <= 0))) {
      throw new LearningCoreError('invalid_command', '任务摘要游标无效')
    }
    try {
      const rows = await (this.prisma.learningReminder as any).findMany({
        where: {
          childId,
          sentAt: {
            lte: asOf,
            ...(after ? {} : {}),
          },
          ...(after ? { OR: [
            { sentAt: { lt: after.sentAt } },
            { sentAt: after.sentAt, dailyTaskId: { lt: after.dailyTaskId } },
          ] } : {}),
        },
        select: { dailyTaskId: true, sentAt: true },
        orderBy: [{ sentAt: 'desc' }, { dailyTaskId: 'desc' }],
        take: 20,
      }) as ReminderRow[]
      return rows.map(row => ({ taskRef: `daily-task:${row.dailyTaskId}`, sentAt: row.sentAt.toISOString() }))
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '任务提醒摘要暂时无法读取')
    }
  }

  async findForLearnerTask(input: {
    learnerRef: `student:${number}`
    taskRef: `daily-task:${number}`
  }): Promise<ParentTaskReminderFact | null> {
    const childId = this.id(input.learnerRef, 'student')
    const dailyTaskId = this.id(input.taskRef, 'daily-task')
    try {
      const row = await (this.prisma.learningReminder as any).findFirst({
        where: { childId, dailyTaskId },
        select: { dailyTaskId: true, sentAt: true },
      }) as ReminderRow | null
      return row ? { taskRef: `daily-task:${row.dailyTaskId}`, sentAt: row.sentAt.toISOString() } : null
    } catch {
      throw new LearningCoreError('dependency_unavailable', '任务提醒摘要暂时无法读取')
    }
  }

  private id(ref: string, prefix: string): number {
    const id = readCanonicalNumericLearningRef(ref, prefix)
    if (id === null) throw new LearningCoreError('invalid_command', '任务摘要引用无效')
    return id
  }

  private instant(value: string): Date {
    const timestamp = Date.parse(value)
    if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString() !== value) {
      throw new LearningCoreError('invalid_command', '任务摘要时间无效')
    }
    return new Date(timestamp)
  }
}

export class PrismaParentTaskSummaryTaskReader implements ParentTaskSummaryTaskReader {
  constructor(private readonly prisma: PrismaClient) {}

  async findForLearnerTask(input: {
    learnerRef: `student:${number}`
    taskRef: `daily-task:${number}`
  }): Promise<ParentTaskCurrentFact | null> {
    const learnerId = this.id(input.learnerRef, 'student')
    const taskId = this.id(input.taskRef, 'daily-task')
    try {
      const task = await this.prisma.studyTasksDaily.findFirst({
        where: { id: taskId, userId: learnerId },
        select: { id: true, userId: true, taskType: true, status: true, taskDate: true, sourceType: true, sourceId: true },
      }) as TaskRow | null
      if (!task) return null
      if (!['practice', 'review', 'lesson', 'daily'].includes(task.taskType) || !['pending', 'completed', 'skipped'].includes(task.status)) {
        throw new LearningCoreError('dependency_unavailable', '任务摘要状态不完整')
      }
      const plannedAt = this.utc(task.taskDate)
      let dueAt: string | null = null
      if (task.sourceType === 'teacher_assignment') {
        if (!task.sourceId || !Number.isSafeInteger(task.sourceId) || task.sourceId <= 0) {
          throw new LearningCoreError('dependency_unavailable', '教师任务发布信息不完整')
        }
        const publication = await this.prisma.teacherTaskPublication.findUnique({
          where: { id: task.sourceId }, select: { scheduledFor: true, dueAt: true },
        }) as PublicationRow | null
        if (!publication || this.utc(publication.scheduledFor) !== plannedAt) {
          throw new LearningCoreError('dependency_unavailable', '教师任务发布时间不一致')
        }
        dueAt = publication.dueAt ? this.utc(publication.dueAt) : null
      }
      return {
        taskRef: `daily-task:${task.id}`,
        taskType: task.taskType as ParentTaskCurrentFact['taskType'],
        status: task.status as ParentTaskCurrentFact['status'],
        plannedAt,
        dueAt,
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '任务摘要暂时无法读取')
    }
  }

  private id(ref: string, prefix: string): number {
    const id = readCanonicalNumericLearningRef(ref, prefix)
    if (id === null) throw new LearningCoreError('invalid_command', '任务摘要引用无效')
    return id
  }

  private utc(value: Date): string {
    const iso = value.toISOString()
    if (new Date(iso).toISOString() !== iso) throw new LearningCoreError('dependency_unavailable', '任务摘要时间无效')
    return iso
  }
}

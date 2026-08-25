import type { PrismaClient } from '@prisma/client'
import type { LearnerTodayTask } from '../../public/v1'
import { LearningCoreError } from '../../public/v1'
import type {
  LearnerTaskReader,
  LearnerTodayTasksRequest,
} from '../../implementation/intervention-ports'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'
import { readTeacherTaskPublicationContext, type TeacherTaskPublicationContext } from '../../teacher-task/implementation/teacher-task-publication-context'

type DailyTaskRow = {
  id: number
  taskType: string
  title: string
  description: string | null
  status: string
  taskDate: Date | string
  sourceType: string | null
  sourceId: number | null
}

type TeacherTaskPublicationRow = {
  id: number
  correlationId: string
  contentScope: unknown
  guidance: unknown
}

type LearnerTodayTaskStore = {
  studyTasksDaily: {
    findMany(args: {
      where: {
        userId: number
        taskDate: { gte: Date; lt: Date }
      }
      orderBy: Array<{ status: 'asc' } | { sortOrder: 'asc' } | { id: 'asc' }>
      select: {
        id: true
        taskType: true
        title: true
        description: true
        status: true
        taskDate: true
        sourceType: true
        sourceId: true
      }
    }): Promise<DailyTaskRow[]>
  }
  teacherTaskPublication: {
    findMany(args: {
      where: { id: { in: number[] } }
      select: { id: true; correlationId: true; contentScope: true; guidance: true }
    }): Promise<TeacherTaskPublicationRow[]>
  }
}

export function createPrismaLearnerTodayTaskStore(
  prisma: PrismaClient,
): LearnerTodayTaskStore {
  return prisma as unknown as LearnerTodayTaskStore
}

export class PrismaLearnerTodayTaskReader implements LearnerTaskReader {
  constructor(private readonly store: LearnerTodayTaskStore) {}

  async listToday(request: LearnerTodayTasksRequest): Promise<LearnerTodayTask[]> {
    const learnerId = requireCanonicalNumericLearningRef(request.learnerRef, 'student')
    const from = this.readUtcDayStart(request.scheduledFor)
    const until = new Date(from)
    until.setUTCDate(until.getUTCDate() + 1)
    try {
      const tasks = await this.store.studyTasksDaily.findMany({
        where: { userId: learnerId, taskDate: { gte: from, lt: until } },
        orderBy: [{ status: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          taskType: true,
          title: true,
          description: true,
          status: true,
          taskDate: true,
          sourceType: true,
          sourceId: true,
        },
      })
      const publications = await this.readTeacherPublications(tasks)
      return tasks.map(task => this.toPublicTask(task, publications.get(task.sourceId || -1)))
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '今日学习任务暂时无法读取')
    }
  }

  private async readTeacherPublications(tasks: DailyTaskRow[]) {
    const publicationIds = tasks
      .filter(task => task.sourceType === 'teacher_assignment' && task.sourceId)
      .map(task => task.sourceId!)
    if (publicationIds.length === 0) return new Map<number, TeacherTaskPublicationContext>()
    const rows = await this.store.teacherTaskPublication.findMany({
      where: { id: { in: publicationIds } },
      select: { id: true, correlationId: true, contentScope: true, guidance: true },
    })
    const publications = new Map(rows.map(row => [row.id, readTeacherTaskPublicationContext(row)]))
    for (const task of tasks) {
      if (task.sourceType === 'teacher_assignment'
        && (!task.sourceId || !publications.has(task.sourceId))) {
        throw new LearningCoreError('invalid_state', '教师任务发布批次不存在')
      }
    }
    return publications
  }

  private toPublicTask(
    task: DailyTaskRow,
    publication?: TeacherTaskPublicationContext,
  ): LearnerTodayTask {
    const taskType = this.readTaskType(task.taskType)
    const status = this.readStatus(task.status)
    const title = task.title.trim()
    if (!title || (task.description !== null && typeof task.description !== 'string')) {
      throw new LearningCoreError('invalid_state', '今日学习任务数据无效')
    }
    const scheduledFor = new Date(task.taskDate)
    if (!Number.isFinite(scheduledFor.getTime())) {
      throw new LearningCoreError('invalid_state', '今日学习任务日期无效')
    }
    return {
      taskRef: `daily-task:${task.id}`,
      taskType,
      title,
      description: task.description,
      status,
      scheduledFor: scheduledFor.toISOString(),
      ...(publication
        ? {
          correlationId: publication.correlationId,
          ...(publication.contentScope ? { contentScope: publication.contentScope } : {}),
          taskOrigin: { kind: 'teacher', publicationRef: publication.publicationRef },
          guidance: publication.guidance,
        }
        : {}),
    }
  }

  private readUtcDayStart(value: string): Date {
    const date = new Date(value)
    if (!Number.isFinite(date.getTime()) || date.toISOString() !== value
      || date.getUTCHours() !== 0 || date.getUTCMinutes() !== 0
      || date.getUTCSeconds() !== 0 || date.getUTCMilliseconds() !== 0) {
      throw new LearningCoreError('invalid_command', '今日学习任务日期无效')
    }
    return date
  }

  private readTaskType(value: string): LearnerTodayTask['taskType'] {
    if (value === 'practice' || value === 'review' || value === 'lesson' || value === 'daily') {
      return value
    }
    throw new LearningCoreError('invalid_state', '今日学习任务类型不受支持')
  }

  private readStatus(value: string): LearnerTodayTask['status'] {
    if (value === 'pending' || value === 'completed' || value === 'skipped') return value
    throw new LearningCoreError('invalid_state', '今日学习任务状态无效')
  }
}

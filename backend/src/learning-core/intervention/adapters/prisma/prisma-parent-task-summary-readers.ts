import type { PrismaClient } from '@prisma/client'
import { LearningCoreError } from '../../../public/v1/errors'
import { readCanonicalNumericLearningRef } from '../../../implementation/canonical-learning-ref'
import type {
  ParentTaskCurrentFact,
  ParentTaskReminderFact,
  ParentTaskSummaryReminderReader,
  ParentTaskSummaryTaskReader,
  ParentTaskCalendarReader,
  ParentTaskCalendarDayFact,
  ParentTaskCalendarMonthFact,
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
type CalendarTaskRow = {
  id: number
  learningLocalDate: string
  learningTimezone: string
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

/** Calendar is intentionally separate from reminder/task-detail readers. */
export class PrismaParentTaskCalendarReader implements ParentTaskCalendarReader {
  constructor(private readonly prisma: PrismaClient) {}
  async month(input: Parameters<ParentTaskCalendarReader['month']>[0]): Promise<ParentTaskCalendarMonthFact[]> {
    const learnerId = this.id(input.learnerRef)
    try {
      await this.assertReady(learnerId, input.scope.calendarRevision)
      const malformed = await this.prisma.$queryRawUnsafe<Array<{ id: number }>>(
        `SELECT "id" FROM "study_tasks_daily"
         WHERE "user_id" = $1
           AND "learning_local_date" LIKE $2
           AND "learning_local_date" <= $3
           AND (
             "id" <= 0
             OR "learning_timezone" IS DISTINCT FROM $4
             OR "task_type" NOT IN ('practice', 'review', 'lesson', 'daily')
             OR "status" NOT IN ('pending', 'completed', 'skipped')
             OR "learning_local_date" IS DISTINCT FROM
               to_char(("task_date" AT TIME ZONE 'UTC') AT TIME ZONE $4, 'YYYY-MM-DD')
           )
         LIMIT 1`,
        learnerId,
        `${input.scope.month}-%`,
        input.scope.throughLocalDate,
        input.scope.timezone,
      )
      if (malformed.length) throw new LearningCoreError('dependency_unavailable', '学习日历事实不完整')
      const rows = await (this.prisma.studyTasksDaily as any).groupBy({
        by: ['learningLocalDate', 'status'],
        where: { userId: learnerId, learningLocalDate: { startsWith: `${input.scope.month}-`, lte: input.scope.throughLocalDate }, learningTimezone: input.scope.timezone },
        _count: { _all: true }, orderBy: [{ learningLocalDate: 'asc' }, { status: 'asc' }], take: 94,
      }) as Array<{ learningLocalDate: string; status: string; _count: { _all: number } }>
      if (rows.length > 93) throw new LearningCoreError('dependency_unavailable', '学习日历摘要不完整')
      const days = new Map<string, ParentTaskCalendarMonthFact>()
      for (const row of rows) {
        if (!this.localDate(row.learningLocalDate) || !row.learningLocalDate.startsWith(`${input.scope.month}-`) || !['pending', 'completed', 'skipped'].includes(row.status) || !Number.isSafeInteger(row._count._all) || row._count._all < 1) throw new LearningCoreError('dependency_unavailable', '学习日历事实不完整')
        const day = days.get(row.learningLocalDate) || { localDate: row.learningLocalDate, planned: 0, completed: 0, pending: 0, skipped: 0 }
        day.planned += row._count._all; day[row.status as 'completed' | 'pending' | 'skipped'] += row._count._all; days.set(row.learningLocalDate, day)
      }
      await this.assertRevision(learnerId, input.scope.calendarRevision)
      return [...days.values()]
    } catch (error) { if (error instanceof LearningCoreError) throw error; throw new LearningCoreError('dependency_unavailable', '学习日历暂时无法读取') }
  }
  async day(input: Parameters<ParentTaskCalendarReader['day']>[0]): Promise<ParentTaskCalendarDayFact[]> {
    const learnerId = this.id(input.learnerRef)
    if (input.take !== 51) throw new LearningCoreError('invalid_command', '学习日历分页无效')
    try {
      await this.assertReady(learnerId, input.scope.calendarRevision)
      const rows = await (this.prisma.studyTasksDaily as any).findMany({
        where: { userId: learnerId, learningLocalDate: input.localDate, learningTimezone: input.scope.timezone, ...(input.after ? { OR: [{ taskDate: { gt: new Date(input.after.plannedAt) } }, { taskDate: new Date(input.after.plannedAt), id: { gt: input.after.taskId } }] } : {}) },
        select: { id: true, learningLocalDate: true, learningTimezone: true, taskType: true, status: true, taskDate: true, sourceType: true, sourceId: true }, orderBy: [{ taskDate: 'asc' }, { id: 'asc' }], take: 51,
      }) as CalendarTaskRow[]
      const facts = await Promise.all(rows.map(async row => {
        if (!this.localDate(row.learningLocalDate) || row.learningTimezone !== input.scope.timezone || !['practice', 'review', 'lesson', 'daily'].includes(row.taskType) || !['pending', 'completed', 'skipped'].includes(row.status) || this.taskLocalDate(row.taskDate, input.scope.timezone) !== row.learningLocalDate) throw new LearningCoreError('dependency_unavailable', '学习日历日期事实不一致')
        const dueAt = row.sourceType === 'teacher_assignment'
          ? await this.teacherDueAt(row.sourceId, row.taskDate)
          : null
        return { taskRef: `daily-task:${row.id}` as `daily-task:${number}`, localDate: row.learningLocalDate, taskType: row.taskType as ParentTaskCalendarDayFact['taskType'], status: row.status as ParentTaskCalendarDayFact['status'], plannedAt: row.taskDate.toISOString(), dueAt, sort: { plannedAt: row.taskDate.toISOString(), taskId: row.id } }
      }))
      await this.assertRevision(learnerId, input.scope.calendarRevision)
      return facts
    } catch (error) { if (error instanceof LearningCoreError) throw error; throw new LearningCoreError('dependency_unavailable', '学习日历暂时无法读取') }
  }
  private id(ref: string): number { const id = readCanonicalNumericLearningRef(ref, 'student'); if (id === null) throw new LearningCoreError('invalid_command', '学习日历引用无效'); return id }
  private async assertReady(learnerId: number, revision: number): Promise<void> {
    const audit = await (this.prisma as any).learningCalendarBackfillAudit.findUnique({ where: { id: 1 }, select: { completedAt: true, policyVersion: true, timezone: true, taskCount: true, verifiedTaskCount: true } })
    if (!audit?.completedAt || audit.policyVersion !== 1 || audit.timezone !== 'Asia/Shanghai' || audit.taskCount !== audit.verifiedTaskCount) throw new LearningCoreError('dependency_unavailable', '学习日历回填尚未完成')
    await this.assertRevision(learnerId, revision)
  }
  private async assertRevision(learnerId: number, expected: number): Promise<void> {
    const revision = await (this.prisma as any).learningCalendarRevision.findUnique({ where: { learnerId }, select: { revision: true } })
    if (!revision) throw new LearningCoreError('dependency_unavailable', '学习日历版本尚未初始化')
    if (revision && revision.revision !== expected) throw new LearningCoreError('invalid_state', '学习日历已更新')
  }
  private localDate(value: string): boolean { return /^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(value) && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value }
  private taskLocalDate(value: Date, timezone: string): string {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(value)
    const part = (type: string) => parts.find(item => item.type === type)?.value
    return `${part('year')}-${part('month')}-${part('day')}`
  }
  private async teacherDueAt(sourceId: number | null, taskDate: Date): Promise<string | null> {
    if (!Number.isSafeInteger(sourceId) || sourceId === null || sourceId < 1) throw new LearningCoreError('dependency_unavailable', '学习日历教师任务不完整')
    const publication = await this.prisma.teacherTaskPublication.findUnique({ where: { id: sourceId }, select: { scheduledFor: true, dueAt: true } })
    if (!publication || publication.scheduledFor.getTime() !== taskDate.getTime()) throw new LearningCoreError('dependency_unavailable', '学习日历教师任务排期不一致')
    return publication.dueAt?.toISOString() || null
  }
}

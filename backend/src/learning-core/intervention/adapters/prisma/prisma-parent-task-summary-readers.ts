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
type FuturePartition =
  | { kind: 'day'; localDate: string; after?: { plannedAt: string; taskId: number } }
  | { kind: 'overdue'; after?: { localDate: string; plannedAt: string; taskId: number } }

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
  async future(input: Parameters<NonNullable<ParentTaskCalendarReader['future']>>[0]) {
    const learnerId = this.id(input.learnerRef)
    try {
      await this.assertReady(learnerId, input.scope.calendarRevision)
      await this.assertFutureFacts(learnerId, input.scope)
      await this.assertAllFutureSources(learnerId, input.scope)
      const rows = await (this.prisma as any).$queryRawUnsafe(
        `SELECT "learning_local_date" AS "learningLocalDate", COUNT(*)::integer AS "pending"
           FROM "study_tasks_daily"
          WHERE "user_id" = $1 AND "status" = 'pending' AND "learning_timezone" = $3 AND "learning_local_date" <= $2
          GROUP BY "learning_local_date" ORDER BY "learning_local_date" ASC`,
        learnerId, input.scope.futureThroughLocalDate, input.scope.timezone,
      ) as Array<{ learningLocalDate: string; pending: number }>
      let overdue = 0
      const days: Array<{ localDate: string; pending: number }> = []
      for (const row of rows) {
        if (!this.localDate(row.learningLocalDate) || !Number.isSafeInteger(row.pending) || row.pending < 1) throw new LearningCoreError('dependency_unavailable', '未来学习日历汇总不完整')
        if (row.learningLocalDate < input.scope.todayLocalDate) overdue += row.pending
        else days.push({ localDate: row.learningLocalDate, pending: row.pending })
      }
      await this.assertRevision(learnerId, input.scope.calendarRevision)
      return { days, overdue: { pending: overdue } }
    } catch (error) { if (error instanceof LearningCoreError) throw error; throw new LearningCoreError('dependency_unavailable', '未来学习日历暂时无法读取') }
  }
  async futureDay(input: Parameters<NonNullable<ParentTaskCalendarReader['futureDay']>>[0]) {
    return this.futureFacts(input, { kind: 'day', localDate: input.localDate, ...(input.after ? { after: input.after } : {}) })
  }
  async futureOverdue(input: Parameters<NonNullable<ParentTaskCalendarReader['futureOverdue']>>[0]) {
    return this.futureFacts(input, { kind: 'overdue', ...(input.after ? { after: input.after } : {}) })
  }
  private async futureFacts(input: { learnerRef: `student:${number}`; scope: import('../../public/v1').ParentTaskCalendarFutureScope; take: 51 }, partition: FuturePartition) {
    const learnerId = this.id(input.learnerRef)
    if (input.take !== 51) throw new LearningCoreError('invalid_command', '未来学习日历分页无效')
    try {
      await this.assertReady(learnerId, input.scope.calendarRevision)
      await this.assertFutureFacts(learnerId, input.scope)
      await this.assertAllFutureSources(learnerId, input.scope)
      const where = partition.kind === 'day'
        ? { learningLocalDate: partition.localDate, ...(partition.after ? { OR: [{ taskDate: { gt: new Date(partition.after.plannedAt) } }, { taskDate: new Date(partition.after.plannedAt), id: { gt: partition.after.taskId } }] } : {}) }
        : { learningLocalDate: { lt: input.scope.todayLocalDate }, ...(partition.after ? { OR: [{ learningLocalDate: { gt: partition.after.localDate } }, { learningLocalDate: partition.after.localDate, taskDate: { gt: new Date(partition.after.plannedAt) } }, { learningLocalDate: partition.after.localDate, taskDate: new Date(partition.after.plannedAt), id: { gt: partition.after.taskId } }] } : {}) }
      const rows = await (this.prisma.studyTasksDaily as any).findMany({
        where: { userId: learnerId, learningTimezone: input.scope.timezone, status: 'pending', ...where },
        select: { id: true, learningLocalDate: true, learningTimezone: true, taskType: true, status: true, taskDate: true, sourceType: true, sourceId: true }, orderBy: [{ learningLocalDate: 'asc' }, { taskDate: 'asc' }, { id: 'asc' }], take: 51,
      }) as CalendarTaskRow[]
      const dueAt = await this.futureTeacherDueAt(rows)
      const facts = await Promise.all(rows.map(async row => {
        if (!this.localDate(row.learningLocalDate) || row.learningTimezone !== input.scope.timezone || row.status !== 'pending' || !['practice', 'review', 'lesson', 'daily'].includes(row.taskType) || this.taskLocalDate(row.taskDate, input.scope.timezone) !== row.learningLocalDate) throw new LearningCoreError('dependency_unavailable', '未来学习日历日期事实不一致')
        return { taskRef: `daily-task:${row.id}` as `daily-task:${number}`, localDate: row.learningLocalDate, taskType: row.taskType as ParentTaskCalendarDayFact['taskType'], status: 'pending' as const, plannedAt: row.taskDate.toISOString(), dueAt: dueAt.get(row.id) || null, sort: { plannedAt: row.taskDate.toISOString(), taskId: row.id } }
      }))
      await this.assertRevision(learnerId, input.scope.calendarRevision)
      return facts
    } catch (error) { if (error instanceof LearningCoreError) throw error; throw new LearningCoreError('dependency_unavailable', '未来学习日历暂时无法读取') }
  }
  private id(ref: string): number { const id = readCanonicalNumericLearningRef(ref, 'student'); if (id === null) throw new LearningCoreError('invalid_command', '学习日历引用无效'); return id }
  private async assertFutureFacts(learnerId: number, scope: import('../../public/v1').ParentTaskCalendarFutureScope): Promise<void> {
    const malformed = await (this.prisma as any).$queryRawUnsafe(
      `SELECT "id" FROM "study_tasks_daily" WHERE "user_id" = $1 AND ("id" <= 0 OR "learning_local_date" <= $2 OR to_char(("task_date" AT TIME ZONE 'UTC') AT TIME ZONE $3, 'YYYY-MM-DD') <= $2) AND ("id" <= 0 OR "learning_timezone" IS DISTINCT FROM $3 OR "task_type" NOT IN ('practice','review','lesson','daily') OR "status" NOT IN ('pending','completed','skipped') OR "learning_local_date" IS DISTINCT FROM to_char(("task_date" AT TIME ZONE 'UTC') AT TIME ZONE $3, 'YYYY-MM-DD')) LIMIT 1`,
      learnerId, scope.futureThroughLocalDate, scope.timezone,
    )
    if (malformed.length) throw new LearningCoreError('dependency_unavailable', '未来学习日历事实不完整')
  }
  private async assertAllFutureSources(learnerId: number, scope: import('../../public/v1').ParentTaskCalendarFutureScope): Promise<void> {
    const malformed = await (this.prisma as any).$queryRawUnsafe(`
      SELECT t."id" FROM "study_tasks_daily" t
      LEFT JOIN "teacher_task_publications" p ON t."source_type" = 'teacher_assignment' AND p."id" = t."source_id"
      LEFT JOIN "learning_plan_items" i ON t."source_type" = 'learning_plan_item' AND i."id" = t."source_id"
      LEFT JOIN "learning_plan_versions" v ON v."id" = i."plan_version_id"
      LEFT JOIN "family_agreements" f ON t."source_type" = 'family_agreement' AND f."id" = t."source_id"
      LEFT JOIN "learning_evidence_records" e ON t."source_type" = 'spaced_retest' AND e."id" = t."source_id"
      WHERE t."user_id" = $1
        AND (t."id" <= 0 OR t."learning_local_date" <= $2 OR to_char((t."task_date" AT TIME ZONE 'UTC') AT TIME ZONE $3, 'YYYY-MM-DD') <= $2)
        AND (
          t."source_type" IS NULL AND t."source_id" IS NOT NULL
          OR t."source_type" IN ('recommendation','weak_point','auto_generate') AND t."source_id" IS NOT NULL AND t."source_id" <= 0
          OR t."source_type" NOT IN ('recommendation','weak_point','auto_generate','teacher_assignment','spaced_retest','learning_plan_item','family_agreement')
          OR t."source_type" IN ('teacher_assignment','spaced_retest','learning_plan_item','family_agreement') AND (t."source_id" IS NULL OR t."source_id" <= 0)
          OR t."source_type" = 'teacher_assignment' AND (p."id" IS NULL OR p."task_type" IS DISTINCT FROM t."task_type" OR p."scheduled_for" IS DISTINCT FROM t."task_date")
          OR t."source_type" = 'learning_plan_item' AND (i."id" IS NULL OR v."learner_id" IS DISTINCT FROM t."user_id" OR i."materialized_task_id" IS DISTINCT FROM t."id" OR i."scheduled_for" IS DISTINCT FROM t."task_date" OR t."task_type" IS DISTINCT FROM CASE i."source_type" WHEN 'unmastered_reinforcement' THEN 'practice' WHEN 'course_next_lesson' THEN 'lesson' WHEN 'teacher_assignment' THEN 'daily' WHEN 'spaced_retest' THEN 'daily' WHEN 'family_agreement' THEN 'daily' WHEN 'student_choice' THEN 'daily' ELSE '' END)
          OR t."source_type" = 'family_agreement' AND (f."id" IS NULL OR f."learner_id" IS DISTINCT FROM t."user_id" OR f."status" IS DISTINCT FROM 'confirmed' OR f."materialized_task_id" IS DISTINCT FROM t."id" OR f."confirmed_for" IS DISTINCT FROM t."task_date" OR t."task_type" IS DISTINCT FROM CASE f."candidate_snapshot"->>'sourceType' WHEN 'unmastered_reinforcement' THEN 'practice' WHEN 'course_next_lesson' THEN 'lesson' WHEN 'teacher_assignment' THEN 'daily' WHEN 'spaced_retest' THEN 'daily' WHEN 'family_agreement' THEN 'daily' WHEN 'student_choice' THEN 'daily' ELSE '' END)
          OR t."source_type" = 'spaced_retest' AND (
            e."id" IS NULL OR e."learner_id" IS DISTINCT FROM t."user_id" OR e."behavior_type" IS DISTINCT FROM 'teachback_submitted' OR e."source_type" IS DISTINCT FROM 'teachback'
            OR e."source_ref" !~ '^teachback:micro-assessment:((([a-z][a-z0-9-]*):[1-9][0-9]*)|([1-9][0-9]*)(-([1-9][0-9]*)|:([^:[:space:]]+)))$'
            OR e."result"->>'status' IS DISTINCT FROM 'completed' OR (e."result"->>'score')::numeric IS DISTINCT FROM 100 OR (e."result"->>'correct')::boolean IS NOT TRUE
            OR t."task_type" <> 'review' OR cardinality(e."knowledge_point_refs") = 0
            OR EXISTS (SELECT 1 FROM unnest(e."knowledge_point_refs") kp WHERE kp !~ '^knowledge-point:[1-9][0-9]*$')
            OR (SELECT count(*) FROM "learning_evidence_records" s WHERE s."learner_id" = t."user_id" AND s."behavior_type" = 'retest_scheduled' AND s."source_type" = 'task' AND s."source_ref" = ('daily-task:' || t."id")) <> 1
            OR NOT EXISTS (SELECT 1 FROM "learning_evidence_records" s JOIN "learning_evidence_records" m ON m."learner_id" = t."user_id" AND m."behavior_type" = 'practice_submitted' AND m."source_type" = 'practice' AND m."correlation_id" = e."correlation_id" WHERE s."learner_id" = t."user_id" AND s."behavior_type" = 'retest_scheduled' AND s."source_type" = 'task' AND s."source_ref" = ('daily-task:' || t."id") AND s."correlation_id" = e."correlation_id" AND s."causation_id" = ('learning-evidence:' || t."source_id") AND COALESCE(s."evidence"->'refs','[]'::jsonb) ? ('learning-evidence:' || t."source_id") AND s."result"->>'earliestAt' = to_char(t."task_date" AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AND (s."result"->>'latestAt')::timestamptz > (s."result"->>'earliestAt')::timestamptz AND s."occurred_at" < (s."result"->>'earliestAt')::timestamptz AND e."source_ref" = ('teachback:' || m."source_ref") AND e."causation_id" = ('learning-evidence:' || m."id") AND m."knowledge_point_refs" @> e."knowledge_point_refs" AND m."knowledge_point_refs" <@ e."knowledge_point_refs" AND m."result"->>'status' = 'completed' AND (m."result"->>'correct')::boolean IS TRUE AND (m."result"->>'score')::numeric = 100 AND m."source_ref" IN (SELECT ref FROM jsonb_array_elements_text(COALESCE(e."evidence"->'refs','[]'::jsonb)) ref WHERE ref ~ '^micro-assessment:((([a-z][a-z0-9-]*):[1-9][0-9]*)|([1-9][0-9]*)(-([1-9][0-9]*)|:([^:[:space:]]+)))$') AND jsonb_array_length(COALESCE(m."evidence"->'refs','[]'::jsonb)) = 3 AND (SELECT count(DISTINCT q) FROM jsonb_array_elements_text(COALESCE(m."evidence"->'refs','[]'::jsonb)) q) = 3 AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements_text(COALESCE(m."evidence"->'refs','[]'::jsonb)) q WHERE q !~ '^question:[1-9][0-9]*$') AND EXISTS (SELECT 1 FROM unnest(s."content_refs") shared JOIN unnest(e."content_refs") initial ON initial = shared JOIN unnest(m."content_refs") practice ON practice = shared WHERE shared ~ '^lesson:[1-9][0-9]*$'))
          )
        ) LIMIT 1`, learnerId, scope.futureThroughLocalDate, scope.timezone)
    if (malformed.length) throw new LearningCoreError('dependency_unavailable', '未来学习日历来源不完整')
  }
  private async futureTeacherDueAt(rows: CalendarTaskRow[]): Promise<Map<number, string | null>> {
    const teacherRows = rows.filter(row => row.sourceType === 'teacher_assignment')
    if (teacherRows.some(row => !Number.isSafeInteger(row.sourceId) || row.sourceId === null || row.sourceId < 1)) throw new LearningCoreError('dependency_unavailable', '未来学习日历教师任务不完整')
    const ids = teacherRows.map(row => row.sourceId).filter((id): id is number => typeof id === 'number' && Number.isSafeInteger(id) && id > 0)
    if (!teacherRows.length) return new Map()
    const publications = await (this.prisma as any).teacherTaskPublication.findMany({ where: { id: { in: ids } }, select: { id: true, dueAt: true } })
    const dueAtBySourceId = new Map<number, string | null>(publications.map((row: any): [number, string | null] => [row.id, row.dueAt ? row.dueAt.toISOString() : null]))
    const dueAtByTaskId = new Map<number, string | null>()
    for (const row of teacherRows) {
      if (!Number.isSafeInteger(row.sourceId) || row.sourceId === null || row.sourceId < 1 || !dueAtBySourceId.has(row.sourceId)) throw new LearningCoreError('dependency_unavailable', '未来学习日历教师任务不完整')
      dueAtByTaskId.set(row.id, dueAtBySourceId.get(row.sourceId) || null)
    }
    return dueAtByTaskId
  }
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

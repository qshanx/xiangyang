import {
  LearningAccessInvalidRequestError,
  LearningAccessUnavailableError,
  LearningCoreError,
  type LearningAccess,
} from '../../public/v1'
import type {
  ParentTaskCalendarReader,
  ParentTaskCurrentFact,
  ParentTaskReminderFact,
  ParentTaskSummaryReminderReader,
  ParentTaskSummaryTaskReader,
} from '../../public/v1'
import type { LearningCalendarPolicy } from '../../plan/public/v1'
import type {
  ListParentTaskSummariesQuery,
  ParentTaskSummary,
  ParentTaskSummaryDetail,
  ParentTaskSummaryItem,
  CalendarDayQuery,
  CalendarFutureDayQuery,
  CalendarFutureOverdueQuery,
  CalendarFutureQuery,
  CalendarMonthQuery,
  ParentTaskCalendarDayPage,
  ParentTaskCalendarItem,
  ParentTaskCalendarMonth,
  ParentTaskCalendarFuture,
  ParentTaskCalendarFuturePage,
  ParentTaskCalendarFutureOverduePage,
  ReadParentTaskSummaryQuery,
} from '../public/v1'
import { ParentTaskSummaryTokenCodec } from './parent-task-summary-token-codec'

const CAPABILITY = 'parent_task_summary.read' as const
const VIEW = 'parent_task_summary' as const

export class ParentTaskSummaryHandler implements ParentTaskSummary {
  constructor(
    private readonly access: LearningAccess,
    private readonly reminders: ParentTaskSummaryReminderReader,
    private readonly tasks: ParentTaskSummaryTaskReader,
    private readonly tokens: ParentTaskSummaryTokenCodec,
    private readonly calendarPolicy?: LearningCalendarPolicy,
    private readonly calendar?: ParentTaskCalendarReader,
  ) {}

  async calendarFuture(query: CalendarFutureQuery): Promise<ParentTaskCalendarFuture> {
    this.assertQuery(query)
    await this.authorize(query)
    const policy = await this.requireCalendarPolicy().scope({ learnerRef: query.learnerRef, occurredAt: query.context.occurredAt })
    const scope = this.futureScope(policy)
    const result = await this.requireCalendar().future({ learnerRef: query.learnerRef, scope })
    const dates = this.futureDates(scope.todayLocalDate, scope.futureThroughLocalDate)
    const pending = new Map<string, number>()
    for (const day of result.days) {
      if (!dates.includes(day.localDate) || !Number.isSafeInteger(day.pending) || day.pending < 0 || pending.has(day.localDate)) throw new LearningCoreError('dependency_unavailable', '未来学习日历摘要不完整')
      pending.set(day.localDate, day.pending)
    }
    if (!result.overdue || !Number.isSafeInteger(result.overdue.pending) || result.overdue.pending < 0) throw new LearningCoreError('dependency_unavailable', '未来学习日历逾期摘要不完整')
    return { todayLocalDate: scope.todayLocalDate, throughLocalDate: scope.futureThroughLocalDate, days: dates.map(localDate => ({ localDate, pending: pending.get(localDate) || 0 })), overdue: { pending: result.overdue.pending }, futureScope: this.tokens.futureScope(this.calendarBinding(query), { ...scope, asOf: query.context.occurredAt }) }
  }

  async calendarFutureDay(query: CalendarFutureDayQuery): Promise<ParentTaskCalendarFuturePage> {
    return this.calendarFuturePage(query, 'day')
  }

  async calendarFutureOverdue(query: CalendarFutureOverdueQuery): Promise<ParentTaskCalendarFutureOverduePage> {
    return this.calendarFuturePage(query, 'overdue') as Promise<ParentTaskCalendarFutureOverduePage>
  }

  async calendarMonth(query: CalendarMonthQuery): Promise<ParentTaskCalendarMonth> {
    this.assertQuery(query)
    if (!this.month(query.month)) throw new LearningCoreError('invalid_command', '学习日历月份无效')
    await this.authorize(query)
    const policy = await this.requireCalendarPolicy().scope({ learnerRef: query.learnerRef, occurredAt: query.context.occurredAt })
    if (!this.inWindow(query.month, policy.earliestLocalDate, policy.throughLocalDate) || policy.timezone !== 'Asia/Shanghai') {
      throw new LearningCoreError('invalid_command', '学习日历月份不在可用范围')
    }
    const scope = { timezone: policy.timezone, policyVersion: policy.policyVersion, calendarRevision: policy.calendarRevision, month: query.month, throughLocalDate: policy.throughLocalDate }
    const days = await this.requireCalendar().month({ learnerRef: query.learnerRef, scope })
    const seen = new Set<string>()
    for (const day of days) {
      if (!this.localDate(day.localDate) || !day.localDate.startsWith(`${query.month}-`) || seen.has(day.localDate)
        || !this.calendarCounts(day)) throw new LearningCoreError('dependency_unavailable', '学习日历摘要不完整')
      seen.add(day.localDate)
    }
    return { days: days.map(day => ({ localDate: day.localDate, planned: day.planned, completed: day.completed, pending: day.pending, skipped: day.skipped })), calendarScope: this.tokens.calendarScope(this.calendarBinding(query), { ...scope, asOf: query.context.occurredAt }) }
  }

  async calendarDay(query: CalendarDayQuery): Promise<ParentTaskCalendarDayPage> {
    this.assertQuery(query)
    if (!this.localDate(query.localDate) || typeof query.calendarScope !== 'string' || !query.calendarScope.trim()) throw new LearningCoreError('invalid_command', '学习日历日期无效')
    await this.authorize(query)
    const scope = this.tokens.openCalendarScope(query.calendarScope, this.calendarBinding(query))
    if (!query.localDate.startsWith(`${scope.month}-`)) throw new LearningCoreError('invalid_command', '学习日历日期不在月份范围')
    const policy = await this.requireCalendarPolicy().scope({ learnerRef: query.learnerRef, occurredAt: query.context.occurredAt })
    if (!this.inWindow(scope.month, policy.earliestLocalDate, policy.throughLocalDate) || policy.calendarRevision !== scope.calendarRevision || policy.policyVersion !== scope.policyVersion || policy.timezone !== scope.timezone || policy.throughLocalDate !== scope.throughLocalDate) throw new LearningCoreError('invalid_state', '学习日历已更新')
    if (query.localDate > scope.throughLocalDate) throw new LearningCoreError('invalid_command', '学习日历日期尚不可用')
    const cursor = query.cursor === undefined ? undefined : this.tokens.openCalendarCursor(query.cursor, this.calendarBinding(query))
    if (cursor && (cursor.month !== scope.month || cursor.localDate !== query.localDate || cursor.throughLocalDate !== scope.throughLocalDate || cursor.calendarRevision !== scope.calendarRevision || cursor.asOf !== scope.asOf)) throw new LearningCoreError('invalid_command', '学习日历分页游标无效')
    const calendar = this.requireCalendar()
    const summary = await calendar.month({ learnerRef: query.learnerRef, scope })
    if (!summary.some(day => day.localDate === query.localDate && this.calendarCounts(day))) throw new LearningCoreError('not_found', '学习日历日期不可用')
    const read = await calendar.day({ learnerRef: query.learnerRef, scope, localDate: query.localDate, ...(cursor ? { after: { plannedAt: cursor.plannedAt, taskId: cursor.taskId } } : {}), take: 51 })
    if (read.length > 51) throw new LearningCoreError('dependency_unavailable', '学习日历任务分页不完整')
    const hasMore = read.length === 51
    const facts = hasMore ? read.slice(0, 50) : read
    for (const fact of facts) this.safeCalendarFact(fact, query.localDate)
    const last = facts.length ? facts[facts.length - 1] : undefined
    return { items: facts.map(({ taskType, status, plannedAt, dueAt }) => ({ safeTitle: this.safeTitle(taskType), taskType, status, plannedAt, ...(dueAt ? { dueAt } : {}) })), nextCursor: hasMore && last ? this.tokens.calendarCursor(this.calendarBinding(query), { ...scope, localDate: query.localDate, asOf: scope.asOf, plannedAt: last.sort.plannedAt, taskId: last.sort.taskId }) : null }
  }

  async list(query: ListParentTaskSummariesQuery) {
    this.assertQuery(query)
    await this.authorize(query)
    const binding = this.binding(query)
    if (query.cursor !== undefined && (typeof query.cursor !== 'string' || !query.cursor.trim())) {
      throw new LearningCoreError('invalid_command', '任务摘要游标无效')
    }
    const cursor = query.cursor === undefined ? undefined : this.tokens.openCursor(query.cursor, binding)
    const asOf = cursor?.asOf ?? new Date().toISOString()
    const facts = await this.reminders.listForLearner({
      learnerRef: query.learnerRef,
      asOf,
      ...(cursor ? { after: { sentAt: cursor.lastSentAt, dailyTaskId: cursor.lastDailyTaskId } } : {}),
      take: 20,
    })
    const items = await Promise.all(facts.map(fact => this.item(query, fact)))
    const last = facts.length > 0 ? facts[facts.length - 1] : undefined
    return {
      items,
      cursor: facts.length === 20 && last
        ? this.tokens.cursor(binding, { asOf, lastSentAt: last.sentAt, lastDailyTaskId: this.taskId(last.taskRef) })
        : null,
    }
  }

  async read(query: ReadParentTaskSummaryQuery): Promise<ParentTaskSummaryDetail> {
    this.assertReadQuery(query)
    await this.authorize(query)
    const taskRef = this.tokens.openDestination(query.destination.ref, this.binding(query))
    const reminder = await this.reminders.findForLearnerTask({ learnerRef: query.learnerRef, taskRef })
    if (!reminder || reminder.taskRef !== taskRef || !this.utc(reminder.sentAt)) {
      throw new LearningCoreError('not_found', '任务摘要不可用')
    }
    const task = await this.tasks.findForLearnerTask({ learnerRef: query.learnerRef, taskRef })
    if (!task) throw new LearningCoreError('dependency_unavailable', '任务摘要暂时不可用')
    return { ...this.toItem(query, reminder, task), ...this.safeTask(task) }
  }

  private async item(query: ListParentTaskSummariesQuery, reminder: ParentTaskReminderFact): Promise<ParentTaskSummaryItem> {
    if (!this.canonicalTaskRef(reminder.taskRef) || !this.utc(reminder.sentAt)) {
      throw new LearningCoreError('dependency_unavailable', '任务提醒摘要不完整')
    }
    const task = await this.tasks.findForLearnerTask({ learnerRef: query.learnerRef, taskRef: reminder.taskRef })
    if (!task) throw new LearningCoreError('dependency_unavailable', '任务摘要暂时不可用')
    return this.toItem(query, reminder, task)
  }

  private toItem(query: Pick<ListParentTaskSummariesQuery, 'actor' | 'learnerRef'>, reminder: ParentTaskReminderFact, task: ParentTaskCurrentFact): ParentTaskSummaryItem {
    const current = this.safeTask(task)
    if (current.taskRef !== reminder.taskRef) throw new LearningCoreError('dependency_unavailable', '任务摘要归属不一致')
    return {
      safeTitle: ({ practice: '练习任务', review: '复习任务', lesson: '课程学习任务', daily: '每日学习任务' } as const)[current.taskType],
      lastReminderAt: reminder.sentAt,
      destination: { kind: 'parent_task_summary', ref: this.tokens.destination(this.binding(query), reminder.taskRef) },
    }
  }

  private safeTask(task: ParentTaskCurrentFact): ParentTaskCurrentFact {
    if (!this.canonicalTaskRef(task.taskRef) || !['practice', 'review', 'lesson', 'daily'].includes(task.taskType)
      || !['pending', 'completed', 'skipped'].includes(task.status) || !this.utc(task.plannedAt)
      || (task.dueAt !== null && !this.utc(task.dueAt))) {
      throw new LearningCoreError('dependency_unavailable', '任务摘要状态不完整')
    }
    return task
  }

  private async authorize(query: Pick<ListParentTaskSummariesQuery, 'actor' | 'learnerRef' | 'context'>): Promise<void> {
    try {
      const result = await this.access.authorize({ ...query, capability: CAPABILITY })
      if (result.decision !== 'allow') throw new LearningCoreError('not_found', '任务摘要不可用')
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      if (error instanceof LearningAccessInvalidRequestError) throw new LearningCoreError('invalid_command', '任务摘要请求无效')
      if (error instanceof LearningAccessUnavailableError) throw new LearningCoreError('dependency_unavailable', '任务摘要授权暂时不可用')
      throw new LearningCoreError('dependency_unavailable', '任务摘要授权暂时不可用')
    }
  }

  private assertQuery(query: Pick<ListParentTaskSummariesQuery, 'actor' | 'learnerRef' | 'context'>): void {
    if (query.actor.role !== 'parent' || !this.canonicalParentRef(query.actor.actorId)
      || !this.canonicalLearnerRef(query.learnerRef) || !query.context.requestId.trim()
      || !query.context.correlationId.trim() || !this.utc(query.context.occurredAt)) {
      throw new LearningCoreError('invalid_command', '任务摘要请求无效')
    }
  }

  private assertReadQuery(query: ReadParentTaskSummaryQuery): void {
    this.assertQuery(query)
    if (query.destination?.kind !== 'parent_task_summary' || !query.destination.ref?.trim()) {
      throw new LearningCoreError('invalid_command', '任务摘要目标无效')
    }
  }

  private binding(query: Pick<ListParentTaskSummariesQuery, 'actor' | 'learnerRef'>) {
    return { actorId: query.actor.actorId, role: 'parent' as const, learnerRef: query.learnerRef, view: VIEW }
  }

  private calendarBinding(query: Pick<ListParentTaskSummariesQuery, 'actor' | 'learnerRef'>) { return { actorId: query.actor.actorId, role: 'parent' as const, learnerRef: query.learnerRef } }
  private futureScope(policy: Awaited<ReturnType<LearningCalendarPolicy['scope']>>) {
    if (policy.timezone !== 'Asia/Shanghai' || !this.localDate(policy.todayLocalDate) || !this.localDate(policy.futureThroughLocalDate || '') || this.daysBetween(policy.todayLocalDate, policy.futureThroughLocalDate!) !== 6) throw new LearningCoreError('dependency_unavailable', '未来学习日历策略不完整')
    return { timezone: policy.timezone, policyVersion: policy.policyVersion, calendarRevision: policy.calendarRevision, todayLocalDate: policy.todayLocalDate, futureThroughLocalDate: policy.futureThroughLocalDate! }
  }
  private async calendarFuturePage(query: CalendarFutureDayQuery | CalendarFutureOverdueQuery, partition: 'day' | 'overdue'): Promise<ParentTaskCalendarFuturePage | ParentTaskCalendarFutureOverduePage> {
    this.assertQuery(query)
    if (typeof query.futureScope !== 'string' || !query.futureScope.trim() || (partition === 'day' && (!this.localDate((query as CalendarFutureDayQuery).localDate)))) throw new LearningCoreError('invalid_command', '未来学习日历请求无效')
    await this.authorize(query)
    const snapshot = this.tokens.openFutureScope(query.futureScope, this.calendarBinding(query))
    const currentPolicy = await this.requireCalendarPolicy().scope({ learnerRef: query.learnerRef, occurredAt: query.context.occurredAt })
    if (snapshot.timezone !== currentPolicy.timezone) throw new LearningCoreError('invalid_state', '未来学习日历已更新')
    const current = this.futureScope(currentPolicy)
    if (snapshot.timezone !== current.timezone || snapshot.policyVersion !== current.policyVersion || snapshot.calendarRevision !== current.calendarRevision || snapshot.todayLocalDate !== current.todayLocalDate || snapshot.futureThroughLocalDate !== current.futureThroughLocalDate) throw new LearningCoreError('invalid_state', '未来学习日历已更新')
    const localDate = partition === 'day' ? (query as CalendarFutureDayQuery).localDate : undefined
    if (localDate && !this.futureDates(current.todayLocalDate, current.futureThroughLocalDate).includes(localDate)) throw new LearningCoreError('invalid_command', '未来学习日历日期不可用')
    const cursor = query.cursor === undefined ? undefined : this.tokens.openFutureCursor(query.cursor, this.calendarBinding(query), partition === 'day' ? 'calendar_future_day' : 'calendar_future_overdue')
    if (cursor && (cursor.todayLocalDate !== snapshot.todayLocalDate || cursor.futureThroughLocalDate !== snapshot.futureThroughLocalDate || cursor.timezone !== snapshot.timezone || cursor.policyVersion !== snapshot.policyVersion || cursor.calendarRevision !== snapshot.calendarRevision || cursor.asOf !== snapshot.asOf || cursor.partition !== (localDate || 'overdue') || (partition === 'day' ? cursor.localDate !== localDate : !cursor.localDate))) throw new LearningCoreError('invalid_command', '未来学习日历分页游标无效')
    const calendar = this.requireCalendar()
    const facts = partition === 'day'
      ? await calendar.futureDay({ learnerRef: query.learnerRef, scope: current, localDate: localDate!, ...(cursor ? { after: { plannedAt: cursor.plannedAt, taskId: cursor.taskId } } : {}), take: 51 })
      : await calendar.futureOverdue({ learnerRef: query.learnerRef, scope: current, ...(cursor ? { after: { localDate: cursor.localDate!, plannedAt: cursor.plannedAt, taskId: cursor.taskId } } : {}), take: 51 })
    if (facts.length > 51) throw new LearningCoreError('dependency_unavailable', '未来学习日历分页不完整')
    const page = facts.slice(0, 50)
    for (const fact of page) this.safeFutureFact(fact, current, partition, localDate)
    const last = page.at(-1)
    return { items: page.map(fact => ({ ...(partition === 'overdue' ? { localDate: fact.localDate } : {}), safeTitle: this.safeTitle(fact.taskType), taskType: fact.taskType, status: fact.status, plannedAt: fact.plannedAt, ...(fact.dueAt ? { dueAt: fact.dueAt } : {}) })), nextCursor: facts.length === 51 && last ? this.tokens.futureCursor(this.calendarBinding(query), partition === 'day' ? 'calendar_future_day' : 'calendar_future_overdue', { ...snapshot, partition: localDate || 'overdue', localDate: partition === 'day' ? localDate! : last.localDate, plannedAt: last.sort.plannedAt, taskId: last.sort.taskId }) : null }
  }
  private safeFutureFact(fact: import('../../public/v1').ParentTaskCalendarFutureFact, scope: { todayLocalDate: string; futureThroughLocalDate: string }, partition: 'day' | 'overdue', localDate?: string): void {
    this.safeCalendarFact(fact, fact.localDate)
    if (fact.status !== 'pending' || (partition === 'day' && fact.localDate !== localDate) || (partition === 'overdue' && !(fact.localDate < scope.todayLocalDate))) throw new LearningCoreError('dependency_unavailable', '未来学习日历任务不完整')
  }
  private futureDates(today: string, through: string): string[] { return Array.from({ length: 7 }, (_, index) => new Date(Date.parse(`${today}T00:00:00.000Z`) + index * 86_400_000).toISOString().slice(0, 10)).filter(value => value <= through) }
  private daysBetween(start: string, end: string): number { return Math.round((Date.parse(`${end}T00:00:00.000Z`) - Date.parse(`${start}T00:00:00.000Z`)) / 86_400_000) }
  private requireCalendarPolicy(): LearningCalendarPolicy { if (!this.calendarPolicy) throw new LearningCoreError('dependency_unavailable', '学习日历策略暂时不可用'); return this.calendarPolicy }
  private requireCalendar(): ParentTaskCalendarReader { if (!this.calendar) throw new LearningCoreError('dependency_unavailable', '学习日历任务暂时不可用'); return this.calendar }
  private month(value: string): boolean { return /^\d{4}-(0[1-9]|1[0-2])$/.test(value) }
  private localDate(value: string): boolean { return /^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(value) && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value }
  private inWindow(month: string, earliest: string, today: string): boolean { return this.month(month) && month >= earliest.slice(0, 7) && month <= today.slice(0, 7) }
  private calendarCounts(value: { planned: number; completed: number; pending: number; skipped: number }): boolean { return [value.planned, value.completed, value.pending, value.skipped].every(count => Number.isSafeInteger(count) && count >= 0) && value.planned === value.completed + value.pending + value.skipped }
  private safeCalendarFact(fact: import('../../public/v1').ParentTaskCalendarDayFact, localDate: string): void {
    if (!this.canonicalTaskRef(fact.taskRef) || fact.localDate !== localDate || !['practice', 'review', 'lesson', 'daily'].includes(fact.taskType) || !['pending', 'completed', 'skipped'].includes(fact.status) || !this.utc(fact.plannedAt) || (fact.dueAt !== null && !this.utc(fact.dueAt)) || !this.utc(fact.sort.plannedAt) || fact.sort.plannedAt !== fact.plannedAt || !Number.isSafeInteger(fact.sort.taskId) || fact.sort.taskId < 1) throw new LearningCoreError('dependency_unavailable', '学习日历任务不完整')
  }
  private safeTitle(taskType: ParentTaskCalendarItem['taskType']): ParentTaskCalendarItem['safeTitle'] { const title = ({ practice: '练习任务', review: '复习任务', lesson: '课程学习任务', daily: '每日学习任务' } as const)[taskType]; if (!title) throw new LearningCoreError('dependency_unavailable', '学习日历任务类型无效'); return title }

  private taskId(ref: string): number { return Number(ref.slice('daily-task:'.length)) }
  private canonicalTaskRef(value: string): value is `daily-task:${number}` { return /^daily-task:[1-9]\d*$/.test(value) && Number.isSafeInteger(this.taskId(value)) }
  private canonicalParentRef(value: string): value is `parent:${number}` { return /^parent:[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value.slice(7))) }
  private canonicalLearnerRef(value: string): value is `student:${number}` { return /^student:[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value.slice(8))) }
  private utc(value: string): boolean { return Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString() === value }
}

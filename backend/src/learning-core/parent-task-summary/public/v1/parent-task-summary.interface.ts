export const PARENT_TASK_SUMMARY = Symbol('PARENT_TASK_SUMMARY')

export type ParentTaskSummaryDestination = {
  kind: 'parent_task_summary'
  ref: string
}

export type ParentTaskSummaryItem = {
  safeTitle: '练习任务' | '复习任务' | '课程学习任务' | '每日学习任务'
  lastReminderAt: string
  destination: ParentTaskSummaryDestination
}

export type ParentTaskSummaryDetail = ParentTaskSummaryItem & {
  taskType: 'practice' | 'review' | 'lesson' | 'daily'
  plannedAt: string
  dueAt: string | null
  status: 'pending' | 'completed' | 'skipped'
}

export type ParentTaskSummaryContext = {
  requestId: string
  correlationId: string
  occurredAt: string
}

export type ListParentTaskSummariesQuery = {
  actor: { actorId: `parent:${number}`; role: 'parent' }
  learnerRef: `student:${number}`
  cursor?: string
  context: ParentTaskSummaryContext
}

export type ReadParentTaskSummaryQuery = {
  actor: { actorId: `parent:${number}`; role: 'parent' }
  learnerRef: `student:${number}`
  destination: ParentTaskSummaryDestination
  context: ParentTaskSummaryContext
}

export type ParentTaskSummaryList = {
  items: ParentTaskSummaryItem[]
  cursor: string | null
}

export type ParentTaskCalendarDay = {
  localDate: string
  planned: number
  completed: number
  pending: number
  skipped: number
}
export type ParentTaskCalendarMonth = { days: ParentTaskCalendarDay[]; calendarScope: string }
export type ParentTaskCalendarItem = {
  safeTitle: '练习任务' | '复习任务' | '课程学习任务' | '每日学习任务'
  taskType: 'practice' | 'review' | 'lesson' | 'daily'
  status: 'pending' | 'completed' | 'skipped'
  plannedAt?: string
  dueAt?: string
}
export type CalendarMonthQuery = Omit<ListParentTaskSummariesQuery, 'cursor'> & { month: string }
export type CalendarDayQuery = Omit<ListParentTaskSummariesQuery, 'cursor'> & { localDate: string; calendarScope: string; cursor?: string }
export type ParentTaskCalendarDayPage = { items: ParentTaskCalendarItem[]; nextCursor: string | null }
export type ParentTaskCalendarFuture = { todayLocalDate: string; throughLocalDate: string; days: Array<{ localDate: string; pending: number }>; overdue: { pending: number }; futureScope: string }
export type ParentTaskCalendarFutureItem = {
  safeTitle: '练习任务' | '复习任务' | '课程学习任务' | '每日学习任务'
  taskType: 'practice' | 'review' | 'lesson' | 'daily'
  status: 'pending'
  plannedAt?: string
  dueAt?: string
}
export type CalendarFutureQuery = Omit<ListParentTaskSummariesQuery, 'cursor'>
export type CalendarFutureDayQuery = Omit<ListParentTaskSummariesQuery, 'cursor'> & { localDate: string; futureScope: string; cursor?: string }
export type CalendarFutureOverdueQuery = Omit<ListParentTaskSummariesQuery, 'cursor'> & { futureScope: string; cursor?: string }
export type ParentTaskCalendarFuturePage = { items: ParentTaskCalendarFutureItem[]; nextCursor: string | null }
export type ParentTaskCalendarFutureOverdueItem = ParentTaskCalendarFutureItem & { localDate: string }
export type ParentTaskCalendarFutureOverduePage = { items: ParentTaskCalendarFutureOverdueItem[]; nextCursor: string | null }

export interface ParentTaskSummary {
  list(query: ListParentTaskSummariesQuery): Promise<ParentTaskSummaryList>
  read(query: ReadParentTaskSummaryQuery): Promise<ParentTaskSummaryDetail>
  calendarMonth(query: CalendarMonthQuery): Promise<ParentTaskCalendarMonth>
  calendarDay(query: CalendarDayQuery): Promise<ParentTaskCalendarDayPage>
  calendarFuture(query: CalendarFutureQuery): Promise<ParentTaskCalendarFuture>
  calendarFutureDay(query: CalendarFutureDayQuery): Promise<ParentTaskCalendarFuturePage>
  calendarFutureOverdue(query: CalendarFutureOverdueQuery): Promise<ParentTaskCalendarFutureOverduePage>
}

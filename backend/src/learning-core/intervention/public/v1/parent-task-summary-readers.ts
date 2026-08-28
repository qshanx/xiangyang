export const PARENT_TASK_SUMMARY_REMINDER_READER = Symbol('PARENT_TASK_SUMMARY_REMINDER_READER')
export const PARENT_TASK_SUMMARY_TASK_READER = Symbol('PARENT_TASK_SUMMARY_TASK_READER')
export const PARENT_TASK_CALENDAR_READER = Symbol('PARENT_TASK_CALENDAR_READER')

export type ParentTaskCalendarScope = {
  timezone: string
  policyVersion: number
  calendarRevision: number
  month: string
  throughLocalDate: string
}

export type ParentTaskCalendarMonthFact = {
  localDate: string
  planned: number
  completed: number
  pending: number
  skipped: number
}

export type ParentTaskCalendarDayFact = {
  /** private: only the owner uses this to advance its opaque keyset cursor. */
  taskRef: `daily-task:${number}`
  localDate: string
  taskType: 'practice' | 'review' | 'lesson' | 'daily'
  status: 'pending' | 'completed' | 'skipped'
  plannedAt: string
  dueAt: string | null
  sort: { plannedAt: string; taskId: number }
}

export type ParentTaskCalendarFutureScope = {
  timezone: string
  policyVersion: number
  calendarRevision: number
  todayLocalDate: string
  futureThroughLocalDate: string
}
export type ParentTaskCalendarFutureFact = Omit<ParentTaskCalendarDayFact, 'status'> & { status: 'pending' }
export type ParentTaskCalendarFutureSummary = { days: Array<{ localDate: string; pending: number }>; overdue: { pending: number } }

/** Intervention 的只读日历 source；它不授予授权、也不修改任务。 */
export interface ParentTaskCalendarReader {
  month(input: { learnerRef: `student:${number}`; scope: ParentTaskCalendarScope }): Promise<ParentTaskCalendarMonthFact[]>
  day(input: { learnerRef: `student:${number}`; scope: ParentTaskCalendarScope; localDate: string; after?: { plannedAt: string; taskId: number }; take: 51 }): Promise<ParentTaskCalendarDayFact[]>
  future(input: { learnerRef: `student:${number}`; scope: ParentTaskCalendarFutureScope }): Promise<ParentTaskCalendarFutureSummary>
  futureDay(input: { learnerRef: `student:${number}`; scope: ParentTaskCalendarFutureScope; localDate: string; after?: { plannedAt: string; taskId: number }; take: 51 }): Promise<ParentTaskCalendarFutureFact[]>
  futureOverdue(input: { learnerRef: `student:${number}`; scope: ParentTaskCalendarFutureScope; after?: { localDate: string; plannedAt: string; taskId: number }; take: 51 }): Promise<ParentTaskCalendarFutureFact[]>
}

export type ParentTaskReminderFact = {
  taskRef: `daily-task:${number}`
  sentAt: string
}

export interface ParentTaskSummaryReminderReader {
  listForLearner(input: {
    learnerRef: `student:${number}`
    asOf: string
    after?: { sentAt: string; dailyTaskId: number }
    take: 20
  }): Promise<ParentTaskReminderFact[]>
  findForLearnerTask(input: {
    learnerRef: `student:${number}`
    taskRef: `daily-task:${number}`
  }): Promise<ParentTaskReminderFact | null>
}

export type ParentTaskCurrentFact = {
  taskRef: `daily-task:${number}`
  taskType: 'practice' | 'review' | 'lesson' | 'daily'
  status: 'pending' | 'completed' | 'skipped'
  plannedAt: string
  dueAt: string | null
}

export interface ParentTaskSummaryTaskReader {
  findForLearnerTask(input: {
    learnerRef: `student:${number}`
    taskRef: `daily-task:${number}`
  }): Promise<ParentTaskCurrentFact | null>
}

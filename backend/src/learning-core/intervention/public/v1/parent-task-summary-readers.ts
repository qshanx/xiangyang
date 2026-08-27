export const PARENT_TASK_SUMMARY_REMINDER_READER = Symbol('PARENT_TASK_SUMMARY_REMINDER_READER')
export const PARENT_TASK_SUMMARY_TASK_READER = Symbol('PARENT_TASK_SUMMARY_TASK_READER')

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

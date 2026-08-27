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

export interface ParentTaskSummary {
  list(query: ListParentTaskSummariesQuery): Promise<ParentTaskSummaryList>
  read(query: ReadParentTaskSummaryQuery): Promise<ParentTaskSummaryDetail>
}

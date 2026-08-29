import request from './request'

export type LearningActivityItem = {
  activityRef: string
  kind: string
  occurredAt: string
  localDate: string
  title: string
  summary: string
  detailStatus: 'summary_only' | 'not_applicable'
}

export type LearningActivityTimeline = {
  schemaVersion: 1
  view: 'timeline'
  filter: 'all' | 'practice'
  timezone: string
  freshness: 'current'
  items: LearningActivityItem[]
  nextCursor?: string
}

export type LearningActivityCalendar = {
  schemaVersion: 1
  view: 'calendar'
  month: string
  timezone: string
  freshness: 'current'
  monthActiveDays: number
  currentStreakDays: number
  days: Array<{ localDate: string; activities: LearningActivityItem[] }>
}

export type LearningActivityDetail = {
  schemaVersion: 1
  view: 'detail'
  item: LearningActivityItem & { detail: 'summary_only' | 'not_applicable' }
}

function payload<T>(value: any): T {
  return (value?.data || value) as T
}

export async function getLearningActivityTimeline(input: { filter: 'all' | 'practice'; limit?: number; cursor?: string }) {
  return payload<LearningActivityTimeline>(await request.get('/student/learning-activity', { params: { view: 'timeline', filter: input.filter, ...(input.limit ? { limit: input.limit } : {}), ...(input.cursor ? { cursor: input.cursor } : {}) } }))
}

export async function getLearningActivityCalendar(month: string) {
  return payload<LearningActivityCalendar>(await request.get('/student/learning-activity', { params: { view: 'calendar', month } }))
}

export async function getLearningActivityDetail(activityRef: string) {
  return payload<LearningActivityDetail>(await request.get(`/student/learning-activity/${encodeURIComponent(activityRef)}`))
}

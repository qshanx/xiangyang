import request from './request'

function commandHeaders(correlationId?: string) {
  const requestId = crypto.randomUUID()
  return {
    'x-request-id': requestId,
    'idempotency-key': requestId,
    'x-correlation-id': correlationId || requestId,
  }
}

export function getParentChildren() {
  return request.get('/parent/children')
}

export function getParentSelfAccount(signal?: AbortSignal) {
  return request.get('/parent/account', { signal })
}

export function updateParentSelfAccount(data: { name?: string; phone?: string; expectedAccountStateVersion: string }, idempotencyKey: string, signal?: AbortSignal) {
  return request.patch('/parent/account', data, { signal, headers: { 'Idempotency-Key': idempotencyKey } })
}

export function changeParentAccountPassword(data: { oldPassword: string; newPassword: string }, signal?: AbortSignal) {
  return request.post('/parent/account/password', data, { signal })
}

export function getParentGuardianRelations(signal?: AbortSignal) {
  return request.get('/parent/guardian-relations', { signal })
}

export function getChildLearningOverview(childId: number) {
  return request.get(`/parent/children/${childId}/learning-overview`)
}

export function getParentVocabularySummary(childId: number) {
  return request.get(`/parent/children/${childId}/vocabulary-summary`)
}

export function sendTaskReminder(
  childId: number,
  taskId: number,
  data: { shortcut: 'start_now' | 'need_help' | 'talk_tonight'; message?: string },
) {
  return request.post(`/parent/children/${childId}/tasks/${taskId}/reminders`, data, {
    headers: commandHeaders(),
  })
}

export function getParentReminders() {
  return request.get('/parent/reminders')
}

export function getParentTaskSummaries(childId: number, cursor?: string, signal?: AbortSignal) {
  return request.get(`/parent/children/${childId}/task-summaries`, {
    params: cursor ? { cursor } : undefined,
    signal,
  })
}

export function getParentNotifications(childId: number, cursorOrSignal?: string | AbortSignal, signal?: AbortSignal) {
  const cursor = typeof cursorOrSignal === 'string' ? cursorOrSignal : undefined
  return request.get(`/parent/children/${childId}/notifications`, { params: cursor ? { cursor } : undefined, signal: cursorOrSignal instanceof AbortSignal ? cursorOrSignal : signal })
}

export function getParentTaskSummaryChildren(signal?: AbortSignal) {
  return request.get('/parent/task-summary-children', { signal })
}

export function getParentTaskSummary(childId: number, destinationRef: string, signal?: AbortSignal) {
  return request.get(`/parent/children/${childId}/task-summaries/destinations/${encodeURIComponent(destinationRef)}`, { signal })
}

export function getParentLearningCalendar(childId: number, month: string, signal?: AbortSignal) {
  return request.get(`/parent/children/${childId}/learning-calendar`, { params: { month }, signal })
}

export function getParentLearningCalendarDay(childId: number, localDate: string, calendarScope: string, cursor?: string, signal?: AbortSignal) {
  return request.get(`/parent/children/${childId}/learning-calendar/days/${localDate}`, { params: { calendarScope, ...(cursor ? { cursor } : {}) }, signal })
}

export function getParentLearningCalendarFuture(childId: number, signal?: AbortSignal) {
  return request.get(`/parent/children/${childId}/learning-calendar/future`, { signal })
}

export function getParentLearningCalendarFutureDay(childId: number, localDate: string, futureScope: string, cursor?: string, signal?: AbortSignal) {
  return request.get(`/parent/children/${childId}/learning-calendar/future/days/${localDate}`, { params: { futureScope, ...(cursor ? { cursor } : {}) }, signal })
}

export function getParentLearningCalendarFutureOverdue(childId: number, futureScope: string, cursor?: string, signal?: AbortSignal) {
  return request.get(`/parent/children/${childId}/learning-calendar/future/overdue`, { params: { futureScope, ...(cursor ? { cursor } : {}) }, signal })
}

export function getStudentLearningReminders() {
  return request.get('/student/learning-reminders')
}

export function replyToLearningReminder(
  supportRef: string,
  reply: '知道了' | '马上开始' | '需要帮助',
  correlationId: string,
) {
  const reminderId = Number(supportRef.replace('learning-reminder:', ''))
  return request.patch(`/student/learning-reminders/${reminderId}/reply`, { reply }, {
    headers: commandHeaders(correlationId),
  })
}

/** Privacy-safe five-step lesson learning progress for a bound child (issue #530). */
export function getChildLessonFiveStep(childId: number, lessonRef: string, signal?: AbortSignal) {
  return request.get(`/parent/children/${childId}/learning-lessons/${encodeURIComponent(lessonRef)}/five-step`, { signal })
}

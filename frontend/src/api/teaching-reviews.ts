import request from './request'

export type TeachingReviewSelector =
  | { type: 'week'; anchorDate: string }
  | { type: 'month'; yearMonth: string }
  | { type: 'stage'; startDate: string; endDate: string }

export function createTeachingReview(classId: number, selector: TeachingReviewSelector, idempotencyKey: string, signal?: AbortSignal) {
  return request.post<unknown, { data: unknown }>(`/teacher/classes/${classId}/teaching-reviews`, selector, {
    headers: { 'Idempotency-Key': idempotencyKey }, signal,
  })
}

export function getLatestTeachingReview(classId: number, signal?: AbortSignal) {
  return request.get<unknown, { data: unknown }>(`/teacher/classes/${classId}/teaching-reviews`, { signal })
}

export function getTeachingReviewHistory(classId: number, signal?: AbortSignal) {
  return request.get<unknown, { data: unknown }>(`/teacher/classes/${classId}/teaching-reviews/history`, { signal })
}

export function getTeachingReviewJob(jobRef: string, signal?: AbortSignal) {
  return request.get<unknown, { data: unknown }>(`/teacher/teaching-review-jobs/${jobRef}`, { signal })
}

export function getTeachingReviewDetail(classId: number, reviewRef: string, signal?: AbortSignal) {
  return request.get<unknown, { data: unknown }>(`/teacher/classes/${classId}/teaching-reviews/${reviewRef}`, { signal })
}

export function getTeachingReviewRevisions(classId: number, reviewRef: string, signal?: AbortSignal) {
  return request.get<unknown, { data: unknown }>(`/teacher/classes/${classId}/teaching-reviews/${reviewRef}/revisions`, { signal })
}

export function getTeachingReviewNotifications(signal?: AbortSignal) {
  return request.get<unknown, { data: unknown }>('/teacher/teaching-review-notifications', { signal })
}

export function markTeachingReviewNotificationRead(notificationRef: string, signal?: AbortSignal) {
  return request.patch<unknown, { data: unknown }>(`/teacher/teaching-review-notifications/${notificationRef}/read`, undefined, { signal })
}

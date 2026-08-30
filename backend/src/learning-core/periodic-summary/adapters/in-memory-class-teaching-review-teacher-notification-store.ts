import type { ClassTeachingReviewTeacherNotification, ClassTeachingReviewTeacherNotificationCursor, ClassTeachingReviewTeacherNotificationStore } from '../implementation/class-teaching-review-teacher-notifications'

type ImmutableReview = Pick<ClassTeachingReviewTeacherNotification, 'reviewRef' | 'classRef' | 'type' | 'localStart' | 'localEnd' | 'timezone' | 'revision' | 'generatedAt'>
type NotificationInput = Omit<ClassTeachingReviewTeacherNotification, 'status' | 'readAt'>

/** Test-only mirror. It contains only immutable review metadata and inbox state. */
export class InMemoryClassTeachingReviewTeacherNotificationStore implements ClassTeachingReviewTeacherNotificationStore {
  private readonly reviews = new Map<string, ImmutableReview>()
  private readonly notifications = new Map<string, ClassTeachingReviewTeacherNotification>()
  constructor(reviews: ImmutableReview[] = []) { for (const review of reviews) this.reviews.set(review.reviewRef, structuredClone(review)) }

  async create(input: NotificationInput): Promise<void> {
    const review = this.reviews.get(input.reviewRef)
    if (!review || review.classRef !== input.classRef || review.type !== input.type || review.localStart !== input.localStart
      || review.localEnd !== input.localEnd || review.timezone !== input.timezone || review.revision !== input.revision || review.generatedAt !== input.generatedAt) {
      throw new Error('class_teaching_review_teacher_notification_review_missing')
    }
    const existing = this.notifications.get(input.notificationRef) ?? [...this.notifications.values()].find(item => item.teacherRef === input.teacherRef && item.reviewRef === input.reviewRef)
    if (existing) {
      if (!same(existing, input)) throw new Error('class_teaching_review_teacher_notification_idempotency_conflict')
      return
    }
    this.notifications.set(input.notificationRef, { ...input, status: 'unread', readAt: null })
  }

  async listUnread(input: { teacherRef: string; allowedClassRefs: readonly `class:${number}`[]; after?: ClassTeachingReviewTeacherNotificationCursor; limit: number }): Promise<ClassTeachingReviewTeacherNotification[]> {
    return [...this.notifications.values()]
      .filter(item => item.teacherRef === input.teacherRef && input.allowedClassRefs.includes(item.classRef as `class:${number}`) && item.status === 'unread')
      .sort((left, right) => right.generatedAt.localeCompare(left.generatedAt) || right.notificationRef.localeCompare(left.notificationRef))
      .filter(item => !input.after || item.generatedAt < input.after.generatedAt || (item.generatedAt === input.after.generatedAt && item.notificationRef < input.after.notificationRef))
      .slice(0, input.limit)
      .map(item => structuredClone(item))
  }

  async countUnread(input: { teacherRef: string; allowedClassRefs: readonly `class:${number}`[] }): Promise<number> {
    return [...this.notifications.values()].filter(item => item.teacherRef === input.teacherRef && input.allowedClassRefs.includes(item.classRef as `class:${number}`) && item.status === 'unread').length
  }

  async markRead(input: { teacherRef: string; allowedClassRefs: readonly `class:${number}`[]; notificationRef: string; readAt: string }): Promise<string | null> {
    const notification = this.notifications.get(input.notificationRef)
    if (!notification || notification.teacherRef !== input.teacherRef || !input.allowedClassRefs.includes(notification.classRef as `class:${number}`)) return null
    if (input.readAt < notification.generatedAt) throw new Error('class_teaching_review_teacher_notification_read_at_invalid')
    if (notification.status === 'unread') { notification.status = 'read'; notification.readAt = input.readAt }
    return notification.readAt
  }
}

function same(existing: ClassTeachingReviewTeacherNotification, input: NotificationInput): boolean {
  return existing.notificationRef === input.notificationRef && existing.teacherRef === input.teacherRef && existing.reviewRef === input.reviewRef
    && existing.classRef === input.classRef && existing.type === input.type && existing.localStart === input.localStart
    && existing.localEnd === input.localEnd && existing.timezone === input.timezone && existing.revision === input.revision
    && existing.changeKind === input.changeKind && existing.generatedAt === input.generatedAt
}

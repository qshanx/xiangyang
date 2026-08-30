export type TeacherClassTeachingReviewNotification = {
  notificationRef: string
  reviewRef: string
  classRef: string
  type: 'week' | 'month'
  localStart: string
  localEnd: string
  timezone: string
  revision: number
  changeKind: 'generated' | 'revised'
  generatedAt: string
}

/** Narrow teacher inbox seam. The role adapter must re-authorize class refs on every request. */
export interface ClassTeachingReviewTeacherNotifications {
  listUnread(input: { teacherRef: string; allowedClassRefs: readonly `class:${number}`[]; cursor?: string; limit?: number }): Promise<{
    items: TeacherClassTeachingReviewNotification[]
    unreadCount: number
    nextCursor: string | null
  }>
  markRead(input: { teacherRef: string; allowedClassRefs: readonly `class:${number}`[]; notificationRef: string }): Promise<{
    notificationRef: string
    readAt: string
  }>
}

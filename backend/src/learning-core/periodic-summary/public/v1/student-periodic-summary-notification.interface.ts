export type StudentPeriodicSummaryNotification = {
  notificationRef: string
  type: 'week' | 'month'
  localStart: string
  localEnd: string
  generatedAt: string
  readAt: string | null
}

export interface PeriodicSummaryStudentNotifications {
  list(input: { learnerRef: string; cursor?: string; readState?: 'unread' | 'resolved'; limit?: number }): Promise<{
    items: StudentPeriodicSummaryNotification[]
    nextCursor: string | null
  }>
  unreadCount(input: { learnerRef: string }): Promise<number>
  markRead(input: { learnerRef: string; notificationRef: string }): Promise<{
    notificationRef: string
    readAt: string
  }>
}

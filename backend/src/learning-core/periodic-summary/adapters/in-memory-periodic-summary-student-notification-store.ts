import type { StudentPeriodicSummaryNotification } from '../public/v1/student-periodic-summary-notification.interface'
import type { PeriodicSummaryStudentNotificationStore, StudentNotificationCursor } from '../implementation/periodic-summary-student-notifications'

type Summary = { summaryRef: string; learnerRef: string; type: 'stage' | 'week' | 'month'; revision: number; localStart: string; localEnd: string; generatedAt: string; hasStudentSnapshot: boolean }
type Notification = StudentPeriodicSummaryNotification & { summaryRef: string; learnerRef: string }

/** Deterministic test adapter; it models only safe summary metadata and snapshot presence. */
export class InMemoryPeriodicSummaryStudentNotificationStore implements PeriodicSummaryStudentNotificationStore {
  private readonly summaries = new Map<string, Summary>()
  private readonly notifications = new Map<string, Notification>()
  constructor(summaries: Summary[] = []) { for (const summary of summaries) this.summaries.set(summary.summaryRef, { ...summary }) }

  async createForGenerated(input: { notificationRef: string; summaryRef: string; learnerRef: string; type: 'week' | 'month'; revision: number; generatedAt: string }) {
    const summary = this.summaries.get(input.summaryRef)
    if (!summary || !summary.hasStudentSnapshot || summary.learnerRef !== input.learnerRef || summary.type !== input.type || summary.revision !== input.revision || summary.generatedAt !== input.generatedAt) throw new Error('periodic_summary_student_snapshot_missing')
    if (![...this.notifications.values()].some(item => item.summaryRef === input.summaryRef)) {
      this.notifications.set(input.notificationRef, { notificationRef: input.notificationRef, summaryRef: input.summaryRef, learnerRef: input.learnerRef, type: input.type, localStart: summary.localStart, localEnd: summary.localEnd, generatedAt: summary.generatedAt, readAt: null })
    }
  }
  async list(input: { learnerRef: string; after?: StudentNotificationCursor; limit: number; readState?: 'unread' | 'resolved' }) {
    return [...this.notifications.values()]
      .filter(item => item.learnerRef === input.learnerRef)
      .filter(item => !input.readState || (input.readState === 'unread' ? item.readAt === null : item.readAt !== null))
      .sort((a, b) => b.generatedAt.localeCompare(a.generatedAt) || b.notificationRef.localeCompare(a.notificationRef))
      .filter(item => !input.after || item.generatedAt < input.after.generatedAt || (item.generatedAt === input.after.generatedAt && item.notificationRef < input.after.notificationRef))
      .slice(0, input.limit)
      .map(({ summaryRef: _summaryRef, learnerRef: _learnerRef, ...item }) => ({ ...item }))
  }
  async markRead(input: { learnerRef: string; notificationRef: string; readAt: string }) {
    const notification = this.notifications.get(input.notificationRef)
    if (!notification || notification.learnerRef !== input.learnerRef) return null
    const summary = this.summaries.get(notification.summaryRef)
    if (!summary || !summary.hasStudentSnapshot || summary.learnerRef !== input.learnerRef || summary.type !== notification.type || summary.localStart !== notification.localStart || summary.localEnd !== notification.localEnd || summary.generatedAt !== notification.generatedAt) return null
    if (!notification.readAt) notification.readAt = input.readAt
    return notification.readAt
  }
  async countUnread(input: { learnerRef: string }) {
    return [...this.notifications.values()].filter(item => item.learnerRef === input.learnerRef && item.readAt === null).length
  }
}

import { LearningCoreError } from '../../public/v1/errors'
import type { StudentPeriodicSummaryNotification } from '../public/v1/student-periodic-summary-notification.interface'
import type { PeriodicSummaryStudentNotificationStore, StudentNotificationCursor } from '../implementation/periodic-summary-student-notifications'

type NotificationRow = {
  notificationRef: string
  summaryRef: string
  learnerId: number
  type: 'week' | 'month'
  localStart: string
  localEnd: string
  generatedAt: Date
  readAt: Date | null
}

type Store = {
  periodicLearningSummary: { findFirst(args: unknown): Promise<{ summaryRef: string; learnerId: number; type: string; localStart: string; localEnd: string; generatedAt: Date; revision: number } | null> }
  periodicSummaryStudentNotification: {
    createMany(args: unknown): Promise<{ count: number }>
    findMany(args: unknown): Promise<NotificationRow[]>
    findFirst(args: unknown): Promise<NotificationRow | null>
    updateMany(args: unknown): Promise<{ count: number }>
    count(args: unknown): Promise<number>
  }
}

/** Prisma stays inside the summary Module; no summary payload is copied to the inbox. */
export class PrismaPeriodicSummaryStudentNotificationStore implements PeriodicSummaryStudentNotificationStore {
  constructor(private readonly store: Store) {}

  async createForGenerated(input: { notificationRef: string; summaryRef: string; learnerRef: string; type: 'week' | 'month'; revision: number; generatedAt: string }): Promise<void> {
    const learnerId = this.learnerId(input.learnerRef)
    const summary = await this.store.periodicLearningSummary.findFirst({
      where: {
        summaryRef: input.summaryRef, learnerId, type: input.type, revision: input.revision,
        generatedAt: new Date(input.generatedAt), snapshots: { some: { audience: 'student' } },
      },
      select: { summaryRef: true, learnerId: true, type: true, localStart: true, localEnd: true, generatedAt: true, revision: true },
    })
    if (!summary) throw new Error('periodic_summary_student_snapshot_missing')
    await this.store.periodicSummaryStudentNotification.createMany({
      data: [{ notificationRef: input.notificationRef, summaryRef: summary.summaryRef, learnerId, type: input.type, localStart: summary.localStart, localEnd: summary.localEnd, generatedAt: summary.generatedAt }],
      skipDuplicates: true,
    })
  }

  async list(input: { learnerRef: string; after?: StudentNotificationCursor; limit: number; readState?: 'unread' | 'resolved' }): Promise<StudentPeriodicSummaryNotification[]> {
    const learnerId = this.learnerId(input.learnerRef)
    const rows = await this.store.periodicSummaryStudentNotification.findMany({
      where: {
        learnerId,
        ...(input.readState ? { readAt: input.readState === 'unread' ? null : { not: null } } : {}),
        ...(input.after ? { OR: [
          { generatedAt: { lt: new Date(input.after.generatedAt) } },
          { generatedAt: new Date(input.after.generatedAt), notificationRef: { lt: input.after.notificationRef } },
        ] } : {}),
      },
      orderBy: [{ generatedAt: 'desc' }, { notificationRef: 'desc' }],
      take: input.limit,
      select: { notificationRef: true, type: true, localStart: true, localEnd: true, generatedAt: true, readAt: true },
    })
    return rows.map(row => this.item(row))
  }

  async markRead(input: { learnerRef: string; notificationRef: string; readAt: string }): Promise<string | null> {
    const learnerId = this.learnerId(input.learnerRef)
    const notification = await this.store.periodicSummaryStudentNotification.findFirst({
      where: { notificationRef: input.notificationRef, learnerId },
      select: { notificationRef: true, summaryRef: true, learnerId: true, type: true, localStart: true, localEnd: true, generatedAt: true, readAt: true },
    })
    if (!notification) return null
    // The notification alone is not authorization to expose a summary revision.
    // Reprove its immutable student snapshot before changing read state.
    const summary = await this.store.periodicLearningSummary.findFirst({
      where: {
        summaryRef: notification.summaryRef, learnerId, type: notification.type,
        localStart: notification.localStart, localEnd: notification.localEnd, generatedAt: notification.generatedAt,
        snapshots: { some: { audience: 'student' } },
      },
      select: { summaryRef: true, learnerId: true, type: true, localStart: true, localEnd: true, generatedAt: true, revision: true },
    })
    if (!summary) return null
    if (notification.readAt) return notification.readAt.toISOString()
    const readAt = new Date(input.readAt)
    const updated = await this.store.periodicSummaryStudentNotification.updateMany({
      where: { notificationRef: input.notificationRef, learnerId, readAt: null }, data: { readAt },
    })
    if (updated.count === 1) return readAt.toISOString()
    const current = await this.store.periodicSummaryStudentNotification.findFirst({
      where: { notificationRef: input.notificationRef, learnerId },
      select: { notificationRef: true, summaryRef: true, learnerId: true, type: true, localStart: true, localEnd: true, generatedAt: true, readAt: true },
    })
    return current?.readAt?.toISOString() ?? null
  }

  async countUnread(input: { learnerRef: string }): Promise<number> {
    return this.store.periodicSummaryStudentNotification.count({ where: { learnerId: this.learnerId(input.learnerRef), readAt: null } })
  }

  private learnerId(ref: string): number {
    const match = /^student:([1-9]\d*)$/.exec(ref)
    const id = match ? Number(match[1]) : NaN
    if (!Number.isSafeInteger(id)) throw new LearningCoreError('invalid_command', '学生身份无效')
    return id
  }
  private item(row: Pick<NotificationRow, 'notificationRef' | 'type' | 'localStart' | 'localEnd' | 'generatedAt' | 'readAt'>): StudentPeriodicSummaryNotification {
    if (row.type !== 'week' && row.type !== 'month') throw new LearningCoreError('dependency_unavailable', '阶段总结提醒状态无效')
    return { notificationRef: row.notificationRef, type: row.type, localStart: row.localStart, localEnd: row.localEnd, generatedAt: row.generatedAt.toISOString(), readAt: row.readAt?.toISOString() ?? null }
  }
}

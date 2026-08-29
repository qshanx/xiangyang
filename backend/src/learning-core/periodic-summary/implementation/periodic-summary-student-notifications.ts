import { randomUUID } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'
import type { PeriodicLearningSummaryGeneratedEvent } from '../../events/public/v1'
import type { PeriodicSummaryStudentNotifications, StudentPeriodicSummaryNotification } from '../public/v1/student-periodic-summary-notification.interface'

export type StudentNotificationCursor = { generatedAt: string; notificationRef: string }

export interface PeriodicSummaryStudentNotificationStore {
  createForGenerated(input: {
    notificationRef: string
    summaryRef: string
    learnerRef: string
    type: 'week' | 'month'
    revision: number
    generatedAt: string
  }): Promise<void>
  list(input: { learnerRef: string; after?: StudentNotificationCursor; limit: number; readState?: 'unread' | 'resolved' }): Promise<StudentPeriodicSummaryNotification[]>
  countUnread(input: { learnerRef: string }): Promise<number>
  markRead(input: { learnerRef: string; notificationRef: string; readAt: string }): Promise<string | null>
}

/** Owns the small, payload-free student inbox for generated weekly/monthly summaries. */
export class PeriodicSummaryStudentNotificationHandler implements PeriodicSummaryStudentNotifications {
  constructor(private readonly store: PeriodicSummaryStudentNotificationStore) {}

  async handleGenerated(event: PeriodicLearningSummaryGeneratedEvent): Promise<void> {
    const payload = event.payload
    if (payload.type === 'stage') return
    if (!this.generated(event)) throw new LearningCoreError('invalid_state', '周期总结提醒事件无效')
    await this.store.createForGenerated({
      notificationRef: `periodic-summary-notification:${randomUUID()}`,
      summaryRef: payload.summaryRef,
      learnerRef: payload.learnerRef,
      type: payload.type,
      revision: payload.revision,
      generatedAt: event.occurredAt,
    })
  }

  async list(input: { learnerRef: string; cursor?: string; readState?: 'unread' | 'resolved'; limit?: number }) {
    this.learner(input.learnerRef)
    const after = input.cursor ? this.openCursor(input.cursor) : undefined
    const limit = input.limit ?? 20
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 20) throw new LearningCoreError('invalid_command', '阶段总结提醒分页参数无效')
    let items: StudentPeriodicSummaryNotification[]
    try { items = await this.store.list({ learnerRef: input.learnerRef, after, limit, readState: input.readState }) }
    catch (error) { throw this.unavailable(error) }
    const last = items[items.length - 1]
    return {
      items,
      nextCursor: items.length === limit && last ? this.cursor(last) : null,
    }
  }

  async markRead(input: { learnerRef: string; notificationRef: string }) {
    this.learner(input.learnerRef)
    if (!/^periodic-summary-notification:[A-Za-z0-9-]{1,80}$/.test(input.notificationRef)) {
      throw new LearningCoreError('invalid_command', '阶段总结提醒标识无效')
    }
    let readAt: string | null
    try { readAt = await this.store.markRead({ learnerRef: input.learnerRef, notificationRef: input.notificationRef, readAt: new Date().toISOString() }) }
    catch (error) { throw this.unavailable(error) }
    if (!readAt) throw new LearningCoreError('not_found', '阶段总结提醒不存在')
    return { notificationRef: input.notificationRef, readAt }
  }

  async unreadCount(input: { learnerRef: string }): Promise<number> {
    this.learner(input.learnerRef)
    try { return await this.store.countUnread({ learnerRef: input.learnerRef }) }
    catch (error) { throw this.unavailable(error) }
  }

  private generated(event: PeriodicLearningSummaryGeneratedEvent): boolean {
    const value = event.payload
    return /^periodic-learning-summary:[A-Za-z0-9:_-]{1,180}$/.test(value.summaryRef)
      && /^student:[1-9]\d*$/.test(value.learnerRef)
      && (value.type === 'week' || value.type === 'month')
      && Number.isSafeInteger(value.revision) && value.revision > 0
      && Number.isFinite(Date.parse(event.occurredAt))
  }
  private learner(value: string) {
    if (!/^student:[1-9]\d*$/.test(value)) throw new LearningCoreError('invalid_command', '学生身份无效')
  }
  private unavailable(error: unknown): LearningCoreError {
    if (error instanceof LearningCoreError) return error
    return new LearningCoreError('dependency_unavailable', '阶段总结提醒暂时不可用')
  }
  private cursor(value: StudentPeriodicSummaryNotificationCursor): string {
    return Buffer.from(JSON.stringify({ v: 1, generatedAt: value.generatedAt, notificationRef: value.notificationRef })).toString('base64url')
  }
  private openCursor(value: string): StudentNotificationCursor {
    try {
      const decoded = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'))
      if (decoded?.v !== 1 || typeof decoded.generatedAt !== 'string' || !Number.isFinite(Date.parse(decoded.generatedAt))
        || typeof decoded.notificationRef !== 'string' || !/^periodic-summary-notification:[A-Za-z0-9-]{1,80}$/.test(decoded.notificationRef)) throw new Error('invalid')
      return { generatedAt: new Date(decoded.generatedAt).toISOString(), notificationRef: decoded.notificationRef }
    } catch { throw new LearningCoreError('invalid_command', '阶段总结提醒游标无效') }
  }
}

type StudentPeriodicSummaryNotificationCursor = Pick<StudentPeriodicSummaryNotification, 'generatedAt' | 'notificationRef'>

import { createHash } from 'node:crypto'
import { isCanonicalNumericLearningRef, readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { ClassTeachingReviewTeacherNotification, ClassTeachingReviewTeacherNotificationCursor, ClassTeachingReviewTeacherNotificationStore } from '../implementation/class-teaching-review-teacher-notifications'

type NotificationInput = Omit<ClassTeachingReviewTeacherNotification, 'status' | 'readAt'>

/** Private persistence adapter. It re-proves the immutable review before recording inbox metadata. */
export class PrismaClassTeachingReviewTeacherNotificationStore implements ClassTeachingReviewTeacherNotificationStore {
  constructor(private readonly prisma: any) {}

  async create(input: NotificationInput): Promise<void> {
    await this.immutableReview(input)
    const existing = await this.findExisting(input)
    if (existing) return this.same(existing, input)
    try {
      await this.prisma.classTeachingReviewTeacherNotification.create({ data: {
        notificationRef: input.notificationRef, teacherRef: input.teacherRef, reviewRef: input.reviewRef, classRef: input.classRef,
        type: input.type, localStart: input.localStart, localEnd: input.localEnd, timezone: input.timezone,
        revision: input.revision, changeKind: input.changeKind, generatedAt: new Date(input.generatedAt),
      } })
    } catch (error: any) {
      if (error?.code !== 'P2002') throw error
      const raced = await this.findExisting(input)
      if (!raced) throw error
      this.same(raced, input)
    }
  }

  async listUnread(input: { teacherRef: string; allowedClassRefs: readonly `class:${number}`[]; after?: ClassTeachingReviewTeacherNotificationCursor; limit: number }): Promise<ClassTeachingReviewTeacherNotification[]> {
    const rows = await this.prisma.classTeachingReviewTeacherNotification.findMany({
      where: {
        teacherRef: input.teacherRef, classRef: { in: input.allowedClassRefs }, status: 'unread',
        ...(input.after ? { OR: [
          { generatedAt: { lt: new Date(input.after.generatedAt) } },
          { generatedAt: new Date(input.after.generatedAt), notificationRef: { lt: input.after.notificationRef } },
        ] } : {}),
      },
      orderBy: [{ generatedAt: 'desc' }, { notificationRef: 'desc' }], take: input.limit,
      select: { notificationRef: true, teacherRef: true, reviewRef: true, classRef: true, type: true, localStart: true, localEnd: true, timezone: true, revision: true, changeKind: true, status: true, generatedAt: true, readAt: true },
    })
    const notifications = rows.map((row: any) => this.row(row))
    for (const notification of notifications) await this.immutableReview(notification)
    return notifications
  }

  async countUnread(input: { teacherRef: string; allowedClassRefs: readonly `class:${number}`[] }): Promise<number> {
    return this.prisma.classTeachingReviewTeacherNotification.count({
      where: { teacherRef: input.teacherRef, classRef: { in: input.allowedClassRefs }, status: 'unread' },
    })
  }

  async markRead(input: { teacherRef: string; allowedClassRefs: readonly `class:${number}`[]; notificationRef: string; readAt: string }): Promise<string | null> {
    const row = await this.prisma.classTeachingReviewTeacherNotification.findFirst({
      where: { teacherRef: input.teacherRef, classRef: { in: input.allowedClassRefs }, notificationRef: input.notificationRef },
      select: { notificationRef: true, teacherRef: true, reviewRef: true, classRef: true, type: true, localStart: true, localEnd: true, timezone: true, revision: true, changeKind: true, status: true, generatedAt: true, readAt: true },
    })
    if (!row) return null
    const notification = this.row(row)
    await this.immutableReview(notification)
    const readAt = timestamp(input.readAt)
    if (!readAt || readAt < notification.generatedAt) throw new Error('class_teaching_review_teacher_notification_read_at_invalid')
    if (notification.status === 'read') return notification.readAt
    const changed = await this.prisma.classTeachingReviewTeacherNotification.updateMany({
      where: { teacherRef: input.teacherRef, classRef: { in: input.allowedClassRefs }, notificationRef: input.notificationRef, status: 'unread', readAt: null },
      data: { status: 'read', readAt: new Date(readAt) },
    })
    if (changed.count === 1) return readAt
    const current = await this.prisma.classTeachingReviewTeacherNotification.findFirst({
      where: { teacherRef: input.teacherRef, classRef: { in: input.allowedClassRefs }, notificationRef: input.notificationRef },
      select: { notificationRef: true, teacherRef: true, reviewRef: true, classRef: true, type: true, localStart: true, localEnd: true, timezone: true, revision: true, changeKind: true, status: true, generatedAt: true, readAt: true },
    })
    return current ? this.row(current).readAt : null
  }

  private async immutableReview(input: NotificationInput): Promise<void> {
    const classId = readCanonicalNumericLearningRef(input.classRef, 'class')
    if (!classId) throw new Error('class_teaching_review_teacher_notification_class_invalid')
    const review = await this.prisma.classTeachingReview.findFirst({
      where: { reviewRef: input.reviewRef, revision: input.revision, range: { classId, localStart: input.localStart, localEnd: input.localEnd, timezone: input.timezone } },
      select: { reviewRef: true, revision: true, createdAt: true },
    })
    if (!review || timestamp(review.createdAt) !== input.generatedAt) throw new Error('class_teaching_review_teacher_notification_review_missing')
  }

  private async findExisting(input: NotificationInput): Promise<ClassTeachingReviewTeacherNotification | null> {
    const row = await this.prisma.classTeachingReviewTeacherNotification.findFirst({
      where: { OR: [{ notificationRef: input.notificationRef }, { teacherRef: input.teacherRef, reviewRef: input.reviewRef }] },
      select: { notificationRef: true, teacherRef: true, reviewRef: true, classRef: true, type: true, localStart: true, localEnd: true, timezone: true, revision: true, changeKind: true, status: true, generatedAt: true, readAt: true },
    })
    return row ? this.row(row) : null
  }

  private same(current: ClassTeachingReviewTeacherNotification, input: NotificationInput): void {
    if (current.notificationRef !== input.notificationRef || current.teacherRef !== input.teacherRef || current.reviewRef !== input.reviewRef
      || current.classRef !== input.classRef || current.type !== input.type || current.localStart !== input.localStart
      || current.localEnd !== input.localEnd || current.timezone !== input.timezone || current.revision !== input.revision
      || current.changeKind !== input.changeKind || current.generatedAt !== input.generatedAt) {
      throw new Error('class_teaching_review_teacher_notification_idempotency_conflict')
    }
  }

  private row(value: any): ClassTeachingReviewTeacherNotification {
    const generatedAt = timestamp(value.generatedAt)
    const readAt = value.readAt === null ? null : timestamp(value.readAt)
    if (readAt === undefined) throw new Error('class_teaching_review_teacher_notification_row_invalid')
    if (!notificationRef(value?.notificationRef) || typeof value.teacherRef !== 'string' || !teacherRef(value.teacherRef)
      || value.notificationRef !== stableNotificationRef(value.teacherRef, value.reviewRef) || !reviewRef(value.reviewRef)
      || !isCanonicalNumericLearningRef(value.classRef, 'class') || (value.type !== 'week' && value.type !== 'month')
      || !localDate(value.localStart) || !localDate(value.localEnd) || value.localStart > value.localEnd || !validPeriod(value.type, value.localStart, value.localEnd) || !timezone(value.timezone)
      || !Number.isSafeInteger(value.revision) || value.revision < 1 || (value.changeKind !== 'generated' && value.changeKind !== 'revised')
      || (value.changeKind === 'generated' && value.revision !== 1) || (value.changeKind === 'revised' && value.revision < 2)
      || (value.status !== 'unread' && value.status !== 'read') || !generatedAt
      || (value.status === 'unread' && readAt !== null) || (value.status === 'read' && (!readAt || readAt < generatedAt))) {
      throw new Error('class_teaching_review_teacher_notification_row_invalid')
    }
    return { notificationRef: value.notificationRef, teacherRef: value.teacherRef, reviewRef: value.reviewRef, classRef: value.classRef,
      type: value.type, localStart: value.localStart, localEnd: value.localEnd, timezone: value.timezone, revision: value.revision,
      changeKind: value.changeKind, status: value.status, generatedAt, readAt }
  }
}

function timestamp(value: unknown): string | undefined {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString()
  if (typeof value !== 'string') return undefined
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString() === value ? value : undefined
}
function notificationRef(value: unknown): value is string { return typeof value === 'string' && /^class-teaching-review-notification:[a-f0-9]{48}$/.test(value) }
function stableNotificationRef(teacherRef: string, reviewRef: string): string { return `class-teaching-review-notification:${createHash('sha256').update(`${teacherRef}:${reviewRef}`).digest('hex').slice(0, 48)}` }
function teacherRef(value: unknown): value is string { return isCanonicalNumericLearningRef(value, 'teacher') }
function reviewRef(value: unknown): value is string { return typeof value === 'string' && /^class-teaching-review:[A-Za-z0-9-]{1,80}$/.test(value) }
function timezone(value: unknown): value is string { return typeof value === 'string' && value === value.trim() && value.length > 0 && value.length <= 100 }
function localDate(value: unknown): value is string { if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const date = new Date(`${value}T00:00:00.000Z`); return date.toISOString().slice(0, 10) === value }
function validPeriod(type: 'week' | 'month', localStart: string, localEnd: string): boolean {
  const start = Date.parse(`${localStart}T00:00:00.000Z`)
  const end = Date.parse(`${localEnd}T00:00:00.000Z`)
  if (type === 'week') return end - start === 6 * 86_400_000
  const [startYear, startMonth] = localStart.split('-').map(Number)
  const [endYear, endMonth, endDay] = localEnd.split('-').map(Number)
  return localStart.endsWith('-01') && startYear === endYear && startMonth === endMonth && endDay === new Date(Date.UTC(endYear, endMonth, 0)).getUTCDate()
}

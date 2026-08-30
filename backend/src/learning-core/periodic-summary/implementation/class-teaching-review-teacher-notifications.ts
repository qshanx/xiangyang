import { createHash } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { ClassTeachingReviewTeacherNotifications } from '../public/v1/class-teaching-review-teacher-notification.interface'

export type ClassTeachingReviewTeacherNotification = {
  notificationRef: string
  teacherRef: string
  reviewRef: string
  classRef: string
  type: 'week' | 'month'
  localStart: string
  localEnd: string
  timezone: string
  revision: number
  changeKind: 'generated' | 'revised'
  status: 'unread' | 'read'
  generatedAt: string
  readAt: string | null
}

export type ClassTeachingReviewTeacherNotificationCursor = Pick<ClassTeachingReviewTeacherNotification, 'generatedAt' | 'notificationRef'>

export interface ClassTeachingReviewTeacherNotificationStore {
  create(input: Omit<ClassTeachingReviewTeacherNotification, 'status' | 'readAt'>): Promise<void>
  listUnread(input: { teacherRef: string; allowedClassRefs: readonly `class:${number}`[]; after?: ClassTeachingReviewTeacherNotificationCursor; limit: number }): Promise<ClassTeachingReviewTeacherNotification[]>
  countUnread(input: { teacherRef: string; allowedClassRefs: readonly `class:${number}`[] }): Promise<number>
  markRead(input: { teacherRef: string; allowedClassRefs: readonly `class:${number}`[]; notificationRef: string; readAt: string }): Promise<string | null>
}

/**
 * Private PeriodicSummary owner for a teacher's payload-free class-review inbox.
 * Nothing wires it to review finalization or role HTTP in this slice.
 */
export class ClassTeachingReviewTeacherNotificationOwner implements ClassTeachingReviewTeacherNotifications {
  constructor(private readonly store: ClassTeachingReviewTeacherNotificationStore) {}

  async create(input: Omit<ClassTeachingReviewTeacherNotification, 'notificationRef' | 'status' | 'readAt'>): Promise<{ notificationRef: string }> {
    this.creation(input)
    const notificationRef = this.notificationRef(input.teacherRef, input.reviewRef)
    try {
      await this.store.create({ ...input, notificationRef })
    } catch (error) {
      throw this.unavailable(error)
    }
    return { notificationRef }
  }

  async listUnread(input: { teacherRef: string; allowedClassRefs: readonly `class:${number}`[]; cursor?: string; limit?: number }) {
    this.teacher(input.teacherRef)
    const allowedClassRefs = this.classRefs(input.allowedClassRefs)
    const limit = input.limit ?? 20
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) throw new LearningCoreError('invalid_command', '教师复盘提醒分页参数无效')
    const after = input.cursor ? this.openCursor(input.cursor) : undefined
    let items: ClassTeachingReviewTeacherNotification[]
    let unreadCount: number
    try {
      [items, unreadCount] = await Promise.all([
        this.store.listUnread({ teacherRef: input.teacherRef, allowedClassRefs, after, limit }),
        this.store.countUnread({ teacherRef: input.teacherRef, allowedClassRefs }),
      ])
    }
    catch (error) { throw this.unavailable(error) }
    if (!Array.isArray(items) || items.length > limit || !Number.isSafeInteger(unreadCount) || unreadCount < items.length) throw new LearningCoreError('dependency_unavailable', '教师复盘提醒状态无效')
    for (let index = 0; index < items.length; index += 1) {
      this.persisted(items[index], input.teacherRef)
      if (after && (items[index].generatedAt > after.generatedAt || (items[index].generatedAt === after.generatedAt && items[index].notificationRef >= after.notificationRef))) {
        throw new LearningCoreError('dependency_unavailable', '教师复盘提醒状态无效')
      }
      const previous = items[index - 1]
      if (previous && (previous.generatedAt < items[index].generatedAt || (previous.generatedAt === items[index].generatedAt && previous.notificationRef <= items[index].notificationRef))) {
        throw new LearningCoreError('dependency_unavailable', '教师复盘提醒状态无效')
      }
    }
    const last = items.at(-1)
    return { items: items.map(({ teacherRef: _teacherRef, status: _status, readAt: _readAt, ...item }) => item), unreadCount, nextCursor: items.length === limit && last ? this.cursor(last) : null }
  }

  async markRead(input: { teacherRef: string; allowedClassRefs: readonly `class:${number}`[]; notificationRef: string; readAt?: string }) {
    this.teacher(input.teacherRef)
    const allowedClassRefs = this.classRefs(input.allowedClassRefs)
    if (!notificationRef(input.notificationRef)) throw new LearningCoreError('invalid_command', '教师复盘提醒标识无效')
    const readAt = input.readAt ?? new Date().toISOString()
    if (!utc(readAt)) throw new LearningCoreError('invalid_command', '教师复盘提醒读取时间无效')
    let persisted: string | null
    try { persisted = await this.store.markRead({ ...input, allowedClassRefs, readAt }) }
    catch (error) { throw this.unavailable(error) }
    if (!persisted) throw new LearningCoreError('not_found', '教师复盘提醒不存在')
    if (!utc(persisted)) throw new LearningCoreError('dependency_unavailable', '教师复盘提醒状态无效')
    return { notificationRef: input.notificationRef, readAt: persisted }
  }

  private creation(input: Omit<ClassTeachingReviewTeacherNotification, 'notificationRef' | 'status' | 'readAt'>): void {
    this.teacher(input.teacherRef)
    if (!reviewRef(input.reviewRef) || !isCanonicalNumericLearningRef(input.classRef, 'class')
      || (input.type !== 'week' && input.type !== 'month') || !localDate(input.localStart) || !localDate(input.localEnd)
      || input.localStart > input.localEnd || !validPeriod(input.type, input.localStart, input.localEnd)
      || !timezone(input.timezone) || !Number.isSafeInteger(input.revision) || input.revision < 1
      || (input.changeKind !== 'generated' && input.changeKind !== 'revised')
      || (input.changeKind === 'generated' && input.revision !== 1)
      || (input.changeKind === 'revised' && input.revision < 2)
      || !utc(input.generatedAt)) {
      throw new LearningCoreError('invalid_command', '教师复盘提醒写入参数无效')
    }
  }

  private persisted(value: ClassTeachingReviewTeacherNotification, teacherRef: string): void {
    if (!value || value.teacherRef !== teacherRef || !notificationRef(value.notificationRef) || value.notificationRef !== this.notificationRef(value.teacherRef, value.reviewRef) || !reviewRef(value.reviewRef)
      || !isCanonicalNumericLearningRef(value.classRef, 'class') || (value.type !== 'week' && value.type !== 'month')
      || !localDate(value.localStart) || !localDate(value.localEnd) || value.localStart > value.localEnd
      || !validPeriod(value.type, value.localStart, value.localEnd) || !timezone(value.timezone)
      || !Number.isSafeInteger(value.revision) || value.revision < 1
      || (value.changeKind !== 'generated' && value.changeKind !== 'revised')
      || (value.changeKind === 'generated' && value.revision !== 1) || (value.changeKind === 'revised' && value.revision < 2)
      || (value.status !== 'unread' && value.status !== 'read') || value.status !== 'unread' || value.readAt !== null || !utc(value.generatedAt)) {
      throw new LearningCoreError('dependency_unavailable', '教师复盘提醒状态无效')
    }
  }

  private teacher(value: string): void {
    if (!isCanonicalNumericLearningRef(value, 'teacher')) throw new LearningCoreError('invalid_command', '教师身份无效')
  }
  private classRefs(value: readonly `class:${number}`[]): `class:${number}`[] {
    if (!Array.isArray(value)) throw new LearningCoreError('invalid_command', '教师复盘提醒授权范围无效')
    const refs = [...new Set(value)]
    if (!refs.every(ref => isCanonicalNumericLearningRef(ref, 'class'))) throw new LearningCoreError('invalid_command', '教师复盘提醒授权范围无效')
    return refs.sort((left, right) => Number(left.slice(6)) - Number(right.slice(6))) as `class:${number}`[]
  }
  private notificationRef(teacherRef: string, reviewRef: string): string {
    return `class-teaching-review-notification:${createHash('sha256').update(`${teacherRef}:${reviewRef}`).digest('hex').slice(0, 48)}`
  }
  private cursor(value: ClassTeachingReviewTeacherNotificationCursor): string {
    return Buffer.from(JSON.stringify({ v: 1, generatedAt: value.generatedAt, notificationRef: value.notificationRef })).toString('base64url')
  }
  private openCursor(value: string): ClassTeachingReviewTeacherNotificationCursor {
    try {
      const decoded = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'))
      if (decoded?.v !== 1 || !utc(decoded.generatedAt) || !notificationRef(decoded.notificationRef)) throw new Error('invalid')
      return { generatedAt: decoded.generatedAt, notificationRef: decoded.notificationRef }
    } catch { throw new LearningCoreError('invalid_command', '教师复盘提醒游标无效') }
  }
  private unavailable(error: unknown): LearningCoreError {
    if (error instanceof LearningCoreError) return error
    return new LearningCoreError('dependency_unavailable', '教师复盘提醒暂时不可用')
  }
}

function notificationRef(value: unknown): value is string { return typeof value === 'string' && /^class-teaching-review-notification:[a-f0-9]{48}$/.test(value) }
function reviewRef(value: unknown): value is string { return typeof value === 'string' && /^class-teaching-review:[A-Za-z0-9-]{1,80}$/.test(value) }
function timezone(value: unknown): value is string { return typeof value === 'string' && value === value.trim() && value.length > 0 && value.length <= 100 }
function utc(value: unknown): value is string { if (typeof value !== 'string') return false; const date = new Date(value); return Number.isFinite(date.getTime()) && date.toISOString() === value }
function localDate(value: unknown): value is string { if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const date = new Date(`${value}T00:00:00.000Z`); return date.toISOString().slice(0, 10) === value }
function validPeriod(type: 'week' | 'month', localStart: string, localEnd: string): boolean {
  const start = Date.parse(`${localStart}T00:00:00.000Z`)
  const end = Date.parse(`${localEnd}T00:00:00.000Z`)
  if (type === 'week') return end - start === 6 * 86_400_000
  const [startYear, startMonth] = localStart.split('-').map(Number)
  const [endYear, endMonth, endDay] = localEnd.split('-').map(Number)
  return localStart.endsWith('-01') && startYear === endYear && startMonth === endMonth && endDay === new Date(Date.UTC(endYear, endMonth, 0)).getUTCDate()
}

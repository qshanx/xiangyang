import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { LearningCoreError } from '../../public/v1'

type Binding = {
  actorId: `parent:${number}`
  role: 'parent'
  learnerRef: `student:${number}`
  view: 'parent_task_summary' | 'calendar_month' | 'calendar_day' | 'calendar_future' | 'calendar_future_day' | 'calendar_future_overdue'
}

type DestinationPayload = Binding & { type: 'destination'; taskRef: `daily-task:${number}` }
type CursorPayload = Binding & {
  type: 'cursor'
  asOf: string
  lastSentAt: string
  lastDailyTaskId: number
}
type CalendarScopePayload = Omit<Binding, 'view'> & { view: 'calendar_month'; type: 'calendar_scope'; month: string; throughLocalDate: string; timezone: string; policyVersion: number; calendarRevision: number; asOf: string; expiresAt: string }
type CalendarCursorPayload = Omit<Binding, 'view'> & { view: 'calendar_day'; type: 'calendar_cursor'; month: string; localDate: string; throughLocalDate: string; timezone: string; policyVersion: number; calendarRevision: number; asOf: string; plannedAt: string; taskId: number; expiresAt: string }
type FutureScopePayload = Omit<Binding, 'view'> & { view: 'calendar_future'; type: 'future_scope'; todayLocalDate: string; futureThroughLocalDate: string; timezone: string; policyVersion: number; calendarRevision: number; asOf: string; expiresAt: string }
type FutureCursorPayload = Omit<Binding, 'view'> & { view: 'calendar_future_day' | 'calendar_future_overdue'; type: 'future_cursor'; todayLocalDate: string; futureThroughLocalDate: string; timezone: string; policyVersion: number; calendarRevision: number; asOf: string; partition: string; localDate?: string; plannedAt: string; taskId: number; expiresAt: string }

export class ParentTaskSummaryTokenCodec {
  private readonly key: Buffer

  constructor(secret = process.env.JWT_SECRET, private readonly now: () => Date = () => new Date()) {
    if (!secret?.trim()) throw new Error('JWT_SECRET is required for parent task summary tokens')
    this.key = createHash('sha256').update(`parent-task-summary:v1:${secret}`).digest()
  }

  destination(binding: Binding, taskRef: `daily-task:${number}`): string {
    return this.seal({ ...binding, type: 'destination', taskRef })
  }

  openDestination(ref: string, binding: Binding): `daily-task:${number}` {
    const value = this.open(ref, binding, 'destination') as DestinationPayload
    if (!this.canonicalRef(value.taskRef, 'daily-task')) this.invalid()
    return value.taskRef
  }

  cursor(binding: Binding, value: Omit<CursorPayload, keyof Binding | 'type'>): string {
    return this.seal({ ...binding, type: 'cursor', ...value })
  }

  openCursor(ref: string, binding: Binding): Omit<CursorPayload, keyof Binding | 'type'> {
    const value = this.open(ref, binding, 'cursor') as CursorPayload
    if (!this.utc(value.asOf) || !this.utc(value.lastSentAt)
      || !Number.isSafeInteger(value.lastDailyTaskId) || value.lastDailyTaskId <= 0) this.invalid()
    return { asOf: value.asOf, lastSentAt: value.lastSentAt, lastDailyTaskId: value.lastDailyTaskId }
  }

  calendarScope(binding: Omit<Binding, 'view'>, value: Omit<CalendarScopePayload, keyof Binding | 'type' | 'view' | 'expiresAt'>): string {
    return this.seal({ ...binding, view: 'calendar_month', type: 'calendar_scope', ...value, expiresAt: this.expiresAt() } as CalendarScopePayload)
  }

  openCalendarScope(ref: string, binding: Omit<Binding, 'view'>): Omit<CalendarScopePayload, keyof Binding | 'type' | 'view' | 'expiresAt'> {
    const value = this.open(ref, { ...binding, view: 'calendar_month' }, 'calendar_scope') as CalendarScopePayload
    if (!this.month(value.month) || !this.localDate(value.throughLocalDate) || !this.utc(value.asOf) || !this.active(value.expiresAt) || typeof value.timezone !== 'string' || !value.timezone || !Number.isSafeInteger(value.policyVersion) || value.policyVersion < 1 || !Number.isSafeInteger(value.calendarRevision) || value.calendarRevision < 1) this.invalid()
    return { month: value.month, throughLocalDate: value.throughLocalDate, timezone: value.timezone, policyVersion: value.policyVersion, calendarRevision: value.calendarRevision, asOf: value.asOf }
  }

  calendarCursor(binding: Omit<Binding, 'view'>, value: Omit<CalendarCursorPayload, keyof Binding | 'type' | 'view' | 'expiresAt'>): string {
    return this.seal({ ...binding, view: 'calendar_day', type: 'calendar_cursor', ...value, expiresAt: this.expiresAt() } as CalendarCursorPayload)
  }

  openCalendarCursor(ref: string, binding: Omit<Binding, 'view'>): Omit<CalendarCursorPayload, keyof Binding | 'type' | 'view' | 'expiresAt'> {
    const value = this.open(ref, { ...binding, view: 'calendar_day' }, 'calendar_cursor') as CalendarCursorPayload
    if (!this.month(value.month) || !this.localDate(value.localDate) || !this.localDate(value.throughLocalDate) || !this.utc(value.asOf) || !this.active(value.expiresAt) || !this.utc(value.plannedAt) || !Number.isSafeInteger(value.taskId) || value.taskId < 1 || typeof value.timezone !== 'string' || !value.timezone || !Number.isSafeInteger(value.policyVersion) || value.policyVersion < 1 || !Number.isSafeInteger(value.calendarRevision) || value.calendarRevision < 1) this.invalid()
    return { month: value.month, localDate: value.localDate, throughLocalDate: value.throughLocalDate, timezone: value.timezone, policyVersion: value.policyVersion, calendarRevision: value.calendarRevision, asOf: value.asOf, plannedAt: value.plannedAt, taskId: value.taskId }
  }

  futureScope(binding: Omit<Binding, 'view'>, value: Omit<FutureScopePayload, keyof Binding | 'type' | 'view' | 'expiresAt'>): string {
    return this.seal({ ...binding, view: 'calendar_future', type: 'future_scope', ...value, expiresAt: this.expiresAt() } as FutureScopePayload)
  }

  openFutureScope(ref: string, binding: Omit<Binding, 'view'>): Omit<FutureScopePayload, keyof Binding | 'type' | 'view' | 'expiresAt'> {
    const value = this.open(ref, { ...binding, view: 'calendar_future' }, 'future_scope') as FutureScopePayload
    if (!this.localDate(value.todayLocalDate) || !this.localDate(value.futureThroughLocalDate) || value.futureThroughLocalDate < value.todayLocalDate || !this.utc(value.asOf) || !this.active(value.expiresAt) || typeof value.timezone !== 'string' || !value.timezone || !Number.isSafeInteger(value.policyVersion) || value.policyVersion < 1 || !Number.isSafeInteger(value.calendarRevision) || value.calendarRevision < 1) this.invalid()
    return { todayLocalDate: value.todayLocalDate, futureThroughLocalDate: value.futureThroughLocalDate, timezone: value.timezone, policyVersion: value.policyVersion, calendarRevision: value.calendarRevision, asOf: value.asOf }
  }

  futureCursor(binding: Omit<Binding, 'view'>, view: 'calendar_future_day' | 'calendar_future_overdue', value: Omit<FutureCursorPayload, keyof Binding | 'type' | 'view' | 'expiresAt'>): string {
    return this.seal({ ...binding, view, type: 'future_cursor', ...value, expiresAt: this.expiresAt() } as FutureCursorPayload)
  }

  openFutureCursor(ref: string, binding: Omit<Binding, 'view'>, view: 'calendar_future_day' | 'calendar_future_overdue'): Omit<FutureCursorPayload, keyof Binding | 'type' | 'view' | 'expiresAt'> {
    const value = this.open(ref, { ...binding, view }, 'future_cursor') as FutureCursorPayload
    if (!this.localDate(value.todayLocalDate) || !this.localDate(value.futureThroughLocalDate) || !this.utc(value.asOf) || !this.active(value.expiresAt) || typeof value.partition !== 'string' || !value.partition || (value.localDate !== undefined && !this.localDate(value.localDate)) || !this.utc(value.plannedAt) || !Number.isSafeInteger(value.taskId) || value.taskId < 1 || typeof value.timezone !== 'string' || !value.timezone || !Number.isSafeInteger(value.policyVersion) || value.policyVersion < 1 || !Number.isSafeInteger(value.calendarRevision) || value.calendarRevision < 1) this.invalid()
    return { todayLocalDate: value.todayLocalDate, futureThroughLocalDate: value.futureThroughLocalDate, timezone: value.timezone, policyVersion: value.policyVersion, calendarRevision: value.calendarRevision, asOf: value.asOf, partition: value.partition, ...(value.localDate ? { localDate: value.localDate } : {}), plannedAt: value.plannedAt, taskId: value.taskId }
  }

  private seal(payload: DestinationPayload | CursorPayload | CalendarScopePayload | CalendarCursorPayload | FutureScopePayload | FutureCursorPayload): string {
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', this.key, iv)
    const encrypted = Buffer.concat([cipher.update(JSON.stringify({ v: 1, ...payload }), 'utf8'), cipher.final()])
    return `pts1.${iv.toString('base64url')}.${encrypted.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}`
  }

  private open(ref: string, binding: Binding, expected: 'destination' | 'cursor' | 'calendar_scope' | 'calendar_cursor' | 'future_scope' | 'future_cursor'): unknown {
    if (typeof ref !== 'string' || !ref) this.invalid()
    const parts = ref.split('.')
    if (parts.length !== 4 || parts[0] !== 'pts1' || parts.some(part => !part)) this.invalid()
    try {
      const decipher = createDecipheriv('aes-256-gcm', this.key, Buffer.from(parts[1], 'base64url'))
      decipher.setAuthTag(Buffer.from(parts[3], 'base64url'))
      const value = JSON.parse(Buffer.concat([
        decipher.update(Buffer.from(parts[2], 'base64url')),
        decipher.final(),
      ]).toString('utf8')) as Record<string, unknown>
      if (value.v !== 1 || value.type !== expected
        || value.actorId !== binding.actorId || value.role !== binding.role
        || value.learnerRef !== binding.learnerRef || value.view !== binding.view) this.invalid()
      return value
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      this.invalid()
    }
  }

  private canonicalRef(value: unknown, prefix: string): value is `daily-task:${number}` {
    const match = typeof value === 'string' && new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(value)
    return !!match && Number.isSafeInteger(Number(match[1]))
  }

  private utc(value: unknown): value is string {
    return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString() === value
  }

  private month(value: unknown): value is string { return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) }
  private localDate(value: unknown): value is string {
    return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(value)
      && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value
  }
  private expiresAt(): string { return new Date(this.now().getTime() + 15 * 60 * 1000).toISOString() }
  private active(value: unknown): value is string { return this.utc(value) && Date.parse(value) > this.now().getTime() }

  private invalid(): never {
    throw new LearningCoreError('invalid_command', '任务摘要令牌无效')
  }
}

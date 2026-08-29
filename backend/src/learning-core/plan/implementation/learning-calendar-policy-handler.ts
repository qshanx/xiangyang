import { LearningCoreError } from '../../public/v1'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import { localDateInTimezone, localDayBoundsUtc, resolveLearningTimezone } from './local-learning-date'
import {
  LearningCalendarInputError,
  localDateRangeBoundsUtc,
  normalizeLearningCalendarPeriod,
} from '../../calendar/learning-calendar-policy'
import type { LearningCalendarPeriodSelector, NextClosedLearningPeriodInput } from '../public/v1'

type CalendarRevisionStore = {
  readCalendarRevision(learnerRef: `student:${number}`): Promise<number | null>
}

/** Internal trusted time source. It is intentionally absent from root public/v1. */
export type CalendarClock = { now(): Date }

const SERVER_UTC_CLOCK: CalendarClock = { now: () => new Date() }

/** LearningPlan owns the calendar's business-local date and revision scope. */
export class LearningCalendarPolicyHandler {
  constructor(private readonly store: CalendarRevisionStore, private readonly clock: CalendarClock = SERVER_UTC_CLOCK) {}

  async scope(input: { learnerRef: `student:${number}`; occurredAt: string }) {
    this.assert(input)
    const day = this.day(input.occurredAt)
    const storedRevision = await this.store.readCalendarRevision(input.learnerRef)
    if (!Number.isSafeInteger(storedRevision) || storedRevision === null || storedRevision < 1) {
      throw new LearningCoreError('dependency_unavailable', '学习日历依赖暂时不可用')
    }
    const [year, month] = day.localDate.slice(0, 7).split('-').map(Number)
    const futureThroughLocalDate = new Date(Date.UTC(year, month - 1, Number(day.localDate.slice(8)) + 6)).toISOString().slice(0, 10)
    return { timezone: day.timezone, todayLocalDate: day.localDate, throughLocalDate: day.localDate, futureThroughLocalDate, earliestLocalDate: new Date(Date.UTC(year, month - 7, 1)).toISOString().slice(0, 10), policyVersion: 1, calendarRevision: storedRevision }
  }

  async localDate(input: { learnerRef: `student:${number}`; occurredAt: string }) {
    this.assert(input)
    const day = this.day(input.occurredAt)
    return { localDate: day.localDate, timezone: day.timezone, dayStartAt: day.dayStartAt }
  }

  async range(input: { startDate: string; endDate: string }) {
    try {
      const timezone = resolveLearningTimezone()
      return {
        timezone,
        ...localDateRangeBoundsUtc({ ...input, timezone }),
        policyVersion: 1,
      }
    } catch (error) {
      if (error instanceof LearningCalendarInputError) {
        throw new LearningCoreError('invalid_command', '学习日历范围无效')
      }
      throw error
    }
  }

  async month(input: { yearMonth: string }) {
    try {
      if (!input || typeof input.yearMonth !== 'string') throw new LearningCalendarInputError()
      const timezone = resolveLearningTimezone()
      const currentMonth = localDateInTimezone(this.trustedNow(), timezone).slice(0, 7)
      const earliestMonth = monthOffset(currentMonth, -24)
      if (input.yearMonth < earliestMonth || input.yearMonth > currentMonth) throw new LearningCalendarInputError()
      const bounds = normalizeLearningCalendarPeriod({ type: 'month', yearMonth: input.yearMonth }, timezone)
      const localDates = Array.from({ length: bounds.localDayCount }, (_, index) => nextLocalAnchor(bounds.localStart, index))
      return { timezone, ...bounds, policyVersion: 1, localDates }
    } catch (error) {
      if (error instanceof LearningCalendarInputError) throw new LearningCoreError('invalid_command', '学习日历月份无效')
      throw new LearningCoreError('dependency_unavailable', '学习日历依赖暂时不可用')
    }
  }

  async normalizeClosedPeriod(input: { selector: LearningCalendarPeriodSelector }) {
    let bounds: ReturnType<typeof normalizeLearningCalendarPeriod>
    try {
      const timezone = resolveLearningTimezone()
      bounds = normalizeLearningCalendarPeriod(input?.selector, timezone)
      const now = this.trustedNow()
      if (Date.parse(bounds.periodEnd) > now.getTime()) {
        throw new LearningCoreError('invalid_command', '学习周期尚未结束')
      }
      return {
        type: input.selector.type,
        timezone,
        timezoneSource: 'system_default' as const,
        ...bounds,
        policyVersion: 1,
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      if (error instanceof LearningCalendarInputError) {
        throw new LearningCoreError('invalid_command', '学习周期无效')
      }
      throw new LearningCoreError('dependency_unavailable', '学习日历时钟暂时不可用')
    }
  }

  async nextClosedPeriod(input: NextClosedLearningPeriodInput) {
    try {
      if (!input || typeof input !== 'object' || Array.isArray(input)
        || !['week', 'month'].includes(input.type) || Object.keys(input).some(key => key !== 'type' && key !== 'after')
        || !this.iso(input.after)) throw new LearningCalendarInputError()
      const timezone = resolveLearningTimezone()
      const now = this.trustedNow()
      const marker = new Date(input.after)
      const local = localDateInTimezone(marker, timezone)
      let selector: LearningCalendarPeriodSelector = input.type === 'week'
        ? { type: 'week', anchorDate: local }
        : { type: 'month', yearMonth: local.slice(0, 7) }
      let bounds = normalizeLearningCalendarPeriod(selector, timezone)
      // A marker inside a closed period remains on that period; the exact end
      // is the only cursor value that advances to the following period.
      if (input.after === bounds.periodEnd) {
        selector = input.type === 'week'
          ? { type: 'week', anchorDate: nextLocalAnchor(bounds.localEnd, 1) }
          : { type: 'month', yearMonth: nextLocalAnchor(bounds.localEnd, 1).slice(0, 7) }
        bounds = normalizeLearningCalendarPeriod(selector, timezone)
      }
      if (Date.parse(bounds.periodEnd) > now.getTime()) return null
      return { type: input.type, timezone, timezoneSource: 'system_default' as const, ...bounds, policyVersion: 1 }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      if (error instanceof LearningCalendarInputError) throw new LearningCoreError('invalid_command', '学习周期无效')
      throw new LearningCoreError('dependency_unavailable', '学习日历时钟暂时不可用')
    }
  }

  private assert(input: { learnerRef: string; occurredAt: string }): void {
    if (!isCanonicalNumericLearningRef(input.learnerRef, 'student') || !this.iso(input.occurredAt)) throw new LearningCoreError('invalid_command', '学习日历范围无效')
  }
  private day(occurredAt: string) {
    const timezone = resolveLearningTimezone()
    const localDate = localDateInTimezone(new Date(occurredAt), timezone)
    const bounds = localDayBoundsUtc(localDate, timezone)
    return { timezone, localDate, dayStartAt: bounds.start.toISOString() }
  }
  private trustedNow(): Date {
    if (!this.clock || typeof this.clock.now !== 'function') throw new Error('calendar_clock_missing')
    const now = this.clock.now()
    if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new Error('calendar_clock_invalid')
    return now
  }
  private iso(value: string): boolean { return Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString() === value }
}

function nextLocalAnchor(localDate: string, days: number): string {
  const date = new Date(`${localDate}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function monthOffset(yearMonth: string, offset: number): string {
  const [year, month] = yearMonth.split('-').map(Number)
  const value = new Date(Date.UTC(year, month - 1 + offset, 1))
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}`
}

const STRICT_LOCAL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

/** Input errors are intentionally private to the reusable calendar algorithm. */
export class LearningCalendarInputError extends Error {
  constructor() {
    super('invalid learning calendar input')
    this.name = 'LearningCalendarInputError'
  }
}

export const DEFAULT_LEARNING_TIMEZONE = 'Asia/Shanghai'

/** The first production release has no per-learner timezone setting. */
export function resolveLearningTimezone(): string {
  return DEFAULT_LEARNING_TIMEZONE
}

export type LocalDateRangeBounds = {
  localStart: string
  localEnd: string
  periodStart: string
  periodEnd: string
  localDayCount: number
}

/**
 * Converts an inclusive pair of business-local dates to a half-open UTC period.
 * The end is the next local midnight, rather than a fixed number of hours later.
 */
export function localDateRangeBoundsUtc(input: {
  startDate: string
  endDate: string
  timezone: string
}): LocalDateRangeBounds {
  assertTimezone(input.timezone)
  const start = parseLocalDate(input.startDate)
  const end = parseLocalDate(input.endDate)
  if (start.utc > end.utc) throw new LearningCalendarInputError()
  const endExclusive = new Date(end.utc + 24 * 60 * 60 * 1000)
  const periodStart = localMidnightUtc(start, input.timezone)
  const periodEnd = localMidnightUtc(partsFromUtcDate(endExclusive), input.timezone)
  return {
    localStart: input.startDate,
    localEnd: input.endDate,
    periodStart: periodStart.toISOString(),
    periodEnd: periodEnd.toISOString(),
    localDayCount: Math.floor((end.utc - start.utc) / (24 * 60 * 60 * 1000)) + 1,
  }
}

/** Returns the local YYYY-MM-DD for an instant in a validated IANA timezone. */
export function localDateInTimezone(at: Date, timezone: string): string {
  if (!Number.isFinite(at.getTime())) throw new LearningCalendarInputError()
  assertTimezone(timezone)
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(at)
  return `${part(parts, 'year')}-${part(parts, 'month')}-${part(parts, 'day')}`
}

/** Compatibility shape for existing Plan consumers of one local business day. */
export function localDayBoundsUtc(localDate: string, timezone: string): { start: Date; end: Date } {
  const range = localDateRangeBoundsUtc({ startDate: localDate, endDate: localDate, timezone })
  return { start: new Date(range.periodStart), end: new Date(range.periodEnd) }
}

function parseLocalDate(value: string): { year: number; month: number; day: number; utc: number } {
  const match = STRICT_LOCAL_DATE.exec(value)
  if (!match) throw new LearningCalendarInputError()
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const utc = Date.UTC(year, month - 1, day)
  const date = new Date(utc)
  if (date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) {
    throw new LearningCalendarInputError()
  }
  return { year, month, day, utc }
}

function partsFromUtcDate(date: Date): { year: number; month: number; day: number; utc: number } {
  const year = date.getUTCFullYear()
  const month = date.getUTCMonth() + 1
  const day = date.getUTCDate()
  return { year, month, day, utc: date.getTime() }
}

function localMidnightUtc(local: { year: number; month: number; day: number }, timezone: string): Date {
  const naiveUtc = Date.UTC(local.year, local.month - 1, local.day)
  const expectedLocalDate = `${String(local.year).padStart(4, '0')}-${String(local.month).padStart(2, '0')}-${String(local.day).padStart(2, '0')}`
  let instant = new Date(naiveUtc)
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const next = new Date(naiveUtc - timezoneOffsetMs(instant, timezone))
    if (next.getTime() === instant.getTime()) {
      if (localDateInTimezone(next, timezone) !== expectedLocalDate) {
        throw new LearningCalendarInputError()
      }
      return next
    }
    instant = next
  }
  throw new LearningCalendarInputError()
}

function timezoneOffsetMs(at: Date, timezone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(at)
  const hour = Number(part(parts, 'hour'))
  const asUtc = Date.UTC(
    Number(part(parts, 'year')), Number(part(parts, 'month')) - 1, Number(part(parts, 'day')),
    hour === 24 ? 0 : hour, Number(part(parts, 'minute')), Number(part(parts, 'second')),
  )
  return asUtc - Math.floor(at.getTime() / 1000) * 1000
}

function assertTimezone(timezone: string): void {
  if (typeof timezone !== 'string' || !timezone.trim()) throw new LearningCalendarInputError()
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format()
  } catch {
    throw new LearningCalendarInputError()
  }
}

function part(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  const value = parts.find(entry => entry.type === type)?.value
  if (!value) throw new LearningCalendarInputError()
  return value
}

import { LearningCoreError } from '../../public/v1'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import { localDateInTimezone, localDayBoundsUtc, resolveLearningTimezone } from './local-learning-date'
import {
  LearningCalendarInputError,
  localDateRangeBoundsUtc,
} from '../../calendar/learning-calendar-policy'

type CalendarRevisionStore = {
  readCalendarRevision(learnerRef: `student:${number}`): Promise<number | null>
}

/** LearningPlan owns the calendar's business-local date and revision scope. */
export class LearningCalendarPolicyHandler {
  constructor(private readonly store: CalendarRevisionStore) {}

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

  private assert(input: { learnerRef: string; occurredAt: string }): void {
    if (!isCanonicalNumericLearningRef(input.learnerRef, 'student') || !this.iso(input.occurredAt)) throw new LearningCoreError('invalid_command', '学习日历范围无效')
  }
  private day(occurredAt: string) {
    const timezone = resolveLearningTimezone()
    const localDate = localDateInTimezone(new Date(occurredAt), timezone)
    const bounds = localDayBoundsUtc(localDate, timezone)
    return { timezone, localDate, dayStartAt: bounds.start.toISOString() }
  }
  private iso(value: string): boolean { return Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString() === value }
}

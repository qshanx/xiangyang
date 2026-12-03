import { localDateInTimezone, resolveLearningTimezone } from '../../calendar/learning-calendar-policy'
import type { WrongQuestionReviewIntent } from '../../public/v1'

export type WrongQuestionReviewSchedule = WrongQuestionReviewIntent & {
  firstDate: string
  finalDate: string
  next: { round: 3 | 7; dueDate: string; isDue: boolean } | null
}

export type StoredWrongQuestionReviewSchedule = {
  reviewAnchorDate?: Date | null
  reviewCycleId?: number | null
  reviewCompletedThrough?: number | null
}

export function reviewLocalDate(at: Date): string {
  return localDateInTimezone(at, resolveLearningTimezone())
}

export function reviewDateOffset(date: Date, days: number): Date {
  const shifted = new Date(date)
  shifted.setUTCDate(shifted.getUTCDate() + days)
  return shifted
}

export function projectReviewSchedule(
  row: StoredWrongQuestionReviewSchedule,
  today: string,
): WrongQuestionReviewSchedule | undefined {
  const { reviewAnchorDate, reviewCycleId, reviewCompletedThrough } = row
  if (!reviewAnchorDate || typeof reviewCycleId !== 'number' || reviewCycleId < 1
    || (reviewCompletedThrough !== 0 && reviewCompletedThrough !== 3 && reviewCompletedThrough !== 7)) return undefined

  const dateAt = (days: number) => reviewDateOffset(reviewAnchorDate, days).toISOString().slice(0, 10)
  const firstDate = dateAt(3)
  const finalDate = dateAt(7)
  const round = reviewCompletedThrough === 0 ? 3 : 7
  const dueDate = round === 3 ? firstDate : finalDate
  return {
    cycleId: reviewCycleId,
    firstDate,
    finalDate,
    completedThrough: reviewCompletedThrough,
    next: reviewCompletedThrough === 7 ? null : { round, dueDate, isDue: today >= dueDate },
  }
}

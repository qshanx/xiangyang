import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { ClassTeachingReviewAutomationCursorStore } from '../implementation/class-teaching-review-automation-cursor-store'

/** Private persistence owner for class-review automation eligibility cursors. */
export class PrismaClassTeachingReviewAutomationCursorStore implements ClassTeachingReviewAutomationCursorStore {
  constructor(private readonly prisma: any) {}

  async reconcileCompleteEligibilitySweep(input: { complete: true; observedAt: string; timezone: string; eligibleClassRefs: readonly `class:${number}`[] }): Promise<void> {
    const observedAt = utc(input.observedAt)
    if (!input.complete || !input.timezone.trim() || input.timezone.length > 100) throw new Error('class_teaching_review_automation_sweep_invalid')
    const classIds = [...new Set(input.eligibleClassRefs.map(classId))].sort((left, right) => left - right)
    await this.prisma.$transaction(async (tx: any) => {
      const cursors = tx.classTeachingReviewAutomationCursor
      if (!cursors) throw new Error('class_teaching_review_automation_cursor_store_missing')
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${input.timezone}, 0))`
      const newest = await cursors.aggregate({ where: { timezone: input.timezone }, _max: { lastEligibilityObservedAt: true } })
      if (newest?._max?.lastEligibilityObservedAt && observedAt.getTime() < new Date(newest._max.lastEligibilityObservedAt).getTime()) {
        throw new Error('class_teaching_review_automation_sweep_stale')
      }
      await cursors.updateMany({ where: { timezone: input.timezone }, data: { lastEligibilityObservedAt: observedAt } })
      await cursors.updateMany({
        where: { timezone: input.timezone, status: 'active', ...(classIds.length ? { classId: { notIn: classIds } } : {}) },
        data: { status: 'paused', pausedAt: observedAt, leaseUntil: null },
      })
      for (const classId of classIds) for (const periodType of ['week', 'month'] as const) {
        const existing = await cursors.findUnique({ where: { classId_periodType_timezone: { classId, periodType, timezone: input.timezone } } })
        if (!existing) {
          await cursors.create({ data: { classId, periodType, timezone: input.timezone, status: 'active', firstObservedEligibleAt: observedAt, lastEligibilityObservedAt: observedAt, cursorAfter: observedAt } })
          continue
        }
        if (existing.status === 'paused') {
          await cursors.update({ where: { id: existing.id }, data: { status: 'active', lastEligibilityObservedAt: observedAt, resumedObservedAt: observedAt, cursorAfter: observedAt, leaseUntil: null } })
          continue
        }
      }
    })
  }
}

function classId(ref: string): number {
  const value = readCanonicalNumericLearningRef(ref, 'class')
  if (!value) throw new Error('class_teaching_review_automation_class_invalid')
  return value
}

function utc(value: string): Date {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value) throw new Error('class_teaching_review_automation_observed_at_invalid')
  return date
}

import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { ClaimedClassTeachingReviewAutomationCursor, ClassTeachingReviewAutomationCursorStore } from '../implementation/class-teaching-review-automation-cursor-store'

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

  async claimActiveCursor(input: { now: string; leaseUntil: string; timezone: string }): Promise<ClaimedClassTeachingReviewAutomationCursor | null> {
    const now = utc(input.now)
    const leaseUntil = utc(input.leaseUntil)
    if (!input.timezone.trim() || input.timezone.length > 100 || leaseUntil <= now) throw new Error('class_teaching_review_automation_claim_invalid')
    return this.prisma.$transaction(async (tx: any) => {
      const cursors = tx.classTeachingReviewAutomationCursor
      if (!cursors) throw new Error('class_teaching_review_automation_cursor_store_missing')
      const locked = await tx.$queryRaw`
        SELECT id
        FROM class_teaching_review_automation_cursors
        WHERE timezone = ${input.timezone}
          AND status = 'active'
          AND (lease_until IS NULL OR lease_until <= ${now})
        ORDER BY cursor_after ASC, class_id ASC, period_type ASC, timezone ASC, id ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      ` as Array<{ id: number }>
      const candidate = locked[0]
      if (!candidate) return null
      const row = await cursors.findUnique({ where: { id: candidate.id } })
      if (!row) return null
      const claimed = await cursors.updateMany({
        where: { id: row.id, status: 'active', OR: [{ leaseUntil: null }, { leaseUntil: { lte: now } }] },
        data: { leaseUntil, attempts: { increment: 1 } },
      })
      if (claimed.count !== 1) return null
      return claimedCursor(row, input.leaseUntil)
    })
  }

  async advanceClaim(input: { cursor: ClaimedClassTeachingReviewAutomationCursor; cursorAfter: string }): Promise<void> {
    const next = utc(input.cursorAfter)
    const current = utc(input.cursor.cursorAfter)
    if (next <= current) throw new Error('class_teaching_review_automation_cursor_non_advancing')
    const advanced = await this.prisma.classTeachingReviewAutomationCursor.updateMany({
      where: {
        classId: classId(input.cursor.classRef), periodType: input.cursor.type, timezone: input.cursor.timezone,
        status: 'active', cursorAfter: current, leaseUntil: utc(input.cursor.leaseUntil),
      },
      data: { cursorAfter: next, leaseUntil: null },
    })
    if (advanced.count !== 1) throw new Error('class_teaching_review_automation_claim_stale')
  }

  async releaseClaim(cursor: ClaimedClassTeachingReviewAutomationCursor): Promise<void> {
    await this.prisma.classTeachingReviewAutomationCursor.updateMany({
      where: {
        classId: classId(cursor.classRef), periodType: cursor.type, timezone: cursor.timezone,
        status: 'active', cursorAfter: utc(cursor.cursorAfter), leaseUntil: utc(cursor.leaseUntil),
      },
      data: { leaseUntil: null },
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

function claimedCursor(row: any, leaseUntil: string): ClaimedClassTeachingReviewAutomationCursor {
  const firstObservedEligibleAt = persistedUtc(row.firstObservedEligibleAt)
  const lastEligibilityObservedAt = persistedUtc(row.lastEligibilityObservedAt)
  const pausedAt = row.pausedAt === null ? undefined : persistedUtc(row.pausedAt)
  const resumedObservedAt = row.resumedObservedAt === null ? undefined : persistedUtc(row.resumedObservedAt)
  const cursorAfter = persistedUtc(row.cursorAfter)
  if (!Number.isSafeInteger(row.classId) || row.classId < 1
    || (row.periodType !== 'week' && row.periodType !== 'month')
    || typeof row.timezone !== 'string' || !row.timezone.trim() || row.timezone.length > 100
    || row.status !== 'active' || !firstObservedEligibleAt || !lastEligibilityObservedAt || !cursorAfter
    || Date.parse(lastEligibilityObservedAt) < Date.parse(firstObservedEligibleAt) || Date.parse(cursorAfter) < Date.parse(firstObservedEligibleAt)
    || (row.pausedAt !== null && !pausedAt) || (row.resumedObservedAt !== null && !resumedObservedAt)
    || (row.leaseUntil !== null && !persistedUtc(row.leaseUntil))
    || !persistedUtc(utc(leaseUntil))) {
    throw new Error('class_teaching_review_automation_claimed_cursor_invalid')
  }
  return {
    classRef: `class:${row.classId}`,
    type: row.periodType,
    timezone: row.timezone,
    status: 'active',
    firstObservedEligibleAt,
    lastEligibilityObservedAt,
    ...(pausedAt ? { pausedAt } : {}),
    ...(resumedObservedAt ? { resumedObservedAt } : {}),
    cursorAfter,
    leaseUntil,
  }
}

function persistedUtc(value: unknown): string | undefined {
  if (!(value instanceof Date) || !Number.isFinite(value.getTime())) return undefined
  return value.toISOString()
}

import type { ClassTeachingReviewAutomationCursor, ClassTeachingReviewAutomationCursorStore } from '../implementation/class-teaching-review-automation-cursor-store'

type StoredCursor = ClassTeachingReviewAutomationCursor & { key: string }

/** Test-only mirror of the private cursor persistence semantics. */
export class InMemoryClassTeachingReviewAutomationCursorStore implements ClassTeachingReviewAutomationCursorStore {
  private readonly cursors = new Map<string, StoredCursor>()

  async reconcileCompleteEligibilitySweep(input: { complete: true; observedAt: string; timezone: string; eligibleClassRefs: readonly `class:${number}`[] }): Promise<void> {
    if (!input.complete || !isUtc(input.observedAt) || !input.timezone.trim() || input.timezone.length > 100) throw new Error('class_teaching_review_automation_sweep_invalid')
    const newest = [...this.cursors.values()]
      .filter(cursor => cursor.timezone === input.timezone)
      .reduce<string | undefined>((latest, cursor) => !latest || cursor.lastEligibilityObservedAt > latest ? cursor.lastEligibilityObservedAt : latest, undefined)
    if (newest && input.observedAt < newest) throw new Error('class_teaching_review_automation_sweep_stale')
    const eligible = new Set(input.eligibleClassRefs)
    for (const cursor of this.cursors.values()) if (cursor.timezone === input.timezone) cursor.lastEligibilityObservedAt = input.observedAt
    for (const cursor of this.cursors.values()) if (cursor.timezone === input.timezone && cursor.status === 'active' && !eligible.has(cursor.classRef)) {
      cursor.status = 'paused'
      cursor.pausedAt = input.observedAt
      cursor.leaseUntil = undefined
    }
    for (const classRef of [...eligible].sort()) for (const type of ['week', 'month'] as const) {
      const key = `${classRef}:${type}:${input.timezone}`
      const cursor = this.cursors.get(key)
      if (!cursor) {
        this.cursors.set(key, { key, classRef, type, timezone: input.timezone, status: 'active', firstObservedEligibleAt: input.observedAt, lastEligibilityObservedAt: input.observedAt, cursorAfter: input.observedAt })
      } else if (cursor.status === 'paused') {
        cursor.status = 'active'
        cursor.lastEligibilityObservedAt = input.observedAt
        cursor.resumedObservedAt = input.observedAt
        cursor.cursorAfter = input.observedAt
        cursor.leaseUntil = undefined
      }
    }
  }

  snapshot(): ClassTeachingReviewAutomationCursor[] {
    return [...this.cursors.values()].map(({ key: _key, ...cursor }) => structuredClone(cursor)).sort((left, right) => `${left.classRef}:${left.type}`.localeCompare(`${right.classRef}:${right.type}`))
  }
}

function isUtc(value: string): boolean {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString() === value
}

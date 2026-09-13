import type { ClaimedClassTeachingReviewAutomationCursor, ClassTeachingReviewAutomationCursor, ClassTeachingReviewAutomationCursorStore } from '../implementation/class-teaching-review-automation-cursor-store'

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
      delete cursor.leaseUntil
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
        delete cursor.leaseUntil
      }
    }
  }

  async claimActiveCursor(input: { now: string; leaseUntil: string; timezone: string }): Promise<ClaimedClassTeachingReviewAutomationCursor | null> {
    if (!isUtc(input.now) || !isUtc(input.leaseUntil) || input.leaseUntil <= input.now || !input.timezone.trim() || input.timezone.length > 100) throw new Error('class_teaching_review_automation_claim_invalid')
    const cursor = [...this.cursors.values()]
      .filter(item => item.timezone === input.timezone && item.status === 'active' && (!item.leaseUntil || item.leaseUntil <= input.now))
      .sort((left, right) => left.cursorAfter.localeCompare(right.cursorAfter) || classId(left.classRef) - classId(right.classRef) || left.type.localeCompare(right.type) || left.timezone.localeCompare(right.timezone))[0]
    if (!cursor) return null
    cursor.leaseUntil = input.leaseUntil
    return structuredClone(cursor) as ClaimedClassTeachingReviewAutomationCursor
  }

  async advanceClaim(input: { cursor: ClaimedClassTeachingReviewAutomationCursor; cursorAfter: string }): Promise<void> {
    if (!isUtc(input.cursorAfter) || input.cursorAfter <= input.cursor.cursorAfter) throw new Error('class_teaching_review_automation_cursor_non_advancing')
    const cursor = this.cursors.get(`${input.cursor.classRef}:${input.cursor.type}:${input.cursor.timezone}`)
    if (!cursor || cursor.status !== 'active' || cursor.cursorAfter !== input.cursor.cursorAfter || cursor.leaseUntil !== input.cursor.leaseUntil) throw new Error('class_teaching_review_automation_claim_stale')
    cursor.cursorAfter = input.cursorAfter
    delete cursor.leaseUntil
  }

  async releaseClaim(input: ClaimedClassTeachingReviewAutomationCursor): Promise<void> {
    const cursor = this.cursors.get(`${input.classRef}:${input.type}:${input.timezone}`)
    if (cursor?.status === 'active' && cursor.cursorAfter === input.cursorAfter && cursor.leaseUntil === input.leaseUntil) delete cursor.leaseUntil
  }

  snapshot(): ClassTeachingReviewAutomationCursor[] {
    return [...this.cursors.values()].map(({ key: _key, leaseUntil, ...cursor }) => {
      const snapshot = structuredClone(cursor)
      return leaseUntil ? { ...snapshot, leaseUntil } : snapshot
    }).sort((left, right) => `${left.classRef}:${left.type}`.localeCompare(`${right.classRef}:${right.type}`))
  }
}

function isUtc(value: string): boolean {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString() === value
}

function classId(value: `class:${number}`): number { return Number(value.slice('class:'.length)) }

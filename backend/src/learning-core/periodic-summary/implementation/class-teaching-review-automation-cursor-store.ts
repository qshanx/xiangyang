export type ClassTeachingReviewAutomationCursor = {
  classRef: `class:${number}`
  type: 'week' | 'month'
  timezone: string
  status: 'active' | 'paused'
  firstObservedEligibleAt: string
  lastEligibilityObservedAt: string
  pausedAt?: string
  resumedObservedAt?: string
  cursorAfter: string
  leaseUntil?: string
}

/**
 * PeriodicSummary-private persistence seam. Callers may invoke reconciliation
 * only after the eligibility source has completed a whole, successful sweep.
 */
export interface ClassTeachingReviewAutomationCursorStore {
  reconcileCompleteEligibilitySweep(input: {
    complete: true
    observedAt: string
    timezone: string
    eligibleClassRefs: readonly `class:${number}`[]
  }): Promise<void>
}

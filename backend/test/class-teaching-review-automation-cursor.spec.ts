import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { InMemoryClassTeachingReviewAutomationCursorStore } from '../src/learning-core/periodic-summary/adapters/in-memory-class-teaching-review-automation-cursor-store'

test('a completed class eligibility sweep pauses absent cursors and resumes each period from its new observation', async () => {
  const store = new InMemoryClassTeachingReviewAutomationCursorStore()
  const first = '2026-08-30T00:00:00.000Z'
  const paused = '2026-08-31T00:00:00.000Z'
  const resumed = '2026-09-01T00:00:00.000Z'

  await store.reconcileCompleteEligibilitySweep({ complete: true, observedAt: first, timezone: 'Asia/Shanghai', eligibleClassRefs: ['class:9'] })
  await store.reconcileCompleteEligibilitySweep({ complete: true, observedAt: paused, timezone: 'Asia/Shanghai', eligibleClassRefs: [] })
  await store.reconcileCompleteEligibilitySweep({ complete: true, observedAt: resumed, timezone: 'Asia/Shanghai', eligibleClassRefs: ['class:9'] })

  assert.deepEqual(store.snapshot(), [
    { classRef: 'class:9', type: 'month', timezone: 'Asia/Shanghai', status: 'active', firstObservedEligibleAt: first, lastEligibilityObservedAt: resumed, pausedAt: paused, resumedObservedAt: resumed, cursorAfter: resumed },
    { classRef: 'class:9', type: 'week', timezone: 'Asia/Shanghai', status: 'active', firstObservedEligibleAt: first, lastEligibilityObservedAt: resumed, pausedAt: paused, resumedObservedAt: resumed, cursorAfter: resumed },
  ])

  const snapshot = store.snapshot()
  await assert.rejects(
    store.reconcileCompleteEligibilitySweep({ complete: true, observedAt: paused, timezone: 'Asia/Shanghai', eligibleClassRefs: ['class:9'] }),
    /class_teaching_review_automation_sweep_stale/,
  )
  assert.deepEqual(store.snapshot(), snapshot)
})

test('class automation claims the earliest cursorAfter with a deterministic class-period tie break', async () => {
  const store = new InMemoryClassTeachingReviewAutomationCursorStore()
  await store.reconcileCompleteEligibilitySweep({ complete: true, observedAt: '2026-08-30T00:00:00.000Z', timezone: 'Asia/Shanghai', eligibleClassRefs: ['class:9'] })
  const month = await store.claimActiveCursor({ now: '2026-08-30T00:00:00.000Z', leaseUntil: '2026-08-30T00:00:30.000Z', timezone: 'Asia/Shanghai' })
  assert.equal(month?.type, 'month')
  await store.advanceClaim({ cursor: month!, cursorAfter: '2026-09-01T00:00:00.000Z' })
  const week = await store.claimActiveCursor({ now: '2026-08-30T00:00:00.000Z', leaseUntil: '2026-08-30T00:00:30.000Z', timezone: 'Asia/Shanghai' })
  assert.equal(week?.type, 'week')
})

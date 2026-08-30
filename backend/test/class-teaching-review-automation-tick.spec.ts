import * as assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { PeriodicLearningSummaryHandler } from '../src/learning-core/periodic-summary/implementation/periodic-learning-summary-handler'
import { InMemoryClassTeachingReviewJobStore } from '../src/learning-core/periodic-summary/adapters/in-memory-class-teaching-review-job-store'
import { ClassTeachingReviewJobHandler } from '../src/learning-core/periodic-summary/implementation/class-teaching-review-job'
import { InMemoryLearningEventOutbox } from '../src/learning-core/events/adapters/in-memory/in-memory-learning-event-outbox'
import { InProcessLearningEvents } from '../src/learning-core/events/adapters/in-process/in-process-learning-events'
import { LearningEventOutboxDispatcher } from '../src/learning-core/events/implementation/learning-event-outbox-dispatcher'
import { InMemoryClassTeachingReviewTeacherNotificationStore } from '../src/learning-core/periodic-summary/adapters/in-memory-class-teaching-review-teacher-notification-store'
import { ClassTeachingReviewTeacherNotificationOwner } from '../src/learning-core/periodic-summary/implementation/class-teaching-review-teacher-notifications'
import { ClassTeachingReviewTeacherNotificationSubscriber } from '../src/learning-core/periodic-summary/adapters/nest/class-teaching-review-teacher-notification-subscriber'

const previousMode = process.env.CLASS_TEACHING_REVIEW_MODE
const previousAutomationMode = process.env.CLASS_TEACHING_REVIEW_AUTOMATION_MODE
const previousAutomationAllowlist = process.env.CLASS_TEACHING_REVIEW_AUTOMATION_SHADOW_ALLOWLIST
const previousReviewAllowlist = process.env.CLASS_TEACHING_REVIEW_SHADOW_ALLOWLIST

function inertClassCursorStore(reconcileCompleteEligibilitySweep: (input: any) => Promise<void>) {
  return {
    reconcileCompleteEligibilitySweep,
    async claimActiveCursor() { return null },
    async advanceClaim() {},
    async releaseClaim() {},
  }
}

before(() => {
  process.env.CLASS_TEACHING_REVIEW_MODE = 'enabled'
  process.env.CLASS_TEACHING_REVIEW_AUTOMATION_MODE = 'enabled'
})
after(() => {
  if (previousMode === undefined) delete process.env.CLASS_TEACHING_REVIEW_MODE
  else process.env.CLASS_TEACHING_REVIEW_MODE = previousMode
  if (previousAutomationMode === undefined) delete process.env.CLASS_TEACHING_REVIEW_AUTOMATION_MODE
  else process.env.CLASS_TEACHING_REVIEW_AUTOMATION_MODE = previousAutomationMode
  if (previousAutomationAllowlist === undefined) delete process.env.CLASS_TEACHING_REVIEW_AUTOMATION_SHADOW_ALLOWLIST
  else process.env.CLASS_TEACHING_REVIEW_AUTOMATION_SHADOW_ALLOWLIST = previousAutomationAllowlist
  if (previousReviewAllowlist === undefined) delete process.env.CLASS_TEACHING_REVIEW_SHADOW_ALLOWLIST
  else process.env.CLASS_TEACHING_REVIEW_SHADOW_ALLOWLIST = previousReviewAllowlist
})

test('class cursor reconciliation waits for a complete, stable eligibility sweep and creates no review job', async () => {
  const reconciled: any[] = []
  let reads = 0
  const handler = new PeriodicLearningSummaryHandler({} as any, {} as any, {} as any, undefined, {
    async list(input: any = {}) {
      reads += 1
      if (!input.cursor) return { sourceVersion: 'a'.repeat(64), items: [{ classRef: 'class:9', eligibility: true, authorizedHeadTeacherRefs: ['teacher:7'], sourceVersion: 'a'.repeat(64) }], nextCursor: 'next' }
      return { sourceVersion: 'a'.repeat(64), items: [{ classRef: 'class:10', eligibility: true, authorizedHeadTeacherRefs: ['teacher:8'], sourceVersion: 'a'.repeat(64) }], nextCursor: null }
    },
  }, inertClassCursorStore(async input => { reconciled.push(input) }))

  await handler.tick('2026-08-30T00:00:00.000Z')
  assert.equal(reads, 2)
  assert.deepEqual(reconciled, [{ complete: true, observedAt: '2026-08-30T00:00:00.000Z', timezone: 'Asia/Shanghai', eligibleClassRefs: ['class:9', 'class:10'] }])
})

test('class cursor reconciliation fails closed on a source-version change or when mode is off', async () => {
  const reconciled: any[] = []
  let reads = 0
  const handler = new PeriodicLearningSummaryHandler({} as any, {} as any, {} as any, undefined, {
    async list(input: any = {}) {
      reads += 1
      return input.cursor
        ? { sourceVersion: 'b'.repeat(64), items: [], nextCursor: null }
        : { sourceVersion: 'a'.repeat(64), items: [{ classRef: 'class:9', eligibility: true, authorizedHeadTeacherRefs: ['teacher:7'], sourceVersion: 'a'.repeat(64) }], nextCursor: 'next' }
    },
  }, inertClassCursorStore(async input => { reconciled.push(input) }))

  await handler.tick('2026-08-30T00:00:00.000Z')
  assert.equal(reconciled.length, 0)
  process.env.CLASS_TEACHING_REVIEW_MODE = 'off'
  try {
    await handler.tick('2026-08-31T00:00:00.000Z')
    assert.equal(reads, 2)
    assert.equal(reconciled.length, 0)
  } finally {
    process.env.CLASS_TEACHING_REVIEW_MODE = 'enabled'
  }
})

test('an over-budget class eligibility sweep cannot reconcile a partial result', async () => {
  const reconciled: any[] = []
  let reads = 0
  const handler = new PeriodicLearningSummaryHandler({} as any, {} as any, {} as any, undefined, {
    async list() {
      reads += 1
      return { sourceVersion: 'a'.repeat(64), items: [], nextCursor: 'more' }
    },
  }, inertClassCursorStore(async input => { reconciled.push(input) }))

  await handler.tick('2026-08-30T00:00:00.000Z')
  assert.equal(reads, 20)
  assert.equal(reconciled.length, 0)
})

test('missing automation mode remains dark and shadow reconciles only the server allowlist intersection', async () => {
  const reconciled: any[] = []
  let reads = 0
  const handler = new PeriodicLearningSummaryHandler({} as any, {} as any, {} as any, undefined, {
    async list() {
      reads += 1
      return { sourceVersion: 'a'.repeat(64), items: [
        { classRef: 'class:9', eligibility: true, authorizedHeadTeacherRefs: ['teacher:7'], sourceVersion: 'a'.repeat(64) },
        { classRef: 'class:10', eligibility: true, authorizedHeadTeacherRefs: ['teacher:8'], sourceVersion: 'a'.repeat(64) },
      ], nextCursor: null }
    },
  }, inertClassCursorStore(async input => { reconciled.push(input) }))

  delete process.env.CLASS_TEACHING_REVIEW_AUTOMATION_MODE
  try {
    await handler.tick('2026-08-30T00:00:00.000Z')
    assert.equal(reads, 0)
    process.env.CLASS_TEACHING_REVIEW_AUTOMATION_MODE = 'shadow'
    process.env.CLASS_TEACHING_REVIEW_AUTOMATION_SHADOW_ALLOWLIST = 'class:10, class:01, not-a-class'
    await handler.tick('2026-08-31T00:00:00.000Z')
    assert.deepEqual(reconciled, [{ complete: true, observedAt: '2026-08-31T00:00:00.000Z', timezone: 'Asia/Shanghai', eligibleClassRefs: ['class:10'] }])
  } finally {
    process.env.CLASS_TEACHING_REVIEW_AUTOMATION_MODE = 'enabled'
    delete process.env.CLASS_TEACHING_REVIEW_AUTOMATION_SHADOW_ALLOWLIST
  }
})

test('base review shadow excludes eligible classes without an allowlisted head teacher', async () => {
  const reconciled: any[] = []
  const handler = new PeriodicLearningSummaryHandler({} as any, {} as any, {} as any, undefined, {
    async list() {
      return { sourceVersion: 'a'.repeat(64), items: [
        { classRef: 'class:9', eligibility: true, authorizedHeadTeacherRefs: ['teacher:7'], sourceVersion: 'a'.repeat(64) },
        { classRef: 'class:10', eligibility: true, authorizedHeadTeacherRefs: ['teacher:8'], sourceVersion: 'a'.repeat(64) },
      ], nextCursor: null }
    },
  }, inertClassCursorStore(async input => { reconciled.push(input) }))

  process.env.CLASS_TEACHING_REVIEW_MODE = 'shadow'
  process.env.CLASS_TEACHING_REVIEW_SHADOW_ALLOWLIST = 'teacher:8, teacher:01, invalid'
  try {
    await handler.tick('2026-08-30T00:00:00.000Z')
    assert.deepEqual(reconciled, [{ complete: true, observedAt: '2026-08-30T00:00:00.000Z', timezone: 'Asia/Shanghai', eligibleClassRefs: ['class:10'] }])
  } finally {
    process.env.CLASS_TEACHING_REVIEW_MODE = 'enabled'
    delete process.env.CLASS_TEACHING_REVIEW_SHADOW_ALLOWLIST
  }
})

test('the sole tick advances a claimed closed class period only after it creates the system review job', async () => {
  const now = '2026-08-30T00:00:00.000Z'
  const range = {
    type: 'week' as const,
    timezone: 'Asia/Shanghai',
    timezoneSource: 'system_default' as const,
    policyVersion: 1,
    localStart: '2026-08-17',
    localEnd: '2026-08-23',
    periodStart: '2026-08-16T16:00:00.000Z',
    periodEnd: '2026-08-23T16:00:00.000Z',
    localDayCount: 7,
  }
  const roster = { classRef: 'class:9' as const, learnerRefs: [] as Array<`student:${number}`>, authorizedHeadTeacherRefs: ['teacher:7'] as Array<`teacher:${number}`>, rosterRevision: 'b'.repeat(64), auditRef: 'system-roster-eligibility:1' }
  const outbox = new InMemoryLearningEventOutbox()
  const jobStore = new InMemoryClassTeachingReviewJobStore(() => new Date(now), outbox)
  const calendar = { async normalizeClosedPeriod() { return range }, async nextClosedPeriod() { return range } }
  const classJobs = new ClassTeachingReviewJobHandler(
    calendar,
    {} as any,
    { async capture() { return { schemaVersion: 1 as const, rosterRevision: roster.rosterRevision, sourceFenceVersion: 'c'.repeat(64), inputSetHash: 'd'.repeat(64), learnerCount: 0, coveredLearnerCount: 0, insufficientDataCount: 0, activityCount: 0, behaviorCounts: {}, contentCoverageCount: 0, knowledgePointCoverageCount: 0 } } },
    { async read() { return { completedTaskCount: 0, pendingTaskCount: 0, skippedTaskCount: 0, cohortAtClose: { denominator: 0, completedEarly: 0, completedOnTime: 0, completedLateInPeriod: 0, pendingAtClose: 0, skipped: 0 }, effectAtClose: { denominator: 0, notMeasurable: 0, pending: 0, inProgress: 0, needsReinforcement: 0, verifiedEffective: 0, incompleteFollowUp: 0, notApplicable: 0, temporarilyUnavailable: 0 }, snapshotVersion: 'e'.repeat(64) } } },
    jobStore,
    { async revalidateSystemEligibleClassRoster() { return roster } },
  )
  const advanced: any[] = []
  const cursor = { classRef: 'class:9' as const, type: 'week' as const, timezone: 'Asia/Shanghai', status: 'active' as const, firstObservedEligibleAt: '2026-08-20T00:00:00.000Z', lastEligibilityObservedAt: now, cursorAfter: '2026-08-20T00:00:00.000Z', leaseUntil: '2026-08-30T00:00:30.000Z' }
  let claimed = false
  const handler = new PeriodicLearningSummaryHandler(calendar, {} as any, {} as any, undefined, {
    async list() { return { sourceVersion: 'a'.repeat(64), items: [{ classRef: 'class:9', eligibility: true, authorizedHeadTeacherRefs: ['teacher:7'], sourceVersion: 'a'.repeat(64) }], nextCursor: null } },
  }, {
    async reconcileCompleteEligibilitySweep() {},
    async claimActiveCursor() { if (claimed) return null; claimed = true; return cursor },
    async advanceClaim(input: any) { advanced.push(input) },
    async releaseClaim() {},
  }, classJobs, { async revalidateSystemEligibleClassRoster() { return roster } })

  await handler.tick(now)
  const scheduled = await jobStore.findSystemJob('automatic_period:class:9:week:2026-08-17:2026-08-23:Asia/Shanghai:1')
  assert.equal(scheduled?.status, 'pending')
  assert.equal(scheduled?.requester?.kind, 'system')
  assert.equal(scheduled?.periodType, 'week')
  assert.deepEqual(advanced, [{ cursor, cursorAfter: range.periodEnd }])
  await classJobs.recover()
  const businessKey = scheduled?.requester?.kind === 'system' ? scheduled.requester.businessKey : ''
  assert.equal((await jobStore.findSystemJob(businessKey))?.status, 'completed')
  const review = jobStore.reviewHistory()[0]
  if (!review || (review.type !== 'week' && review.type !== 'month')) throw new Error('automatic_review_type_missing')
  const naturalReview = { ...review, type: review.type }
  const notifications = new ClassTeachingReviewTeacherNotificationOwner(new InMemoryClassTeachingReviewTeacherNotificationStore([naturalReview]))
  const events = new InProcessLearningEvents()
  const subscriber = new ClassTeachingReviewTeacherNotificationSubscriber(events, notifications)
  subscriber.onModuleInit()
  await new LearningEventOutboxDispatcher(outbox, events).dispatchPending({ now: new Date(now), limit: 10 })
  assert.equal((await notifications.listUnread({ teacherRef: 'teacher:7', allowedClassRefs: ['class:9'] })).unreadCount, 1)
  subscriber.onModuleDestroy()
})

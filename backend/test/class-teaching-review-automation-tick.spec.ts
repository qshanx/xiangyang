import * as assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { PeriodicLearningSummaryHandler } from '../src/learning-core/periodic-summary/implementation/periodic-learning-summary-handler'

const previousMode = process.env.CLASS_TEACHING_REVIEW_MODE
const previousAutomationMode = process.env.CLASS_TEACHING_REVIEW_AUTOMATION_MODE
const previousAutomationAllowlist = process.env.CLASS_TEACHING_REVIEW_AUTOMATION_SHADOW_ALLOWLIST
const previousReviewAllowlist = process.env.CLASS_TEACHING_REVIEW_SHADOW_ALLOWLIST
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
  }, { async reconcileCompleteEligibilitySweep(input: any) { reconciled.push(input) } })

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
  }, { async reconcileCompleteEligibilitySweep(input: any) { reconciled.push(input) } })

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
  }, { async reconcileCompleteEligibilitySweep(input: any) { reconciled.push(input) } })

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
  }, { async reconcileCompleteEligibilitySweep(input: any) { reconciled.push(input) } })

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
  }, { async reconcileCompleteEligibilitySweep(input: any) { reconciled.push(input) } })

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

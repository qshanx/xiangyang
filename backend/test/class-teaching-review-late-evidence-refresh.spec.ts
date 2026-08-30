import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { InMemoryClassTeachingReviewRefreshIntentStore } from '../src/learning-core/periodic-summary/adapters/in-memory-class-teaching-review-refresh-intent-store'
import { ClassTeachingReviewRefreshHandler } from '../src/learning-core/periodic-summary/implementation/class-teaching-review-refresh-handler'
import { ClassTeachingReviewRefreshIntentOwner, type ClassTeachingReviewRefreshTarget } from '../src/learning-core/periodic-summary/implementation/class-teaching-review-refresh-intent'

const target: ClassTeachingReviewRefreshTarget = {
  rangeId: 9,
  classRef: 'class:3',
  periodType: 'week',
  roster: { classRef: 'class:3', learnerRefs: ['student:7'], rosterRevision: 'a'.repeat(64), accessAuditRef: 'learning-access-audit:review-9' },
  recipientTeacherRefs: ['teacher:5'],
  localStart: '2026-08-17',
  localEnd: '2026-08-23',
  timezone: 'Asia/Shanghai',
  occurredFrom: '2026-08-16T16:00:00.000Z',
  occurredBefore: '2026-08-23T16:00:00.000Z',
  calendarPolicyVersion: 1,
  authorizationContext: { requestId: 'review-original', correlationId: 'review-original', occurredAt: '2026-08-24T00:00:00.000Z' },
}

test('late Evidence is deduplicated into one natural-period revision Job through the existing refresh owner', async () => {
  const source = readFileSync('src/learning-core/periodic-summary/adapters/prisma-class-teaching-review-refresh-intent-store.ts', 'utf8')
  assert.match(source, /array_contains: \[input\.learnerRef\]/)
  const store = new InMemoryClassTeachingReviewRefreshIntentStore()
  store.setTarget(target)
  const commands: any[] = []
  const refresh = new ClassTeachingReviewRefreshHandler(
    new ClassTeachingReviewRefreshIntentOwner(store),
    {
      async dispatchRefresh(command: any) { commands.push(command); return { jobRef: 'class-teaching-review-job:refresh', status: 'pending' } },
      async process() {},
      async inspect() { return { status: 'completed' } },
    } as any,
  )
  const event = { eventId: 'learning-evidence-recorded:81', learnerRef: 'student:7' as const, occurredAt: '2026-08-20T10:00:00.000Z' }
  await refresh.handleRecordedEvidence(event)
  await refresh.handleRecordedEvidence(event)
  await refresh.refresh('2026-08-30T00:00:00.000Z')
  assert.equal(commands.length, 1)
  assert.equal(commands[0].generation, 1)
  assert.equal(commands[0].target.periodType, 'week')
  assert.deepEqual(store.snapshot(), [{ rangeId: 9, requestedGeneration: 1, appliedGeneration: 1, status: 'pending', attempts: 1 }])
})

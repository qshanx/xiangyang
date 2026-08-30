import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { InMemoryClassTeachingReviewRefreshIntentStore } from '../src/learning-core/periodic-summary/adapters/in-memory-class-teaching-review-refresh-intent-store'
import { ClassTeachingReviewRefreshIntentOwner } from '../src/learning-core/periodic-summary/implementation/class-teaching-review-refresh-intent'

test('late input coalesces one range intent and preserves a request received during processing', async () => {
  const store = new InMemoryClassTeachingReviewRefreshIntentStore()
  const owner = new ClassTeachingReviewRefreshIntentOwner(store)
  await owner.request(9)
  const first = await owner.claim({ now: '2026-08-30T00:00:00.000Z', leaseUntil: '2026-08-30T00:00:30.000Z' })
  assert.equal(first?.claimedGeneration, 1)
  await owner.request(9)
  await owner.complete(first!)
  assert.deepEqual(store.snapshot(), [{ rangeId: 9, requestedGeneration: 2, appliedGeneration: 1, status: 'pending', attempts: 1 }])
})

test('expired refresh claims are fenced by attempt and lease, while release keeps the intent for backoff', async () => {
  const store = new InMemoryClassTeachingReviewRefreshIntentStore()
  const owner = new ClassTeachingReviewRefreshIntentOwner(store)
  await owner.request(9)
  const first = await owner.claim({ now: '2026-08-30T00:00:00.000Z', leaseUntil: '2026-08-30T00:00:30.000Z' })
  await owner.request(9)
  const recovered = await owner.claim({ now: '2026-08-30T00:00:31.000Z', leaseUntil: '2026-08-30T00:01:01.000Z' })
  assert.equal(recovered?.attempts, 2)
  assert.equal(recovered?.claimedGeneration, 2)
  await assert.rejects(owner.complete(first!), /class_teaching_review_refresh_claim_stale/)
  await owner.release({ claim: recovered!, retryAt: '2026-08-30T00:01:10.000Z' })
  assert.equal(await owner.claim({ now: '2026-08-30T00:01:09.000Z', leaseUntil: '2026-08-30T00:01:39.000Z' }), null)
  const retried = await owner.claim({ now: '2026-08-30T00:01:10.000Z', leaseUntil: '2026-08-30T00:01:40.000Z' })
  assert.equal(retried?.attempts, 3)
})

test('refresh claim order is stable by rangeId', async () => {
  const owner = new ClassTeachingReviewRefreshIntentOwner(new InMemoryClassTeachingReviewRefreshIntentStore())
  await owner.request(12)
  await owner.request(3)
  const claim = await owner.claim({ now: '2026-08-30T00:00:00.000Z', leaseUntil: '2026-08-30T00:00:30.000Z' })
  assert.equal(claim?.rangeId, 3)
})

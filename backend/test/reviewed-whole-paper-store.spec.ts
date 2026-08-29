import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { InMemoryReviewedWholePaperStore } from '../src/learning-core/adapters/in-memory/in-memory-reviewed-whole-paper-store'
import type { ReviewedWholePaperAttemptCreation, ReviewedWholePaperItemState, ReviewedWholePaperRevisionState } from '../src/learning-core/implementation/reviewed-whole-paper-state'
import { LearningCoreError } from '../src/learning-core/public/v1'

const UUID = '11111111-1111-1111-1111-111111111111'
const attemptRef = `reviewed-whole-paper:${UUID}`

function item(version = 1): ReviewedWholePaperItemState {
  return {
    itemRef: `reviewed-whole-paper-item:${UUID}`,
    ordinal: 1,
    state: 'active',
    itemVersion: version,
    maxPointsCenti: 100,
    earnedPointsCenti: 80,
    followUpDisposition: 'follow_up',
    snapshotBinding: {
      snapshotRef: 'question-snapshot:1:2', snapshotVersion: 2, snapshotHash: 'a'.repeat(64),
      lessonRef: 'lesson:1', knowledgePointRef: 'knowledge-point:1',
    },
  }
}

function revision(number: number, items: ReviewedWholePaperItemState[]): ReviewedWholePaperRevisionState {
  return {
    revision: number,
    privacyOwnerRef: 'teacher:1',
    itemCount: 1,
    totalMaxPointsCenti: 100,
    totalEarnedPointsCenti: 80,
    followUpItemCount: 1,
    snapshotHash: createHash('sha256').update(JSON.stringify({ schemaVersion: 1, items })).digest('hex'),
  }
}

function store(state: 'review_required' | 'confirmed' = 'review_required') {
  return new InMemoryReviewedWholePaperStore([{ attempt: {
    attemptRef, operatorRef: 'teacher:1', privacyOwnerRef: 'teacher:1', learnerRef: 'student:2',
    classRef: 'class:3', bindingRef: `course-content-binding:${UUID}`, courseRef: 'course:4',
    assetRef: UUID, assetContentHash: 'b'.repeat(64), state, attemptVersion: 1, activeRevision: 0,
  }, items: [], revisions: [] }])
}

function creation(overrides: Partial<ReviewedWholePaperAttemptCreation> = {}): ReviewedWholePaperAttemptCreation {
  return {
    attemptRef, operatorRef: 'teacher:1', privacyOwnerRef: 'teacher:1', learnerRef: 'student:2',
    classRef: 'class:3', bindingRef: `course-content-binding:${UUID}`, courseRef: 'course:4',
    assetRef: UUID, assetContentHash: 'b'.repeat(64), ...overrides,
  }
}

test('createAttempt 固定 created 初态，并按完整创建 fingerprint 重放或冲突', async () => {
  const owner = new InMemoryReviewedWholePaperStore()
  const input = creation()
  const created = await owner.createAttempt(input)
  assert.equal(created.replayed, false)
  assert.equal(created.attempt.state, 'created')
  assert.equal(created.attempt.attemptVersion, 1)
  assert.equal(created.attempt.activeRevision, 0)
  assert.equal((await owner.createAttempt(input)).replayed, true)
  await assert.rejects(() => owner.createAttempt(creation({ assetContentHash: 'c'.repeat(64) })), /创建引用已被其他请求使用/)
})

test('appendRevision CAS 固定题目总分并保留不可变 revision', async () => {
  const owner = store()
  const first = item()
  const saved = await owner.appendRevision({ attemptRef, expectedAttemptVersion: 1, revision: revision(1, [first]), items: [first] })
  assert.equal(saved.attemptVersion, 2)
  assert.equal(saved.activeRevision, 1)
  assert.equal(saved.revisions.length, 1)
  const second = item(2)
  const next = await owner.appendRevision({ attemptRef, expectedAttemptVersion: 2, revision: revision(2, [second]), items: [second] })
  assert.equal(next.revisions.length, 2)
  assert.equal(next.revisions[0].snapshotHash, saved.revisions[0].snapshotHash)
  await assert.rejects(() => owner.appendRevision({ attemptRef, expectedAttemptVersion: 1, revision: revision(2, [item(2)]), items: [item(2)] }), /内容已更新/)
})

test('findAttempt 仅向匹配的 privacy owner 返回私有快照', async () => {
  const owner = store()
  const found = await owner.findAttempt({ attemptRef, privacyOwnerRef: 'teacher:1' })
  assert.equal(found?.privacyOwnerRef, 'teacher:1')
  await assert.rejects(
    () => owner.findAttempt({ attemptRef, privacyOwnerRef: 'teacher:9' }),
    error => error instanceof LearningCoreError && error.code === 'not_found',
  )
})

test('reservePublication 同键重放而同键异载荷冲突', async () => {
  const owner = store()
  const first = item()
  await owner.appendRevision({ attemptRef, expectedAttemptVersion: 1, revision: revision(1, [first]), items: [first] })
  const request = { attemptRef, revision: 1, expectedAttemptVersion: 2, idempotencyKey: 'publish-1', commandFingerprint: 'c'.repeat(64), privacyOwnerRef: 'teacher:1' as const }
  const created = await owner.reservePublication(request)
  const replayed = await owner.reservePublication(request)
  assert.equal(created.replayed, false)
  assert.equal(replayed.replayed, true)
  assert.equal(replayed.receiptRef, created.receiptRef)
  await assert.rejects(() => owner.reservePublication({ ...request, commandFingerprint: 'd'.repeat(64) }), /幂等键冲突/)
})

test('终态 attempt 禁止追加或保留发布收据', async () => {
  const owner = store('confirmed')
  const first = item()
  await assert.rejects(() => owner.appendRevision({ attemptRef, expectedAttemptVersion: 1, revision: revision(1, [first]), items: [first] }), /已终结/)
})

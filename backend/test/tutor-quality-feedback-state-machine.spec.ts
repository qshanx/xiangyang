import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { LearningCoreError } from '../src/learning-core/public/v1/errors'
import { TutorQualityFeedbackStateMachine } from '../src/learning-core/tutor-quality/implementation/tutor-quality-feedback-state-machine'

const machine = new TutorQualityFeedbackStateMachine()

test('canonical tutor feedback keeps same payload as a versioned no-op and creates a new revision for A→B→A', () => {
  const helpful = machine.submit(null, { rating: 'helpful' })
  const helpfulReplay = machine.submit(helpful, { rating: 'helpful', expectedStateVersion: 1 })
  const negative = machine.submit(helpful, {
    rating: 'not_helpful', category: 'SOURCE_WRONG', detail: '来源不准确', expectedStateVersion: 1,
  })
  const helpfulAgain = machine.submit(negative, { rating: 'helpful', expectedStateVersion: 2 })

  assert.deepEqual(helpfulReplay, helpful)
  assert.deepEqual(
    [helpful.revisionVersion, negative.revisionVersion, helpfulAgain.revisionVersion],
    [1, 2, 3],
  )
  assert.deepEqual(
    [helpful.reviewStatus, negative.reviewStatus, helpfulAgain.reviewStatus],
    ['not_required', 'pending', 'not_required'],
  )
})

test('canonical tutor feedback reviews only pending revisions and fences every mutation by state version', () => {
  const pending = machine.submit(null, { rating: 'not_helpful', category: 'INCOMPLETE' })
  const accepted = machine.review(pending, { reviewStatus: 'accepted', expectedStateVersion: 1 })
  const acceptedReplay = machine.review(accepted, { reviewStatus: 'accepted', expectedStateVersion: 2 })

  assert.equal(accepted.reviewStatus, 'accepted')
  assert.equal(accepted.revisionVersion, 1)
  assert.equal(accepted.stateVersion, 2)
  assert.deepEqual(acceptedReplay, accepted)
  assert.throws(
    () => machine.review(accepted, { reviewStatus: 'dismissed', expectedStateVersion: 2 }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state',
  )
  assert.throws(
    () => machine.submit(pending, { rating: 'not_helpful', category: 'INCOMPLETE', expectedStateVersion: 2 }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state',
  )
})

test('canonical tutor feedback rejects non-whitelisted payloads and oversized text', () => {
  assert.throws(
    () => machine.submit(null, { rating: 'helpful', detail: '不允许' }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
  )
  assert.throws(
    () => machine.submit(null, { rating: 'not_helpful', category: 'OTHER', raw: '不允许' } as any),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
  )
  assert.throws(
    () => machine.submit(null, { rating: 'not_helpful', category: 'OTHER', correction: 'x'.repeat(2001) }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
  )
})

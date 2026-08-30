import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { DeterministicCoachingPolicy } from '../src/learning-core/round/implementation/coaching-policy'

test('failed spaced retest remains in its source-specific reteach phase and never opens a generic correction action', () => {
  const policy = new DeterministicCoachingPolicy()
  const reteach = policy.decide({
    roundRef: 'learning-round:1', expectedRoundVersion: 3, actualRoundVersion: 3,
    state: 'active', phase: 'spaced_retest_reteach', hasPendingClaim: false, intent: 'reteach',
  })
  const genericCorrection = policy.decide({
    roundRef: 'learning-round:1', expectedRoundVersion: 3, actualRoundVersion: 3,
    state: 'active', phase: 'spaced_retest_reteach', hasPendingClaim: false, intent: 'submit_micro_assessment',
  })

  assert.equal(reteach.allowAsk, true)
  assert.equal(reteach.proposal.code, 'reteach')
  assert.equal(genericCorrection.allowAsk, false)
  assert.equal(genericCorrection.proposal.code, 'retry_current_step')
})

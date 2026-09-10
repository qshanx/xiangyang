import * as assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { TutorFeedbackReviewAccessPolicy } from '../src/learning-core/tutor-quality/implementation/tutor-feedback-review-access-policy'

const base = () => ({
  userRef: 'user:7', userStatus: 'active' as const, roles: ['admin_quality_reviewer'], permission: 'tutor_feedback:review',
  auditPersisted: true, now: '2026-08-30T00:10:00.000Z',
})

describe('TutorFeedbackReviewAccessPolicy', () => {
  it('permits only an active exact quality reviewer with the exact review permission', () => {
    const policy = new TutorFeedbackReviewAccessPolicy()
    assert.deepStrictEqual(policy.decide(base()), { decision: 'allow', read: true, review: true, mode: 'routine' })
    assert.deepStrictEqual(policy.decide({ ...base(), auditPersisted: false }), { decision: 'deny', read: false, review: false, reason: 'access_denied' })
    assert.deepStrictEqual(policy.decide({ ...base(), permission: 'tutor_feedback:write' }), { decision: 'deny', read: false, review: false, reason: 'access_denied' })
    assert.deepStrictEqual(policy.decide({ ...base(), roles: ['admin_quality_reviewer', 'admin_super'] }), { decision: 'deny', read: false, review: false, reason: 'access_denied' })
  })

  it('limits admin_super to a current, own, unrevoked thirty-minute break-glass read', () => {
    const policy = new TutorFeedbackReviewAccessPolicy()
    const superFacts = {
      ...base(), roles: ['admin_super'], permission: null,
      breakGlassGrant: { ownerRef: 'user:7', issuedAt: '2026-08-30T00:00:00.000Z', expiresAt: '2026-08-30T00:30:00.000Z', revoked: false, current: true },
    }
    assert.deepStrictEqual(policy.decide(superFacts), { decision: 'allow', read: true, review: false, mode: 'break_glass' })
    assert.deepStrictEqual(policy.decide({ ...superFacts, permission: 'tutor_feedback:review' }), { decision: 'allow', read: true, review: false, mode: 'break_glass' })
    assert.deepStrictEqual(policy.decide({ ...superFacts, breakGlassGrant: { ...superFacts.breakGlassGrant, ownerRef: 'user:8' } }), { decision: 'deny', read: false, review: false, reason: 'access_denied' })
    assert.deepStrictEqual(policy.decide({ ...superFacts, breakGlassGrant: { ...superFacts.breakGlassGrant, expiresAt: '2026-08-30T00:31:00.000Z' } }), { decision: 'deny', read: false, review: false, reason: 'access_denied' })
    assert.deepStrictEqual(policy.decide({ ...superFacts, breakGlassGrant: { ...superFacts.breakGlassGrant, revoked: true } }), { decision: 'deny', read: false, review: false, reason: 'access_denied' })
    assert.deepStrictEqual(policy.decide({ ...superFacts, breakGlassGrant: { ...superFacts.breakGlassGrant, current: false } }), { decision: 'deny', read: false, review: false, reason: 'access_denied' })
    assert.deepStrictEqual(policy.decide({ ...superFacts, now: '2026-08-30T00:30:00.000Z' }), { decision: 'deny', read: false, review: false, reason: 'access_denied' })
  })

  it('rejects other roles and malformed trusted facts without exposing a reason', () => {
    const policy = new TutorFeedbackReviewAccessPolicy()
    for (const facts of [
      { ...base(), roles: ['teacher'] },
      { ...base(), roles: ['parent'] },
      { ...base(), roles: ['admin_regular'] },
      { ...base(), userStatus: 'suspended' as const },
      { ...base(), now: '2026-08-30T00:10:00Z' },
      { ...base(), unexpected: 'field' },
    ]) {
      assert.deepStrictEqual(policy.decide(facts as any), { decision: 'deny', read: false, review: false, reason: 'access_denied' })
    }
  })
})

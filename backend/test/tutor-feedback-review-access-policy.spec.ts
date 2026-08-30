import { TutorFeedbackReviewAccessPolicy } from '../src/learning-core/tutor-quality/implementation/tutor-feedback-review-access-policy'

const base = () => ({
  userRef: 'user:7', userStatus: 'active' as const, roles: ['admin_quality_reviewer'], permission: 'tutor_feedback:review',
  auditPersisted: true, now: '2026-08-30T00:10:00.000Z',
})

describe('TutorFeedbackReviewAccessPolicy', () => {
  it('permits only an active exact quality reviewer with the exact review permission', () => {
    const policy = new TutorFeedbackReviewAccessPolicy()
    expect(policy.decide(base())).toEqual({ decision: 'allow', read: true, review: true, mode: 'routine' })
    expect(policy.decide({ ...base(), auditPersisted: false })).toEqual({ decision: 'deny', read: false, review: false, reason: 'access_denied' })
    expect(policy.decide({ ...base(), permission: 'tutor_feedback:write' })).toEqual({ decision: 'deny', read: false, review: false, reason: 'access_denied' })
    expect(policy.decide({ ...base(), roles: ['admin_quality_reviewer', 'admin_super'] })).toEqual({ decision: 'deny', read: false, review: false, reason: 'access_denied' })
  })

  it('limits admin_super to a current, own, unrevoked thirty-minute break-glass read', () => {
    const policy = new TutorFeedbackReviewAccessPolicy()
    const superFacts = {
      ...base(), roles: ['admin_super'], permission: null,
      breakGlassGrant: { ownerRef: 'user:7', issuedAt: '2026-08-30T00:00:00.000Z', expiresAt: '2026-08-30T00:30:00.000Z', revoked: false, current: true },
    }
    expect(policy.decide(superFacts)).toEqual({ decision: 'allow', read: true, review: false, mode: 'break_glass' })
    expect(policy.decide({ ...superFacts, permission: 'tutor_feedback:review' })).toEqual({ decision: 'allow', read: true, review: false, mode: 'break_glass' })
    expect(policy.decide({ ...superFacts, breakGlassGrant: { ...superFacts.breakGlassGrant, ownerRef: 'user:8' } })).toEqual({ decision: 'deny', read: false, review: false, reason: 'access_denied' })
    expect(policy.decide({ ...superFacts, breakGlassGrant: { ...superFacts.breakGlassGrant, expiresAt: '2026-08-30T00:31:00.000Z' } })).toEqual({ decision: 'deny', read: false, review: false, reason: 'access_denied' })
    expect(policy.decide({ ...superFacts, breakGlassGrant: { ...superFacts.breakGlassGrant, revoked: true } })).toEqual({ decision: 'deny', read: false, review: false, reason: 'access_denied' })
    expect(policy.decide({ ...superFacts, breakGlassGrant: { ...superFacts.breakGlassGrant, current: false } })).toEqual({ decision: 'deny', read: false, review: false, reason: 'access_denied' })
    expect(policy.decide({ ...superFacts, now: '2026-08-30T00:30:00.000Z' })).toEqual({ decision: 'deny', read: false, review: false, reason: 'access_denied' })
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
      expect(policy.decide(facts as any)).toEqual({ decision: 'deny', read: false, review: false, reason: 'access_denied' })
    }
  })
})

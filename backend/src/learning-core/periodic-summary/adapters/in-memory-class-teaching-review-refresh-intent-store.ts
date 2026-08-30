import type { ClaimedClassTeachingReviewRefreshIntent, ClassTeachingReviewRefreshIntent, ClassTeachingReviewRefreshIntentStore } from '../implementation/class-teaching-review-refresh-intent'

/** Deterministic test mirror for the private refresh claim fence. */
export class InMemoryClassTeachingReviewRefreshIntentStore implements ClassTeachingReviewRefreshIntentStore {
  private readonly intents = new Map<number, ClassTeachingReviewRefreshIntent>()

  async request(rangeId: number): Promise<ClassTeachingReviewRefreshIntent> {
    const current = this.intents.get(rangeId)
    const next: ClassTeachingReviewRefreshIntent = current
      ? { ...current, requestedGeneration: current.requestedGeneration + 1 }
      : { rangeId, requestedGeneration: 1, appliedGeneration: 0, status: 'pending', attempts: 0 }
    this.intents.set(rangeId, next)
    return structuredClone(next)
  }

  async claim(input: { now: string; leaseUntil: string }): Promise<ClaimedClassTeachingReviewRefreshIntent | null> {
    const current = [...this.intents.values()]
      .filter(intent => intent.requestedGeneration > intent.appliedGeneration && (!intent.leaseUntil || intent.leaseUntil <= input.now))
      .sort((left, right) => left.rangeId - right.rangeId)[0]
    if (!current) return null
    const claimed: ClassTeachingReviewRefreshIntent = { ...current, status: 'processing', attempts: current.attempts + 1, leaseUntil: input.leaseUntil }
    this.intents.set(claimed.rangeId, claimed)
    return { ...structuredClone(claimed), status: 'processing', leaseUntil: input.leaseUntil, claimedGeneration: current.requestedGeneration }
  }

  async complete(claim: ClaimedClassTeachingReviewRefreshIntent): Promise<void> {
    const current = this.intents.get(claim.rangeId)
    if (!current || current.status !== 'processing' || current.attempts !== claim.attempts || current.leaseUntil !== claim.leaseUntil
      || current.appliedGeneration >= claim.claimedGeneration || current.requestedGeneration < claim.claimedGeneration) {
      throw new Error('class_teaching_review_refresh_claim_stale')
    }
    this.intents.set(claim.rangeId, { ...current, appliedGeneration: claim.claimedGeneration, status: 'pending', leaseUntil: undefined })
  }

  async release(input: { claim: ClaimedClassTeachingReviewRefreshIntent; retryAt?: string }): Promise<void> {
    const current = this.intents.get(input.claim.rangeId)
    if (!current || current.status !== 'processing' || current.attempts !== input.claim.attempts || current.leaseUntil !== input.claim.leaseUntil) {
      throw new Error('class_teaching_review_refresh_claim_stale')
    }
    this.intents.set(input.claim.rangeId, { ...current, status: 'pending', ...(input.retryAt ? { leaseUntil: input.retryAt } : { leaseUntil: undefined }) })
  }

  snapshot(): ClassTeachingReviewRefreshIntent[] { return [...this.intents.values()].map(value => structuredClone(value)).sort((left, right) => left.rangeId - right.rangeId) }
}

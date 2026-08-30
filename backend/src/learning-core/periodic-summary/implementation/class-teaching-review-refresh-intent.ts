export type ClassTeachingReviewRefreshIntent = {
  rangeId: number
  requestedGeneration: number
  appliedGeneration: number
  status: 'pending' | 'processing'
  attempts: number
  leaseUntil?: string
}

export type ClaimedClassTeachingReviewRefreshIntent = ClassTeachingReviewRefreshIntent & {
  status: 'processing'
  leaseUntil: string
  claimedGeneration: number
}

/** Private coalescing state for late input. A caller's source receipt owns event de-duplication. */
export interface ClassTeachingReviewRefreshIntentStore {
  request(rangeId: number): Promise<ClassTeachingReviewRefreshIntent>
  claim(input: { now: string; leaseUntil: string }): Promise<ClaimedClassTeachingReviewRefreshIntent | null>
  complete(claim: ClaimedClassTeachingReviewRefreshIntent): Promise<void>
  release(input: { claim: ClaimedClassTeachingReviewRefreshIntent; retryAt?: string }): Promise<void>
}

/**
 * PeriodicSummary-private late-input refresh owner. It does not subscribe to
 * Evidence or create jobs; a future owner must supply its own de-duplicated request.
 */
export class ClassTeachingReviewRefreshIntentOwner {
  constructor(private readonly store: ClassTeachingReviewRefreshIntentStore) {}

  async request(rangeId: number): Promise<ClassTeachingReviewRefreshIntent> {
    this.rangeId(rangeId)
    return this.intent(await this.store.request(rangeId))
  }

  async claim(input: { now: string; leaseUntil: string }): Promise<ClaimedClassTeachingReviewRefreshIntent | null> {
    if (!utc(input.now) || !utc(input.leaseUntil) || input.leaseUntil <= input.now) throw new Error('class_teaching_review_refresh_claim_invalid')
    const claim = await this.store.claim(input)
    return claim === null ? null : this.claimed(claim)
  }

  async complete(claim: ClaimedClassTeachingReviewRefreshIntent): Promise<void> {
    this.claimed(claim)
    await this.store.complete(claim)
  }

  async release(input: { claim: ClaimedClassTeachingReviewRefreshIntent; retryAt?: string }): Promise<void> {
    this.claimed(input.claim)
    if (input.retryAt !== undefined && !utc(input.retryAt)) throw new Error('class_teaching_review_refresh_retry_invalid')
    await this.store.release(input)
  }

  private intent(value: ClassTeachingReviewRefreshIntent): ClassTeachingReviewRefreshIntent {
    if (!value || !Number.isSafeInteger(value.rangeId) || value.rangeId < 1
      || !generation(value.requestedGeneration) || !generation(value.appliedGeneration) || value.requestedGeneration < value.appliedGeneration
      || (value.status !== 'pending' && value.status !== 'processing') || !Number.isSafeInteger(value.attempts) || value.attempts < 0
      || (value.leaseUntil !== undefined && !utc(value.leaseUntil)) || (value.status === 'processing' && !value.leaseUntil)) {
      throw new Error('class_teaching_review_refresh_intent_invalid')
    }
    return { ...value }
  }

  private claimed(value: ClaimedClassTeachingReviewRefreshIntent): ClaimedClassTeachingReviewRefreshIntent {
    const claim = this.intent(value)
    if (claim.status !== 'processing' || !claim.leaseUntil || !generation(value.claimedGeneration)
      || value.claimedGeneration <= claim.appliedGeneration || value.claimedGeneration > claim.requestedGeneration
      || claim.attempts < 1) throw new Error('class_teaching_review_refresh_claim_invalid')
    return { ...claim, status: 'processing', leaseUntil: claim.leaseUntil, claimedGeneration: value.claimedGeneration }
  }

  private rangeId(value: number): void { if (!Number.isSafeInteger(value) || value < 1) throw new Error('class_teaching_review_refresh_range_invalid') }
}

function generation(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 }
function utc(value: unknown): value is string { if (typeof value !== 'string') return false; const date = new Date(value); return Number.isFinite(date.getTime()) && date.toISOString() === value }

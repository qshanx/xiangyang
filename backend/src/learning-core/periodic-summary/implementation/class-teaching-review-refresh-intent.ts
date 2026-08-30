import type { TeachingReviewRosterCapture } from '../../access/implementation/teaching-review-roster-source'

export type ClassTeachingReviewRefreshIntent = {
  rangeId: number
  requestedGeneration: number
  appliedGeneration: number
  status: 'pending' | 'processing'
  attempts: number
  leaseUntil?: string
}

/** Private replay input recovered only from the latest completed natural review. */
export type ClassTeachingReviewRefreshTarget = {
  rangeId: number
  classRef: `class:${number}`
  periodType: 'week' | 'month'
  roster: TeachingReviewRosterCapture
  recipientTeacherRefs: Array<`teacher:${number}`>
  localStart: string
  localEnd: string
  timezone: string
  occurredFrom: string
  occurredBefore: string
  calendarPolicyVersion: number
  authorizationContext: { requestId: string; correlationId: string; occurredAt: string }
}

export type ClaimedClassTeachingReviewRefreshIntent = ClassTeachingReviewRefreshIntent & {
  status: 'processing'
  leaseUntil: string
  claimedGeneration: number
}

/** Sanitized, versioned task-owner input. It deliberately contains no task state. */
export type ClassTeachingReviewInputChange = {
  eventRef: string
  classRef: `class:${number}`
  changeKind: 'task_completed'
  affectedAt: readonly [string]
}

/** Private coalescing state for late input. A caller's source receipt owns event de-duplication. */
export interface ClassTeachingReviewRefreshIntentStore {
  request(rangeId: number): Promise<ClassTeachingReviewRefreshIntent>
  /** Atomically de-duplicates an Evidence event and coalesces every affected natural range. */
  requestRecordedEvidence(input: { eventId: string; learnerRef: `student:${number}`; occurredAt: string }): Promise<void>
  /** Atomically de-duplicates a task-owner change and coalesces its affected class ranges. */
  requestTeachingReviewInput(input: ClassTeachingReviewInputChange): Promise<void>
  /** Never returns stage, unfinished, or non-latest review ranges. */
  target(rangeId: number): Promise<ClassTeachingReviewRefreshTarget | null>
  claim(input: { now: string; leaseUntil: string }): Promise<ClaimedClassTeachingReviewRefreshIntent | null>
  complete(claim: ClaimedClassTeachingReviewRefreshIntent): Promise<void>
  release(input: { claim: ClaimedClassTeachingReviewRefreshIntent; retryAt?: string }): Promise<void>
}

/**
 * PeriodicSummary-private late-input refresh owner. Event delivery only
 * coalesces intents; the sole Pump later creates the revision Job.
 */
export class ClassTeachingReviewRefreshIntentOwner {
  constructor(private readonly store: ClassTeachingReviewRefreshIntentStore) {}

  async request(rangeId: number): Promise<ClassTeachingReviewRefreshIntent> {
    this.rangeId(rangeId)
    return this.intent(await this.store.request(rangeId))
  }

  async requestRecordedEvidence(input: { eventId: string; learnerRef: `student:${number}`; occurredAt: string }): Promise<void> {
    if (!input || !eventId(input.eventId) || !/^student:[1-9]\d*$/.test(input.learnerRef) || !utc(input.occurredAt)) {
      throw new Error('class_teaching_review_refresh_evidence_invalid')
    }
    await this.store.requestRecordedEvidence(input)
  }

  async requestTeachingReviewInput(input: ClassTeachingReviewInputChange): Promise<void> {
    this.inputChange(input)
    await this.store.requestTeachingReviewInput(input)
  }

  async target(rangeId: number): Promise<ClassTeachingReviewRefreshTarget | null> {
    this.rangeId(rangeId)
    const target = await this.store.target(rangeId)
    return target === null ? null : this.refreshTarget(target)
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
  private inputChange(value: ClassTeachingReviewInputChange): void {
    if (!value || !eventId(value.eventRef) || !/^class:[1-9]\d*$/.test(value.classRef)
      || value.changeKind !== 'task_completed' || !Array.isArray(value.affectedAt) || value.affectedAt.length !== 1
      || !utc(value.affectedAt[0])) {
      throw new Error('class_teaching_review_refresh_input_invalid')
    }
  }
  private refreshTarget(value: ClassTeachingReviewRefreshTarget): ClassTeachingReviewRefreshTarget {
    const roster = value?.roster
    if (!value || !Number.isSafeInteger(value.rangeId) || value.rangeId < 1 || !/^class:[1-9]\d*$/.test(value.classRef)
      || (value.periodType !== 'week' && value.periodType !== 'month') || !roster || roster.classRef !== value.classRef
      || !Array.isArray(roster.learnerRefs) || new Set(roster.learnerRefs).size !== roster.learnerRefs.length || roster.learnerRefs.some(ref => !/^student:[1-9]\d*$/.test(ref))
      || !/^[a-f0-9]{64}$/.test(roster.rosterRevision) || typeof roster.accessAuditRef !== 'string' || !roster.accessAuditRef.trim()
      || !Array.isArray(value.recipientTeacherRefs) || value.recipientTeacherRefs.length === 0 || new Set(value.recipientTeacherRefs).size !== value.recipientTeacherRefs.length || value.recipientTeacherRefs.some(ref => !/^teacher:[1-9]\d*$/.test(ref))
      || !localDate(value.localStart) || !localDate(value.localEnd) || value.localStart > value.localEnd || !utc(value.occurredFrom) || !utc(value.occurredBefore) || value.occurredFrom >= value.occurredBefore
      || !Number.isSafeInteger(value.calendarPolicyVersion) || value.calendarPolicyVersion < 1
      || !value.authorizationContext?.requestId?.trim() || !value.authorizationContext.correlationId?.trim() || !utc(value.authorizationContext.occurredAt)) {
      throw new Error('class_teaching_review_refresh_target_invalid')
    }
    return { ...value, roster: { ...roster, learnerRefs: [...roster.learnerRefs] }, recipientTeacherRefs: [...value.recipientTeacherRefs], authorizationContext: { ...value.authorizationContext } }
  }
}

function generation(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 }
function utc(value: unknown): value is string { if (typeof value !== 'string') return false; const date = new Date(value); return Number.isFinite(date.getTime()) && date.toISOString() === value }
function localDate(value: unknown): value is string { return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value }
function eventId(value: unknown): value is string { return typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 200 }

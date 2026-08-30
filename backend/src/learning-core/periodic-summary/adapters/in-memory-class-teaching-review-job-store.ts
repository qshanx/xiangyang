import { randomUUID } from 'node:crypto'
import type { ClassTeachingReviewCheckpoint, ClassTeachingReviewJob, ClassTeachingReviewJobStore, ImmutableClassTeachingReview } from '../implementation/class-teaching-review-job'
import type { LearningEventOutbox } from '../../events/implementation/learning-event-outbox'
import { classTeachingReviewGeneratedEvent } from '../implementation/class-teaching-review-generated-event'

export class InMemoryClassTeachingReviewJobStore implements ClassTeachingReviewJobStore {
  private readonly jobs = new Map<string, ClassTeachingReviewJob>()
  private readonly reviews: ImmutableClassTeachingReview[] = []
  constructor(private readonly clock: () => Date = () => new Date(), private readonly outbox?: LearningEventOutbox) {}
  async findJob(teacherRef: string, idempotencyKey: string) { return [...this.jobs.values()].find(job => job.teacherRef === teacherRef && job.idempotencyKey === idempotencyKey) ?? null }
  async findSystemJob(businessKey: string) { return [...this.jobs.values()].find(job => job.requester?.kind === 'system' && job.requester.businessKey === businessKey) ?? null }
  async createJob(job: ClassTeachingReviewJob) {
    const duplicate = job.requester?.kind === 'system'
      ? await this.findSystemJob(job.requester.businessKey)
      : typeof job.teacherRef === 'string' ? await this.findJob(job.teacherRef, job.idempotencyKey) : null
    if (duplicate) throw Object.assign(new Error('class_teaching_review_duplicate_job'), { code: 'P2002' })
    this.jobs.set(job.jobRef, structuredClone(job))
  }
  async listRecoverable(limit: number) {
    const now = this.now()
    return [...this.jobs.values()]
      .filter(job => (job.status === 'pending' && (!job.nextAttemptAt || job.nextAttemptAt <= now)) || (job.status === 'processing' && !!job.leaseExpiresAt && job.leaseExpiresAt <= now))
      .sort((left, right) => (left.nextAttemptAt || '').localeCompare(right.nextAttemptAt || '') || left.jobRef.localeCompare(right.jobRef))
      .slice(0, limit)
      .map(job => job.jobRef)
  }
  async claim(input: { jobRef: string; owner: string }) { const now = this.now(); const job = this.jobs.get(input.jobRef); const eligible = job?.status === 'pending' && (!job.nextAttemptAt || job.nextAttemptAt <= now) || job?.status === 'processing' && !!job.leaseExpiresAt && job.leaseExpiresAt <= now; if (!job || !eligible) return null; if (job.attempts >= 3) { this.jobs.set(job.jobRef, { ...job, status: 'failed', leaseOwner: undefined, leaseExpiresAt: undefined }); return null } const claimed = { ...job, status: 'processing' as const, attempts: job.attempts + 1, leaseOwner: input.owner, leaseExpiresAt: this.leaseExpiry(now), nextAttemptAt: undefined }; this.jobs.set(job.jobRef, claimed); return structuredClone(claimed) }
  async renew(job: ClassTeachingReviewJob) { const current = this.currentLease(job); if (!current) return null; const renewed = { ...current, leaseExpiresAt: this.leaseExpiry(this.now()) }; this.jobs.set(job.jobRef, renewed); return structuredClone(renewed) }
  async saveCheckpoint(job: ClassTeachingReviewJob, checkpoint: ClassTeachingReviewCheckpoint) { const current = this.currentLease(job); if (!current) throw new Error('class_teaching_review_stale_lease'); if (current.checkpoint) { if (!sameCheckpoint(current.checkpoint, checkpoint)) throw new Error('class_teaching_review_checkpoint_conflict'); return structuredClone(current) } const saved = { ...current, checkpoint: structuredClone(checkpoint) }; this.jobs.set(job.jobRef, saved); return structuredClone(saved) }
  async finalize(input: { job: ClassTeachingReviewJob; checkpoint: ClassTeachingReviewCheckpoint }) {
    const current = this.currentLease(input.job)
    if (!current) throw new Error('class_teaching_review_stale_lease')
    const same = this.reviews.find(review => review.classRef === current.roster.classRef && review.localStart === current.localStart && review.localEnd === current.localEnd && review.timezone === current.timezone && review.inputSetHash === input.checkpoint.inputSetHash)
    const latest = this.reviews.filter(review => review.classRef === current.roster.classRef && review.localStart === current.localStart && review.localEnd === current.localEnd && review.timezone === current.timezone).at(-1)
    const review = same ?? { reviewRef: `class-teaching-review:${randomUUID()}`, generatedAt: this.now(), classRef: current.roster.classRef, ...(current.periodType ? { type: current.periodType } : {}), localStart: current.localStart, localEnd: current.localEnd, timezone: current.timezone, revision: (latest?.revision ?? 0) + 1, ...(latest ? { revisionOfRef: latest.reviewRef } : {}), inputSetHash: input.checkpoint.inputSetHash, rosterRevision: current.roster.rosterRevision, learnerInput: input.checkpoint.learnerInput, taskInput: input.checkpoint.taskInput, summary: input.checkpoint.summary }
    if (!same) {
      this.reviews.push(structuredClone(review))
      const event = classTeachingReviewGeneratedEvent(review, current)
      if (event) await this.outbox?.append(event)
    }
    this.jobs.set(current.jobRef, { ...current, status: 'completed', reviewRef: review.reviewRef, leaseOwner: undefined, leaseExpiresAt: undefined })
    return structuredClone(review)
  }
  async fail(job: ClassTeachingReviewJob, disposition: 'retry' | 'permanent') { const current = this.currentLease(job); if (!current) return; const terminal = disposition === 'permanent' || current.attempts >= 3; const now = this.now(); this.jobs.set(job.jobRef, { ...current, status: terminal ? 'failed' : 'pending', leaseOwner: undefined, leaseExpiresAt: undefined, ...(terminal ? {} : { nextAttemptAt: new Date(Date.parse(now) + 1_000 * 2 ** (current.attempts - 1)).toISOString() }) }) }
  async latestForClass(classRef: string) { return this.reviews.filter(item => item.classRef === classRef).at(-1) ?? null }
  async history(classRef: string) { return structuredClone(this.reviews.filter(item => item.classRef === classRef).sort((left, right) => right.revision - left.revision)) }
  async latestForPeriod(input: { classRef: string; localStart: string; localEnd: string; timezone: string }) { return structuredClone(this.reviews.filter(item => item.classRef === input.classRef && item.localStart === input.localStart && item.localEnd === input.localEnd && item.timezone === input.timezone).at(-1) ?? null) }
  async findJobByRef(jobRef: string) { const job = this.jobs.get(jobRef); return job ? structuredClone(job) : null }
  async findReview(classRef: string, reviewRef: string) { const review = this.reviews.find(item => item.classRef === classRef && item.reviewRef === reviewRef); return review ? structuredClone(review) : null }
  async revisionsForReview(classRef: string, reviewRef: string) {
    const review = await this.findReview(classRef, reviewRef)
    if (!review) return []
    return structuredClone(this.reviews.filter(item => item.classRef === classRef && item.localStart === review.localStart && item.localEnd === review.localEnd && item.timezone === review.timezone).sort((left, right) => right.revision - left.revision))
  }
  reviewHistory() { return structuredClone(this.reviews) }
  private currentLease(job: ClassTeachingReviewJob) { const current = this.jobs.get(job.jobRef); return current?.status === 'processing' && current.attempts === job.attempts && current.leaseOwner === job.leaseOwner && !!current.leaseExpiresAt && current.leaseExpiresAt > this.now() ? current : null }
  private now() { const now = this.clock(); if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new Error('class_teaching_review_clock_invalid'); return now.toISOString() }
  private leaseExpiry(now: string) { return new Date(Date.parse(now) + 30_000).toISOString() }
}

function sameCheckpoint(left: ClassTeachingReviewCheckpoint, right: ClassTeachingReviewCheckpoint) { return JSON.stringify(left) === JSON.stringify(right) }

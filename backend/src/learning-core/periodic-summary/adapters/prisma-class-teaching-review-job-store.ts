import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import { randomUUID } from 'node:crypto'
import type { ClassTeachingReviewCheckpoint, ClassTeachingReviewJob, ClassTeachingReviewJobStore, ImmutableClassTeachingReview } from '../implementation/class-teaching-review-job'

/** The sole persistence adapter for the class-review Job/revision chain. */
export class PrismaClassTeachingReviewJobStore implements ClassTeachingReviewJobStore {
  constructor(private readonly prisma: any) {}
  async findJob(teacherRef: string, idempotencyKey: string) {
    const row = await this.prisma.classTeachingReviewJob.findUnique({ where: { teacherId_idempotencyKey: { teacherId: id(teacherRef, 'teacher'), idempotencyKey } }, include: { review: true } })
    return row ? job(row) : null
  }
  async createJob(value: ClassTeachingReviewJob) {
    await this.prisma.classTeachingReviewJob.create({ data: { jobRef: value.jobRef, teacherId: id(value.teacherRef, 'teacher'), classId: id(value.roster.classRef, 'class'), idempotencyKey: value.idempotencyKey, requestFingerprint: value.fingerprint, rosterPayload: value.roster, localStart: value.localStart, localEnd: value.localEnd, timezone: value.timezone, timezoneSource: value.timezoneSource, calendarPolicyVersion: value.calendarPolicyVersion, authorizationContext: value.authorizationContext, occurredFrom: new Date(value.occurredFrom), occurredBefore: new Date(value.occurredBefore), status: value.status, attempts: value.attempts } })
  }
  async claim(jobRef: string) {
    return this.prisma.$transaction(async (tx: any) => {
      const claimed = await tx.classTeachingReviewJob.updateMany({ where: { jobRef, status: 'pending' }, data: { status: 'processing', attempts: { increment: 1 } } })
      if (claimed.count !== 1) return null
      const row = await tx.classTeachingReviewJob.findUnique({ where: { jobRef }, include: { review: true } })
      return row ? job(row) : null
    })
  }
  async saveCheckpoint(jobValue: ClassTeachingReviewJob, checkpoint: ClassTeachingReviewCheckpoint) {
    const saved = await this.prisma.classTeachingReviewJob.updateMany({ where: { jobRef: jobValue.jobRef, status: 'processing', attempts: jobValue.attempts, inputCheckpoint: null }, data: { inputCheckpoint: checkpoint } })
    if (saved.count !== 1) throw new Error('class_teaching_review_checkpoint_conflict')
    const row = await this.prisma.classTeachingReviewJob.findUnique({ where: { jobRef: jobValue.jobRef }, include: { review: true } })
    if (!row) throw new Error('class_teaching_review_missing_job')
    return job(row)
  }
  async finalize(input: { job: ClassTeachingReviewJob; checkpoint: ClassTeachingReviewCheckpoint }) {
    return this.prisma.$transaction(async (tx: any) => {
      const row = await tx.classTeachingReviewJob.findUnique({ where: { jobRef: input.job.jobRef } })
      if (!row || row.status !== 'processing' || row.attempts !== input.job.attempts) throw new Error('class_teaching_review_stale_claim')
      const range = await tx.classTeachingReviewRange.upsert({ where: { classId_localStart_localEnd_timezone: { classId: row.classId, localStart: row.localStart, localEnd: row.localEnd, timezone: row.timezone } }, create: { classId: row.classId, localStart: row.localStart, localEnd: row.localEnd, timezone: row.timezone }, update: {} })
      await tx.$executeRawUnsafe?.('SELECT id FROM class_teaching_review_ranges WHERE id = $1 FOR UPDATE', range.id)
      const current = await tx.classTeachingReviewRange.findUnique({ where: { id: range.id }, include: { latestReview: true } })
      let saved = await tx.classTeachingReview.findUnique({ where: { rangeId_inputSetHash: { rangeId: range.id, inputSetHash: input.checkpoint.inputSetHash } } })
      if (!saved) {
        const draft = { reviewRef: `class-teaching-review:${randomUUID()}`, classRef: `class:${row.classId}`, localStart: row.localStart, localEnd: row.localEnd, timezone: row.timezone, revision: current.latestRevision + 1, ...(current.latestReview ? { revisionOfRef: current.latestReview.reviewRef } : {}), inputSetHash: input.checkpoint.inputSetHash, rosterRevision: (row.rosterPayload as any).rosterRevision, learnerInput: input.checkpoint.learnerInput, taskInput: input.checkpoint.taskInput, summary: input.checkpoint.summary }
        saved = await tx.classTeachingReview.create({ data: { reviewRef: draft.reviewRef, rangeId: range.id, revision: draft.revision, ...(current.latestReview ? { revisionOfId: current.latestReview.id } : {}), inputSetHash: draft.inputSetHash, rosterRevision: draft.rosterRevision, payload: draft } })
        const advanced = await tx.classTeachingReviewRange.updateMany({ where: { id: range.id, latestRevision: current.latestRevision, latestReviewId: current.latestReviewId }, data: { latestReviewId: saved.id, latestRevision: saved.revision } })
        if (advanced.count !== 1) throw new Error('class_teaching_review_stale_revision')
      }
      const completed = await tx.classTeachingReviewJob.updateMany({ where: { id: row.id, status: 'processing', attempts: input.job.attempts }, data: { status: 'completed', reviewId: saved.id } })
      if (completed.count !== 1) throw new Error('class_teaching_review_stale_claim')
      return review(saved)
    }) as Promise<ImmutableClassTeachingReview>
  }
  async fail(value: ClassTeachingReviewJob) { await this.prisma.classTeachingReviewJob.updateMany({ where: { jobRef: value.jobRef, status: 'processing', attempts: value.attempts }, data: { status: 'failed' } }) }
  async latestForClass(classRef: string) {
    const row = await this.prisma.classTeachingReview.findFirst({ where: { range: { classId: id(classRef, 'class') }, latestForRange: { some: {} } }, orderBy: { createdAt: 'desc' } })
    return row ? review(row) : null
  }
  async history(classRef: string) {
    const rows = await this.prisma.classTeachingReview.findMany({ where: { range: { classId: id(classRef, 'class') } }, orderBy: [{ revision: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }] })
    return rows.map(review)
  }
}

function id(value: string, kind: 'teacher' | 'class') { const result = readCanonicalNumericLearningRef(value, kind); if (!result) throw new Error('invalid_class_teaching_review_ref'); return result }
function job(row: any): ClassTeachingReviewJob { return { jobRef: row.jobRef, teacherRef: `teacher:${row.teacherId}`, fingerprint: row.requestFingerprint, idempotencyKey: row.idempotencyKey, roster: row.rosterPayload, localStart: row.localStart, localEnd: row.localEnd, timezone: row.timezone, timezoneSource: row.timezoneSource, calendarPolicyVersion: row.calendarPolicyVersion, authorizationContext: row.authorizationContext, occurredFrom: new Date(row.occurredFrom).toISOString(), occurredBefore: new Date(row.occurredBefore).toISOString(), status: row.status, attempts: row.attempts, ...(row.inputCheckpoint ? { checkpoint: row.inputCheckpoint } : {}), ...(row.review?.reviewRef ? { reviewRef: row.review.reviewRef } : {}) } }
function review(row: any): ImmutableClassTeachingReview { return row.payload }

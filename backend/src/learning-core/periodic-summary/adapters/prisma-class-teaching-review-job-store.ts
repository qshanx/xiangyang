import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import { randomUUID } from 'node:crypto'
import type { ClassTeachingReviewCheckpoint, ClassTeachingReviewJob, ClassTeachingReviewJobStore, ClassTeachingReviewRequester, ImmutableClassTeachingReview } from '../implementation/class-teaching-review-job'
import { learningEventOutboxData } from '../../events/implementation/learning-event-outbox'
import { classTeachingReviewGeneratedEvent } from '../implementation/class-teaching-review-generated-event'

/** The sole persistence adapter for the class-review Job/revision chain. */
export class PrismaClassTeachingReviewJobStore implements ClassTeachingReviewJobStore {
  constructor(private readonly prisma: any) {}
  async findJob(teacherRef: string, idempotencyKey: string) {
    const row = await this.prisma.classTeachingReviewJob.findUnique({ where: { teacherId_idempotencyKey: { teacherId: id(teacherRef, 'teacher'), idempotencyKey } }, include: { review: true } })
    return row ? job(row) : null
  }
  async findSystemJob(businessKey: string) {
    const row = await this.prisma.classTeachingReviewJob.findUnique({ where: { systemBusinessKey: businessKey }, include: { review: true } })
    return row ? job(row) : null
  }
  async createJob(value: ClassTeachingReviewJob) {
    const requester = requesterOf(value)
    await this.prisma.classTeachingReviewJob.create({ data: {
      jobRef: value.jobRef,
      teacherId: requester.kind === 'teacher' ? id(requester.teacherRef, 'teacher') : null,
      requestedByKind: requester.kind,
      systemBusinessKey: requester.kind === 'system' ? requester.businessKey : null,
      classId: id(value.roster.classRef, 'class'), idempotencyKey: value.idempotencyKey, requestFingerprint: value.fingerprint, rosterPayload: value.roster, recipientTeacherRefs: value.recipientTeacherRefs, periodType: value.periodType, localStart: value.localStart, localEnd: value.localEnd, timezone: value.timezone, timezoneSource: value.timezoneSource, calendarPolicyVersion: value.calendarPolicyVersion, authorizationContext: value.authorizationContext, occurredFrom: new Date(value.occurredFrom), occurredBefore: new Date(value.occurredBefore), status: value.status, attempts: value.attempts,
    } })
  }
  async listRecoverable(limit: number) {
    return this.prisma.$transaction(async (tx: any) => {
      const now = await trustedNow(tx)
      const rows = await tx.classTeachingReviewJob.findMany({
        where: { OR: [{ status: 'pending', nextAttemptAt: { lte: now } }, { status: 'processing', leaseExpiresAt: { lte: now } }] },
        orderBy: [{ nextAttemptAt: 'asc' }, { jobRef: 'asc' }], take: limit, select: { jobRef: true },
      })
      return rows.map((row: { jobRef: string }) => row.jobRef)
    })
  }
  async claim(input: { jobRef: string; owner: string }) {
    return this.prisma.$transaction(async (tx: any) => {
      const now = await trustedNow(tx)
      await tx.classTeachingReviewJob.updateMany({ where: { jobRef: input.jobRef, status: 'processing', attempts: { gte: 3 }, leaseExpiresAt: { lte: now } }, data: { status: 'failed', leaseOwner: null, leaseExpiresAt: null } })
      const candidates = { jobRef: input.jobRef, attempts: { lt: 3 }, OR: [{ status: 'pending', nextAttemptAt: { lte: now } }, { status: 'processing', leaseExpiresAt: { lte: now } }] }
      const claimed = await tx.classTeachingReviewJob.updateMany({ where: candidates, data: { status: 'processing', leaseOwner: input.owner, leaseExpiresAt: leaseExpiresAt(now), nextAttemptAt: now, attempts: { increment: 1 } } })
      if (claimed.count !== 1) return null
      const row = await tx.classTeachingReviewJob.findUnique({ where: { jobRef: input.jobRef }, include: { review: true } })
      return row ? job(row) : null
    })
  }
  async renew(jobValue: ClassTeachingReviewJob) {
    return this.prisma.$transaction(async (tx: any) => {
      const now = await trustedNow(tx)
      const renewed = await tx.classTeachingReviewJob.updateMany({ where: lease(jobValue, now), data: { leaseExpiresAt: leaseExpiresAt(now) } })
      if (renewed.count !== 1) return null
      const row = await tx.classTeachingReviewJob.findUnique({ where: { jobRef: jobValue.jobRef }, include: { review: true } })
      return row ? job(row) : null
    })
  }
  async saveCheckpoint(jobValue: ClassTeachingReviewJob, checkpoint: ClassTeachingReviewCheckpoint) {
    return this.prisma.$transaction(async (tx: any) => {
      const now = await trustedNow(tx)
      const current = await tx.classTeachingReviewJob.findUnique({ where: { jobRef: jobValue.jobRef }, include: { review: true } })
      if (!current || !hasLease(current, jobValue, now)) throw new Error('class_teaching_review_stale_lease')
      if (current.inputCheckpoint) {
        if (!sameCheckpoint(current.inputCheckpoint, checkpoint)) throw new Error('class_teaching_review_checkpoint_conflict')
        return job(current)
      }
      const saved = await tx.classTeachingReviewJob.updateMany({ where: { ...lease(jobValue, now), inputCheckpoint: null }, data: { inputCheckpoint: checkpoint } })
      if (saved.count !== 1) throw new Error('class_teaching_review_stale_lease')
      return job({ ...current, inputCheckpoint: checkpoint })
    })
  }
  async finalize(input: { job: ClassTeachingReviewJob; checkpoint: ClassTeachingReviewCheckpoint }) {
    return this.prisma.$transaction(async (tx: any) => {
      const now = await trustedNow(tx)
      const row = await tx.classTeachingReviewJob.findUnique({ where: { jobRef: input.job.jobRef } })
      if (!row || !hasLease(row, input.job, now)) throw new Error('class_teaching_review_stale_lease')
      if (row.inputCheckpoint && !sameCheckpoint(row.inputCheckpoint, input.checkpoint)) throw new Error('class_teaching_review_checkpoint_conflict')
      const range = await tx.classTeachingReviewRange.upsert({ where: { classId_localStart_localEnd_timezone: { classId: row.classId, localStart: row.localStart, localEnd: row.localEnd, timezone: row.timezone } }, create: { classId: row.classId, localStart: row.localStart, localEnd: row.localEnd, timezone: row.timezone }, update: {} })
      await tx.$executeRawUnsafe?.('SELECT id FROM class_teaching_review_ranges WHERE id = $1 FOR UPDATE', range.id)
      const current = await tx.classTeachingReviewRange.findUnique({ where: { id: range.id }, include: { latestReview: true } })
      let saved = await tx.classTeachingReview.findUnique({ where: { rangeId_inputSetHash: { rangeId: range.id, inputSetHash: input.checkpoint.inputSetHash } } })
      let created = false
      if (!saved) {
        const draft = { reviewRef: `class-teaching-review:${randomUUID()}`, classRef: `class:${row.classId}`, ...(periodType(row.periodType) ? { type: periodType(row.periodType) } : {}), localStart: row.localStart, localEnd: row.localEnd, timezone: row.timezone, revision: current.latestRevision + 1, ...(current.latestReview ? { revisionOfRef: current.latestReview.reviewRef } : {}), inputSetHash: input.checkpoint.inputSetHash, rosterRevision: (row.rosterPayload as any).rosterRevision, learnerInput: input.checkpoint.learnerInput, taskInput: input.checkpoint.taskInput, summary: input.checkpoint.summary }
        saved = await tx.classTeachingReview.create({ data: { reviewRef: draft.reviewRef, rangeId: range.id, revision: draft.revision, ...(current.latestReview ? { revisionOfId: current.latestReview.id } : {}), inputSetHash: draft.inputSetHash, rosterRevision: draft.rosterRevision, payload: draft } })
        created = true
        const advanced = await tx.classTeachingReviewRange.updateMany({ where: { id: range.id, latestRevision: current.latestRevision, latestReviewId: current.latestReviewId }, data: { latestReviewId: saved.id, latestRevision: saved.revision } })
        if (advanced.count !== 1) throw new Error('class_teaching_review_stale_revision')
      }
      const completed = await tx.classTeachingReviewJob.updateMany({ where: { ...lease(input.job, now), id: row.id }, data: { status: 'completed', reviewId: saved.id, leaseOwner: null, leaseExpiresAt: null } })
      if (completed.count !== 1) throw new Error('class_teaching_review_stale_claim')
      if (created) {
        const event = classTeachingReviewGeneratedEvent(review(saved), job(row))
        if (event) {
        await tx.learningEventOutbox.createMany({
          data: [learningEventOutboxData(event)],
          skipDuplicates: true,
        })
        }
      }
      return review(saved)
    }) as Promise<ImmutableClassTeachingReview>
  }
  async fail(value: ClassTeachingReviewJob, disposition: 'retry' | 'permanent') { return this.prisma.$transaction(async (tx: any) => { const now = await trustedNow(tx); const terminal = disposition === 'permanent' || value.attempts >= 3; await tx.classTeachingReviewJob.updateMany({ where: lease(value, now), data: terminal ? { status: 'failed', leaseOwner: null, leaseExpiresAt: null } : { status: 'pending', leaseOwner: null, leaseExpiresAt: null, nextAttemptAt: retryAt(now, value.attempts) } }) }) }
  async latestForClass(classRef: string) {
    const row = await this.prisma.classTeachingReview.findFirst({ where: { range: { classId: id(classRef, 'class') }, latestForRange: { some: {} } }, orderBy: { createdAt: 'desc' } })
    return row ? review(row) : null
  }
  async history(classRef: string) {
    const rows = await this.prisma.classTeachingReview.findMany({ where: { range: { classId: id(classRef, 'class') } }, orderBy: [{ revision: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }] })
    return rows.map(review)
  }
  async latestForPeriod(input: { classRef: string; localStart: string; localEnd: string; timezone: string }) {
    const row = await this.prisma.classTeachingReview.findFirst({ where: { range: { classId: id(input.classRef, 'class'), localStart: input.localStart, localEnd: input.localEnd, timezone: input.timezone }, latestForRange: { some: {} } } })
    return row ? review(row) : null
  }
  async findJobByRef(jobRef: string) {
    const row = await this.prisma.classTeachingReviewJob.findUnique({ where: { jobRef }, include: { review: true } })
    return row ? job(row) : null
  }
  async findReview(classRef: string, reviewRef: string) {
    const row = await this.prisma.classTeachingReview.findFirst({ where: { reviewRef, range: { classId: id(classRef, 'class') } } })
    return row ? review(row) : null
  }
  async revisionsForReview(classRef: string, reviewRef: string) {
    const selected = await this.prisma.classTeachingReview.findFirst({ where: { reviewRef, range: { classId: id(classRef, 'class') } }, select: { rangeId: true } })
    if (!selected) return []
    const rows = await this.prisma.classTeachingReview.findMany({ where: { rangeId: selected.rangeId }, orderBy: [{ revision: 'desc' }, { id: 'desc' }] })
    return rows.map(review)
  }
}

function id(value: string, kind: 'teacher' | 'class') { const result = readCanonicalNumericLearningRef(value, kind); if (!result) throw new Error('invalid_class_teaching_review_ref'); return result }
function job(row: any): ClassTeachingReviewJob {
  const requester = requesterOf(row)
  return {
    jobRef: row.jobRef,
    requester,
    ...(requester.kind === 'teacher' ? { teacherRef: requester.teacherRef } : {}),
    fingerprint: row.requestFingerprint, idempotencyKey: row.idempotencyKey, roster: row.rosterPayload, recipientTeacherRefs: recipientTeacherRefs(row.recipientTeacherRefs), ...(periodType(row.periodType) ? { periodType: periodType(row.periodType) } : {}), localStart: row.localStart, localEnd: row.localEnd, timezone: row.timezone, timezoneSource: row.timezoneSource, calendarPolicyVersion: row.calendarPolicyVersion, authorizationContext: row.authorizationContext, occurredFrom: new Date(row.occurredFrom).toISOString(), occurredBefore: new Date(row.occurredBefore).toISOString(), status: row.status, attempts: row.attempts, ...(row.leaseOwner ? { leaseOwner: row.leaseOwner } : {}), ...(row.leaseExpiresAt ? { leaseExpiresAt: new Date(row.leaseExpiresAt).toISOString() } : {}), ...(row.nextAttemptAt ? { nextAttemptAt: new Date(row.nextAttemptAt).toISOString() } : {}), ...(row.inputCheckpoint ? { checkpoint: row.inputCheckpoint } : {}), ...(row.review?.reviewRef ? { reviewRef: row.review.reviewRef } : {}),
  }
}
function requesterOf(value: Pick<ClassTeachingReviewJob, 'requester' | 'teacherRef'> | any): ClassTeachingReviewRequester {
  if (value.requester) return value.requester
  const kind = value.requestedByKind ?? 'teacher'
  if (kind === 'teacher' && Number.isSafeInteger(value.teacherId) && value.teacherId > 0 && !value.systemBusinessKey) return { kind, teacherRef: `teacher:${value.teacherId}` }
  if (kind === 'system' && value.teacherId === null && typeof value.systemBusinessKey === 'string' && value.systemBusinessKey.length > 0) return { kind, businessKey: value.systemBusinessKey }
  if (kind === 'teacher' && typeof value.teacherRef === 'string') return { kind, teacherRef: value.teacherRef }
  throw new Error('class_teaching_review_requester_invalid')
}
function recipientTeacherRefs(value: unknown): Array<`teacher:${number}`> {
  if (value === null || value === undefined) return []
  if (!Array.isArray(value) || new Set(value).size !== value.length || value.some(ref => typeof ref !== 'string' || !/^teacher:[1-9]\d*$/.test(ref))) throw new Error('class_teaching_review_recipients_invalid')
  return [...value].sort() as Array<`teacher:${number}`>
}
function periodType(value: unknown): 'week' | 'month' | 'stage' | undefined { return value === 'week' || value === 'month' || value === 'stage' ? value : undefined }
async function trustedNow(tx: any): Promise<Date> { const rows = await tx.$queryRawUnsafe('SELECT transaction_timestamp() AS now') as Array<{ now: Date }>; const now = rows?.[0]?.now; if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new Error('class_teaching_review_clock_invalid'); return now }
function leaseExpiresAt(now: Date) { return new Date(now.getTime() + 30_000) }
function retryAt(now: Date, attempts: number) { return new Date(now.getTime() + 1_000 * 2 ** (attempts - 1)) }
function lease(job: ClassTeachingReviewJob, now: Date) { return { jobRef: job.jobRef, status: 'processing', attempts: job.attempts, leaseOwner: job.leaseOwner, leaseExpiresAt: { gt: now } } }
function hasLease(row: any, jobValue: ClassTeachingReviewJob, now: Date) { return row.status === 'processing' && row.attempts === jobValue.attempts && row.leaseOwner === jobValue.leaseOwner && row.leaseExpiresAt instanceof Date && row.leaseExpiresAt > now }
function sameCheckpoint(left: unknown, right: unknown) { return JSON.stringify(left) === JSON.stringify(right) }
function review(row: any): ImmutableClassTeachingReview { return { ...row.payload, generatedAt: row.createdAt.toISOString() } }

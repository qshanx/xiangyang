import { createHash, randomUUID } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'
import type { TeachingReviewRosterCapture, TeachingReviewRosterSource } from '../../access/implementation/teaching-review-roster-source'
import type { TeachingReviewSnapshotSource, TeachingReviewTaskSnapshot } from '../../intervention/implementation/teaching-review-snapshot-source'
import type { ClassTeachingReviewLearnerInputManifest, ClassTeachingReviewLearnerInputSource } from './class-teaching-review-learner-input-source'
import type { PeriodicSummaryCalendarPolicy } from './periodic-summary-ports'
import type { LearningCalendarPeriodSelector } from '../../plan/public/v1'
import type { ClassTeachingReviewSelector } from '../public/v1/class-teaching-review-api.interface'
import { CLASS_TEACHING_REVIEW_REDUCER_VERSION, reduceClassTeachingReview } from './class-teaching-review-reducer'
import { canProcessClassTeachingReviewJob } from './class-teaching-review-mode'

export type ClassTeachingReviewJobCommand = {
  actor: { actorId: string; role: 'teacher' }
  classRef: string
  selector: ClassTeachingReviewSelector
  context: { requestId: string; correlationId: string; idempotencyKey: string; occurredAt: string }
}

export type ClassTeachingReviewJob = {
  jobRef: string
  teacherRef: string
  fingerprint: string
  idempotencyKey: string
  roster: TeachingReviewRosterCapture
  localStart: string
  localEnd: string
  timezone: string
  occurredFrom: string
  occurredBefore: string
  timezoneSource: 'system_default'
  calendarPolicyVersion: number
  authorizationContext: Omit<ClassTeachingReviewJobCommand['context'], 'idempotencyKey'>
  checkpoint?: ClassTeachingReviewCheckpoint
  status: 'pending' | 'processing' | 'completed' | 'failed'
  attempts: number
  leaseOwner?: string
  leaseExpiresAt?: string
  nextAttemptAt?: string
  reviewRef?: string
}

export type ClassTeachingReviewCheckpoint = {
  inputSetHash: string
  rosterRevision: string
  accessAuditRef: string
  timezoneSource: 'system_default'
  calendarPolicyVersion: number
  learnerInput: ClassTeachingReviewLearnerInputManifest
  taskInput: TeachingReviewTaskSnapshot
  summary: ReturnType<typeof reduceClassTeachingReview>
}

export type ImmutableClassTeachingReview = {
  reviewRef: string
  generatedAt: string
  classRef: string
  localStart: string
  localEnd: string
  timezone: string
  revision: number
  revisionOfRef?: string
  inputSetHash: string
  rosterRevision: string
  learnerInput: ClassTeachingReviewLearnerInputManifest
  taskInput: TeachingReviewTaskSnapshot
  summary: ReturnType<typeof reduceClassTeachingReview>
}

export interface ClassTeachingReviewJobStore {
  findJob(teacherRef: string, idempotencyKey: string): Promise<ClassTeachingReviewJob | null>
  createJob(job: ClassTeachingReviewJob): Promise<void>
  listRecoverable(limit: number): Promise<string[]>
  claim(input: { jobRef: string; owner: string }): Promise<ClassTeachingReviewJob | null>
  renew(job: ClassTeachingReviewJob): Promise<ClassTeachingReviewJob | null>
  saveCheckpoint(job: ClassTeachingReviewJob, checkpoint: ClassTeachingReviewCheckpoint): Promise<ClassTeachingReviewJob>
  finalize(input: { job: ClassTeachingReviewJob; checkpoint: ClassTeachingReviewCheckpoint }): Promise<ImmutableClassTeachingReview>
  fail(job: ClassTeachingReviewJob, disposition: 'retry' | 'permanent'): Promise<void>
  latestForClass(classRef: string): Promise<ImmutableClassTeachingReview | null>
  history(classRef: string): Promise<ImmutableClassTeachingReview[]>
  latestForPeriod(input: { classRef: string; localStart: string; localEnd: string; timezone: string }): Promise<ImmutableClassTeachingReview | null>
  findJobByRef(jobRef: string): Promise<ClassTeachingReviewJob | null>
  findReview(classRef: string, reviewRef: string): Promise<ImmutableClassTeachingReview | null>
  revisionsForReview(classRef: string, reviewRef: string): Promise<ImmutableClassTeachingReview[]>
}

/** PeriodicSummary-private Job: it owns only immutable class-review history. */
export class ClassTeachingReviewJobHandler {
  constructor(
    private readonly calendar: PeriodicSummaryCalendarPolicy,
    private readonly rosterSource: TeachingReviewRosterSource,
    private readonly learnerInput: ClassTeachingReviewLearnerInputSource,
    private readonly taskInput: TeachingReviewSnapshotSource,
    private readonly store: ClassTeachingReviewJobStore,
  ) {}

  async dispatch(command: ClassTeachingReviewJobCommand): Promise<ClassTeachingReviewJob> {
    this.validate(command)
    const range = await this.calendar.normalizeClosedPeriod({ selector: calendarSelector(command.selector) })
    if (range.localDayCount > 366) throw new LearningCoreError('invalid_command', '班级复盘范围必须已经结束且不超过 366 天')
    // Authorization and roster are captured before a replay receipt is exposed.
    const roster = await this.rosterSource.captureAuthorizedClassRoster({ actor: command.actor, classRef: command.classRef, context: command.context })
    const policyVersion = range.policyVersion ?? 1
    const fingerprint = digest({ fingerprintVersion: 2, type: 'class_teaching_review', selector: command.selector, teacherRef: command.actor.actorId, classRef: command.classRef, utcStart: range.periodStart, utcEndExclusive: range.periodEnd, timezone: range.timezone, timezoneSource: 'system_default', calendarPolicyVersion: policyVersion })
    const existing = await this.store.findJob(command.actor.actorId, command.context.idempotencyKey)
    if (existing) {
      if (existing.fingerprint !== fingerprint) throw new LearningCoreError('idempotency_conflict', '幂等键已用于不同班级复盘范围')
      return existing
    }
    const job: ClassTeachingReviewJob = {
      jobRef: `class-teaching-review-job:${randomUUID()}`, teacherRef: command.actor.actorId,
      fingerprint, idempotencyKey: command.context.idempotencyKey, roster,
      localStart: range.localStart, localEnd: range.localEnd, timezone: range.timezone,
      occurredFrom: range.periodStart, occurredBefore: range.periodEnd, status: 'pending', attempts: 0,
      timezoneSource: 'system_default', calendarPolicyVersion: policyVersion,
      authorizationContext: { requestId: command.context.requestId, correlationId: command.context.correlationId, occurredAt: command.context.occurredAt },
    }
    try { await this.store.createJob(job); return job } catch (error: any) {
      if (error?.code !== 'P2002') throw error
      const raced = await this.store.findJob(command.actor.actorId, command.context.idempotencyKey)
      if (!raced) throw error
      if (raced.fingerprint !== fingerprint) throw new LearningCoreError('idempotency_conflict', '幂等键已用于不同班级复盘范围')
      return raced
    }
  }

  async process(jobRef: string, owner = `class-teaching-review-worker:${randomUUID()}`): Promise<void> {
    const pending = await this.store.findJobByRef(jobRef)
    if (!pending || !canProcessClassTeachingReviewJob(pending.teacherRef)) return
    let job = await this.store.claim({ jobRef, owner })
    if (!job) return
    try {
      // Re-authorize before any input owner is read; retain the dispatch-time roster.
      await this.rosterSource.captureAuthorizedClassRoster({ actor: { actorId: job.teacherRef, role: 'teacher' }, classRef: job.roster.classRef, context: job.authorizationContext })
      job = await this.renew(job)
      let checkpoint = job.checkpoint
      if (!checkpoint) {
        job = await this.renew(job)
        const learnerInput = await this.learnerInput.capture({ roster: job.roster, occurredFrom: job.occurredFrom, occurredBefore: job.occurredBefore })
        job = await this.renew(job)
        job = await this.renew(job)
        const taskInput = await this.taskInput.read({ classRef: job.roster.classRef, learnerRefs: job.roster.learnerRefs, rosterRevision: job.roster.rosterRevision, localStart: job.localStart, localEnd: job.localEnd, timezone: job.timezone, occurredFrom: job.occurredFrom, occurredBefore: job.occurredBefore })
        job = await this.renew(job)
        checkpoint = this.checkpoint(job, learnerInput, taskInput)
        job = await this.store.saveCheckpoint(job, checkpoint)
        job = await this.renew(job)
      }
      job = await this.renew(job)
      await this.store.finalize({ job, checkpoint })
    } catch (error) {
      await this.store.fail(job, permanentFailure(error) ? 'permanent' : 'retry')
    }
  }

  /** Called only by the existing PeriodicSummary Pump; it never creates a second scheduler. */
  async recover(limit = 20): Promise<void> {
    for (const jobRef of await this.store.listRecoverable(limit)) await this.process(jobRef)
  }

  private async renew(job: ClassTeachingReviewJob): Promise<ClassTeachingReviewJob> {
    const renewed = await this.store.renew(job)
    if (!renewed) throw new Error('class_teaching_review_stale_lease')
    return renewed
  }

  private checkpoint(job: ClassTeachingReviewJob, learnerInput: ClassTeachingReviewLearnerInputManifest, taskInput: TeachingReviewTaskSnapshot): ClassTeachingReviewCheckpoint {
    return { rosterRevision: job.roster.rosterRevision, accessAuditRef: job.roster.accessAuditRef, timezoneSource: job.timezoneSource, calendarPolicyVersion: job.calendarPolicyVersion, learnerInput, taskInput, summary: reduceClassTeachingReview({ learnerInput, taskInput }), inputSetHash: digest({ v: 1, reducerVersion: CLASS_TEACHING_REVIEW_REDUCER_VERSION, classRef: job.roster.classRef, utcStart: job.occurredFrom, utcEndExclusive: job.occurredBefore, timezone: job.timezone, timezoneSource: job.timezoneSource, calendarPolicyVersion: job.calendarPolicyVersion, rosterRevision: job.roster.rosterRevision, accessAuditRef: job.roster.accessAuditRef, learnerFence: learnerInput.sourceFenceVersion, learnerHash: learnerInput.inputSetHash, taskVersion: taskInput.snapshotVersion, taskAggregate: taskInput }) }
  }

  private validate(command: ClassTeachingReviewJobCommand): void {
    if (command?.actor?.role !== 'teacher' || !/^teacher:[1-9]\d*$/.test(command.actor.actorId) || !/^class:[1-9]\d*$/.test(command.classRef) || !validSelector(command.selector) || !command.context?.requestId?.trim() || !command.context.correlationId?.trim() || !command.context.idempotencyKey?.trim() || !isUtc(command.context.occurredAt)) throw new LearningCoreError('invalid_command', '班级复盘请求无效')
  }
}

function digest(value: unknown): string { return createHash('sha256').update(JSON.stringify(value)).digest('hex') }
function isDate(value: unknown): value is string { return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) }
function isUtc(value: unknown): boolean { return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString() === value }
function permanentFailure(error: unknown): boolean { const code = (error as { code?: unknown })?.code; return code === 'forbidden' || code === 'access_revoked' || code === 'authorization_revoked' }
function validSelector(value: unknown): value is ClassTeachingReviewSelector {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const selector = value as Record<string, unknown>
  if (selector.type === 'week') return Object.keys(selector).length === 2 && typeof selector.anchorDate === 'string' && isDate(selector.anchorDate)
  if (selector.type === 'month') return Object.keys(selector).length === 2 && typeof selector.yearMonth === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(selector.yearMonth)
  return selector.type === 'stage' && Object.keys(selector).length === 3 && typeof selector.startDate === 'string' && typeof selector.endDate === 'string' && isDate(selector.startDate) && isDate(selector.endDate)
}
function calendarSelector(selector: ClassTeachingReviewSelector): LearningCalendarPeriodSelector {
  if (selector.type === 'stage') return { type: 'range', startDate: selector.startDate, endDate: selector.endDate }
  return selector
}

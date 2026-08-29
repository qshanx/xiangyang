import { createHash } from 'node:crypto'
import { LearningCoreError } from '../../public/v1'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type {
  PeriodicLearningSummary,
  RequestStageSummaryCommand,
  SummaryGenerationReceipt,
  SummaryJobQuery,
} from '../public/v1'
import { evidenceSetHash, reducePeriodicSummary } from './periodic-summary-reducer'
import { periodicSummaryGeneratedEvent } from './periodic-summary-generated-event'
import type {
  PeriodicSummaryCalendarPolicy,
  PeriodicSummaryEvidenceReader,
  PeriodicSummaryJob,
  PeriodicSummaryStore,
  LearnerAutomationEligibilitySource,
  PeriodicSummaryAutomationCursor,
} from './periodic-summary-ports'

const MAX_ATTEMPTS = 3
const LEASE_MS = 30_000

export class PeriodicLearningSummaryHandler implements PeriodicLearningSummary {
  constructor(
    private readonly calendar: PeriodicSummaryCalendarPolicy,
    private readonly evidence: PeriodicSummaryEvidenceReader,
    private readonly store: PeriodicSummaryStore,
    private readonly eligibility?: LearnerAutomationEligibilitySource,
  ) {}

  async dispatch(command: RequestStageSummaryCommand): Promise<SummaryGenerationReceipt> {
    this.validateCommand(command)
    const range = await this.calendar.normalizeClosedPeriod({ selector: { type: 'range', startDate: command.startDate, endDate: command.endDate } })
    if (range.localDayCount > 366) {
      throw new LearningCoreError('invalid_command', '阶段范围必须已经结束且不超过 366 天')
    }
    const fingerprint = this.fingerprint(command, range.timezone)
    const existing = await this.store.findJobByIdempotency(command.learnerRef, command.context.idempotencyKey)
    if (existing) {
      if (existing.fingerprint !== fingerprint) throw new LearningCoreError('idempotency_conflict', '幂等键已用于不同阶段范围')
      return this.receipt(existing)
    }
    const jobRef = `periodic-summary-job:${createHash('sha256').update(`${command.learnerRef}:${command.context.idempotencyKey}`).digest('hex').slice(0, 24)}`
    const job: PeriodicSummaryJob = {
      jobRef,
      learnerRef: command.learnerRef,
      summaryType: 'stage',
      idempotencyKey: command.context.idempotencyKey,
      fingerprint,
      startDate: command.startDate,
      endDate: command.endDate,
      range,
      correlationId: command.context.correlationId,
      status: 'pending',
      attempts: 0,
    }
    await this.store.createJob(job)
    return this.receipt(job)
  }

  async readJob(query: SummaryJobQuery): Promise<SummaryGenerationReceipt> {
    if (query.actor.role !== 'student' || !isCanonicalNumericLearningRef(query.actor.actorId, 'student') || !isCanonicalIso(query.context.occurredAt)) {
      throw new LearningCoreError('forbidden', '只有学生可以读取自己的阶段总结任务')
    }
    const job = await this.store.findJob(query.jobRef)
    if (!job || job.learnerRef !== query.actor.actorId) throw new LearningCoreError('not_found', '阶段总结任务不存在')
    return this.receipt(job)
  }

  /** Module-private automation seam. Callers supply only a Calendar-normalized range. */
  async scheduleAutomaticPeriod(input: {
    learnerRef: string
    type: 'week' | 'month'
    range: PeriodicSummaryJob['range']
    correlationId: string
    automationCursor?: PeriodicSummaryAutomationCursor
  }): Promise<SummaryGenerationReceipt> {
    if (!isCanonicalNumericLearningRef(input.learnerRef, 'student') || !input.correlationId.trim()
      || input.range.timezone !== 'Asia/Shanghai' || !input.range.localStart || !input.range.localEnd) {
      throw new LearningCoreError('invalid_command', '自动学习周期无效')
    }
    const businessKey = `automatic_period:${input.learnerRef}:${input.type}:${input.range.localStart}:${input.range.localEnd}:${input.range.timezone}:${input.range.policyVersion ?? 1}`
    const existing = await this.store.findJobByIdempotency(input.learnerRef, businessKey)
    if (existing) return this.receipt(existing)
    const job: PeriodicSummaryJob = {
      jobRef: `periodic-summary-job:${createHash('sha256').update(businessKey).digest('hex').slice(0, 24)}`,
      learnerRef: input.learnerRef,
      idempotencyKey: businessKey,
      fingerprint: createHash('sha256').update(businessKey).digest('hex'),
      trigger: 'automatic_period', businessKey,
      summaryType: input.type,
      startDate: input.range.localStart, endDate: input.range.localEnd,
      range: input.range, correlationId: input.correlationId, status: 'pending', attempts: 0,
    }
    const scheduled = input.automationCursor
      ? await this.store.createAutomaticPeriodJob({ cursor: input.automationCursor, job })
      : (await this.store.createJob(job), job)
    return this.receipt(scheduled)
  }

  /** Private worker entrypoint; Nest scheduling is intentionally outside this core slice. */
  async process(jobRef: string, now: string): Promise<void> {
    if (!isCanonicalIso(now)) throw new LearningCoreError('invalid_command', '任务时钟无效')
    const claimed = await this.store.claim(jobRef, now, new Date(Date.parse(now) + LEASE_MS).toISOString())
    if (!claimed) return
    try {
      if (claimed.trigger === 'automatic_period' && this.eligibility && !await this.eligibility.isEligible(claimed.learnerRef)) {
        await this.store.cancelIneligible(jobRef)
        return
      }
      const records = await this.readFrozenEvidence(claimed)
      const latest = await this.store.latest(claimed.learnerRef, claimed.summaryType, claimed.range)
      const hash = evidenceSetHash(records.records)
      if (latest) {
        const order = await this.evidence.compareSourceVersions({ learnerRef: claimed.learnerRef, candidate: records.sourceVersion, reference: latest.sourceVersion })
        if (order !== 'newer' || latest.evidenceSetHash === hash) {
          await this.store.complete(jobRef, latest, claimed.attempts)
          return
        }
      }
      const summary = {
        summaryRef: await this.store.allocateSummaryRef(),
        learnerRef: claimed.learnerRef,
        startDate: claimed.startDate,
        endDate: claimed.endDate,
        timezone: claimed.range.timezone,
        type: claimed.summaryType,
        sourceVersion: records.sourceVersion,
        evidenceSetHash: hash,
        revision: latest ? latest.revision + 1 : 1,
        ...(latest ? { revisionOfRef: latest.summaryRef } : {}),
        generatedAt: now,
        correlationId: claimed.correlationId,
        snapshots: reducePeriodicSummary(records.records),
      }
      await this.store.finalize(jobRef, summary, periodicSummaryGeneratedEvent(summary), claimed.attempts)
    } catch {
      const current = await this.store.findJob(jobRef)
      if (current && current.attempts === claimed.attempts && current.attempts >= MAX_ATTEMPTS) await this.store.fail(jobRef, claimed.attempts)
    }
  }

  async recover(now: string): Promise<void> {
    await this.tick(now)
    await this.refresh(now)
    for (const job of await this.store.listRecoverable(now)) await this.process(job.jobRef, now)
  }

  /** The sole Pump calls this bounded private sweep before recoverable jobs. */
  async tick(now: string): Promise<void> {
    if (!this.eligibility || !isCanonicalIso(now)) return
    const learners: string[] = []
    let afterLearnerRef: string | undefined
    do {
      const page = await this.eligibility.listEligible({ afterLearnerRef, limit: 50 })
      learners.push(...page.learnerRefs)
      afterLearnerRef = page.nextLearnerRef
    } while (afterLearnerRef)
    await this.store.reconcileAutomation({ now, timezone: 'Asia/Shanghai', policyVersion: 1, eligibleLearnerRefs: learners })
    const cursor = await this.store.claimAutomation(now, new Date(Date.parse(now) + LEASE_MS).toISOString())
    if (!cursor) return
    try {
      if (!this.calendar.nextClosedPeriod) throw new LearningCoreError('dependency_unavailable', '学习日历周期推进暂时不可用')
      const range = await this.calendar.nextClosedPeriod({ type: cursor.type, after: cursor.cursorAfter })
      if (!range) return
      await this.scheduleAutomaticPeriod({ learnerRef: cursor.learnerRef, range, type: cursor.type, correlationId: `periodic-summary-automation:${cursor.learnerRef}:${cursor.type}:${range.localStart}`, automationCursor: cursor })
    } finally {
      await this.store.releaseAutomation(cursor)
    }
  }

  /** Called by the Event adapter only; it stores intent and never generates inline. */
  async handleRecordedEvidence(event: { eventId: string; learnerRef: string; occurredAt: string }): Promise<void> {
    if (!isCanonicalNumericLearningRef(event.learnerRef, 'student') || !isCanonicalIso(event.occurredAt) || !event.eventId.trim()) {
      throw new LearningCoreError('invalid_command', '学习证据刷新事件无效')
    }
    await this.store.requestRefresh(event.eventId, event.learnerRef, event.occurredAt)
  }

  private async refresh(now: string): Promise<void> {
    const claimed = await this.store.claimRefresh(now, new Date(Date.parse(now) + LEASE_MS).toISOString(), `periodic-summary-refresh:${now}`)
    if (!claimed) return
    await this.process(claimed.job.jobRef, now)
  }

  private async readFrozenEvidence(job: PeriodicSummaryJob) {
    let cursor: string | undefined
    let sourceVersion: string | undefined
    const records = [] as Awaited<ReturnType<PeriodicSummaryEvidenceReader['querySnapshot']>>['records']
    do {
      const page = await this.evidence.querySnapshot({
        learnerRef: job.learnerRef,
        occurredFrom: job.range.periodStart,
        occurredBefore: job.range.periodEnd,
        ...(sourceVersion ? { throughSourceVersion: sourceVersion } : {}),
        ...(cursor ? { cursor } : {}),
      })
      if (!page.sourceVersion) throw new Error('periodic_summary_missing_fence')
      if (sourceVersion && page.sourceVersion !== sourceVersion) throw new Error('periodic_summary_fence_changed')
      sourceVersion = page.sourceVersion
      records.push(...page.records)
      cursor = page.nextCursor
    } while (cursor)
    if (!sourceVersion) throw new Error('periodic_summary_missing_fence')
    return { records, sourceVersion }
  }

  private validateCommand(command: RequestStageSummaryCommand): void {
    if (command.type !== 'request_stage_summary' || command.actor.role !== 'student' || command.actor.actorId !== command.learnerRef || !isCanonicalNumericLearningRef(command.learnerRef, 'student')) {
      throw new LearningCoreError('forbidden', '只有学生可以生成自己的阶段总结')
    }
    if (!command.startDate || !command.endDate || !command.context.requestId.trim() || !command.context.idempotencyKey.trim() || !command.context.correlationId.trim() || !isCanonicalIso(command.context.occurredAt)) {
      throw new LearningCoreError('invalid_command', '阶段总结请求无效')
    }
  }

  private fingerprint(command: RequestStageSummaryCommand, timezone: string): string {
    return createHash('sha256').update(JSON.stringify({ type: 'stage', startDate: command.startDate, endDate: command.endDate, timezone })).digest('hex')
  }

  private receipt(job: PeriodicSummaryJob): SummaryGenerationReceipt {
    return { jobRef: job.jobRef, status: job.status, correlationId: job.correlationId, ...(job.summaryRef ? { summaryRef: job.summaryRef } : {}), ...(job.status === 'failed' ? { retryCode: 'new_idempotency_key_required' as const } : {}) }
  }
}

function isCanonicalIso(value: string): boolean {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString() === value
}

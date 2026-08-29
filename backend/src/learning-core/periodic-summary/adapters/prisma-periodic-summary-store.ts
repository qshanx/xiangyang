import { createHash, randomUUID } from 'node:crypto'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import { learningEventOutboxData } from '../../events/implementation/learning-event-outbox'
import type { PeriodicSummaryCommittedEvidenceFence } from '../../evidence/implementation/periodic-summary-committed-evidence-fence'
import type { ClaimedPeriodicSummaryRefresh, LearnerAutomationEligibilitySource, PeriodicSummaryAutomationCursor } from '../implementation/periodic-summary-ports'
import type {
  PeriodicSummary,
  PeriodicSummaryCalendarRange,
  PeriodicSummaryGeneratedEvent,
  PeriodicSummaryJob,
  PeriodicSummaryStore,
} from '../implementation/periodic-summary-ports'

type Store = {
  $transaction<T>(work: (transaction: Store) => Promise<T>): Promise<T>
  $executeRawUnsafe?(query: string, ...values: unknown[]): Promise<unknown>
  periodicLearningSummaryJob: { findUnique(args: unknown): Promise<any>; findMany?(args: unknown): Promise<any[]>; create?(args: unknown): Promise<any>; update?(args: unknown): Promise<any>; updateMany?(args: unknown): Promise<{ count: number }> }
  periodicLearningSummaryRange: { upsert(args: unknown): Promise<any>; findUnique(args: unknown): Promise<any>; findMany?(args: unknown): Promise<any[]>; update(args: unknown): Promise<any>; updateMany?(args: unknown): Promise<{ count: number }> }
  periodicLearningSummary: { create(args: unknown): Promise<any>; findUnique?(args: unknown): Promise<any> }
  learningEventOutbox: { createMany(args: unknown): Promise<{ count: number }> }
  periodicSummaryRefreshIntent?: any
  periodicSummaryRefreshEventInbox?: any
  periodicSummaryAutomationState?: any
  periodicSummaryAutomationCursor?: any
}

/** Prisma is private to this adapter. Every successful finalization is one DB transaction. */
export class PrismaPeriodicSummaryStore implements PeriodicSummaryStore {
  constructor(private readonly store: Store, private readonly committedFence: PeriodicSummaryCommittedEvidenceFence, private readonly eligibility: LearnerAutomationEligibilitySource) {}

  async findJobByIdempotency(learnerRef: string, idempotencyKey: string) {
    const learnerId = this.learnerId(learnerRef)
    const row = await this.store.periodicLearningSummaryJob.findUnique({
      where: { learnerId_idempotencyKey: { learnerId, idempotencyKey } }, include: { summary: { select: { summaryRef: true } } },
    })
    return row ? this.job(row) : null
  }

  async findJob(jobRef: string) {
    const row = await this.store.periodicLearningSummaryJob.findUnique({ where: { jobRef }, include: { summary: { select: { summaryRef: true } } } })
    return row ? this.job(row) : null
  }

  async createJob(job: PeriodicSummaryJob) {
    const learnerId = this.learnerId(job.learnerRef)
    await this.store.periodicLearningSummaryJob.create?.({
      data: {
        jobRef: job.jobRef, learnerId, idempotencyKey: job.idempotencyKey,
        trigger: job.trigger || 'student_request', ...(job.businessKey ? { businessKey: job.businessKey } : {}),
        requestFingerprint: job.fingerprint, type: job.summaryType, periodStart: utc(job.range.periodStart), periodEnd: utc(job.range.periodEnd), localStart: job.range.localStart,
        localEnd: job.range.localEnd, localDayCount: job.range.localDayCount, timezone: job.range.timezone, correlationId: job.correlationId, status: job.status,
        attempts: job.attempts, availableAt: new Date(),
      },
    })
  }

  async claim(jobRef: string, now: string, leaseUntil: string) {
    return this.store.$transaction(async tx => {
      const claimed = await tx.periodicLearningSummaryJob.updateMany?.({
        where: {
          jobRef,
          OR: [
            { status: 'pending', availableAt: { lte: utc(now) } },
            { status: 'processing', leaseUntil: { lte: utc(now) } },
          ],
        },
        data: { status: 'processing', attempts: { increment: 1 }, leaseUntil: utc(leaseUntil) },
      })
      if (!claimed || claimed.count !== 1) return null
      const row = await tx.periodicLearningSummaryJob.findUnique({ where: { jobRef }, include: { summary: { select: { summaryRef: true } } } })
      return row ? this.job(row) : null
    })
  }

  async complete(jobRef: string, summary: PeriodicSummary, expectedAttempts: number) {
    await this.store.$transaction(async tx => {
      const job = await tx.periodicLearningSummaryJob.findUnique({ where: { jobRef } })
      const persisted = await tx.periodicLearningSummary.findUnique?.({ where: { summaryRef: summary.summaryRef }, select: { id: true } })
      if (!persisted) throw new Error('periodic_summary_missing_replay_summary')
      const completed = await tx.periodicLearningSummaryJob.updateMany?.({
        where: { jobRef, status: 'processing', attempts: expectedAttempts },
        data: { status: 'completed', summaryId: persisted.id, sourceVersion: summary.sourceVersion, leaseUntil: null },
      })
      if (!completed || completed.count !== 1) throw new Error('periodic_summary_stale_claim')
      await this.applyRefreshGeneration(tx, job)
    })
  }

  async fail(jobRef: string, expectedAttempts: number) {
    const failed = await this.store.periodicLearningSummaryJob.updateMany?.({ where: { jobRef, status: 'processing', attempts: expectedAttempts }, data: { status: 'failed', leaseUntil: null } })
    if (!failed || failed.count !== 1) throw new Error('periodic_summary_stale_claim')
  }

  async latest(learnerRef: string, type: 'stage' | 'week' | 'month', range: PeriodicSummaryCalendarRange) {
    const row = await this.store.periodicLearningSummaryRange.findUnique({
      where: { learnerId_type_localStart_localEnd_timezone: { learnerId: this.learnerId(learnerRef), type, localStart: range.localStart, localEnd: range.localEnd, timezone: range.timezone } },
      include: { latestSummary: { include: { snapshots: true } } },
    })
    return row?.latestSummary ? this.summary(row.latestSummary) : null
  }

  async allocateSummaryRef() { return `periodic-learning-summary:${randomUUID()}` }

  async finalize(jobRef: string, summary: PeriodicSummary, event: PeriodicSummaryGeneratedEvent, expectedAttempts: number) {
    await this.store.$transaction(async tx => {
      const learnerId = this.learnerId(summary.learnerRef)
      const job = await tx.periodicLearningSummaryJob.findUnique({ where: { jobRef } })
      if (!job || job.status !== 'processing' || job.attempts !== expectedAttempts || job.correlationId !== summary.correlationId) throw new Error('periodic_summary_stale_claim')
      if (job.trigger === 'automatic_period' && !await this.eligibility.isEligible(summary.learnerRef)) {
        const cancelled = await tx.periodicLearningSummaryJob.updateMany?.({ where: { jobRef, status: 'processing', attempts: expectedAttempts }, data: { status: 'cancelled_ineligible', leaseUntil: null } })
        if (!cancelled || cancelled.count !== 1) throw new Error('periodic_summary_stale_claim')
        return
      }
      const committed = await this.committedFence.read(tx, summary.learnerRef)
      const range = await tx.periodicLearningSummaryRange.upsert({
        where: { learnerId_type_localStart_localEnd_timezone: { learnerId, type: summary.type, localStart: summary.startDate, localEnd: summary.endDate, timezone: summary.timezone } },
        create: { learnerId, type: summary.type, localStart: summary.startDate, localEnd: summary.endDate, timezone: summary.timezone },
        update: {},
      })
      await tx.$executeRawUnsafe?.('SELECT id FROM periodic_learning_summary_ranges WHERE id = $1 FOR UPDATE', range.id)
      const current = await tx.periodicLearningSummaryRange.findUnique({ where: { id: range.id }, include: { latestSummary: true } })
      if (!current || current.latestRevision !== summary.revision - 1
        || (summary.revisionOfRef ? current.latestSummary?.summaryRef !== summary.revisionOfRef : current.latestSummaryId !== null)) {
        throw new Error('periodic_summary_stale_revision')
      }
      const created = await tx.periodicLearningSummary.create({
        data: {
          summaryRef: summary.summaryRef, learnerId, rangeId: range.id, type: summary.type,
          periodStart: utc(event.periodStart), periodEnd: utc(event.periodEnd),
          localStart: summary.startDate, localEnd: summary.endDate, timezone: summary.timezone,
          sourceVersion: summary.sourceVersion, evidenceSetHash: summary.evidenceSetHash,
          generatedAt: utc(summary.generatedAt), status: summary.snapshots[0]?.status || 'insufficient_data',
          revision: summary.revision,
          ...(summary.revisionOfRef ? { revisionOf: { connect: { summaryRef: summary.revisionOfRef } } } : {}),
          contentHash: digest(summary),
          snapshots: { create: summary.snapshots.map(snapshot => ({
            audience: snapshot.audience, status: snapshot.status, payload: snapshot.payload, contentHash: digest(snapshot),
          })) },
        },
      })
      const advanced = await tx.periodicLearningSummaryRange.updateMany?.({
        where: { id: range.id, latestRevision: summary.revision - 1, latestSummaryId: current.latestSummaryId },
        data: { latestSummaryId: created.id, latestSourceVersion: summary.sourceVersion, latestRevision: summary.revision },
      })
      if (!advanced || advanced.count !== 1) throw new Error('periodic_summary_stale_revision')
      const completed = await tx.periodicLearningSummaryJob.updateMany?.({
        where: { jobRef, status: 'processing', attempts: expectedAttempts, correlationId: summary.correlationId },
        data: { status: 'completed', summaryId: created.id, sourceVersion: summary.sourceVersion, leaseUntil: null },
      })
      if (!completed || completed.count !== 1) throw new Error('periodic_summary_stale_claim')
      if (this.committedFence.isNewer(committed.sourceVersion, summary.sourceVersion, summary.learnerRef)) {
        const intents = (tx as any).periodicSummaryRefreshIntent
        if (!intents) throw new Error('periodic_summary_refresh_intent_store_missing')
        const existing = await intents.findUnique({ where: { rangeId: range.id } })
        if (existing) await intents.update({ where: { rangeId: range.id }, data: { requestedGeneration: { increment: 1 } } })
        else await intents.create({ data: { rangeId: range.id, requestedGeneration: 1, appliedGeneration: 0 } })
      }
      // A late-evidence generation becomes applied in this same transaction as
      // its immutable successor. If another event incremented requestedGeneration
      // while this job was running, only this claimed generation is advanced and
      // the newer generation remains pending.
      await this.applyRefreshGeneration(tx, job)
      const outbox = await tx.learningEventOutbox.createMany({ data: [learningEventOutboxData(toLearningEvent(event, summary))], skipDuplicates: true })
      if (outbox && outbox.count !== 1) throw new Error('periodic_summary_outbox_insert_failed')
    })
  }

  async listRecoverable(now: string) {
    const rows = await this.store.periodicLearningSummaryJob.findMany?.({
      where: { OR: [{ status: 'pending', availableAt: { lte: utc(now) } }, { status: 'processing', leaseUntil: { lte: utc(now) } }] },
      orderBy: [{ availableAt: 'asc' }, { id: 'asc' }], take: 100,
    }) || []
    return rows.map(row => this.job(row))
  }

  async requestRefresh(eventId: string, learnerRef: string, occurredAt: string) {
    const inbox = this.store.periodicSummaryRefreshEventInbox
    const intents = this.store.periodicSummaryRefreshIntent
    if (!inbox || !intents) throw new Error('periodic_summary_refresh_store_missing')
    await this.store.$transaction(async tx => {
      const inserted = await (tx as any).periodicSummaryRefreshEventInbox.createMany({ data: [{ eventId }], skipDuplicates: true })
      if (inserted.count !== 1) return
      const learnerId = this.learnerId(learnerRef)
      const ranges = await (tx as any).periodicLearningSummaryRange.findMany({
        where: { learnerId, summaries: { some: { periodStart: { lte: new Date(occurredAt) }, periodEnd: { gt: new Date(occurredAt) } } } },
      })
      for (const range of ranges) {
        const current = await (tx as any).periodicSummaryRefreshIntent.findUnique({ where: { rangeId: range.id } })
        if (current) await (tx as any).periodicSummaryRefreshIntent.update({ where: { rangeId: range.id }, data: { requestedGeneration: { increment: 1 } } })
        else await (tx as any).periodicSummaryRefreshIntent.create({ data: { rangeId: range.id, requestedGeneration: 1, appliedGeneration: 0 } })
      }
    })
  }

  async claimRefresh(now: string, leaseUntil: string, correlationId: string): Promise<ClaimedPeriodicSummaryRefresh | null> {
    return this.store.$transaction(async tx => {
      // Prisma cannot compare two fields in this predicate on every supported
      // client version. Pick deterministic candidates then perform the guarded
      // lease CAS below inside the same transaction.
      const candidates = await (tx as any).periodicSummaryRefreshIntent.findMany({
        where: { OR: [{ leaseUntil: null }, { leaseUntil: { lte: new Date(now) } }] },
        include: { range: { include: { latestSummary: true } } }, orderBy: { id: 'asc' }, take: 32,
      })
      const row = candidates.find((item: any) => item.requestedGeneration > item.appliedGeneration)
      if (!row) return null
      const leased = await (tx as any).periodicSummaryRefreshIntent.updateMany({
        where: { id: row.id, OR: [{ leaseUntil: null }, { leaseUntil: { lte: new Date(now) } }] },
        data: { claimedGeneration: row.requestedGeneration, leaseUntil: new Date(leaseUntil), attempts: { increment: 1 } },
      })
      if (leased.count !== 1) return null
      const latest = row.range?.latestSummary
      if (!latest) throw new Error('periodic_summary_refresh_range_missing_latest_summary')
      const range = {
        timezone: row.range.timezone, localStart: row.range.localStart, localEnd: row.range.localEnd,
        periodStart: new Date(latest.periodStart).toISOString(), periodEnd: new Date(latest.periodEnd).toISOString(),
        localDayCount: localDayCount(row.range.localStart, row.range.localEnd),
      }
      const intent = { rangeRef: `periodic-summary-range:${row.rangeId}`, learnerRef: `student:${row.range.learnerId}`, type: summaryType(latest.type), range, requestedGeneration: row.requestedGeneration, appliedGeneration: row.appliedGeneration, claimedGeneration: row.requestedGeneration }
      const businessKey = `${intent.rangeRef}:generation:${intent.claimedGeneration}`
      let job = await (tx as any).periodicLearningSummaryJob.findUnique({ where: { trigger_businessKey: { trigger: 'late_evidence', businessKey } } })
      if (!job) {
        const jobRef = `periodic-summary-job:${randomUUID()}`
        job = await (tx as any).periodicLearningSummaryJob.create({ data: {
          jobRef, learnerId: row.range.learnerId, idempotencyKey: businessKey, trigger: 'late_evidence', businessKey,
          requestFingerprint: digest({ trigger: 'late_evidence', businessKey }), type: latest.type, periodStart: new Date(range.periodStart), periodEnd: new Date(range.periodEnd),
          localStart: range.localStart, localEnd: range.localEnd, localDayCount: range.localDayCount, timezone: range.timezone,
          correlationId, status: 'pending', attempts: 0, availableAt: new Date(now),
        } })
      }
      return { intent, job: this.job(job) }
    })
  }

  async cancelIneligible(jobRef: string) {
    await this.store.periodicLearningSummaryJob.update?.({ where: { jobRef }, data: { status: 'cancelled_ineligible', leaseUntil: null } })
  }

  async reconcileAutomation(input: { now: string; timezone: string; policyVersion: number; eligibleLearnerRefs: string[] }) {
    const state = this.store.periodicSummaryAutomationState
    const cursors = this.store.periodicSummaryAutomationCursor
    if (!state || !cursors) throw new Error('periodic_summary_automation_store_missing')
    await this.store.$transaction(async tx => {
      await (tx as any).periodicSummaryAutomationState.upsert({ where: { id: 1 }, create: { id: 1, automationActivatedAt: new Date(input.now), policyVersion: input.policyVersion }, update: {} })
      const ids = input.eligibleLearnerRefs.map(ref => this.learnerId(ref))
      await (tx as any).periodicSummaryAutomationCursor.updateMany({ where: { status: 'active', ...(ids.length ? { learnerId: { notIn: ids } } : {}) }, data: { status: 'paused', leaseUntil: null } })
      for (const learnerId of ids) for (const periodType of ['week', 'month']) {
        const existing = await (tx as any).periodicSummaryAutomationCursor.findUnique({ where: { learnerId_periodType_timezone: { learnerId, periodType, timezone: input.timezone } } })
        if (!existing) {
          const stateRow = await (tx as any).periodicSummaryAutomationState.findUnique({ where: { id: 1 } })
          const activatedAt = new Date(stateRow?.automationActivatedAt ?? input.now)
          const observedAt = new Date(input.now)
          const cursorAfter = activatedAt.getTime() > observedAt.getTime() ? activatedAt : observedAt
          await (tx as any).periodicSummaryAutomationCursor.create({ data: { learnerId, periodType, timezone: input.timezone, status: 'active', firstObservedEligibleAt: observedAt, cursorAfter } })
        } else if (existing.status === 'paused') {
          const resumedObservedAt = new Date(input.now)
          await (tx as any).periodicSummaryAutomationCursor.update({ where: { id: existing.id }, data: { status: 'active', firstObservedEligibleAt: resumedObservedAt, cursorAfter: resumedObservedAt, leaseUntil: null } })
        }
      }
    })
  }

  async claimAutomation(now: string, leaseUntil: string) {
    return this.store.$transaction(async tx => {
      const row = await (tx as any).periodicSummaryAutomationCursor.findFirst({ where: { status: 'active', OR: [{ leaseUntil: null }, { leaseUntil: { lte: new Date(now) } }] }, orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }] })
      if (!row) return null
      const claimed = await (tx as any).periodicSummaryAutomationCursor.updateMany({ where: { id: row.id, status: 'active', OR: [{ leaseUntil: null }, { leaseUntil: { lte: new Date(now) } }] }, data: { leaseUntil: new Date(leaseUntil), attempts: { increment: 1 } } })
      if (claimed.count !== 1) return null
      return { learnerRef: `student:${row.learnerId}`, type: row.periodType as 'week' | 'month', timezone: row.timezone, cursorAfter: new Date(row.cursorAfter).toISOString(), leaseUntil }
    })
  }

  async releaseAutomation(input: PeriodicSummaryAutomationCursor) {
    const cursors = this.store.periodicSummaryAutomationCursor
    if (!cursors) throw new Error('periodic_summary_automation_store_missing')
    await cursors.updateMany({ where: { learnerId: this.learnerId(input.learnerRef), periodType: input.type, timezone: input.timezone, cursorAfter: new Date(input.cursorAfter), leaseUntil: new Date(input.leaseUntil) }, data: { leaseUntil: null } })
  }

  async createAutomaticPeriodJob(input: { cursor: PeriodicSummaryAutomationCursor; job: PeriodicSummaryJob }): Promise<PeriodicSummaryJob> {
    return this.store.$transaction(async tx => {
      const learnerId = this.learnerId(input.cursor.learnerRef)
      const cursor = await (tx as any).periodicSummaryAutomationCursor.findUnique({ where: { learnerId_periodType_timezone: { learnerId, periodType: input.cursor.type, timezone: input.cursor.timezone } } })
      if (!cursor || cursor.status !== 'active' || new Date(cursor.cursorAfter).toISOString() !== input.cursor.cursorAfter || !cursor.leaseUntil || new Date(cursor.leaseUntil).toISOString() !== input.cursor.leaseUntil) {
        throw new Error('periodic_summary_automation_cursor_stale')
      }
      let job = await (tx as any).periodicLearningSummaryJob.findUnique({ where: { learnerId_idempotencyKey: { learnerId, idempotencyKey: input.job.idempotencyKey } } })
      if (!job) {
        job = await (tx as any).periodicLearningSummaryJob.create({ data: {
          jobRef: input.job.jobRef, learnerId, idempotencyKey: input.job.idempotencyKey, trigger: 'automatic_period', businessKey: input.job.businessKey,
          requestFingerprint: input.job.fingerprint, type: input.job.summaryType, periodStart: new Date(input.job.range.periodStart), periodEnd: new Date(input.job.range.periodEnd),
          localStart: input.job.range.localStart, localEnd: input.job.range.localEnd, localDayCount: input.job.range.localDayCount, timezone: input.job.range.timezone,
          correlationId: input.job.correlationId, status: 'pending', attempts: 0, availableAt: new Date(),
        } })
      }
      await (tx as any).periodicSummaryAutomationCursor.update({ where: { id: cursor.id }, data: { cursorAfter: new Date(input.job.range.periodEnd), nextLocalStart: input.job.range.localStart, nextLocalEnd: input.job.range.localEnd, leaseUntil: null } })
      return this.job(job)
    })
  }

  private learnerId(ref: string) { const id = readCanonicalNumericLearningRef(ref, 'student'); if (!id) throw new Error('invalid_periodic_summary_learner'); return id }
  private async applyRefreshGeneration(tx: Store, job: any): Promise<void> {
    if (job?.trigger !== 'late_evidence' || !job.businessKey) return
    const refresh = parseRefreshBusinessKey(job.businessKey)
    if (!refresh) throw new Error('periodic_summary_refresh_business_key_invalid')
    const applied = await (tx as any).periodicSummaryRefreshIntent?.updateMany({
      where: { rangeId: refresh.rangeId, claimedGeneration: refresh.generation },
      data: { appliedGeneration: refresh.generation, claimedGeneration: null, leaseUntil: null },
    })
    if (!applied || applied.count !== 1) throw new Error('periodic_summary_refresh_claim_lost')
  }
  private job(row: any): PeriodicSummaryJob {
    return { jobRef: row.jobRef, learnerRef: `student:${row.learnerId}`, idempotencyKey: row.idempotencyKey, fingerprint: row.requestFingerprint, summaryType: summaryType(row.type), ...(row.trigger ? { trigger: row.trigger } : {}), ...(row.businessKey ? { businessKey: row.businessKey } : {}), startDate: row.localStart, endDate: row.localEnd, range: { timezone: row.timezone, localStart: row.localStart, localEnd: row.localEnd, periodStart: new Date(row.periodStart).toISOString(), periodEnd: new Date(row.periodEnd).toISOString(), localDayCount: row.localDayCount }, correlationId: row.correlationId, status: row.status, ...(row.sourceVersion ? { sourceVersion: row.sourceVersion } : {}), attempts: row.attempts, ...(row.leaseUntil ? { leaseUntil: new Date(row.leaseUntil).toISOString() } : {}), ...(row.summary?.summaryRef ? { summaryRef: row.summary.summaryRef } : {}) }
  }
  private summary(row: any): PeriodicSummary { return { summaryRef: row.summaryRef, learnerRef: `student:${row.learnerId}`, startDate: row.localStart, endDate: row.localEnd, timezone: row.timezone, type: summaryType(row.type), sourceVersion: row.sourceVersion, evidenceSetHash: row.evidenceSetHash, revision: row.revision, ...(row.revisionOf?.summaryRef ? { revisionOfRef: row.revisionOf.summaryRef } : {}), generatedAt: new Date(row.generatedAt).toISOString(), correlationId: row.jobs?.[0]?.correlationId || '', snapshots: (row.snapshots || []).map((item: any) => ({ audience: item.audience, status: item.status, payload: item.payload })) } }
}

function digest(value: unknown) { return createHash('sha256').update(JSON.stringify(value)).digest('hex') }
function parseRefreshBusinessKey(value: string): { rangeId: number; generation: number } | null {
  const match = /^periodic-summary-range:(\d+):generation:(\d+)$/.exec(value)
  if (!match) return null
  return { rangeId: Number(match[1]), generation: Number(match[2]) }
}
function localDayCount(start: string, end: string): number {
  const from = Date.parse(`${start}T00:00:00.000Z`)
  const through = Date.parse(`${end}T00:00:00.000Z`)
  if (!Number.isFinite(from) || !Number.isFinite(through) || through < from) throw new Error('periodic_summary_refresh_range_invalid')
  return Math.floor((through - from) / 86_400_000) + 1
}
function summaryType(value: unknown): 'stage' | 'week' | 'month' {
  if (value === 'stage' || value === 'week' || value === 'month') return value
  throw new Error('invalid_periodic_summary_type')
}
function utc(value: string) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value) throw new Error('invalid_periodic_summary_utc')
  return date
}
function toLearningEvent(event: PeriodicSummaryGeneratedEvent, summary: PeriodicSummary) {
  return { eventId: `periodic-learning-summary-generated:${summary.summaryRef}`, eventType: event.type, aggregateRef: summary.summaryRef, stateVersion: summary.revision, correlationId: event.correlationId, occurredAt: summary.generatedAt, payload: { schemaVersion: 1, summaryRef: event.summaryRef, learnerRef: event.learnerRef, type: event.typeName, periodStart: event.periodStart, periodEnd: event.periodEnd, timezone: event.timezone, sourceVersion: event.sourceVersion, revision: event.revision, status: event.status } } as const
}

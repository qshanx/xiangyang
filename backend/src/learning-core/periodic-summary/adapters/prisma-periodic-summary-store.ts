import { createHash, randomUUID } from 'node:crypto'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import { learningEventOutboxData } from '../../events/implementation/learning-event-outbox'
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
  periodicLearningSummaryRange: { upsert(args: unknown): Promise<any>; findUnique(args: unknown): Promise<any>; findMany?(args: unknown): Promise<any[]>; update(args: unknown): Promise<any> }
  periodicLearningSummary: { create(args: unknown): Promise<any> }
  learningEventOutbox: { createMany(args: unknown): Promise<{ count: number }> }
}

/** Prisma is private to this adapter. Every successful finalization is one DB transaction. */
export class PrismaPeriodicSummaryStore implements PeriodicSummaryStore {
  constructor(private readonly store: Store) {}

  async findJobByIdempotency(learnerRef: string, idempotencyKey: string) {
    const learnerId = this.learnerId(learnerRef)
    const row = await this.store.periodicLearningSummaryJob.findUnique({
      where: { learnerId_idempotencyKey: { learnerId, idempotencyKey } },
    })
    return row ? this.job(row) : null
  }

  async findJob(jobRef: string) {
    const row = await this.store.periodicLearningSummaryJob.findUnique({ where: { jobRef } })
    return row ? this.job(row) : null
  }

  async createJob(job: PeriodicSummaryJob) {
    const learnerId = this.learnerId(job.learnerRef)
    await this.store.periodicLearningSummaryJob.create?.({
      data: {
        jobRef: job.jobRef, learnerId, idempotencyKey: job.idempotencyKey,
        requestFingerprint: job.fingerprint, type: 'stage', periodStart: new Date(job.range.periodStart), periodEnd: new Date(job.range.periodEnd), localStart: job.range.localStart,
        localEnd: job.range.localEnd, localDayCount: job.range.localDayCount, timezone: job.range.timezone, correlationId: job.correlationId, status: job.status,
        attempts: job.attempts, availableAt: new Date(),
      },
    })
  }

  async claim(jobRef: string, now: string, leaseUntil: string) {
    return this.store.$transaction(async tx => {
      await tx.$executeRawUnsafe?.('SELECT id FROM periodic_learning_summary_jobs WHERE job_ref = $1 FOR UPDATE', jobRef)
      const row = await tx.periodicLearningSummaryJob.findUnique({ where: { jobRef } })
      if (!row || row.status === 'completed' || row.status === 'failed' || (row.status === 'processing' && row.leaseUntil && new Date(row.leaseUntil).getTime() > Date.parse(now))) return null
      const updated = await tx.periodicLearningSummaryJob.update?.({
        where: { jobRef },
        data: { status: 'processing', attempts: { increment: 1 }, leaseUntil: new Date(leaseUntil) },
      })
      return this.job(updated || { ...row, status: 'processing', attempts: row.attempts + 1, leaseUntil })
    })
  }

  async complete(jobRef: string, summary: PeriodicSummary) {
    await this.store.periodicLearningSummaryJob.update?.({
      where: { jobRef },
      data: { status: 'completed', summary: { connect: { summaryRef: summary.summaryRef } }, sourceVersion: summary.sourceVersion, leaseUntil: null },
    })
  }

  async fail(jobRef: string) {
    await this.store.periodicLearningSummaryJob.update?.({ where: { jobRef }, data: { status: 'failed', leaseUntil: null } })
  }

  async latest(learnerRef: string, range: PeriodicSummaryCalendarRange) {
    const row = await this.store.periodicLearningSummaryRange.findUnique({
      where: { learnerId_type_localStart_localEnd_timezone: { learnerId: this.learnerId(learnerRef), type: 'stage', localStart: range.localStart, localEnd: range.localEnd, timezone: range.timezone } },
      include: { latestSummary: { include: { snapshots: true } } },
    })
    return row?.latestSummary ? this.summary(row.latestSummary) : null
  }

  async allocateSummaryRef() { return `periodic-learning-summary:${randomUUID()}` }

  async finalize(jobRef: string, summary: PeriodicSummary, event: PeriodicSummaryGeneratedEvent) {
    await this.store.$transaction(async tx => {
      const learnerId = this.learnerId(summary.learnerRef)
      const range = await tx.periodicLearningSummaryRange.upsert({
        where: { learnerId_type_localStart_localEnd_timezone: { learnerId, type: 'stage', localStart: summary.startDate, localEnd: summary.endDate, timezone: summary.timezone } },
        create: { learnerId, type: 'stage', localStart: summary.startDate, localEnd: summary.endDate, timezone: summary.timezone },
        update: {},
      })
      await tx.$executeRawUnsafe?.(
        'SELECT id FROM periodic_learning_summary_ranges WHERE id = $1 FOR UPDATE',
        range.id,
      )
      // Re-read inside the transaction after the logical root exists. The DB unique root
      // serializes competing workers; immutable summaries are never overwritten.
      await tx.periodicLearningSummaryRange.findUnique({ where: { id: range.id }, include: { latestSummary: true } })
      const created = await tx.periodicLearningSummary.create({
        data: {
          summaryRef: summary.summaryRef, learnerId, rangeId: range.id, type: 'stage',
          periodStart: new Date(event.periodStart), periodEnd: new Date(event.periodEnd),
          localStart: summary.startDate, localEnd: summary.endDate, timezone: summary.timezone,
          sourceVersion: summary.sourceVersion, evidenceSetHash: summary.evidenceSetHash,
          generatedAt: new Date(summary.generatedAt), status: summary.snapshots[0]?.status || 'insufficient_data',
          revision: summary.revision,
          ...(summary.revisionOfRef ? { revisionOf: { connect: { summaryRef: summary.revisionOfRef } } } : {}),
          contentHash: digest(summary),
          snapshots: { create: summary.snapshots.map(snapshot => ({
            audience: snapshot.audience, status: snapshot.status, payload: snapshot.payload, contentHash: digest(snapshot),
          })) },
        },
      })
      await tx.periodicLearningSummaryRange.update({
        where: { id: range.id },
        data: { latestSummaryId: created.id, latestSourceVersion: summary.sourceVersion, latestRevision: summary.revision },
      })
      await tx.periodicLearningSummaryJob.update?.({
        where: { jobRef },
        data: { status: 'completed', summaryId: created.id, sourceVersion: summary.sourceVersion, leaseUntil: null },
      })
      const outbox = await tx.learningEventOutbox.createMany({ data: [learningEventOutboxData(toLearningEvent(event, summary))], skipDuplicates: true })
      if (outbox && outbox.count !== 1) throw new Error('periodic_summary_outbox_insert_failed')
    })
  }

  async listRecoverable(now: string) {
    const rows = await this.store.periodicLearningSummaryJob.findMany?.({
      where: { OR: [{ status: 'pending', availableAt: { lte: new Date(now) } }, { status: 'processing', leaseUntil: { lte: new Date(now) } }] },
      orderBy: [{ availableAt: 'asc' }, { id: 'asc' }], take: 100,
    }) || []
    return rows.map(row => this.job(row))
  }

  private learnerId(ref: string) { const id = readCanonicalNumericLearningRef(ref, 'student'); if (!id) throw new Error('invalid_periodic_summary_learner'); return id }
  private job(row: any): PeriodicSummaryJob {
    return { jobRef: row.jobRef, learnerRef: `student:${row.learnerId}`, idempotencyKey: row.idempotencyKey, fingerprint: row.requestFingerprint, startDate: row.localStart, endDate: row.localEnd, range: { timezone: row.timezone, localStart: row.localStart, localEnd: row.localEnd, periodStart: new Date(row.periodStart).toISOString(), periodEnd: new Date(row.periodEnd).toISOString(), localDayCount: row.localDayCount }, correlationId: row.correlationId, status: row.status, ...(row.sourceVersion ? { sourceVersion: row.sourceVersion } : {}), attempts: row.attempts, ...(row.leaseUntil ? { leaseUntil: new Date(row.leaseUntil).toISOString() } : {}), ...(row.summary?.summaryRef ? { summaryRef: row.summary.summaryRef } : {}) }
  }
  private summary(row: any): PeriodicSummary { return { summaryRef: row.summaryRef, learnerRef: `student:${row.learnerId}`, startDate: row.localStart, endDate: row.localEnd, timezone: row.timezone, sourceVersion: row.sourceVersion, evidenceSetHash: row.evidenceSetHash, revision: row.revision, ...(row.revisionOf?.summaryRef ? { revisionOfRef: row.revisionOf.summaryRef } : {}), generatedAt: new Date(row.generatedAt).toISOString(), correlationId: row.jobs?.[0]?.correlationId || '', snapshots: (row.snapshots || []).map((item: any) => ({ audience: item.audience, status: item.status, payload: item.payload })) } }
}

function digest(value: unknown) { return createHash('sha256').update(JSON.stringify(value)).digest('hex') }
function toLearningEvent(event: PeriodicSummaryGeneratedEvent, summary: PeriodicSummary) {
  return { eventId: `periodic-learning-summary-generated:${summary.summaryRef}`, eventType: event.type, aggregateRef: summary.summaryRef, stateVersion: summary.revision, correlationId: event.correlationId, occurredAt: summary.generatedAt, payload: { schemaVersion: 1, summaryRef: event.summaryRef, learnerRef: event.learnerRef, type: event.typeName, periodStart: event.periodStart, periodEnd: event.periodEnd, timezone: event.timezone, sourceVersion: event.sourceVersion, revision: event.revision, status: event.status } } as const
}

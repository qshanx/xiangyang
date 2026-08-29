import type { PeriodicSummary, PeriodicSummaryCalendarRange, PeriodicSummaryGeneratedEvent, PeriodicSummaryJob, PeriodicSummaryStore } from '../implementation/periodic-summary-ports'

export class InMemoryPeriodicSummaryStore implements PeriodicSummaryStore {
  private readonly jobs = new Map<string, PeriodicSummaryJob>()
  private readonly summaries: PeriodicSummary[] = []
  private sequence = 0

  async findJobByIdempotency(learnerRef: string, idempotencyKey: string) {
    return [...this.jobs.values()].find(job => job.learnerRef === learnerRef && job.idempotencyKey === idempotencyKey) ?? null
  }
  async findJob(jobRef: string) { return this.jobs.get(jobRef) ?? null }
  async createJob(job: PeriodicSummaryJob) {
    if (await this.findJobByIdempotency(job.learnerRef, job.idempotencyKey)) throw new Error('periodic_summary_duplicate_job')
    this.jobs.set(job.jobRef, { ...job })
  }
  async claim(jobRef: string, now: string, leaseUntil: string) {
    const job = this.jobs.get(jobRef)
    if (!job || job.status === 'completed' || job.status === 'failed' || (job.status === 'processing' && job.leaseUntil && job.leaseUntil > now)) return null
    const claimed = { ...job, status: 'processing' as const, attempts: job.attempts + 1, leaseUntil }
    this.jobs.set(jobRef, claimed)
    return claimed
  }
  async complete(jobRef: string, summary: PeriodicSummary, expectedAttempts: number) {
    const job = this.jobs.get(jobRef); if (!job) throw new Error('periodic_summary_missing_job')
    if (job.status !== 'processing' || job.attempts !== expectedAttempts) throw new Error('periodic_summary_stale_claim')
    this.jobs.set(jobRef, { ...job, status: 'completed', summaryRef: summary.summaryRef, sourceVersion: summary.sourceVersion, leaseUntil: undefined })
  }
  async fail(jobRef: string, expectedAttempts: number) {
    const job = this.jobs.get(jobRef); if (!job) throw new Error('periodic_summary_missing_job')
    if (job.status !== 'processing' || job.attempts !== expectedAttempts) throw new Error('periodic_summary_stale_claim')
    this.jobs.set(jobRef, { ...job, status: 'failed', leaseUntil: undefined })
  }
  async latest(learnerRef: string, range: PeriodicSummaryCalendarRange) {
    return this.summaries.filter(item => item.learnerRef === learnerRef && item.startDate === range.localStart && item.endDate === range.localEnd && item.timezone === range.timezone).sort((a, b) => b.revision - a.revision)[0] ?? null
  }
  async allocateSummaryRef() { this.sequence += 1; return `periodic-learning-summary:${this.sequence}` }
  async finalize(jobRef: string, summary: PeriodicSummary, _event: PeriodicSummaryGeneratedEvent, expectedAttempts: number) {
    const job = this.jobs.get(jobRef); if (!job) throw new Error('periodic_summary_missing_job')
    if (job.status !== 'processing' || job.attempts !== expectedAttempts) throw new Error('periodic_summary_stale_claim')
    // The production adapter writes summary, three snapshots, completion and Outbox in one transaction.
    this.summaries.push(structuredClone(summary))
    this.jobs.set(jobRef, { ...job, status: 'completed', summaryRef: summary.summaryRef, sourceVersion: summary.sourceVersion, leaseUntil: undefined })
  }
  async listRecoverable(now: string) { return [...this.jobs.values()].filter(job => job.status === 'pending' || (job.status === 'processing' && !!job.leaseUntil && job.leaseUntil <= now)) }
}

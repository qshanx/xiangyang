import type { ClaimedPeriodicSummaryRefresh, PeriodicSummary, PeriodicSummaryAutomationCursor, PeriodicSummaryCalendarRange, PeriodicSummaryGeneratedEvent, PeriodicSummaryJob, PeriodicSummaryStore } from '../implementation/periodic-summary-ports'

export class InMemoryPeriodicSummaryStore implements PeriodicSummaryStore {
  private readonly jobs = new Map<string, PeriodicSummaryJob>()
  private readonly summaries: PeriodicSummary[] = []
  private sequence = 0
  private readonly refreshes = new Map<string, { intent: any; eventIds: Set<string> }>()
  private readonly automation = new Map<string, { learnerRef: string; type: 'week' | 'month'; timezone: string; status: 'active' | 'paused'; firstObservedEligibleAt: string; cursorAfter: string; nextLocalStart?: string; nextLocalEnd?: string; leaseUntil?: string; order: number }>()
  private automationOrder = 0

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
    this.applyRefreshGeneration(job)
  }
  async fail(jobRef: string, expectedAttempts: number) {
    const job = this.jobs.get(jobRef); if (!job) throw new Error('periodic_summary_missing_job')
    if (job.status !== 'processing' || job.attempts !== expectedAttempts) throw new Error('periodic_summary_stale_claim')
    this.jobs.set(jobRef, { ...job, status: 'failed', leaseUntil: undefined })
  }
  async latest(learnerRef: string, type: 'stage' | 'week' | 'month', range: PeriodicSummaryCalendarRange) {
    return this.summaries.filter(item => item.learnerRef === learnerRef && item.type === type && item.startDate === range.localStart && item.endDate === range.localEnd && item.timezone === range.timezone).sort((a, b) => b.revision - a.revision)[0] ?? null
  }
  async allocateSummaryRef() { this.sequence += 1; return `periodic-learning-summary:${this.sequence}` }
  async finalize(jobRef: string, summary: PeriodicSummary, _event: PeriodicSummaryGeneratedEvent, expectedAttempts: number) {
    const job = this.jobs.get(jobRef); if (!job) throw new Error('periodic_summary_missing_job')
    if (job.status !== 'processing' || job.attempts !== expectedAttempts) throw new Error('periodic_summary_stale_claim')
    // The production adapter writes summary, three snapshots, completion and Outbox in one transaction.
    this.summaries.push(structuredClone(summary))
    this.jobs.set(jobRef, { ...job, status: 'completed', summaryRef: summary.summaryRef, sourceVersion: summary.sourceVersion, leaseUntil: undefined })
    this.applyRefreshGeneration(job)
  }
  async listRecoverable(now: string) { return [...this.jobs.values()].filter(job => job.status === 'pending' || (job.status === 'processing' && !!job.leaseUntil && job.leaseUntil <= now)) }
  async requestRefresh(eventId: string, learnerRef: string, occurredAt: string) {
    for (const summary of this.summaries.filter(item => item.learnerRef === learnerRef && item.generatedAt >= '')) {
      const period = this.jobs.get([...this.jobs.values()].find(job => job.summaryRef === summary.summaryRef)?.jobRef || '')
      if (!period || occurredAt < period.range.periodStart || occurredAt >= period.range.periodEnd) continue
      const rangeRef = this.rangeRef(learnerRef, period.range, period.summaryType)
      const current = this.refreshes.get(rangeRef) || { intent: { rangeRef, learnerRef, type: period.summaryType, range: period.range, requestedGeneration: 0, appliedGeneration: 0 }, eventIds: new Set<string>() }
      if (!current.eventIds.has(eventId)) { current.eventIds.add(eventId); current.intent.requestedGeneration += 1 }
      this.refreshes.set(rangeRef, current)
    }
  }
  async claimRefresh(_now: string, _leaseUntil: string, correlationId: string): Promise<ClaimedPeriodicSummaryRefresh | null> {
    for (const { intent } of this.refreshes.values()) {
      if (intent.requestedGeneration > intent.appliedGeneration && intent.claimedGeneration === undefined) {
        intent.claimedGeneration = intent.requestedGeneration
        const businessKey = `${intent.rangeRef}:generation:${intent.claimedGeneration}`
        let job = [...this.jobs.values()].find(item => item.trigger === 'late_evidence' && item.businessKey === businessKey)
        if (!job) {
          job = { jobRef: `periodic-summary-job:late:${++this.sequence}`, learnerRef: intent.learnerRef, idempotencyKey: businessKey, fingerprint: businessKey, trigger: 'late_evidence', businessKey, summaryType: intent.type, startDate: intent.range.localStart, endDate: intent.range.localEnd, range: intent.range, correlationId, status: 'pending', attempts: 0 }
          this.jobs.set(job.jobRef, job)
        }
        return { intent: structuredClone(intent), job: structuredClone(job) }
      }
    }
    return null
  }
  async cancelIneligible(jobRef: string) {
    const job = this.jobs.get(jobRef); if (!job) throw new Error('periodic_summary_missing_job')
    this.jobs.set(jobRef, { ...job, status: 'cancelled_ineligible' as any, leaseUntil: undefined })
  }
  async reconcileAutomation(input: { now: string; timezone: string; policyVersion: number; eligibleLearnerRefs: string[] }) {
    const eligible = new Set(input.eligibleLearnerRefs)
    for (const cursor of this.automation.values()) if (!eligible.has(cursor.learnerRef)) cursor.status = 'paused'
    for (const learnerRef of eligible) for (const type of ['week', 'month'] as const) {
      const key = `${learnerRef}:${type}:${input.timezone}`
      const current = this.automation.get(key)
      if (current) { if (current.status === 'paused') { current.status = 'active'; current.firstObservedEligibleAt = input.now; current.cursorAfter = input.now; current.leaseUntil = undefined; current.order = ++this.automationOrder }; continue }
      this.automation.set(key, { learnerRef, type, timezone: input.timezone, status: 'active', firstObservedEligibleAt: input.now, cursorAfter: input.now, order: ++this.automationOrder })
    }
  }
  async claimAutomation(now: string, leaseUntil: string) {
    for (const cursor of [...this.automation.values()].sort((a, b) => a.order - b.order)) if (cursor.status === 'active' && (!cursor.leaseUntil || cursor.leaseUntil <= now)) {
      cursor.leaseUntil = leaseUntil
      cursor.order = ++this.automationOrder
      return { learnerRef: cursor.learnerRef, type: cursor.type, timezone: cursor.timezone, cursorAfter: cursor.cursorAfter, leaseUntil }
    }
    return null
  }
  async releaseAutomation(input: PeriodicSummaryAutomationCursor) {
    const cursor = this.automation.get(`${input.learnerRef}:${input.type}:${input.timezone}`)
    if (cursor && cursor.cursorAfter === input.cursorAfter && cursor.leaseUntil === input.leaseUntil) { cursor.leaseUntil = undefined; cursor.order = ++this.automationOrder }
  }
  async createAutomaticPeriodJob(input: { cursor: PeriodicSummaryAutomationCursor; job: PeriodicSummaryJob }) {
    const cursor = this.automation.get(`${input.cursor.learnerRef}:${input.cursor.type}:${input.cursor.timezone}`)
    if (!cursor || cursor.cursorAfter !== input.cursor.cursorAfter || cursor.leaseUntil !== input.cursor.leaseUntil) throw new Error('periodic_summary_automation_cursor_stale')
    const existing = await this.findJobByIdempotency(input.job.learnerRef, input.job.idempotencyKey)
    if (!existing) this.jobs.set(input.job.jobRef, { ...input.job })
    cursor.cursorAfter = input.job.range.periodEnd
    cursor.nextLocalStart = input.job.range.localStart
    cursor.nextLocalEnd = input.job.range.localEnd
    cursor.leaseUntil = undefined
    cursor.order = ++this.automationOrder
    return existing ?? input.job
  }
  private applyRefreshGeneration(job: PeriodicSummaryJob) {
    if (job.trigger !== 'late_evidence' || !job.businessKey) return
    const match = /^(.+):generation:(\d+)$/.exec(job.businessKey)
    const current = match ? this.refreshes.get(match[1]) : undefined
    if (current && current.intent.claimedGeneration === Number(match?.[2])) {
      current.intent.appliedGeneration = Number(match?.[2])
      current.intent.claimedGeneration = undefined
    }
  }
  private rangeRef(learnerRef: string, range: PeriodicSummaryCalendarRange, type: 'stage' | 'week' | 'month') { return `${learnerRef}:${type}:${range.localStart}:${range.localEnd}:${range.timezone}` }
}

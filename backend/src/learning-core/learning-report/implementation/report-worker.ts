import type { ReportContent } from '../public/v1/learning-report.interface'
import type { PrismaReportStore, ClaimedReportJob, ReportFile } from '../adapters/prisma-report-store'

export function canPublish(baseVersion: number, publishedVersion: number): boolean {
  return baseVersion === publishedVersion
}

/** Each run takes a DB lease. Process restarts recover by claiming expired leases. */
export class ReportWorker {
  constructor(
    private readonly store: Pick<PrismaReportStore, 'claim' | 'heartbeat' | 'rendering' | 'publish' | 'fail' | 'loadCandidate' | 'freezeCandidate'>,
    private readonly generate: (job: ClaimedReportJob) => Promise<ReportContent>,
    private readonly makeFile: (content: ReportContent, job: ClaimedReportJob) => Promise<ReportFile>,
  ) {}

  async runOnce(): Promise<boolean> {
    const job = await this.store.claim()
    if (!job) return false
    let lostLease = false
    let heartbeatPending: Promise<void> | undefined
    const timer = setInterval(() => {
      if (heartbeatPending) return
      heartbeatPending = this.store.heartbeat(job).then(ok => { if (!ok) lostLease = true }, () => { lostLease = true })
        .finally(() => { heartbeatPending = undefined })
    }, 20000)
    timer.unref()
    try {
      const candidate = await this.store.loadCandidate(job)
      const content = candidate ?? await this.generate(job)
      if (!candidate) await this.store.freezeCandidate(job, content)
      if (lostLease) throw new Error('report_lease_lost')
      await this.store.rendering(job)
      // makeFile resolves only after the private artifact has been stored and verified.
      const file = await this.makeFile(content, job)
      if (lostLease) throw new Error('report_lease_lost')
      await this.store.publish(job, content, file)
    } catch (error) {
      const code = error instanceof Error && ['report_source_snapshot_missing', 'report_source_changed'].includes(error.message) ? error.message : 'report_generation_failed'
      await this.store.fail(job, code)
    } finally {
      clearInterval(timer)
      await heartbeatPending
    }
    return true
  }
}

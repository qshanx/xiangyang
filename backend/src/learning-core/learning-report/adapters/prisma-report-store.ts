import { Prisma, PrismaClient, LearningReportJob as JobRow } from '@prisma/client'
import type { GenerateRequest, ReportContent, ReportJob, ReportVersion } from '../public/v1/learning-report.interface'
import { parseReportContent } from '../implementation/report-content'
import { canPublish } from '../implementation/report-worker'

type Transaction = Prisma.TransactionClient
export type ReportFile = { fileKey: string; contentHash: string }
export type ClaimedReportJob = JobRow & { input: GenerateRequest; sourceMessageIds: number[] }
const active = ['collecting', 'rendering']
const dto = (row: JobRow): ReportJob => ({ id: row.id, reportId: row.reportId, requestedVersion: row.requestedVersion,
  status: row.status as ReportJob['status'], errorCode: row.errorCode })

export class PrismaReportStore {
  constructor(private readonly db: PrismaClient) {}

  private async lockLearner(tx: Transaction, learnerId: number) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(936, ${learnerId}::integer)`
  }
  private async lockReport(tx: Transaction, reportId: string) {
    await tx.$queryRaw`SELECT id FROM learning_reports WHERE id = ${reportId}::uuid FOR UPDATE`
  }

  async request(input: GenerateRequest, fingerprint: string): Promise<ReportJob> {
    return this.db.$transaction(async tx => {
      const learnerId = input.actor.userId
      await this.lockLearner(tx, learnerId)
      const existing = await tx.learningReportJob.findFirst({ where: { learnerId, OR: [{ requestKey: input.requestKey }, { retryKeys: { has: input.requestKey } }] } })
      if (existing) {
        if (existing.requestKey !== input.requestKey || existing.fingerprint !== fingerprint) throw new Error('idempotency_conflict')
        return dto(existing)
      }
      const session = await tx.chatSession.findFirst({ where: { id: input.scope.sessionId, userId: learnerId, status: 1 } })
      const message = await tx.chatMessage.findFirst({ where: { id: input.requestMessageId, sessionId: input.scope.sessionId, role: 'user' } })
      if (!session || !message) throw new Error('report_source_forbidden')
      if (input.scope.cutoffSequence > message.sequence) throw new Error('report_source_cutoff_invalid')
      let report
      if (input.reportId) {
        await this.lockReport(tx, input.reportId)
        report = await tx.learningReport.findFirst({ where: { id: input.reportId, learnerId, sessionId: input.scope.sessionId } })
        if (!report) throw new Error('report_not_found')
        if (await tx.learningReportJob.count({ where: { reportId: report.id, status: { in: active } } })) throw new Error('report_busy')
        if (!canPublish(input.baseVersion!, report.publishedVersion)) throw new Error('report_version_conflict')
      } else {
        report = await tx.learningReport.create({ data: { learnerId, sessionId: input.scope.sessionId } })
      }
      const last = await tx.learningReportVersion.aggregate({ where: { reportId: report.id }, _max: { version: true } })
      const version = (last._max.version ?? 0) + 1
      const messages = await tx.chatMessage.findMany({ where: { sessionId: input.scope.sessionId, sequence: { lte: input.scope.cutoffSequence },
        role: { in: ['user', 'assistant'] }, OR: [{ contentType: null }, { NOT: { contentType: { startsWith: 'process_' } } }],
        createdAt: { ...(input.scope.from ? { gte: new Date(input.scope.from) } : {}), ...(input.scope.to ? { lte: new Date(input.scope.to) } : {}) } }, orderBy: { sequence: 'asc' }, select: { id: true } })
      await tx.learningReportVersion.create({ data: { reportId: report.id, version, scope: input.scope as Prisma.InputJsonValue, sourceMessageIds: messages.map(row => row.id) } })
      return dto(await tx.learningReportJob.create({ data: { reportId: report.id, learnerId, requestKey: input.requestKey, fingerprint,
        request: input as unknown as Prisma.InputJsonValue, baseVersion: report.publishedVersion, requestedVersion: version } }))
    })
  }

  async job(learnerId: number, jobId: string): Promise<ReportJob> {
    const row = await this.db.learningReportJob.findFirst({ where: { id: jobId, learnerId } })
    if (!row) throw new Error('report_not_found')
    return dto(row)
  }

  async retry(learnerId: number, jobId: string, requestKey: string): Promise<ReportJob> {
    return this.db.$transaction(async tx => {
      await this.lockLearner(tx, learnerId)
      const job = await tx.learningReportJob.findFirst({ where: { id: jobId, learnerId } })
      if (!job) throw new Error('report_not_found')
      const receipt = await tx.learningReportJob.findFirst({ where: { learnerId, OR: [{ requestKey }, { retryKeys: { has: requestKey } }] } })
      if (receipt) {
        if (receipt.id !== job.id || !receipt.retryKeys.includes(requestKey)) throw new Error('idempotency_conflict')
        return dto(receipt)
      }
      await this.lockReport(tx, job.reportId)
      const report = await tx.learningReport.findUniqueOrThrow({ where: { id: job.reportId } })
      if (job.status !== 'failed') throw new Error('report_retry_invalid')
      if (await tx.learningReportJob.count({ where: { reportId: job.reportId, status: { in: active } } })) throw new Error('report_busy')
      if (!canPublish(job.baseVersion, report.publishedVersion)) throw new Error('report_version_conflict')
      return dto(await tx.learningReportJob.update({ where: { id: jobId }, data: { status: 'collecting', leaseUntil: null, errorCode: null, retryKeys: { push: requestKey } } }))
    })
  }

  async claim(): Promise<ClaimedReportJob | null> {
    return this.db.$transaction(async tx => {
      const rows = await tx.$queryRaw<Array<{ id: string }>>`
        UPDATE learning_report_jobs SET lease_until = clock_timestamp() + interval '60 seconds', attempt = attempt + 1, status = 'collecting'
        WHERE id = (SELECT id FROM learning_report_jobs WHERE status IN ('collecting', 'rendering')
          AND (lease_until IS NULL OR lease_until <= clock_timestamp()) ORDER BY created_at, id FOR UPDATE SKIP LOCKED LIMIT 1)
        RETURNING id`
      if (!rows.length) return null
      const job = await tx.learningReportJob.findUniqueOrThrow({ where: { id: rows[0].id } })
      const version = await tx.learningReportVersion.findUniqueOrThrow({ where: { reportId_version: { reportId: job.reportId, version: job.requestedVersion } } })
      return { ...job, input: job.request as unknown as GenerateRequest, sourceMessageIds: version.sourceMessageIds }
    })
  }

  async heartbeat(job: Pick<ClaimedReportJob, 'id' | 'attempt'>): Promise<boolean> {
    return (await this.db.$executeRaw`UPDATE learning_report_jobs SET lease_until = clock_timestamp() + interval '60 seconds'
      WHERE id = ${job.id}::uuid AND attempt = ${job.attempt} AND status IN ('collecting', 'rendering') AND lease_until > clock_timestamp()`) === 1
  }

  async rendering(job: Pick<ClaimedReportJob, 'id' | 'attempt'>): Promise<void> {
    const count = await this.db.$executeRaw`UPDATE learning_report_jobs SET status = 'rendering'
      WHERE id = ${job.id}::uuid AND attempt = ${job.attempt} AND status IN ('collecting', 'rendering') AND lease_until > clock_timestamp()`
    if (count !== 1) throw new Error('report_lease_lost')
  }

  async fail(job: Pick<ClaimedReportJob, 'id' | 'attempt'>, errorCode: string): Promise<void> {
    await this.db.$executeRaw`UPDATE learning_report_jobs SET status = 'failed', error_code = ${errorCode}, lease_until = NULL
      WHERE id = ${job.id}::uuid AND attempt = ${job.attempt} AND status IN ('collecting', 'rendering') AND lease_until > clock_timestamp()`
  }

  async publish(job: ClaimedReportJob, rawContent: ReportContent, file: ReportFile): Promise<void> {
    const content = parseReportContent(rawContent)
    if (!file.fileKey || !/^[a-f0-9]{64}$/.test(file.contentHash)) throw new Error('report_file_invalid')
    await this.db.$transaction(async tx => {
      await this.lockReport(tx, job.reportId)
      const claimed = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM learning_report_jobs
        WHERE id = ${job.id}::uuid AND attempt = ${job.attempt} AND status IN ('collecting', 'rendering') AND lease_until > clock_timestamp() FOR UPDATE`
      if (!claimed.length) throw new Error('report_lease_lost')
      const stored = await tx.learningReportJob.findUniqueOrThrow({ where: { id: job.id } })
      const version = await tx.learningReportVersion.findUniqueOrThrow({ where: { reportId_version: { reportId: stored.reportId, version: stored.requestedVersion } } })
      const scope = version.scope as unknown as GenerateRequest['scope']
      if (content.scope.sessionId !== scope.sessionId || content.scope.cutoffSequence !== scope.cutoffSequence ||
        content.scope.from !== scope.from || content.scope.to !== scope.to || JSON.stringify(content.scope.subjects) !== JSON.stringify(scope.subjects)) throw new Error('report_scope_mismatch')
      const moved = await tx.learningReport.updateMany({ where: { id: stored.reportId, publishedVersion: stored.baseVersion }, data: { publishedVersion: stored.requestedVersion } })
      if (moved.count !== 1) throw new Error('report_version_conflict')
      await tx.learningReportVersion.update({ where: { reportId_version: { reportId: stored.reportId, version: stored.requestedVersion } },
        data: { content: content as Prisma.InputJsonValue, fileKey: file.fileKey, contentHash: file.contentHash, publishedAt: new Date() } })
      await tx.learningReportJob.update({ where: { id: stored.id }, data: { status: 'completed', errorCode: null, leaseUntil: null } })
    })
  }

  /** Internal primitive; callers must enforce student/guardian authorization before use. */
  async published(learnerId: number, reportId: string, requestedVersion: number | null): Promise<ReportVersion & { fileKey: string }> {
    const report = await this.db.learningReport.findFirst({ where: { id: reportId, learnerId } })
    if (!report) throw new Error('report_not_found')
    const row = await this.db.learningReportVersion.findFirst({ where: { reportId, version: requestedVersion ?? report.publishedVersion, publishedAt: { not: null } } })
    if (!row || !row.fileKey || !row.contentHash || !row.publishedAt) throw new Error('report_not_found')
    return { reportId, version: row.version, content: parseReportContent(row.content), fileKey: row.fileKey,
      contentHash: row.contentHash, publishedAt: row.publishedAt.toISOString(), sourceMessageIds: row.sourceMessageIds }
  }
}

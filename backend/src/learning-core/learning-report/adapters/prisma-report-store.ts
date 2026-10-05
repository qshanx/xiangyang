import { createHash } from 'node:crypto'
import { Prisma, PrismaClient, LearningReportJob as JobRow } from '@prisma/client'
import type { GenerateRequest, ReportContent, ReportJob, ReportVersion } from '../public/v1/learning-report.interface'
import { parseReportContent } from '../implementation/report-content'
import { reportSourceFingerprint, reportSourceSelect } from '../implementation/report-source-reader'
import { canonicalJson, canonicalReportHash } from '../implementation/report-candidate'
import { canPublish } from '../implementation/report-worker'

type Transaction = Prisma.TransactionClient
export type ReportAssetSnapshot = { assetId: string; originalHash: string; exportHash: string; fileKey: string }
export type ReportFile = { fileKey: string; contentHash: string }
export type ClaimedReportJob = JobRow & { input: GenerateRequest; sourceFingerprint?: string; sourceMessageIds: number[] }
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
        createdAt: { ...(input.scope.from ? { gte: new Date(input.scope.from) } : {}), ...(input.scope.to ? { lte: new Date(input.scope.to) } : {}) } }, orderBy: { sequence: 'asc' }, select: reportSourceSelect })
      const sourceSnapshot = messages.map(row => ({ ...row, createdAt: row.createdAt.toISOString() }))
      const sourceSnapshotHash = createHash('sha256').update(canonicalJson(sourceSnapshot)).digest('hex')
      await tx.learningReportVersion.create({ data: { reportId: report.id, version, sourceSnapshot: sourceSnapshot as Prisma.InputJsonValue, sourceSnapshotHash, scope: input.scope as Prisma.InputJsonValue, sourceMessageIds: messages.map(row => row.id) } })
      return dto(await tx.learningReportJob.create({ data: { reportId: report.id, learnerId, requestKey: input.requestKey, fingerprint,
        request: { ...input, sourceFingerprint: reportSourceFingerprint(messages) } as unknown as Prisma.InputJsonValue, baseVersion: report.publishedVersion, requestedVersion: version } }))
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
      return { ...job, input: job.request as unknown as GenerateRequest, sourceMessageIds: version.sourceMessageIds, sourceFingerprint: (job.request as Record<string, unknown>).sourceFingerprint as string | undefined }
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

  async loadCandidate(job: ClaimedReportJob): Promise<ReportContent | null> {
    const row = await this.db.learningReportVersion.findUniqueOrThrow({ where: { reportId_version: { reportId: job.reportId, version: job.requestedVersion } } })
    if (!row.canonicalContentHash) return null
    const content = parseReportContent(row.content)
    if (canonicalReportHash(content) !== row.canonicalContentHash) throw new Error('report_candidate_conflict')
    return content
  }

  async freezeCandidate(job: ClaimedReportJob, rawContent: ReportContent): Promise<void> {
    const content = parseReportContent(rawContent), hash = canonicalReportHash(content)
    await this.db.$transaction(async tx => {
      await this.lockReport(tx, job.reportId)
      const lease = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM learning_report_jobs
        WHERE id = ${job.id}::uuid AND attempt = ${job.attempt} AND status IN ('collecting', 'rendering') AND lease_until > clock_timestamp() FOR UPDATE`
      if (!lease.length) throw new Error('report_lease_lost')
      const stored = await tx.learningReportJob.findUniqueOrThrow({ where: { id: job.id } })
      if (stored.reportId !== job.reportId || stored.requestedVersion !== job.requestedVersion) throw new Error('report_candidate_conflict')
      const where = { reportId_version: { reportId: stored.reportId, version: stored.requestedVersion } }
      const version = await tx.learningReportVersion.findUniqueOrThrow({ where })
      if (version.publishedAt) throw new Error('report_candidate_conflict')
      const expectedScope = version.scope as unknown as GenerateRequest['scope']
      if (canonicalJson(content.scope) !== canonicalJson(expectedScope)) throw new Error('report_scope_mismatch')
      const refs = content.sections.flatMap(section => section.items.flatMap(item => item.evidenceRefs))
      if (refs.filter(ref => ref.startsWith('chat-message:')).some(ref => !version.sourceMessageIds.includes(Number(ref.slice(13))))) throw new Error('report_source_changed')
      if (version.canonicalContentHash) {
        if (version.canonicalContentHash !== hash || canonicalReportHash(version.content) !== hash) throw new Error('report_candidate_conflict')
        return
      }
      await tx.learningReportVersion.update({ where, data: { content: content as Prisma.InputJsonValue, canonicalContentHash: hash } })
    })
  }

  async loadAssets(job: ClaimedReportJob): Promise<ReportAssetSnapshot[] | null> {
    const row = await this.db.learningReportVersion.findUniqueOrThrow({ where: { reportId_version: { reportId: job.reportId, version: job.requestedVersion } } })
    return row.assetManifest as ReportAssetSnapshot[] | null
  }

  async freezeAssets(job: ClaimedReportJob, assets: ReportAssetSnapshot[]): Promise<void> {
    const manifest = [...assets].sort((a, b) => a.assetId.localeCompare(b.assetId))
    if (new Set(manifest.map(a => a.assetId)).size !== manifest.length || manifest.some(a => !/^[a-f0-9]{64}$/.test(a.exportHash) || !/^[a-f0-9]{64}$/.test(a.originalHash) || !a.fileKey.endsWith('.asset'))) throw new Error('report_asset_invalid')
    await this.db.$transaction(async tx => {
      await this.lockReport(tx, job.reportId)
      const lease = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM learning_report_jobs WHERE id = ${job.id}::uuid AND attempt = ${job.attempt} AND status IN ('collecting', 'rendering') AND lease_until > clock_timestamp() FOR UPDATE`
      if (!lease.length) throw new Error('report_lease_lost')
      const version = await tx.learningReportVersion.findUniqueOrThrow({ where: { reportId_version: { reportId: job.reportId, version: job.requestedVersion } } })
      if (version.assetManifest !== null) {
        if (canonicalJson(version.assetManifest) !== canonicalJson(manifest)) throw new Error('report_asset_changed')
        return
      }
      await tx.learningReportVersion.update({ where: { reportId_version: { reportId: job.reportId, version: job.requestedVersion } }, data: { assetManifest: manifest } })
    })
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
      const sourceFingerprint = (stored.request as Record<string, unknown>).sourceFingerprint
      if (typeof sourceFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(sourceFingerprint)) throw new Error('report_source_snapshot_missing')
      const evidenceIds = content.sections.flatMap(section => section.items.flatMap(item => item.evidenceRefs.filter(ref => ref.startsWith('chat-message:')).map(ref => Number(ref.slice(13)))))
      if (sourceFingerprint !== job.sourceFingerprint || JSON.stringify(version.sourceMessageIds) !== JSON.stringify(job.sourceMessageIds) ||
        evidenceIds.some(id => !version.sourceMessageIds.includes(id))) throw new Error('report_source_changed')
      const scope = version.scope as unknown as GenerateRequest['scope']
      if (content.scope.sessionId !== scope.sessionId || content.scope.cutoffSequence !== scope.cutoffSequence ||
        content.scope.from !== scope.from || content.scope.to !== scope.to || JSON.stringify(content.scope.subjects) !== JSON.stringify(scope.subjects)) throw new Error('report_scope_mismatch')
      if (version.sourceSnapshot && !version.canonicalContentHash) throw new Error('report_candidate_missing')
      if (version.canonicalContentHash && canonicalReportHash(content) !== version.canonicalContentHash) throw new Error('report_candidate_conflict')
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
  /** Only call after authorizing this learner. Returns metadata, never private chat. */
  async listPublished(learnerId: number, parentUserId: number, from: Date, to: Date, cursor: { at: string; id: string } | null) {
    const rows = await this.db.$queryRaw<Array<{ reportId: string; title: string; latestVersion: number; readVersion: number; publishedAt: Date }>>`
      SELECT r.id AS "reportId", v.content->>'title' AS title, v.version AS "latestVersion",
        COALESCE(rd.version, 0) AS "readVersion", v.published_at AS "publishedAt"
      FROM learning_reports r JOIN learning_report_versions v ON v.report_id = r.id AND v.version = r.published_version
      LEFT JOIN learning_report_reads rd ON rd.report_id = r.id AND rd.parent_user_id = ${parentUserId}
      WHERE r.learner_id = ${learnerId} AND v.published_at >= (${from}::timestamptz AT TIME ZONE 'UTC')
        AND v.published_at <= (${to}::timestamptz AT TIME ZONE 'UTC')
        AND (${cursor?.at ?? null}::timestamptz IS NULL OR (v.published_at, r.id) < ((${cursor?.at ?? null}::timestamptz AT TIME ZONE 'UTC'), ${cursor?.id ?? null}::uuid))
      ORDER BY v.published_at DESC, r.id DESC LIMIT 21`
    const items = rows.slice(0, 20).map(row => ({ ...row, publishedAt: row.publishedAt.toISOString() }))
    const last = items[items.length - 1]
    return { items, nextCursor: rows.length > 20 ? Buffer.from(JSON.stringify({ at: last.publishedAt, id: last.reportId })).toString('base64url') : null }
  }

  async versions(learnerId: number, reportId: string) {
    await this.requireReport(learnerId, reportId)
    const rows = await this.db.learningReportVersion.findMany({ where: { reportId, publishedAt: { not: null } }, select: { version: true, publishedAt: true }, orderBy: { version: 'desc' } })
    return rows.map(row => ({ version: row.version, publishedAt: row.publishedAt!.toISOString() }))
  }

  async markRead(learnerId: number, parentUserId: number, reportId: string, version: number) {
    await this.requireReport(learnerId, reportId)
    const published = await this.db.learningReportVersion.findFirst({ where: { reportId, version, publishedAt: { not: null } }, select: { version: true } })
    if (!published) throw new Error('report_not_found')
    await this.db.$executeRaw`INSERT INTO learning_report_reads (parent_user_id, report_id, version)
      VALUES (${parentUserId}, ${reportId}::uuid, ${version}) ON CONFLICT (parent_user_id, report_id)
      DO UPDATE SET version = GREATEST(learning_report_reads.version, EXCLUDED.version)`
  }

  private async requireReport(learnerId: number, reportId: string) {
    if (!await this.db.learningReport.findFirst({ where: { id: reportId, learnerId }, select: { id: true } })) throw new Error('report_not_found')
  }

}

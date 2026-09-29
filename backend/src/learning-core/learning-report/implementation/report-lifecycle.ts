import { createHash } from 'node:crypto'
import { selectStudentSessionModel } from '../../../ai/student-model-selection'
import { LearningAssetOwner } from '../../learning-asset/learning-asset-owner'
import sharp = require('sharp')
import { Injectable, Inject, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common'
import type { PrismaClient, Prisma } from '@prisma/client'
import { LlmService } from '../../../rag/llm.service'
import { PrismaReportStore, ClaimedReportJob, ReportAssetSnapshot } from '../adapters/prisma-report-store'
import { PrivateReportFiles } from '../adapters/private-report-files'
import { renderReportDocx } from '../adapters/report-docx-writer'
import { PiReportClient } from '../adapters/pi-report-client'
import { ReportGenerator } from './report-generator'
import { ReportSourceReader } from './report-source-reader'
import { ReportWorker } from './report-worker'
import type { GenerateRequest } from '../public/v1/learning-report.interface'

/** Polling is process-local; leases and publication CAS remain database-owned. */
@Injectable()
export class ReportLifecycle implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(ReportLifecycle.name)
  private timer?: NodeJS.Timeout
  private pending?: Promise<void>
  private repairCursor?: string
  private cleanupAt = 0
  private readonly worker: ReportWorker
  private readonly pi = process.env.PI_REPORT_URL ? new PiReportClient(process.env.PI_REPORT_URL, process.env.PI_REPORT_SECRET || '') : undefined
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient, private readonly store: PrismaReportStore,
    private readonly files: PrivateReportFiles, private readonly llm: LlmService, private readonly assets: LearningAssetOwner) {
    this.worker = new ReportWorker(store, job => this.generate(job), async (content, job) => {
      // Recheck the fixed source slice and ownership at render time, including expiry/revocation.
      const source = await new ReportSourceReader(this.prisma, this.assets).readSource(job.input.scope, job.learnerId, { messageIds: job.sourceMessageIds, fingerprint: job.sourceFingerprint })
      const assetIds = [...new Set(content.sections.flatMap(section => section.items.flatMap(item => item.blocks.flatMap(block => block.kind === 'image' ? [block.assetId] : []))))]
      const images = new Map<string, Buffer>()
      const frozen = await store.loadAssets(job)
      const manifest: ReportAssetSnapshot[] = []
      for (const assetRef of assetIds) {
        if (!source.assetIds.includes(assetRef)) throw new Error('report_asset_unavailable')
        if (frozen) {
          const entry = frozen.find(value => value.assetId === assetRef)
          if (!entry) throw new Error('report_asset_unavailable')
          const bytes = await files.readAssetFile(entry.fileKey)
          if (createHash('sha256').update(bytes).digest('hex') !== entry.exportHash) throw new Error('report_asset_changed')
          images.set(assetRef, bytes)
        } else {
          const image = await this.assets.withOwnerTransaction(scope => this.assets.readReportImage(scope, {
            actor: { role: 'student', actorId: `student:${job.learnerId}` }, assetRef,
          }))
          const bytes = image.mimeType === 'image/webp' ? await sharp(image.bytes).png().toBuffer() : image.bytes
          const stored = await files.writeAssetFile(job.id, bytes)
          images.set(assetRef, bytes)
          manifest.push({ assetId: assetRef, originalHash: createHash('sha256').update(image.bytes).digest('hex'), exportHash: stored.sha256, fileKey: stored.fileKey })
        }
      }
      if (!frozen) await store.freezeAssets(job, manifest)
      const bytes = this.pi ? await this.pi.export(job, content, images) : await renderReportDocx(content, images)
      const file = await files.writeReportFile(job.id, bytes)
      return { fileKey: file.fileKey, contentHash: file.sha256 }
    })
  }
  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.tick(), 3000); this.timer.unref()
    void this.tick()
  }
  async onApplicationShutdown() { if (this.timer) clearInterval(this.timer); await this.pending }
  async tick(): Promise<void> {
    if (this.pending) return this.pending
    this.pending = this.drain().catch(() => { this.logger.warn('report_worker_poll_failed') }).finally(() => { this.pending = undefined })
    return this.pending
  }
  private async generate(job: ClaimedReportJob) {
    const { input } = job
    const session = await this.prisma.chatSession.findFirst({ where: { id: input.scope.sessionId, userId: job.learnerId, status: 1 }, include: { user: { select: { name: true, username: true } } } })
    if (!session) throw new Error('report_source_forbidden')
    const model = this.pi ? await this.prisma.aiModel.findFirst({ where: { id: Number(process.env.PI_REPORT_MODEL_ID), provider: 'deepseek', isActive: 1 } }) : await selectStudentSessionModel(this.prisma, session)
    if (!model) throw new Error('report_model_unconfigured')
    const source = await new ReportSourceReader(this.prisma, this.assets).readSource(input.scope, job.learnerId, { messageIds: job.sourceMessageIds, fingerprint: job.sourceFingerprint })
    const previous = job.baseVersion ? (await this.store.published(job.learnerId, job.reportId, job.baseVersion)).content : null
    const context = { scope: input.scope, learnerName: session.user.name || session.user.username }
    return new ReportGenerator(messages => this.llm.completeWithModelMessages(model.id, messages, Math.min(model.maxTokensLimit || 16000, 24000), 0.2), {
      ...context,
    }, this.pi ? () => this.pi!.generate(job, source, context, previous) : undefined).generateReport(source, input.instruction, previous)
  }
  private async drain() {
    await this.repairMessages()
    await this.worker.runOnce()
    await this.repairMessages()
    if (Date.now() - this.cleanupAt > 3600000) {
      await this.files.cleanup(async (fileKey, jobId) => !!(await this.prisma.learningReportVersion.count({ where: { fileKey, publishedAt: { not: null } } }))
        || !!(await this.prisma.learningReportVersion.count({ where: { assetManifest: { array_contains: [{ fileKey }] } } }))
        || !!(await this.prisma.learningReportJob.count({ where: { id: jobId, status: { in: ['collecting', 'rendering'] } } })))
      this.cleanupAt = Date.now()
    }
  }
  /** Recover attachment writes after process death, without duplicating messages or exposing file paths. */
  async repairMessages() {
    const jobs = await this.prisma.learningReportJob.findMany({ take: 100, orderBy: { id: 'asc' }, ...(this.repairCursor ? { cursor: { id: this.repairCursor }, skip: 1 } : {}) })
    this.repairCursor = jobs.length === 100 ? jobs[jobs.length - 1].id : undefined
    for (const job of jobs) {
      const input = job.request as unknown as GenerateRequest
      const user = await this.prisma.chatMessage.findFirst({ where: { id: input.requestMessageId, sessionId: input.scope.sessionId, role: 'user', session: { userId: job.learnerId } } })
      if (!user) continue
      const content = job.status === 'completed' ? '学习报告已生成，可下载 Word。' : job.status === 'failed' ? '这次报告未生成成功，可以重试。' : job.status === 'rendering' ? '正在制作 Word 文档…' : '正在整理学习报告，完成后可在这里下载 Word。'
      const attachments = [{ type: 'learning_report', reportId: job.reportId, jobId: job.id, version: job.requestedVersion }]
      await this.prisma.chatMessage.updateMany({ where: { sessionId: user.sessionId, sequence: user.sequence + 1, role: 'assistant',
        OR: [{ contentType: { in: ['process_pending', 'process_failed', 'process_stopped'] } }, { contentType: 'learning_report', NOT: { content } }] },
        data: { content, contentType: 'learning_report', attachments: attachments as Prisma.InputJsonValue } })
    }
  }
}

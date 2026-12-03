import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException, Optional, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'
import { createHash, randomUUID } from 'node:crypto'
import { open } from 'node:fs/promises'
import { PrismaClient } from '@prisma/client'
import { DocumentImportService, type DocumentImportStrategy } from './document-import.service'
import { EmbeddingService } from '../rag/embedding.service'
import { DocumentVersionWriteCutover } from './document-version-write-cutover.service'
import { assertWritablePdfRoot, pdfRootSelection, TEXTBOOK_PDF_PARSER, validatePdfToc } from './textbook-pdf-pages'

export type KnowledgeDocumentProcessingStrategy = DocumentImportStrategy | 'reembed' | 'versioned' | 'textbook_pdf'

type JobStatus = 'pending' | 'processing' | 'completed' | 'deduplicated' | 'failed'

/**
 * Durable control-plane owner for textbook ingestion.
 *
 * Admin HTTP only records a request and returns a receipt. The leased worker
 * performs the expensive work after the response, so a browser disconnect or
 * a Nest restart cannot make the document state ambiguous.
 */
@Injectable()
export class KnowledgeDocumentProcessingService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KnowledgeDocumentProcessingService.name)
  private readonly workerRef = `knowledge-document-processing:${process.pid}:${randomUUID()}`
  private timer?: NodeJS.Timeout
  private draining?: Promise<void>

  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly documentImport: DocumentImportService,
    private readonly embedder: EmbeddingService,
    @Optional() private readonly cutover?: DocumentVersionWriteCutover,
  ) {}

  onModuleInit() {
    void this.drain().catch(error => this.logger.error(`initial drain failed: ${error.message}`))
    this.timer = setInterval(() => void this.drain().catch(error => this.logger.error(`drain failed: ${error.message}`)), 5_000)
    this.timer.unref()
  }

  onModuleDestroy() { if (this.timer) clearInterval(this.timer) }

  async enqueueTextbookPdf(input: { knowledgeBaseId: number; requestedById: number; source: Express.Multer.File; toc?: unknown }) {
    if (!this.cutover) throw new ConflictException('PDF_IMPORT_UNAVAILABLE')
    const kb = await this.prisma.knowledgeBase.findUnique({ where: { id: input.knowledgeBaseId }, select: { id: true } })
    if (!kb) throw new NotFoundException('知识库不存在')
    const toc = input.toc === undefined ? undefined : validatePdfToc(input.toc)
    const target = this.embedder.getTarget()
    const policy = hash(JSON.stringify({ parser: TEXTBOOK_PDF_PARSER, toc: toc ?? null, model: target.model, dimension: target.dimension }))
    const file = await open(input.source.path, 'r')
    let sourceHash: string
    try {
      const signature = Buffer.alloc(5)
      await file.read(signature, 0, 5, 0)
      if (!signature.equals(Buffer.from('%PDF-'))) throw new BadRequestException('PDF_SOURCE_INVALID')
      const digest = createHash('sha256')
      for await (const bytes of file.createReadStream({ start: 0, autoClose: false })) digest.update(bytes)
      sourceHash = digest.digest('hex')
    } finally { await file.close() }
    const requestKey = hash(`textbook-pdf|${kb.id}|${sourceHash}|${policy}`)
    const jobs = this.prisma.knowledgeDocumentProcessingJob
    const existing = await jobs.findUnique({ where: { requestKey } })
    if (existing) {
      if (existing.status === 'completed') {
        const root = await this.prisma.knowledgeDocument.findUnique({ where: { id: existing.documentId },
          select: { currentReadyVersion: { select: { versionRef: true } } } })
        if (root?.currentReadyVersion?.versionRef !== (existing.result as any)?.versionRef) throw new ConflictException('PDF_PUBLICATION_NOT_CURRENT')
      }
      if (existing.status !== 'failed') return receipt(existing)
      await jobs.updateMany({ where: { id: existing.id, status: 'failed', updatedAt: existing.updatedAt },
        data: { status: 'pending', stage: 'uploaded', attempts: 0, failureCode: null, completedAt: null, nextAttemptAt: new Date() } })
      const retried = await jobs.findUniqueOrThrow({ where: { requestKey } })
      this.wake()
      return receipt(retried)
    }
    const roots = await this.prisma.knowledgeDocument.findMany({ where: { knowledgeBaseId: kb.id, fileHash: sourceHash },
      select: pdfRootSelection, take: 2 })
    if (roots.length > 1) throw new ConflictException('PDF_SOURCE_AMBIGUOUS')
    if (roots[0]) assertWritablePdfRoot(roots[0])
    const reservation = await this.prisma.documentVersionSourceReservation.findUnique({
      where: { knowledgeBaseId_sourceSha256: { knowledgeBaseId: kb.id, sourceSha256: sourceHash } }, select: { id: true },
    })
    await this.cutover.acceptVerifiedTextbook({ knowledgeBaseId: kb.id, actorId: input.requestedById,
      incomingPath: input.source.path, fileName: input.source.originalname, fileType: 'pdf', expectedSourceHash: sourceHash,
      reviewFingerprint: policy, ...(!reservation && roots[0] ? { targetDocumentId: roots[0].id } : {}) }, async (tx, accepted) => {
      await tx.knowledgeDocumentProcessingJob.upsert({ where: { requestKey }, update: {}, create: {
        jobRef: `knowledge-document-processing:${randomUUID()}`, requestKey, sourceRunKey: requestKey,
        documentId: accepted.documentId, requestedById: input.requestedById, sourceHash, strategy: 'textbook_pdf', stage: 'uploaded',
        result: { commandRef: accepted.commandRef, ...(toc !== undefined ? { toc } : {}) },
      } })
    })
    const job = await jobs.findUniqueOrThrow({ where: { requestKey } })
    this.wake()
    return receipt(job)
  }

  private wake() { void this.drain().catch(error => this.logger.error(`enqueue drain failed: ${error.message}`)) }

  async enqueue(input: { documentId: number; requestedById: number; strategy: KnowledgeDocumentProcessingStrategy }) {
    const document = await this.prisma.knowledgeDocument.findUnique({
      where: { id: input.documentId },
      select: { id: true, knowledgeBaseId: true, fileHash: true },
    })
    if (!document) throw new NotFoundException('文档不存在')

    const requestKey = hash(`knowledge-document-processing:v1|${document.id}|${document.fileHash}|${input.strategy}`)
    const sourceRunKey = hash(`knowledge-document-source-run:v1|${document.knowledgeBaseId}|${document.fileHash}|${input.strategy}`)
    const existing = await (this.prisma as any).knowledgeDocumentProcessingJob.findUnique({ where: { requestKey } })
    if (existing) {
      if (existing.status !== 'failed') return receipt(existing)
      await (this.prisma as any).knowledgeDocumentProcessingJob.updateMany({
        where: { id: existing.id, status: 'failed', updatedAt: existing.updatedAt },
        data: { status: 'pending', stage: 'queued', attempts: 0, failureCode: null, completedAt: null, nextAttemptAt: new Date() },
      })
      const retried = await (this.prisma as any).knowledgeDocumentProcessingJob.findUnique({ where: { requestKey } })
      if (!retried) throw new NotFoundException('处理任务已不存在')
      void this.drain().catch(error => this.logger.error(`retry drain failed: ${error.message}`))
      return receipt(retried)
    }

    // Same source within one KB is processed once. The duplicate remains an
    // auditable source record, but it never starts a second OCR/model bill.
    const canonical = await this.prisma.knowledgeDocument.findFirst({
      where: {
        knowledgeBaseId: document.knowledgeBaseId,
        fileHash: document.fileHash,
        id: { not: document.id },
        chunkStatus: 2,
        qualityStatus: { not: 3 },
      },
      select: { id: true, totalChunks: true },
      orderBy: { id: 'asc' },
    })
    const runningSource = await (this.prisma as any).knowledgeDocumentProcessingJob.findUnique({ where: { sourceRunKey } })
    const deduplicatedFrom = canonical || (runningSource
      ? { id: runningSource.documentId, totalChunks: runningSource.result?.totalChunks || 0 }
      : null)
    let created: any
    try {
      created = await this.createJob({
        data: deduplicatedFrom
        ? {
            jobRef: `knowledge-document-processing:${randomUUID()}`,
            requestKey,
            documentId: document.id,
            requestedById: input.requestedById,
            strategy: input.strategy,
            sourceHash: document.fileHash,
            status: 'deduplicated',
            stage: 'deduplicated',
            result: { canonicalDocumentId: deduplicatedFrom.id, canonicalChunks: deduplicatedFrom.totalChunks },
            completedAt: new Date(),
          }
        : {
            jobRef: `knowledge-document-processing:${randomUUID()}`,
            requestKey,
            documentId: document.id,
            requestedById: input.requestedById,
            strategy: input.strategy,
            sourceHash: document.fileHash,
            sourceRunKey,
          },
      })
    } catch (error: any) {
      if (error?.code !== 'P2002') throw error
      const sourceOwner = await (this.prisma as any).knowledgeDocumentProcessingJob.findUnique({ where: { sourceRunKey } })
      if (!sourceOwner) throw error
      created = await this.createJob({
        data: {
          jobRef: `knowledge-document-processing:${randomUUID()}`,
          requestKey,
          documentId: document.id,
          requestedById: input.requestedById,
          strategy: input.strategy,
          sourceHash: document.fileHash,
          status: 'deduplicated',
          stage: 'deduplicated',
          result: { canonicalDocumentId: sourceOwner.documentId, canonicalJobRef: sourceOwner.jobRef },
          completedAt: new Date(),
        },
      })
    }
    if (created.status === 'pending') void this.drain().catch(error => this.logger.error(`enqueue drain failed: ${error.message}`))
    return receipt(created)
  }

  private async createJob(input: any) {
    try {
      return await (this.prisma as any).knowledgeDocumentProcessingJob.create(input)
    } catch (error: any) {
      if (error?.code !== 'P2002') throw error
      // The request-key winner is the same operation, including duplicate-source receipts.
      const winner = await (this.prisma as any).knowledgeDocumentProcessingJob.findUnique({
        where: { requestKey: input.data.requestKey },
      })
      if (winner) return winner
      throw error
    }
  }

  async latest(documentId: number, jobRef?: string) {
    const job = await (this.prisma as any).knowledgeDocumentProcessingJob.findFirst({
      where: { documentId, ...(jobRef !== undefined ? { jobRef } : {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    })
    if (!job) throw new NotFoundException('该文档尚未提交处理任务')
    return receipt(job)
  }

  private async drain() {
    if (!this.draining) this.draining = this.drainAll().finally(() => { this.draining = undefined })
    return this.draining
  }

  private async drainAll() {
    for (;;) {
      const job = await this.claimNext()
      if (!job) return
      await this.execute(job)
    }
  }

  private async claimNext(): Promise<any | null> {
    return this.prisma.$transaction(async (tx: any) => {
      const now = new Date()
      // A process killed on its last attempt cannot report its own failure.
      await tx.knowledgeDocumentProcessingJob.updateMany({ where: { strategy: 'textbook_pdf', status: 'processing',
        attempts: { gte: 3 }, leaseExpiresAt: { lte: now } }, data: { status: 'failed', failureCode: 'PDF_WORKER_LEASE_EXPIRED',
        completedAt: now, leaseOwner: null, leaseExpiresAt: null } })
      const candidate = await tx.knowledgeDocumentProcessingJob.findFirst({
        where: {
          attempts: { lt: 3 },
          OR: [
            { status: 'pending', nextAttemptAt: { lte: now } },
            { status: 'processing', leaseExpiresAt: { lte: now } },
          ],
        },
        orderBy: [{ nextAttemptAt: 'asc' }, { id: 'asc' }],
        select: { id: true, stage: true, strategy: true },
      })
      if (!candidate) return null
      const claimed = await tx.knowledgeDocumentProcessingJob.updateMany({
        where: { id: candidate.id, attempts: { lt: 3 }, OR: [{ status: 'pending', nextAttemptAt: { lte: now } }, { status: 'processing', leaseExpiresAt: { lte: now } }] },
        data: { status: 'processing', stage: candidate.strategy === 'textbook_pdf' ? candidate.stage : 'recognizing', attempts: { increment: 1 }, leaseOwner: this.workerRef, leaseExpiresAt: new Date(now.getTime() + leaseDuration(candidate.strategy)) },
      })
      if (claimed.count !== 1) return null
      return tx.knowledgeDocumentProcessingJob.findUnique({ where: { id: candidate.id } })
    })
  }

  private async execute(job: any) {
    try {
      const document = await this.prisma.knowledgeDocument.findUnique({
        where: { id: job.documentId },
        select: { fileHash: true, totalChunks: true, qualityStatus: true },
      })
      if (!document || document.fileHash !== job.sourceHash) throw new PermanentProcessingError('SOURCE_CHANGED')

      if (job.strategy === 'textbook_pdf') {
        await this.processTextbookPdf(job)
        return
      }

      if (job.strategy === 'versioned') {
        const compiled = await this.documentImport.rebuildExistingVersion(job.documentId, stage => this.stage(job, stage))
        if (compiled.status !== 'ready') throw new PermanentProcessingError(compiled.failureCode)
        const version = await (this.prisma as any).knowledgeDocumentVersion.findUnique({
          where: { versionRef: compiled.versionRef },
          include: { qualityReview: true, retrievalPointer: { include: { embeddingGeneration: true } }, _count: { select: { chunks: true, vectors: true } } },
        })
        if (!version || version.status !== 'ready' || version.qualityReview?.status !== 'approved' || !version.retrievalPointer) {
          throw new PermanentProcessingError('VERSIONED_PUBLICATION_GATE_REJECTED')
        }
        await this.complete(job, {
          versionRef: version.versionRef,
          qualityReview: version.qualityReview.status,
          embeddingModel: version.retrievalPointer.embeddingGeneration.modelAlias,
          embeddingDimension: version.retrievalPointer.embeddingGeneration.dimension,
          totalChunks: version._count.chunks,
          totalEmbeddings: version._count.vectors,
          retrievalValidation: 'passed',
        })
        return
      }
      if (job.strategy === 'reembed') {
        await this.stage(job, 'embedding')
        await this.embedder.embedDocument(job.documentId)
      } else {
        await this.documentImport.run(job.documentId, job.strategy as DocumentImportStrategy)
        await this.stage(job, 'validating')
        const validated = await this.prisma.knowledgeDocument.findUnique({
          where: { id: job.documentId },
          select: { totalChunks: true, qualityStatus: true },
        })
        if (!validated || validated.totalChunks < 1 || validated.qualityStatus === 3) throw new PermanentProcessingError('QUALITY_GATE_REJECTED')
        await this.stage(job, 'embedding')
      }

      const current = await this.prisma.knowledgeDocument.findUnique({
        where: { id: job.documentId },
        select: { knowledgeBaseId: true, totalChunks: true, qualityStatus: true },
      })
      if (!current || current.totalChunks < 1 || current.qualityStatus === 3) throw new PermanentProcessingError('QUALITY_GATE_REJECTED')
      const vectorCount = await this.ensureEmbeddings(job.documentId, current.totalChunks)
      if (!this.embedder.isLexicalMode() && vectorCount !== current.totalChunks) throw new Error('VECTOR_INTEGRITY_MISMATCH')
      await this.complete(job, { totalChunks: current.totalChunks, totalEmbeddings: vectorCount, qualityStatus: current.qualityStatus })
    } catch (error: any) {
      const safeCode = job.strategy === 'textbook_pdf' && /^(?:PDF_|DOCUMENT_VERSION_|VECTOR_|RETRIEVAL_|QUALITY_|EXISTING_READY_|VERSIONED_|NO_USABLE_CHUNKS)[A-Z0-9_]*(?::\d+)?$/.test(error?.message)
        ? error.message.slice(0, 80) : 'PROCESSING_FAILED'
      const code = error instanceof PermanentProcessingError ? error.code : safeCode
      await this.fail(job, code)
      this.logger.error(`job ${job.jobRef} failed: ${job.strategy === 'textbook_pdf' ? code : error.message}`)
    }
  }

  private async processTextbookPdf(job: any) {
    if (!this.cutover || !job.result?.commandRef) throw new PermanentProcessingError('PDF_IMPORT_UNAVAILABLE')
    const heartbeat = setInterval(() => {
      void this.prisma.knowledgeDocumentProcessingJob.updateMany({
        where: { id: job.id, status: 'processing', attempts: job.attempts, leaseOwner: this.workerRef, leaseExpiresAt: { gt: new Date() } },
        data: { leaseExpiresAt: new Date(Date.now() + leaseDuration(job.strategy)) },
      }).catch(() => this.logger.warn('教材导入队列心跳更新失败'))
    }, 30_000)
    heartbeat.unref()
    try {
      const compiled = await this.cutover.compileTextbookPdf(job.result.commandRef, { toc: job.result.toc, onStage: stage => this.stage(job, stage) })
      if (compiled.status !== 'ready' || !compiled.versionRef || compiled.sourceHash !== job.sourceHash) throw new PermanentProcessingError('PDF_PUBLICATION_NOT_CURRENT')
      const version = await (this.prisma as any).knowledgeDocumentVersion.findFirst({
        where: { versionRef: compiled.versionRef, documentId: job.documentId, parserVersion: TEXTBOOK_PDF_PARSER, status: 'ready' },
        select: { id: true, document: { select: { currentReadyVersionId: true, knowledgeBase: { select: { status: true, isActive: true } } } }, sourceFileHash: true, artifactManifest: true,
          _count: { select: { chunks: true, vectors: true } } },
      })
      if (!version || version.document.currentReadyVersionId !== version.id || version.sourceFileHash !== job.sourceHash) throw new PermanentProcessingError('PDF_PUBLICATION_NOT_CURRENT')
      await this.complete(job, { versionRef: compiled.versionRef, sourceHash: job.sourceHash, pageCount: version.artifactManifest.physicalPdf.pageCount,
        knowledgeBasePublished: version.document.knowledgeBase.status === 1 && version.document.knowledgeBase.isActive === 1,
        checkPages: version.artifactManifest.physicalPdf.checkPages, totalChunks: version._count.chunks, totalEmbeddings: version._count.vectors, retrievalValidation: 'passed' })
    } finally { clearInterval(heartbeat) }
  }

  private async ensureEmbeddings(documentId: number, totalChunks: number): Promise<number> {
    if (this.embedder.isLexicalMode()) return 0
    const target = this.embedder.getTarget()
    let vectorCount = await this.prisma.knowledgeEmbedding.count({
      where: { embeddingModel: target.model, dimension: target.dimension, chunk: { documentId } },
    })
    if (vectorCount === totalChunks) return vectorCount
    await this.embedder.embedDocument(documentId)
    vectorCount = await this.prisma.knowledgeEmbedding.count({
      where: { embeddingModel: target.model, dimension: target.dimension, chunk: { documentId } },
    })
    return vectorCount
  }

  private async stage(job: any, stage: string) {
    const changed = await (this.prisma as any).knowledgeDocumentProcessingJob.updateMany({
      where: { id: job.id, status: 'processing', attempts: job.attempts, leaseOwner: this.workerRef, leaseExpiresAt: { gt: new Date() } },
      data: { stage, leaseExpiresAt: new Date(Date.now() + leaseDuration(job.strategy)) },
    })
    if (changed.count !== 1) throw new Error('PROCESSING_LEASE_LOST')
  }

  private async complete(job: any, result: Record<string, unknown>) {
    const changed = await (this.prisma as any).knowledgeDocumentProcessingJob.updateMany({
      where: { id: job.id, status: 'processing', attempts: job.attempts, leaseOwner: this.workerRef, leaseExpiresAt: { gt: new Date() } },
      data: { status: 'completed', stage: 'published', result, completedAt: new Date(), leaseOwner: null, leaseExpiresAt: null, failureCode: null },
    })
    if (changed.count !== 1) throw new Error('PROCESSING_LEASE_LOST')
  }

  private async fail(job: any, code: string) {
    const terminal = job.strategy === 'textbook_pdf' || code === 'SOURCE_CHANGED' || code === 'QUALITY_GATE_REJECTED' || job.attempts >= 3
    await (this.prisma as any).knowledgeDocumentProcessingJob.updateMany({
      where: { id: job.id, status: 'processing', attempts: job.attempts, leaseOwner: this.workerRef },
      data: terminal
        ? { status: 'failed', ...(job.strategy === 'textbook_pdf' ? {} : { stage: 'failed' }), failureCode: code, completedAt: new Date(), leaseOwner: null, leaseExpiresAt: null }
        : { status: 'pending', stage: 'queued', failureCode: code, leaseOwner: null, leaseExpiresAt: null, nextAttemptAt: new Date(Date.now() + 5_000 * 2 ** Math.max(0, job.attempts - 1)) },
    })
  }
}

class PermanentProcessingError extends Error {
  constructor(readonly code: string) { super(code) }
}

function hash(value: string) { return createHash('sha256').update(value).digest('hex') }

// Versioned import receipts use a five-minute lease. After a worker exits,
// reclaim its PDF job only when the same receipt can be recovered.
function leaseDuration(strategy: string) { return strategy === 'textbook_pdf' ? 6 * 60_000 : 120_000 }

function receipt(job: any) {
  return {
    jobRef: job.jobRef,
    documentId: job.documentId,
    strategy: job.strategy as KnowledgeDocumentProcessingStrategy,
    status: job.status as JobStatus,
    stage: job.stage,
    attempts: job.attempts,
    ...(job.failureCode ? { failureCode: job.failureCode } : {}),
    ...(job.result && (job.strategy !== 'textbook_pdf' || job.status === 'completed') ? { result: job.result } : {}),
  }
}

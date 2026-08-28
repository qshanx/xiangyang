import { ConflictException, Inject, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { DocumentParserService } from '../document-parser/document-parser.service'
import { OcrService } from '../ocr/ocr.service'
import {
  DOCUMENT_VERSION_ARTIFACT_COMPILER,
  DocumentVersionArtifactCandidate,
  DocumentVersionArtifactCompiler,
} from './document-version-artifact-compiler'
import {
  DocumentVersioningService,
  RootCompatibilityProjection,
  WriteArtifactsInput,
} from './document-versioning.service'

export type DocumentImportStrategy = 'standard' | 'automatic' | 'ocr'

export type DocumentImportResult = {
  documentId: number
  knowledgeBaseId: number
  chunkStatus: number
  totalChunks: number
  qualityStatus: number | null
  failureReason: string | null
  processedBy: 'parser' | 'ocr' | 'parser_then_ocr'
  ocrAttempted: boolean
  ocrError?: string
  pagesProcessed?: number
  textLength?: number
}

type VersionedCandidateCompileResult =
  | { status: 'ready'; versionRef: string }
  | { status: 'candidate_failed'; failureCode: string }

type VersionedCandidateCompileInput = {
  documentId: number
  stagingObjectRef: string
  receipt?: { commandRef: string; expectedStateVersion: number; reclaim?: boolean }
}

/**
 * The single entry point for a document's import lifecycle.
 *
 * It intentionally remains in the Knowledge Administration module: the OCR
 * process is a remote capability, while the import lifecycle owns document
 * state, fallback rules, and KB aggregate consistency.
 */
@Injectable()
export class DocumentImportService {
  private readonly logger = new Logger(DocumentImportService.name)
  private readonly running = new Map<number, Promise<DocumentImportResult>>()

  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly parser: DocumentParserService,
    private readonly ocr: OcrService,
    @Optional() private readonly versioning?: DocumentVersioningService,
    @Optional() @Inject(DOCUMENT_VERSION_ARTIFACT_COMPILER) private readonly artifactCompiler?: DocumentVersionArtifactCompiler,
  ) {}

  runInBackground(documentId: number, strategy: DocumentImportStrategy = 'standard') {
    void this.run(documentId, strategy).catch(error => {
      this.logger.error(`[BackgroundImport] document ${documentId} failed: ${error.message}`)
    })
  }

  run(documentId: number, strategy: DocumentImportStrategy): Promise<DocumentImportResult> {
    const existing = this.running.get(documentId)
    if (existing) return existing

    const task = this.execute(documentId, strategy).finally(() => {
      this.running.delete(documentId)
    })
    this.running.set(documentId, task)
    return task
  }

  private async execute(documentId: number, strategy: DocumentImportStrategy): Promise<DocumentImportResult> {
    const document = await this.prisma.knowledgeDocument.findUnique({ where: { id: documentId } })
    if (!document) throw new NotFoundException('文档不存在')

    let processedBy: DocumentImportResult['processedBy'] = 'parser'
    let ocrAttempted = false
    let ocrError: string | undefined
    let pagesProcessed: number | undefined
    let textLength: number | undefined

    if (strategy === 'ocr') {
      const ocrResult = await this.ocr.ocrDocument(documentId)
      ocrAttempted = true
      if (!ocrResult.success) throw new Error(ocrResult.error || 'OCR处理失败')
      processedBy = 'ocr'
      pagesProcessed = ocrResult.pagesProcessed
      textLength = ocrResult.textLength
    } else {
      await this.parser.parseDocument(documentId)
      let updated = await this.readDocument(documentId)

      if (strategy === 'automatic' && document.fileType === 'pdf' && this.shouldTryOcr(updated)) {
        ocrAttempted = true
        const ocrResult = await this.ocr.ocrDocument(documentId)
        if (ocrResult.success) {
          processedBy = 'parser_then_ocr'
          pagesProcessed = ocrResult.pagesProcessed
          textLength = ocrResult.textLength
          updated = await this.readDocument(documentId)
        } else {
          ocrError = ocrResult.error || 'OCR处理失败'
        }
      }
    }

    const updated = await this.readDocument(documentId)
    await this.syncKnowledgeBase(updated.knowledgeBaseId)
    return {
      documentId,
      knowledgeBaseId: updated.knowledgeBaseId,
      chunkStatus: updated.chunkStatus,
      totalChunks: updated.totalChunks,
      qualityStatus: updated.qualityStatus,
      failureReason: updated.failureReason,
      processedBy,
      ocrAttempted,
      ...(ocrError ? { ocrError } : {}),
      ...(pagesProcessed === undefined ? {} : { pagesProcessed }),
      ...(textLength === undefined ? {} : { textLength }),
    }
  }

  private shouldTryOcr(document: { totalChunks: number; qualityStatus: number | null }): boolean {
    return document.totalChunks === 0 || document.qualityStatus === 3
  }

  private async readDocument(documentId: number) {
    const document = await this.prisma.knowledgeDocument.findUnique({ where: { id: documentId } })
    if (!document) throw new NotFoundException('文档不存在')
    return document
  }

  private async syncKnowledgeBase(knowledgeBaseId: number) {
    const chunks = await this.prisma.knowledgeChunk.aggregate({
      where: { document: { knowledgeBaseId } },
      _count: true,
    })
    await this.prisma.knowledgeBase.update({
      where: { id: knowledgeBaseId },
      data: {
        totalChunks: chunks._count,
        parseStatus: chunks._count > 0 ? 2 : 0,
      },
    })
  }

  /**
   * Private-only #107 seam. Existing import entry points deliberately do not
   * call it: the legacy lifecycle remains the production path until cutover.
   *
   * Candidate compilation happens before begin, so parse/OCR failure cannot
   * allocate a generation or write version-private artifacts. On success the
   * fixed request identity is handed to DocumentVersioning, which owns source
   * staging, attempt/CAS, immutable artifacts and promotion.
   */
  private async compileVersionedCandidate(input: VersionedCandidateCompileInput): Promise<VersionedCandidateCompileResult> {
    if (!this.versioning || !this.artifactCompiler) {
      throw new ConflictException('版本化导入私有 capability 未装配')
    }
    if (!Number.isInteger(input.documentId) || input.documentId < 1 || !input.stagingObjectRef) {
      throw new ConflictException('版本化导入 staging descriptor 不合法')
    }

    const document = await (this.prisma as any).knowledgeDocument.findUnique({
      where: { id: input.documentId },
      include: {
        knowledgeBase: { select: { textbookId: true } },
        currentReadyVersion: { select: { versionRef: true } },
      },
    })
    if (!document) throw new NotFoundException('文档不存在')

    const staged = await this.versioning.inspectStagingSource({
      documentId: input.documentId,
      stagingObjectRef: input.stagingObjectRef,
    })
    const documentKind = document.knowledgeBase?.textbookId ? 'textbook' as const : 'generic' as const
    const source = {
      filePath: staged.trustedPath,
      storageObjectRef: staged.expectedStorageObjectRef,
      fileName: staged.fileName,
      mediaType: staged.mediaType,
      sizeBytes: staged.sizeBytes,
      sha256: staged.sha256,
    }
    const compiled = await this.artifactCompiler.compile({ documentId: input.documentId, documentKind, source })
    if (!compiled.ok) return { status: 'candidate_failed', failureCode: compiled.failureCode }

    const policyFingerprint = this.versionedPolicyFingerprint(documentKind)
    const beginInput = {
      documentId: input.documentId,
      createdById: document.uploadedById,
      idempotencyKey: `document-version-import:v1:${input.documentId}:${source.sha256}:${policyFingerprint}`,
      documentKind,
      retrievalMode: 'lexical' as const,
      parserVersion: this.parserVersion(compiled.candidate),
      displayTitleSnapshot: document.fileName,
      policyFingerprint,
      source: {
        storageObjectRef: input.stagingObjectRef,
        fileName: source.fileName,
        mediaType: source.mediaType,
        sizeBytes: source.sizeBytes,
        sha256: source.sha256,
      },
    }
    const attempt = input.receipt
      ? input.receipt.reclaim
        ? await this.versioning.reclaimReceiptBound(input.receipt.commandRef, input.receipt.expectedStateVersion)
        : await this.versioning.beginReceiptBound({ ...beginInput, commandRef: input.receipt.commandRef, expectedReceiptStateVersion: input.receipt.expectedStateVersion, leaseExpiresAt: new Date(Date.now() + 5 * 60_000) })
      : await this.versioning.begin(beginInput)
    if (attempt.status !== 'building' || !attempt.attemptToken) {
      return { status: 'ready', versionRef: attempt.versionRef }
    }

    const writeInput: any = this.bindCandidate(
      compiled.candidate,
      attempt.versionRef,
      attempt.attemptToken,
      attempt.stateVersion,
    )
    if (input.receipt) writeInput.receiptGuard = { commandRef: input.receipt.commandRef, expectedReceiptStateVersion: input.receipt.expectedStateVersion + 1, leaseToken: attempt.attemptToken }
    const written = await this.versioning.writeArtifacts(writeInput)
    const promoteInput: any = {
      versionRef: attempt.versionRef,
      attemptToken: attempt.attemptToken,
      expectedStateVersion: written.stateVersion,
      expectedCurrentVersionRef: document.currentReadyVersion?.versionRef ?? null,
    }
    if (input.receipt) promoteInput.receiptGuard = { commandRef: input.receipt.commandRef, expectedReceiptStateVersion: input.receipt.expectedStateVersion + 2, leaseToken: attempt.attemptToken }
    const promoted = await this.versioning.promoteDocument(promoteInput)
    return { status: promoted.status, versionRef: promoted.versionRef }
  }

  private versionedPolicyFingerprint(documentKind: 'textbook' | 'generic'): string {
    return createHash('sha256')
      .update(`document-version-import/v1|${documentKind}|lexical`)
      .digest('hex')
  }

  private parserVersion(candidate: DocumentVersionArtifactCandidate): string | undefined {
    return typeof candidate.manifest.parserVersion === 'string'
      ? candidate.manifest.parserVersion
      : undefined
  }

  private bindCandidate(
    candidate: DocumentVersionArtifactCandidate,
    versionRef: string,
    attemptToken: string,
    expectedStateVersion: number,
  ): WriteArtifactsInput {
    const outlineRefs = new Map(candidate.outlines.map(outline => [
      outline.outlineKey,
      `document-outline-version:${versionRef}:${outline.chapterNo}`,
    ]))
    const contents = candidate.contents.map(content => ({
      contentRef: `document-content-version:${versionRef}:${content.sortOrder}`,
      contentType: content.contentType,
      pageNumber: content.pageNumber,
      sheetName: content.sheetName,
      rowIndex: content.rowIndex,
      sectionIndex: content.sectionIndex,
      title: content.title,
      content: content.content,
      charCount: content.charCount,
      sortOrder: content.sortOrder,
      metadata: content.metadata,
      contentHash: content.contentHash,
    }))
    const blocks = candidate.blocks.map(block => ({
      blockRef: `document-block-version:${versionRef}:${block.blockIndex}`,
      blockIndex: block.blockIndex,
      blockType: block.blockType,
      content: block.content,
      normalizedContent: block.normalizedContent,
      isPreviewVisible: block.isPreviewVisible,
      isRagEligible: block.isRagEligible,
      qualityLevel: block.qualityLevel,
      issueReasons: block.issueReasons,
      stats: block.stats,
      source: block.source,
      contentHash: block.contentHash,
    }))
    const chunks = candidate.chunks.map(chunk => ({
      chunkRef: `document-chunk-version:${versionRef}:${chunk.chunkIndex}`,
      chunkIndex: chunk.chunkIndex,
      content: chunk.content,
      contentHash: chunk.contentHash,
      tokenCount: chunk.tokenCount,
      blockIdRange: chunk.blockIdRange,
      metadata: chunk.metadata,
    }))
    const outlines = candidate.outlines.map(outline => ({
      outlineRef: outlineRefs.get(outline.outlineKey)!,
      chapterNo: outline.chapterNo,
      chapterLabel: outline.chapterLabel,
      chapterTitle: outline.chapterTitle,
      chunkStartIndex: outline.chunkStartIndex,
      chunkEndIndex: outline.chunkEndIndex,
      pageStart: outline.pageStart,
      pageEnd: outline.pageEnd,
      sortOrder: outline.sortOrder,
      sourceText: outline.sourceText,
      confidence: outline.confidence,
      contentHash: outline.contentHash,
    }))
    const sections = candidate.sections.map(section => ({
      sectionRef: `document-section-version:${outlineRefs.get(section.outlineKey)!}:${section.sectionNo}`,
      outlineRef: outlineRefs.get(section.outlineKey)!,
      sectionNo: section.sectionNo,
      sectionTitle: section.sectionTitle,
      pageNumber: section.pageNumber,
      sortOrder: section.sortOrder,
      contentHash: section.contentHash,
    }))
    return {
      versionRef,
      attemptToken,
      expectedStateVersion,
      contents,
      blocks,
      chunks,
      outlines,
      sections,
      manifest: candidate.manifest,
      structureContentHash: candidate.structureContentHash,
      rootProjection: this.rootProjection(candidate.rootCompatibilityProjection),
    }
  }

  private rootProjection(projection: DocumentVersionArtifactCandidate['rootCompatibilityProjection']): RootCompatibilityProjection {
    return {
      fileName: projection.fileName,
      fileType: projection.fileType,
      fileSizeBytes: projection.fileSizeBytes,
      filePath: projection.filePath,
      fileHash: projection.fileHash,
      chunkStatus: projection.chunkStatus,
      totalChunks: projection.totalChunks,
      totalPages: projection.totalPages,
      totalSheets: projection.totalSheets,
      totalRows: projection.totalRows,
      failureReason: projection.failureReason,
      qualityStatus: projection.qualityStatus,
      qualityCheckedAt: projection.qualityCheckedAt.toISOString(),
    }
  }

}

import { ConflictException, Inject, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { DocumentParserService, type PdfParseResult } from '../document-parser/document-parser.service'
import { OcrService } from '../ocr/ocr.service'
import {
  DOCUMENT_VERSION_ARTIFACT_COMPILER,
  DocumentVersionArtifactCandidate,
  DocumentVersionArtifactCompiler,
  type DocumentVersionArtifactCompileResult,
  ParsedDocumentCandidate,
} from './document-version-artifact-compiler'
import {
  DocumentVersioningService,
  RootCompatibilityProjection,
  WriteArtifactsInput,
  DocumentPromotionWork,
  canonicalVectorHash,
} from './document-versioning.service'
import { EmbeddingService } from '../rag/embedding.service'
import { EmbeddingError } from '../learning-core/ports/embedding.port'
import { textbookEmbeddingTarget } from '../rag/textbook-embedding-policy'
import { assertWritablePdfRoot, pdfRootSelection, samplePhysicalPages, TEXTBOOK_PDF_PARSER, type PdfTocEntry, type TextbookPdfCompileOptions } from './textbook-pdf-pages'
import {
  DOCUMENT_VERSION_QUALITY_POLICY_VERSION,
  DocumentVersionQualityReviewService,
} from './document-version-quality-review.service'

const stableJson = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>
    return `{${Object.keys(object).sort().map(key => `${JSON.stringify(key)}:${stableJson(object[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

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

export type VersionedCandidateCompileResult =
  | { status: 'ready'; versionRef: string }
  | { status: 'candidate_failed'; failureCode: string }

type VersionedCandidateCompileInput = {
  documentId: number
  stagingObjectRef: string
  /** Only the verified-textbook command path may supply this pure candidate. */
  parsed?: ParsedDocumentCandidate
  physicalPdf?: TextbookPdfCompileOptions
  previousVersionRef?: string
  promotionWork?: DocumentPromotionWork
  receipt?: { commandRef: string; expectedStateVersion: number; retryStateVersion?: number }
  onStage?: (stage: 'validating' | 'quality_review' | 'embedding' | 'retrieval_validation') => Promise<void>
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
    @Optional() private readonly embedder?: EmbeddingService,
    @Optional() private readonly qualityReview?: DocumentVersionQualityReviewService,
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

  /** Rebuild one pre-existing root through the version-private pipeline.
   * Caller selection is deliberately outside this service; this method never
   * accepts a filesystem path or an arbitrary source hash. */
  async rebuildExistingVersion(documentId: number, onStage?: VersionedCandidateCompileInput['onStage']): Promise<VersionedCandidateCompileResult> {
    if (!this.versioning) throw new ConflictException('版本化 backfill capability 未装配')
    const staged = await this.versioning.stageBackfillSource(documentId)
    return this.compileVersionedCandidate({ documentId, stagingObjectRef: staged.storageObjectRef, onStage })
  }

  /**
   * Receives a page-level candidate that was validated at the authenticated
   * boundary. The versioned lifecycle still owns source inspection, artifact
   * writes, quality review, embeddings, and promotion.
   */
  async compileVerifiedTextbookCandidate(input: VersionedCandidateCompileInput & { parsed: ParsedDocumentCandidate }): Promise<VersionedCandidateCompileResult> {
    return this.compileVersionedCandidate(input)
  }

  compileTextbookPdf(input: VersionedCandidateCompileInput & { physicalPdf: TextbookPdfCompileOptions }) {
    return this.compileVersionedCandidate(input)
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
      const parsed = await this.parser.parseDocument(documentId)
      if (parsed && parsed.pdfPages) {
        const pages = parsed.pdfPages
        pagesProcessed = pages.processed
        ocrAttempted = pages.ocrPages > 0
        if (pages.ocrSucceeded > 0) processedBy = 'parser_then_ocr'
        if (pages.unavailablePages > 0) ocrError = `${pages.unavailablePages} 个 PDF 物理页未能完成识别`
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
        currentReadyVersion: { select: { versionRef: true, parserVersion: true } },
        ...(input.physicalPdf ? { _count: pdfRootSelection._count } : {}),
      },
    })
    if (!document) throw new NotFoundException('文档不存在')

    const staged = await this.versioning.inspectStagingSource({
      documentId: input.documentId,
      stagingObjectRef: input.stagingObjectRef,
    })
    const documentKind = input.physicalPdf || document.knowledgeBase?.textbookId ? 'textbook' as const : 'generic' as const
    const source = {
      filePath: staged.trustedPath,
      storageObjectRef: staged.expectedStorageObjectRef,
      fileName: staged.fileName,
      mediaType: staged.mediaType,
      sizeBytes: staged.sizeBytes,
      sha256: staged.sha256,
    }
    const compileInput = { documentId: input.documentId, documentKind, source, ...(input.parsed ? { parsed: input.parsed } : {}) }
    let compiled: DocumentVersionArtifactCompileResult
    if (input.physicalPdf) {
      assertWritablePdfRoot(document)
      if (!this.embedder || this.embedder.isLexicalMode()) return { status: 'candidate_failed', failureCode: 'PDF_VECTOR_TARGET_REQUIRED' }
      const bookmarks: PdfTocEntry[] = []
      const previous = input.previousVersionRef
        ? await this.recoverPhysicalPages(input.documentId, input.previousVersionRef, source.sha256, bookmarks)
        : undefined
      const pdf = previous ?? await this.parser.parsePdf(source.filePath, input.physicalPdf.toc ? undefined : bookmarks, true)
      if (pdf.pdfPageFailures.length) {
        const first = pdf.pdfPageFailures[0]
        return { status: 'candidate_failed', failureCode: `${first.reason}:${first.pageNumber}` }
      }
      await input.physicalPdf.onStage?.('parsed')
      compiled = { ok: true, candidate: this.artifactCompiler.compilePhysicalPdf(compileInput, pdf, input.physicalPdf.toc ?? bookmarks) }
    } else compiled = await this.artifactCompiler.compile(compileInput)
    if (!compiled.ok) return { status: 'candidate_failed', failureCode: compiled.failureCode }
    await input.onStage?.('validating')

    const scopedTarget = textbookEmbeddingTarget({ documentId: document.id, knowledgeBaseId: document.knowledgeBaseId, sourceHash: source.sha256, parserVersion: this.parserVersion(compiled.candidate) })
    const retrieval = scopedTarget ? { mode: 'vector' as const, model: scopedTarget.modelAlias, dimension: scopedTarget.dimension } : this.versionedRetrievalTarget()
    const policyFingerprint = retrieval.mode === 'vector'
      ? this.versionedPolicyFingerprint(documentKind, retrieval.mode, retrieval.model, retrieval.dimension)
      : this.versionedPolicyFingerprint(documentKind, retrieval.mode)
    const beginInput = {
      documentId: input.documentId,
      createdById: document.uploadedById,
      idempotencyKey: this.versionedImportIdempotencyKey(input.documentId, source.sha256, policyFingerprint, compiled.candidate, input.receipt?.retryStateVersion),
      documentKind,
      retrievalMode: retrieval.mode,
      ...(retrieval.mode === 'vector' ? { retrievalModelAlias: retrieval.model, retrievalDimension: retrieval.dimension } : {}),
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
      ? await this.versioning.beginReceiptBound({ ...beginInput, commandRef: input.receipt.commandRef, expectedReceiptStateVersion: input.receipt.expectedStateVersion, leaseExpiresAt: new Date(Date.now() + 5 * 60_000) })
      : await this.versioning.begin(beginInput)
    if (attempt.status !== 'building') {
      return attempt.status === 'ready'
        ? { status: 'ready', versionRef: attempt.versionRef }
        : { status: 'candidate_failed', failureCode: 'VERSIONED_PIPELINE_FAILED' }
    }
    const { attemptToken } = attempt
    const lifecycle = this.versioning
    if (!attemptToken) throw new ConflictException('版本 worker attempt 缺少令牌')

    const publish = async (): Promise<VersionedCandidateCompileResult> => {
      const writeInput: any = this.bindCandidate(
        compiled.candidate,
        attempt.versionRef,
        attemptToken,
        attempt.stateVersion,
      )
      if (input.receipt) writeInput.receiptGuard = { commandRef: input.receipt.commandRef, expectedReceiptStateVersion: input.receipt.expectedStateVersion + 1, leaseToken: attemptToken }
      const written = await lifecycle.writeArtifacts(writeInput)
      await input.physicalPdf?.onStage?.('chunked')
      if (retrieval.mode === 'vector') {
        try {
          await input.onStage?.('quality_review')
          await this.completeVersionedVectorGate({
            versionRef: attempt.versionRef,
            attemptToken,
            chunks: writeInput.chunks,
            modelAlias: retrieval.model,
            dimension: retrieval.dimension,
            scopedTarget,
            physicalPdf: input.physicalPdf,
            onStage: input.onStage,
          })
        } catch (error: any) {
          const failureCode = this.versionedFailureCode(error)
          const receiptGuard = input.receipt
            ? { commandRef: input.receipt.commandRef, expectedReceiptStateVersion: input.receipt.expectedStateVersion + 2, leaseToken: attemptToken }
            : undefined
          await lifecycle.markFailed(attempt.versionRef, attemptToken, written.stateVersion, failureCode, receiptGuard).catch(() => undefined)
          return { status: 'candidate_failed', failureCode }
        }
      }
      const promoteInput: any = {
        versionRef: attempt.versionRef,
        attemptToken,
        expectedStateVersion: written.stateVersion,
        expectedCurrentVersionRef: document.currentReadyVersion?.versionRef ?? null,
      }
      if (input.receipt) promoteInput.receiptGuard = { commandRef: input.receipt.commandRef, expectedReceiptStateVersion: input.receipt.expectedStateVersion + 2, leaseToken: attemptToken }
      const promoted = await lifecycle.promoteDocument(promoteInput, input.promotionWork)
      return { status: promoted.status, versionRef: promoted.versionRef }
    }
    if (input.physicalPdf && input.receipt) return lifecycle.withReceiptHeartbeat(input.receipt.commandRef, attempt.versionRef, attemptToken, publish)
    return publish()
  }

  /** A failed, receipt-bound candidate already has the original PDF's parsed pages.
   * Verify each saved page before reusing OCR output on the same job revision. */
  private async recoverPhysicalPages(documentId: number, versionRef: string, sourceHash: string, bookmarks: PdfTocEntry[]): Promise<PdfParseResult | undefined> {
    const row = await this.prisma.knowledgeDocumentVersion.findFirst({
      where: { documentId, versionRef, status: 'failed', sourceFileHash: sourceHash, parserVersion: TEXTBOOK_PDF_PARSER },
      select: { artifactManifest: true, contents: { orderBy: { sortOrder: 'asc' }, select: { pageNumber: true, sortOrder: true, content: true, contentHash: true, metadata: true } },
        outlines: { orderBy: { sortOrder: 'asc' }, select: { pageStart: true, chapterTitle: true, sections: { orderBy: { sortOrder: 'asc' }, select: { sectionTitle: true, pageNumber: true } } } } },
    })
    if (!row?.artifactManifest) return undefined
    const proof = (row.artifactManifest as any).physicalPdf
    if (proof?.sourceHash !== sourceHash || proof.parserVersion !== TEXTBOOK_PDF_PARSER || proof.pageCount !== row.contents.length) return undefined
    const contents: PdfParseResult['contents'] = []
    for (const page of row.contents) {
      if (page.pageNumber !== contents.length + 1 || page.sortOrder !== contents.length
        || createHash('sha256').update(page.content).digest('hex') !== page.contentHash) return undefined
      contents.push({ type: 'PAGE', pageNumber: page.pageNumber, content: page.content, sectionIndex: page.sortOrder, metadata: page.metadata as Record<string, unknown> })
    }
    for (const chapter of row.outlines) {
      if (chapter.pageStart == null || chapter.sections.some(section => section.pageNumber == null)) return undefined
      bookmarks.push({ page: chapter.pageStart, title: chapter.chapterTitle, children: chapter.sections.map(section => ({ page: section.pageNumber!, title: section.sectionTitle })) })
    }
    return { contents, pageCount: contents.length, fullText: contents.map(page => page.content).join('\n'), pdfPageFailures: [] }
  }

  private versionedRetrievalTarget(): { mode: 'lexical' } | { mode: 'vector'; model: string; dimension: number } {
    if (!this.embedder || this.embedder.isLexicalMode()) return { mode: 'lexical' }
    const target = this.embedder.getTarget()
    if (!target.model || !Number.isInteger(target.dimension) || target.dimension < 1) throw new ConflictException('版本化向量模型配置不合法')
    return { mode: 'vector', model: target.model, dimension: target.dimension }
  }

  private versionedPolicyFingerprint(documentKind: 'textbook' | 'generic', mode: 'lexical' | 'vector', model?: string, dimension?: number): string {
    return createHash('sha256')
      .update(`document-version-import/v2|${documentKind}|${mode}|${model || ''}|${dimension || ''}|${DOCUMENT_VERSION_QUALITY_POLICY_VERSION}`)
      .digest('hex')
  }

  private async completeVersionedVectorGate(input: { versionRef: string; attemptToken: string; chunks: Array<{ chunkIndex: number; contentHash: string; content: string }>; modelAlias: string; dimension: number; scopedTarget?: { modelAlias: string; dimension: number; qualityModelAlias: string }; onStage?: VersionedCandidateCompileInput['onStage']; physicalPdf?: TextbookPdfCompileOptions }) {
    if (!this.embedder || !this.qualityReview || !this.versioning) throw new ConflictException('版本化质量或向量 capability 未装配')
    const review = await this.qualityReview.review(input.versionRef, input.scopedTarget?.qualityModelAlias)
    if (review.status !== 'approved') {
      // The provider's free-form reason stays in the review, never in a public job code.
      throw new ConflictException(input.physicalPdf ? 'QUALITY_REVIEW_REJECTED' : review.failureCode || 'QUALITY_REVIEW_REJECTED')
    }
    const inputContentHash = createHash('sha256').update(JSON.stringify(input.chunks.slice().sort((left, right) => left.chunkIndex - right.chunkIndex).map(chunk => ({ chunkIndex: chunk.chunkIndex, contentHash: chunk.contentHash })))).digest('hex')
    const attempt = await this.versionedVectorStage('VECTOR_GENERATION_BEGIN_FAILED', () => this.versioning!.beginRetrieval({
      versionRef: input.versionRef,
      idempotencyKey: `document-version-embedding:v1:${input.versionRef}:${input.modelAlias}:${input.dimension}:${inputContentHash}`,
      modelAlias: input.modelAlias,
      dimension: input.dimension,
      inputContentHash,
    }))
    if (attempt.status !== 'building' || !attempt.attemptToken) {
      if (attempt.status !== 'ready') throw new ConflictException('VECTOR_GENERATION_NOT_READY')
      return
    }
    await input.onStage?.('embedding')
    const vectors = await this.versionedVectorStage('VECTOR_EMBEDDING_FAILED', () => input.scopedTarget
      ? this.embedder!.embedVersionTexts(input.chunks.map(chunk => chunk.content), input.scopedTarget, 'document')
      : this.embedder!.embedTexts(input.chunks.map(chunk => chunk.content), 'document'))
    if (vectors.length !== input.chunks.length || vectors.some(vector => vector.length !== input.dimension)) throw new ConflictException('VECTOR_INTEGRITY_MISMATCH')
    const rows = await this.versioningVectorRows(input.versionRef, input.modelAlias, input.dimension)
    const chunkIds = new Map(rows.map((row: any) => [row.chunkIndex, row.id]))
    const vectorRows = input.chunks.map((chunk, index) => {
      const chunkId = chunkIds.get(chunk.chunkIndex)
      if (!Number.isInteger(chunkId)) throw new ConflictException('VECTOR_SOURCE_DRIFT')
      return {
        chunkId: Number(chunkId),
        vector: vectors[index],
        vectorHash: canonicalVectorHash(vectors[index]),
        inputContentHash: chunk.contentHash,
        dimension: input.dimension,
      }
    })
    const written = await this.versionedVectorStage('VECTOR_PERSIST_FAILED', () => this.versioning!.writeRetrievalVectors({
      embeddingGenerationRef: attempt.embeddingGenerationRef,
      attemptToken: attempt.attemptToken,
      expectedStateVersion: attempt.stateVersion,
      vectors: vectorRows,
    }))
    await input.onStage?.('retrieval_validation')
    let vectorsToCheck = vectors
    if (input.physicalPdf) {
      await input.physicalPdf.onStage?.('embedded')
      const persisted = await this.prisma.documentEmbeddingVector.findMany({
        where: { embeddingGeneration: { embeddingGenerationRef: attempt.embeddingGenerationRef } },
        select: { chunkId: true, vector: true },
      })
      const byChunk = new Map(persisted.map(row => [row.chunkId, row.vector]))
      vectorsToCheck = rows.map((row: any) => byChunk.get(row.id))
      if (vectorsToCheck.some(vector => !Array.isArray(vector) || vector.length !== input.dimension)) throw new Error('VECTOR_INTEGRITY_MISMATCH')
    }
    await this.versionedVectorStage('RETRIEVAL_VALIDATION_FAILED', () => this.assertVersionedRetrieval(input, rows, vectorsToCheck))
    await input.physicalPdf?.onStage?.('verified')
    await this.versionedVectorStage('VECTOR_PROMOTION_FAILED', () => this.versioning!.promoteRetrieval({
      embeddingGenerationRef: attempt.embeddingGenerationRef,
      attemptToken: attempt.attemptToken,
      expectedStateVersion: written.stateVersion,
      expectedPointerStateVersion: null,
    }))
  }

  private async versioningVectorRows(versionRef: string, modelAlias: string, dimension: number) {
    const version = await (this.prisma as any).knowledgeDocumentVersion.findUnique({
      where: { versionRef },
      select: { id: true, retrievalModelAlias: true, retrievalDimension: true, chunks: { orderBy: { chunkIndex: 'asc' }, select: { id: true, chunkIndex: true, content: true, contentHash: true, metadata: true } } },
    })
    if (!version || version.retrievalModelAlias !== modelAlias || version.retrievalDimension !== dimension || version.chunks.length === 0) throw new ConflictException('VECTOR_SOURCE_DRIFT')
    return version.chunks
  }

  private async assertVersionedRetrieval(input: { chunks: Array<{ chunkIndex: number; content: string }>; scopedTarget?: { modelAlias: string; dimension: number }; physicalPdf?: TextbookPdfCompileOptions }, rows: Array<{ chunkIndex: number; content: string; metadata?: { pageStart?: number } }>, documentVectors?: number[][]) {
    if (!this.embedder || rows.length !== input.chunks.length) throw new ConflictException('RETRIEVAL_VALIDATION_FAILED')
    let anchors = rows.length <= 3 ? rows : [rows[0], rows[Math.floor(rows.length / 2)], rows.at(-1)!]
    if (input.physicalPdf) {
      const pages = rows.map(row => row.metadata?.pageStart)
      if (pages.some(page => !Number.isSafeInteger(page) || page! < 1)) throw new Error('PDF_PAGE_PROVENANCE_INVALID')
      anchors = samplePhysicalPages(pages as number[]).map(page => rows.find(row => row.metadata?.pageStart === page)!)
    }
    for (const anchor of anchors) {
      const offset = input.physicalPdf ? Math.max(0, Math.floor((anchor.content.length - 180) / 2)) : 0
      const query = anchor.content.slice(offset, offset + 180)
      if (!query.trim()) throw new ConflictException('RETRIEVAL_VALIDATION_FAILED')
      const queryVector = input.scopedTarget
        ? (await this.embedder.embedVersionTexts([query], input.scopedTarget, 'query'))[0]
        : await this.embedder.embedText(query, 'query')
      const vectors = documentVectors || await this.embedder.embedTexts(rows.map(row => row.content), 'document')
      let bestIndex = -1
      let bestScore = Number.NEGATIVE_INFINITY
      for (let index = 0; index < vectors.length; index++) {
        const score = this.embedder.cosineSimilarity(queryVector, vectors[index])
        if (score > bestScore) { bestScore = score; bestIndex = index }
      }
      if (bestIndex < 0 || (input.physicalPdf ? rows[bestIndex].metadata?.pageStart !== anchor.metadata?.pageStart : rows[bestIndex].chunkIndex !== anchor.chunkIndex)) throw new ConflictException('RETRIEVAL_VALIDATION_FAILED')
    }
  }

  private versionedFailureCode(error: unknown): string {
    if (error instanceof EmbeddingError) return `VECTOR_GATEWAY_${error.code.toUpperCase()}`.slice(0, 100)
    const message = error instanceof Error ? error.message : 'VERSIONED_PIPELINE_FAILED'
    if (new Set([
      'QUALITY_REVIEW_NO_BLOCKS',
      'QUALITY_REVIEW_AI_GROUNDING_MISSING',
      'QUALITY_REVIEW_GATEWAY_UNAVAILABLE',
      'QUALITY_REVIEW_INVALID_RESPONSE',
      'QUALITY_REVIEW_REJECTED',
      'DOCUMENT_VERSION_QUALITY_MODEL_ALIAS_REQUIRED',
      'VECTOR_GENERATION_BEGIN_FAILED',
      'VECTOR_GENERATION_NOT_READY',
      'VECTOR_EMBEDDING_FAILED',
      'VECTOR_INTEGRITY_MISMATCH',
      'VECTOR_PERSIST_FAILED',
      'VECTOR_PROMOTION_FAILED',
      'VECTOR_PROMOTION_SOURCE_EMPTY',
      'VECTOR_PROMOTION_SOURCE_HASH_DRIFT',
      'VECTOR_PROMOTION_VECTOR_COUNT_MISMATCH',
      'VECTOR_PROMOTION_VECTOR_DUPLICATE',
      'VECTOR_PROMOTION_VECTOR_DIMENSION_MISMATCH',
      'VECTOR_PROMOTION_VECTOR_SHAPE_INVALID',
      'VECTOR_PROMOTION_VECTOR_HASH_MISMATCH',
      'VECTOR_PROMOTION_CONTENT_HASH_MISMATCH',
      'VECTOR_SOURCE_DRIFT',
      'RETRIEVAL_VALIDATION_FAILED',
    ]).has(message)) return message
    return 'VERSIONED_PIPELINE_FAILED'
  }

  private async versionedVectorStage<T>(failureCode: string, operation: () => Promise<T>): Promise<T> {
    try {
      return await operation()
    } catch (error) {
      if (error instanceof EmbeddingError || this.versionedFailureCode(error) !== 'VERSIONED_PIPELINE_FAILED') throw error
      throw new ConflictException(failureCode)
    }
  }

  private parserVersion(candidate: DocumentVersionArtifactCandidate): string | undefined {
    return typeof candidate.manifest.parserVersion === 'string'
      ? candidate.manifest.parserVersion
      : undefined
  }

  /** Artifact metadata such as source pages is part of an immutable revision. */
  private versionedImportIdempotencyKey(documentId: number, sourceHash: string, policyFingerprint: string, candidate: DocumentVersionArtifactCandidate, retryStateVersion?: number): string {
    const artifactFingerprint = createHash('sha256').update(stableJson({
      parserVersion: this.parserVersion(candidate) || null,
      manifest: candidate.manifest,
      structureContentHash: candidate.structureContentHash,
      contents: candidate.contents.map(item => ({ sortOrder: item.sortOrder, contentHash: item.contentHash, metadata: item.metadata })),
      blocks: candidate.blocks.map(item => ({ blockIndex: item.blockIndex, contentHash: item.contentHash, source: item.source })),
      chunks: candidate.chunks.map(item => ({ chunkIndex: item.chunkIndex, contentHash: item.contentHash, blockIdRange: item.blockIdRange, metadata: item.metadata })),
      outlines: candidate.outlines.map(item => ({ chapterNo: item.chapterNo, contentHash: item.contentHash, pageStart: item.pageStart, pageEnd: item.pageEnd })),
      sections: candidate.sections.map(item => ({ outlineKey: item.outlineKey, sectionNo: item.sectionNo, contentHash: item.contentHash, pageNumber: item.pageNumber })),
    })).digest('hex')
    const keyFingerprint = createHash('sha256').update(JSON.stringify({ sourceHash, policyFingerprint, artifactFingerprint })).digest('hex')
    return retryStateVersion === undefined
      ? `document-version-import:v2:${documentId}:${keyFingerprint}`
      : `document-version-import:v2:${documentId}:${keyFingerprint}:retry:${retryStateVersion}`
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

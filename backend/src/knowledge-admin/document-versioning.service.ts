import { ConflictException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common'
import { createHash, randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { DOCUMENT_VERSION_SOURCE_STORAGE, DocumentVersionSourceStorage } from './document-versioning.ports'

type DocumentVersioningSourceStorage = Pick<DocumentVersionSourceStorage,
  'acceptBackfillSource' | 'authorizeStagingCleanup' | 'cleanupStaging'
  | 'stageImmutable' | 'inspectStaging' | 'authorizeCleanup' | 'cleanupUnbound'
>

type DocumentKind = 'textbook' | 'generic'
type RetrievalMode = 'lexical' | 'vector'

export type BeginDocumentVersionInput = {
  documentId: number
  createdById: number
  idempotencyKey: string
  documentKind: DocumentKind
  retrievalMode: RetrievalMode
  retrievalModelAlias?: string
  retrievalDimension?: number
  parserVersion?: string
  displayTitleSnapshot?: string
  policyFingerprint: string
  source: { storageObjectRef: string; fileName: string; mediaType: string; sizeBytes: number; sha256: string; bytes?: Buffer }
}

export type VersionAttempt = { versionRef: string; generation: number; stateVersion: number; attemptToken?: string; status: 'building' | 'ready' | 'failed' }
/** Promote only claims the worker attempt and current pointer CAS.  Artifact
 * hashes and the root projection are saved by writeArtifacts, never supplied
 * again by a caller at promotion time. */
export type PromoteDocumentVersionInput = { versionRef: string; attemptToken: string; expectedStateVersion: number; expectedCurrentVersionRef?: string | null }
/** Trusted in-process work committed with promotion; never supplied by HTTP input. */
export type DocumentPromotionWork = (tx: PrismaClient, versionRef: string) => Promise<void>
export type RootCompatibilityProjection = {
  fileName: string
  fileType: string
  fileSizeBytes: number
  filePath: string
  fileHash: string
  chunkStatus: number
  totalChunks: number
  totalPages: number
  totalSheets: number
  totalRows: number
  failureReason: string | null
  qualityStatus: number
  qualityCheckedAt: string | Date | null
}
export type WriteArtifactsInput = {
  versionRef: string; attemptToken: string; expectedStateVersion: number
  receiptGuard?: ReceiptAttemptGuard
  contents: Array<{ contentRef: string; contentType: string; pageNumber?: number | null; sheetName?: string | null; rowIndex?: number | null; sectionIndex?: number | null; title?: string | null; content: string; charCount: number; sortOrder: number; metadata?: unknown; contentHash: string }>
  blocks: Array<{ blockRef: string; blockIndex: number; blockType: string; content: string; normalizedContent: string; isPreviewVisible: boolean; isRagEligible: boolean; qualityLevel: string; issueReasons?: unknown; stats?: unknown; source?: unknown; contentHash: string }>
  chunks: Array<{ chunkRef: string; chunkIndex: number; content: string; contentHash: string; tokenCount: number; blockIdRange?: unknown; metadata?: unknown }>
  outlines: Array<{ outlineRef: string; chapterNo: number; chapterLabel: string; chapterTitle: string; chunkStartIndex?: number | null; chunkEndIndex?: number | null; pageStart?: number | null; pageEnd?: number | null; sortOrder: number; sourceText?: string | null; confidence: string; contentHash: string }>
  sections: Array<{ sectionRef: string; outlineRef: string; sectionNo: string; sectionTitle: string; pageNumber?: number | null; sortOrder: number; contentHash: string }>
  manifest: Record<string, unknown>
  structureContentHash: string
  rootProjection: RootCompatibilityProjection
}
export type ReceiptAttemptGuard = { commandRef: string; expectedReceiptStateVersion: number; leaseToken: string }
export type ReceiptBoundBeginInput = BeginDocumentVersionInput & { commandRef: string; expectedReceiptStateVersion: number; leaseExpiresAt: Date }
export type BeginRetrievalInput = { versionRef: string; idempotencyKey: string; modelAlias: string; dimension: number; inputContentHash: string }
export type RetrievalAttempt = { embeddingGenerationRef: string; generation: number; stateVersion: number; status: 'building' | 'ready' | 'failed'; attemptToken?: string }
export type WriteRetrievalVectorsInput = { embeddingGenerationRef: string; attemptToken: string; expectedStateVersion: number; vectors: Array<{ chunkId: number; vector: number[]; vectorHash: string; inputContentHash: string; dimension: number }> }
export type PromoteRetrievalInput = { embeddingGenerationRef: string; attemptToken: string; expectedStateVersion: number; expectedPointerStateVersion?: number | null }

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')
// PostgreSQL JSONB preserves numeric value, not the caller's decimal spelling.
// Twelve significant digits are stable across the JS number -> JSONB -> JS
// round trip while remaining far more precise than provider embeddings.
export const canonicalVectorHash = (vector: number[]) => sha256(stableJson(vector.map(value => Number(value.toPrecision(12)))))
const stableJson = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>
    return `{${Object.keys(object).sort().map(key => `${JSON.stringify(key)}:${stableJson(object[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

@Injectable()
export class DocumentVersioningService {
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    @Optional() @Inject(DOCUMENT_VERSION_SOURCE_STORAGE) private readonly sourceStorage?: DocumentVersioningSourceStorage,
  ) {}

  async begin(input: BeginDocumentVersionInput): Promise<VersionAttempt> {
    this.assertBeginInput(input)
    if (!this.sourceStorage?.cleanupUnbound) throw new ConflictException('不可变 source storage/cleanup capability 未装配')
    const sourceStorage = this.sourceStorage
    const source = { fileName: input.source.fileName, mediaType: input.source.mediaType, sizeBytes: input.source.sizeBytes, sha256: input.source.sha256 }
    const fingerprint = sha256(stableJson({
      documentId: input.documentId, documentKind: input.documentKind, retrievalMode: input.retrievalMode,
      retrievalModelAlias: input.retrievalModelAlias ?? null, retrievalDimension: input.retrievalDimension ?? null,
      parserVersion: input.parserVersion ?? null, displayTitleSnapshot: input.displayTitleSnapshot ?? null,
      policyFingerprint: input.policyFingerprint, source,
    }))
    const db = this.prisma as any
    let stagedRef: string | undefined
    let loserStagedRef: string | undefined
    try {
      const existingReceipt = await db.$transaction(async (tx: any) => {
        await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock($1)', input.documentId)
        const document = await tx.knowledgeDocument.findUnique({ where: { id: input.documentId } })
        if (!document) throw new NotFoundException('文档不存在')
        const existing = await tx.knowledgeDocumentVersion.findFirst({ where: { documentId: input.documentId, idempotencyKey: input.idempotencyKey } })
        if (existing) {
          if (existing.canonicalInputFingerprint !== fingerprint) throw new ConflictException('幂等键已用于不同版本输入')
          return { versionRef: existing.versionRef, generation: existing.generation, stateVersion: existing.stateVersion, status: existing.status as VersionAttempt['status'] }
        }
        return null
      })
      if (existingReceipt) return existingReceipt
      const staged = await sourceStorage.stageImmutable(input.source)
      if (!staged.storageObjectRef) throw new ConflictException('不可变 source storage 复核失败')
      stagedRef = staged.storageObjectRef
      if (staged.sha256 !== input.source.sha256 || staged.sizeBytes !== input.source.sizeBytes) throw new ConflictException('不可变 source storage 复核失败')
      const result = await db.$transaction(async (tx: any) => {
        await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock($1)', input.documentId)
        await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock(hashtext($1))', staged.storageObjectRef)
        const document = await tx.knowledgeDocument.findUnique({ where: { id: input.documentId } })
        if (!document) throw new NotFoundException('文档不存在')
        const cleanupPending = tx.documentVersionCleanupAudit
          ? await tx.documentVersionCleanupAudit.findFirst({ where: { targetRef: staged.storageObjectRef, status: 'pending' } })
          : null
        if (cleanupPending) throw new ConflictException('source cleanup authorization 正在执行')
        const existing = await tx.knowledgeDocumentVersion.findFirst({ where: { documentId: input.documentId, idempotencyKey: input.idempotencyKey }, include: { source: { select: { storageObjectRef: true } } } })
        if (existing) {
          loserStagedRef = existing.source?.storageObjectRef === stagedRef ? undefined : stagedRef
          stagedRef = undefined
          if (existing.canonicalInputFingerprint !== fingerprint) throw new ConflictException('幂等键已用于不同版本输入')
          return { versionRef: existing.versionRef, generation: existing.generation, stateVersion: existing.stateVersion, status: existing.status as VersionAttempt['status'] }
        }
        const attemptToken = randomUUID()
        const allocation = await tx.knowledgeDocument.update({ where: { id: input.documentId }, data: { nextVersionGeneration: { increment: 1 } }, select: { nextVersionGeneration: true } })
        const generation = allocation.nextVersionGeneration
        const versionRef = `document-version:${input.documentId}:${generation}`
        const version = await tx.knowledgeDocumentVersion.create({
          data: {
            versionRef, documentId: input.documentId, generation, idempotencyKey: input.idempotencyKey,
            canonicalInputFingerprint: fingerprint, attemptTokenHash: sha256(attemptToken), stateVersion: 1,
            documentKind: input.documentKind, retrievalMode: input.retrievalMode,
            retrievalModelAlias: input.retrievalMode === 'vector' ? input.retrievalModelAlias : null,
            retrievalDimension: input.retrievalMode === 'vector' ? input.retrievalDimension : null,
            versionPolicyFingerprint: input.policyFingerprint, status: 'building',
            sourceFileNameSnapshot: source.fileName, sourceFileType: source.mediaType,
            sourceFileSizeBytes: source.sizeBytes, sourceFileHash: source.sha256,
            displayTitleSnapshot: input.displayTitleSnapshot, parserVersion: input.parserVersion, createdById: input.createdById,
            source: { create: { sourceRef: `document-source:${randomUUID()}`, storageObjectRef: staged.storageObjectRef,
              fileNameSnapshot: source.fileName, mediaType: source.mediaType, sizeBytes: source.sizeBytes, sha256: source.sha256 } },
          },
        })
        return { versionRef: version.versionRef, generation: version.generation, stateVersion: version.stateVersion, attemptToken, status: 'building' as const }
      })
      stagedRef = undefined
      if (loserStagedRef) await this.cleanupUnboundAfterBeginFailure(input, loserStagedRef, 'begin_loser')
      return result
    } catch (error) {
      if (stagedRef) await this.cleanupUnboundAfterBeginFailure(input, stagedRef, 'begin_database_failure')
      if (loserStagedRef) await this.cleanupUnboundAfterBeginFailure(input, loserStagedRef, 'begin_loser')
      throw error
    }
  }

  async beginReceiptBound(input: ReceiptBoundBeginInput): Promise<VersionAttempt> {
    this.assertBeginInput(input)
    if (!(input.leaseExpiresAt instanceof Date) || input.leaseExpiresAt.valueOf() <= Date.now()) throw new ConflictException('receipt lease 过期')
    if (!this.sourceStorage?.stageImmutable || !this.sourceStorage?.cleanupUnbound) {
      throw new ConflictException('不可变 source storage/cleanup capability 未装配')
    }
    const sourceStorage = this.sourceStorage
    const source = {
      fileName: input.source.fileName,
      mediaType: input.source.mediaType,
      sizeBytes: input.source.sizeBytes,
      sha256: input.source.sha256,
    }
    const fingerprint = this.beginFingerprint(input, source)
    const staged = await sourceStorage.stageImmutable(input.source)
    if (!staged.storageObjectRef || staged.sha256 !== source.sha256 || staged.sizeBytes !== source.sizeBytes) {
      if (staged.storageObjectRef) await this.cleanupUnboundAfterBeginFailure(input, staged.storageObjectRef, 'receipt_begin_source_mismatch')
      throw new ConflictException('不可变 source storage 复核失败')
    }
    let immutableRef: string | undefined = staged.storageObjectRef
    const db = this.prisma as any
    try {
      const result = await db.$transaction(async (tx: any) => {
        // The receipt is the online lifecycle owner.  Lock it before looking
        // at a version so an accepted command cannot leave a naked generation.
        await tx.$executeRawUnsafe?.('SELECT "id" FROM rag."document_version_write_receipts" WHERE "command_ref" = $1 FOR UPDATE', input.commandRef)
        const receipt = await tx.documentVersionWriteReceipt.findUnique({ where: { commandRef: input.commandRef } })
        if (!receipt || receipt.status !== 'accepted' || receipt.stateVersion !== input.expectedReceiptStateVersion || receipt.documentId !== input.documentId) {
          throw new ConflictException('receipt begin 已过期或状态已变化')
        }
        await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock($1)', input.documentId)
        await tx.$executeRawUnsafe?.('SELECT "id" FROM rag."knowledge_documents" WHERE "id" = $1 FOR UPDATE', input.documentId)
        const document = await tx.knowledgeDocument.findUnique({ where: { id: input.documentId } })
        if (!document) throw new NotFoundException('文档不存在')
        const existing = await tx.knowledgeDocumentVersion.findFirst({
          where: { documentId: input.documentId, idempotencyKey: input.idempotencyKey },
        })
        if (existing) {
          if (existing.canonicalInputFingerprint !== fingerprint || existing.versionRef !== receipt.versionRef) {
            throw new ConflictException('receipt/version 幂等状态已漂移')
          }
          return { versionRef: existing.versionRef, generation: existing.generation, stateVersion: existing.stateVersion, status: existing.status as VersionAttempt['status'] }
        }
        const attemptToken = randomUUID()
        const allocation = await tx.knowledgeDocument.update({
          where: { id: input.documentId }, data: { nextVersionGeneration: { increment: 1 } }, select: { nextVersionGeneration: true },
        })
        const versionRef = `document-version:${input.documentId}:${allocation.nextVersionGeneration}`
        const version = await tx.knowledgeDocumentVersion.create({
          data: {
            versionRef, documentId: input.documentId, generation: allocation.nextVersionGeneration,
            idempotencyKey: input.idempotencyKey, canonicalInputFingerprint: fingerprint,
            attemptTokenHash: sha256(attemptToken), stateVersion: 1,
            documentKind: input.documentKind, retrievalMode: input.retrievalMode,
            retrievalModelAlias: input.retrievalMode === 'vector' ? input.retrievalModelAlias : null,
            retrievalDimension: input.retrievalMode === 'vector' ? input.retrievalDimension : null,
            versionPolicyFingerprint: input.policyFingerprint, status: 'building',
            sourceFileNameSnapshot: source.fileName, sourceFileType: source.mediaType,
            sourceFileSizeBytes: source.sizeBytes, sourceFileHash: source.sha256,
            displayTitleSnapshot: input.displayTitleSnapshot, parserVersion: input.parserVersion,
            createdById: input.createdById,
            source: { create: {
              sourceRef: `document-source:${randomUUID()}`, storageObjectRef: staged.storageObjectRef,
              fileNameSnapshot: source.fileName, mediaType: source.mediaType,
              sizeBytes: source.sizeBytes, sha256: source.sha256,
            } },
          },
        })
        // Both CASes are deliberately in this transaction.  A lost receipt
        // lease or version state rolls the newly allocated source/version back.
        const receiptClaim = await tx.documentVersionWriteReceipt.updateMany({
          where: { id: receipt.id, status: 'accepted', stateVersion: input.expectedReceiptStateVersion, versionRef: null },
          data: { status: 'building', versionRef, leaseTokenHash: sha256(attemptToken), leaseExpiresAt: input.leaseExpiresAt, stateVersion: { increment: 1 } },
        })
        const versionClaim = await tx.knowledgeDocumentVersion.updateMany({
          where: { id: version.id, status: 'building', stateVersion: 1, attemptTokenHash: sha256(attemptToken) },
          data: { stateVersion: { increment: 1 } },
        })
        if (receiptClaim.count !== 1 || versionClaim.count !== 1) throw new ConflictException('receipt begin 已过期或状态已变化')
        return { versionRef, generation: version.generation, stateVersion: 2, attemptToken, status: 'building' as const }
      })
      immutableRef = undefined
      return result
    } catch (error) {
      if (immutableRef) await this.cleanupUnboundAfterBeginFailure(input, immutableRef, 'receipt_begin_database_failure')
      throw error
    }
  }

  async reclaimReceiptBound(commandRef: string, expectedReceiptStateVersion: number, now = new Date()): Promise<VersionAttempt> {
    const token = randomUUID()
    const db = this.prisma as any
    return db.$transaction(async (tx: any) => {
      await tx.$executeRawUnsafe?.('SELECT "id" FROM rag."document_version_write_receipts" WHERE "command_ref" = $1 FOR UPDATE', commandRef)
      const receipt = await tx.documentVersionWriteReceipt.findUnique({ where: { commandRef } })
      if (!receipt || receipt.status !== 'building' || receipt.stateVersion !== expectedReceiptStateVersion || !receipt.versionRef || !receipt.leaseExpiresAt || new Date(receipt.leaseExpiresAt).valueOf() > now.valueOf()) {
        throw new ConflictException('receipt reclaim 不可用')
      }
      const version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef: receipt.versionRef } })
      if (!version || version.status !== 'building' || version.attemptTokenHash !== receipt.leaseTokenHash) throw new ConflictException('receipt/version attempt 已漂移')
      await tx.$executeRawUnsafe?.('SELECT "id" FROM rag."knowledge_document_versions" WHERE "id" = $1 FOR UPDATE', version.id)
      const receiptUpdate = await tx.documentVersionWriteReceipt.updateMany({
        where: { id: receipt.id, status: 'building', stateVersion: expectedReceiptStateVersion, leaseTokenHash: receipt.leaseTokenHash, leaseExpiresAt: { lte: now } },
        data: { leaseTokenHash: sha256(token), leaseExpiresAt: new Date(now.valueOf() + 5 * 60_000), stateVersion: { increment: 1 } },
      })
      const versionUpdate = await tx.knowledgeDocumentVersion.updateMany({
        where: { id: version.id, status: 'building', stateVersion: version.stateVersion, attemptTokenHash: receipt.leaseTokenHash },
        data: { attemptTokenHash: sha256(token), stateVersion: { increment: 1 } },
      })
      if (receiptUpdate.count !== 1 || versionUpdate.count !== 1) throw new ConflictException('receipt reclaim 已过期或状态已变化')
      return { versionRef: version.versionRef, generation: version.generation, stateVersion: version.stateVersion + 1, attemptToken: token, status: 'building' }
    })
  }

  /**
   * An expired receipt may have written its immutable rows before a worker
   * process died.  Resuming that generation would try to insert the same
   * stable artifact refs again.  Preserve it as a failed audit record and
   * reopen the receipt so the next compile creates a fresh generation.
   */
  async recoverExpiredReceiptBound(commandRef: string, expectedReceiptStateVersion: number, now = new Date()): Promise<{ stateVersion: number }> {
    const db = this.prisma as any
    return db.$transaction(async (tx: any) => {
      await tx.$executeRawUnsafe?.('SELECT "id" FROM rag."document_version_write_receipts" WHERE "command_ref" = $1 FOR UPDATE', commandRef)
      const receipt = await tx.documentVersionWriteReceipt.findUnique({ where: { commandRef } })
      if (!receipt || receipt.status !== 'building' || receipt.stateVersion !== expectedReceiptStateVersion || !receipt.documentId || !receipt.versionRef || !receipt.leaseTokenHash || !receipt.leaseExpiresAt || new Date(receipt.leaseExpiresAt).valueOf() > now.valueOf()) {
        throw new ConflictException('receipt 过期 recovery 不可用')
      }
      let version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef: receipt.versionRef } })
      if (!version || version.documentId !== receipt.documentId || version.status !== 'building' || version.attemptTokenHash !== receipt.leaseTokenHash) {
        throw new ConflictException('receipt/building version 已漂移')
      }
      await tx.$executeRawUnsafe?.('SELECT "id" FROM rag."knowledge_document_versions" WHERE "id" = $1 FOR UPDATE', version.id)
      version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef: receipt.versionRef } })
      if (!version || version.documentId !== receipt.documentId || version.status !== 'building' || version.attemptTokenHash !== receipt.leaseTokenHash) {
        throw new ConflictException('receipt/building version 已漂移')
      }
      const failed = await tx.knowledgeDocumentVersion.updateMany({
        where: { id: version.id, status: 'building', stateVersion: version.stateVersion, attemptTokenHash: receipt.leaseTokenHash },
        data: { status: 'failed', failureCode: 'receipt_lease_expired', stateVersion: { increment: 1 } },
      })
      if (failed.count !== 1) throw new ConflictException('receipt 过期 recovery 已变化')
      const reopened = await tx.documentVersionWriteReceipt.updateMany({
        where: {
          id: receipt.id,
          status: 'building',
          stateVersion: expectedReceiptStateVersion,
          versionRef: receipt.versionRef,
          leaseTokenHash: receipt.leaseTokenHash,
          leaseExpiresAt: { lte: now },
        },
        data: {
          status: 'accepted',
          versionRef: null,
          leaseTokenHash: null,
          leaseExpiresAt: null,
          terminalAt: null,
          stateVersion: { increment: 1 },
        },
      })
      if (reopened.count !== 1) throw new ConflictException('receipt 过期 recovery 已变化')
      return { stateVersion: expectedReceiptStateVersion + 1 }
    })
  }

  /**
   * A receipt-bound attempt can fail after its immutable version was created
   * (for example at the vector gate).  Preserve that failed generation for
   * audit, leave the current ready pointer untouched, and reopen only the
   * receipt so the caller can create a fresh generation with a retry-specific
   * idempotency key.
   */
  async recoverFailedReceiptBound(commandRef: string, expectedReceiptStateVersion: number): Promise<{ stateVersion: number }> {
    const db = this.prisma as any
    return db.$transaction(async (tx: any) => {
      await tx.$executeRawUnsafe?.('SELECT "id" FROM rag."document_version_write_receipts" WHERE "command_ref" = $1 FOR UPDATE', commandRef)
      const receipt = await tx.documentVersionWriteReceipt.findUnique({ where: { commandRef } })
      if (!receipt || receipt.status !== 'failed' || receipt.stateVersion !== expectedReceiptStateVersion || !receipt.documentId || !receipt.versionRef) {
        throw new ConflictException('receipt recovery 不可用')
      }
      const version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef: receipt.versionRef } })
      if (!version || version.documentId !== receipt.documentId || version.status !== 'failed') {
        throw new ConflictException('receipt/failed version 已漂移')
      }
      await tx.$executeRawUnsafe?.('SELECT "id" FROM rag."knowledge_document_versions" WHERE "id" = $1 FOR UPDATE', version.id)
      const reopened = await tx.documentVersionWriteReceipt.updateMany({
        where: {
          id: receipt.id,
          status: 'failed',
          stateVersion: expectedReceiptStateVersion,
          versionRef: receipt.versionRef,
        },
        data: {
          status: 'accepted',
          versionRef: null,
          leaseTokenHash: null,
          leaseExpiresAt: null,
          terminalAt: null,
          stateVersion: { increment: 1 },
        },
      })
      if (reopened.count !== 1) throw new ConflictException('receipt recovery 已过期或状态已变化')
      return { stateVersion: expectedReceiptStateVersion + 1 }
    })
  }

  async inspectStagingSource(input: { documentId: number; stagingObjectRef: string }) {
    if (!Number.isInteger(input.documentId) || input.documentId < 1 || !input.stagingObjectRef || !this.sourceStorage?.inspectStaging) throw new ConflictException('source staging inspection capability 未装配或输入不合法')
    const document = await (this.prisma as any).knowledgeDocument.findUnique({ where: { id: input.documentId }, select: { fileName: true, fileType: true, fileSizeBytes: true, fileHash: true } })
    if (!document) throw new NotFoundException('文档不存在')
    const inspected = await this.sourceStorage.inspectStaging({ storageObjectRef: input.stagingObjectRef, sha256: document.fileHash, sizeBytes: document.fileSizeBytes })
    return { ...inspected, fileName: document.fileName, mediaType: document.fileType }
  }

  /** Internal-only bridge for explicitly allowlisted legacy roots.  The
   * adapter verifies containment and hash before a compiler can see bytes. */
  async stageBackfillSource(documentId: number) {
    if (!Number.isInteger(documentId) || documentId < 1 || !this.sourceStorage?.acceptBackfillSource) {
      throw new ConflictException('legacy source backfill capability 未装配或输入不合法')
    }
    const document = await (this.prisma as any).knowledgeDocument.findUnique({
      where: { id: documentId },
      select: { id: true, filePath: true, fileHash: true, fileSizeBytes: true },
    })
    if (!document) throw new NotFoundException('文档不存在')
    const staged = await this.sourceStorage.acceptBackfillSource({ legacyPath: document.filePath, receiptScope: `backfill:${documentId}` })
    if (staged.sha256 !== document.fileHash || staged.sizeBytes !== document.fileSizeBytes) {
      const authorization = await this.sourceStorage.authorizeStagingCleanup(staged.storageObjectRef)
      await this.sourceStorage.cleanupStaging({ storageObjectRef: staged.storageObjectRef, authorization }).catch(() => undefined)
      throw new ConflictException('legacy source hash 或大小已漂移')
    }
    return staged
  }

  async markFailed(versionRef: string, attemptToken: string, expectedStateVersion: number, failureCode: string, receiptGuard?: ReceiptAttemptGuard) {
    if (!receiptGuard) {
      return (this.prisma as any).knowledgeDocumentVersion.updateMany({
        where: { versionRef, status: 'building', stateVersion: expectedStateVersion, attemptTokenHash: sha256(attemptToken) },
        data: { status: 'failed', failureCode, stateVersion: { increment: 1 } },
      }).then((result: { count: number }) => {
        if (result.count !== 1) throw new ConflictException('版本 worker attempt 已过期或状态已变化')
        return { status: 'failed' as const }
      })
    }
    const db = this.prisma as any
    return db.$transaction(async (tx: any) => {
      const version = await this.requireBuildingAttempt(tx, versionRef, attemptToken, expectedStateVersion)
      const receipt = receiptGuard ? await this.requireReceiptAttempt(tx, receiptGuard, version) : undefined
      const failed = await tx.knowledgeDocumentVersion.updateMany({
        where: { id: version.id, status: 'building', stateVersion: expectedStateVersion, attemptTokenHash: sha256(attemptToken) },
        data: { status: 'failed', failureCode, stateVersion: { increment: 1 } },
      })
      if (failed.count !== 1) throw new ConflictException('版本 worker attempt 已过期或状态已变化')
      if (receipt) await this.advanceReceipt(tx, receipt, receiptGuard!, { status: 'failed', terminalAt: new Date(), leaseTokenHash: null, leaseExpiresAt: null })
      return { status: 'failed' as const }
    })
  }

  async resumeBuilding(versionRef: string, expectedStateVersion: number): Promise<VersionAttempt> {
    const token = randomUUID()
    const db = this.prisma as any
    return db.$transaction(async (tx: any) => {
      const version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef } })
      if (!version) throw new NotFoundException('文档版本不存在')
      if (tx.documentVersionWriteReceipt?.findFirst) {
        const receipt = await tx.documentVersionWriteReceipt.findFirst({ where: { versionRef } })
        if (receipt) throw new ConflictException('receipt_bound_attempt_requires_reclaim')
      }
      await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock($1)', version.documentId)
      const result = await tx.knowledgeDocumentVersion.updateMany({
        where: { id: version.id, status: 'building', stateVersion: expectedStateVersion },
        data: { attemptTokenHash: sha256(token), stateVersion: { increment: 1 } },
      })
      if (result.count !== 1) throw new ConflictException('版本 worker attempt 已过期或状态已变化')
      return { versionRef, generation: version.generation, stateVersion: expectedStateVersion + 1, attemptToken: token, status: 'building' }
    })
  }

  async inspectBuild(versionRef: string): Promise<{ versionRef: string; status: VersionAttempt['status']; stateVersion: number; structureContentHash: string | null }> {
    const version = await (this.prisma as any).knowledgeDocumentVersion.findUnique({
      where: { versionRef },
      select: { versionRef: true, status: true, stateVersion: true, structureContentHash: true },
    })
    if (!version) throw new NotFoundException('文档版本不存在')
    return { versionRef: version.versionRef, status: version.status, stateVersion: version.stateVersion, structureContentHash: version.structureContentHash }
  }

  async writeArtifacts(input: WriteArtifactsInput) {
    const db = this.prisma as any
    return db.$transaction(async (tx: any) => {
      const version = await this.requireBuildingAttempt(tx, input.versionRef, input.attemptToken, input.expectedStateVersion)
      const receipt = input.receiptGuard ? await this.requireReceiptAttempt(tx, input.receiptGuard, version) : undefined
      const contentRows = input.contents
      const blockRows = input.blocks
      const chunkRows = input.chunks
      const outlineRows = input.outlines
      const sectionRows = input.sections
      this.assertArtifactInput(version.versionRef, version.documentKind, input.manifest, contentRows, blockRows, chunkRows, outlineRows, sectionRows)
      if (!/^[a-f0-9]{64}$/.test(input.structureContentHash) || this.structureContentHash(contentRows, blockRows, chunkRows, outlineRows, sectionRows) !== input.structureContentHash) throw new ConflictException('版本私有结构内容哈希不一致')
      // The compiler only knows the trusted staging descriptor.  The immutable
      // object ref is created by begin(), so it is the lifecycle owner—not the
      // compiler—that seals this one root field before persisting the snapshot.
      const rootProjection = this.normalizeRootProjection({ ...input.rootProjection, filePath: version.source?.storageObjectRef })
      this.assertRootProjection(version, rootProjection, input.manifest, contentRows, blockRows, chunkRows, outlineRows, sectionRows)
      if (contentRows.length) await tx.documentVersionContent.createMany({ data: contentRows.map(row => ({ ...row, documentVersionId: version.id })) })
      if (blockRows.length) await tx.documentVersionBlock.createMany({ data: blockRows.map(row => ({ ...row, documentVersionId: version.id })) })
      if (chunkRows.length) await tx.documentVersionChunk.createMany({ data: chunkRows.map(row => ({ ...row, documentVersionId: version.id })) })
      if (outlineRows.length) await tx.documentOutlineVersion.createMany({ data: outlineRows.map(row => ({ ...row, documentVersionId: version.id })) })
      if (sectionRows.length) {
        const outlines = await tx.documentOutlineVersion.findMany({ where: { documentVersionId: version.id, outlineRef: { in: sectionRows.map(row => row.outlineRef) } }, select: { id: true, outlineRef: true } })
        const ids = new Map(outlines.map((outline: any) => [outline.outlineRef, outline.id]))
        if (sectionRows.some(row => !ids.has(row.outlineRef))) throw new ConflictException('section 未绑定同版本 outline')
        await tx.documentSectionVersion.createMany({ data: sectionRows.map(({ outlineRef, ...row }) => ({ ...row, outlineVersionId: ids.get(outlineRef), documentVersionId: version.id })) })
      }
      const updated = await tx.knowledgeDocumentVersion.updateMany({
        where: { id: version.id, status: 'building', stateVersion: input.expectedStateVersion, attemptTokenHash: sha256(input.attemptToken) },
        data: { artifactManifest: input.manifest, structureContentHash: input.structureContentHash, rootCompatibilityProjection: rootProjection, stateVersion: { increment: 1 } },
      })
      if (updated.count !== 1) throw new ConflictException('版本 worker attempt 已过期或状态已变化')
      if (receipt) await this.advanceReceipt(tx, receipt, input.receiptGuard!, {})
      return { stateVersion: input.expectedStateVersion + 1 }
    }, { timeout: 60_000 })
  }

  async promoteDocument(input: PromoteDocumentVersionInput, promotionWork?: DocumentPromotionWork) {
    const db = this.prisma as any
    return db.$transaction(async (tx: any) => {
      let version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef: input.versionRef }, include: { source: true, document: { select: { knowledgeBaseId: true } } } })
      if (!version) throw new NotFoundException('文档版本不存在')
      if (version.status !== 'building' || version.stateVersion !== input.expectedStateVersion || version.attemptTokenHash !== sha256(input.attemptToken)) {
        throw new ConflictException('版本 worker attempt 已过期或状态已变化')
      }
      const receiptGuard = (input as any).receiptGuard as ReceiptAttemptGuard | undefined
      const receipt = receiptGuard ? await this.requireReceiptAttempt(tx, receiptGuard, version) : undefined
      await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock($1)', version.documentId)
      await tx.$executeRawUnsafe?.('SELECT "id" FROM rag."knowledge_document_versions" WHERE "id" = $1 FOR UPDATE', version.id)
      version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef: input.versionRef }, include: { source: true, document: { select: { knowledgeBaseId: true } } } })
      if (!version || version.status !== 'building' || version.stateVersion !== input.expectedStateVersion || version.attemptTokenHash !== sha256(input.attemptToken)) throw new ConflictException('版本 worker attempt 已过期或状态已变化')
      if (version.retrievalMode === 'vector') {
        const [review, pointer] = await Promise.all([
          tx.documentVersionQualityReview?.findUnique?.({ where: { documentVersionId: version.id } }),
          tx.documentVersionRetrievalPointer.findUnique({ where: { documentVersionId: version.id } }),
        ])
        if (!review || review.status !== 'approved' || !pointer) throw new ConflictException('版本模型复核或向量门禁未通过')
        const generation = await tx.documentEmbeddingGeneration.findUnique({ where: { id: pointer.embeddingGenerationId } })
        if (!generation || generation.status !== 'ready' || generation.documentVersionId !== version.id || generation.modelAlias !== version.retrievalModelAlias || generation.dimension !== version.retrievalDimension) {
          throw new ConflictException('版本向量 generation 未就绪')
        }
      }
      const [contentRows, blockRows, chunkRows, outlineRows, sectionRows, badBlocks] = await Promise.all([
        tx.documentVersionContent.findMany({ where: { documentVersionId: version.id }, select: { contentRef: true, sortOrder: true, contentHash: true, content: true, pageNumber: true, sheetName: true, rowIndex: true } }),
        tx.documentVersionBlock.findMany({ where: { documentVersionId: version.id }, select: { blockRef: true, blockIndex: true, contentHash: true, content: true, normalizedContent: true, qualityLevel: true } }),
        tx.documentVersionChunk.findMany({ where: { documentVersionId: version.id }, select: { chunkRef: true, chunkIndex: true, contentHash: true, content: true } }),
        tx.documentOutlineVersion.findMany({ where: { documentVersionId: version.id }, select: { outlineRef: true, chapterNo: true, chapterLabel: true, chapterTitle: true, sourceText: true, contentHash: true } }),
        tx.documentSectionVersion.findMany({ where: { documentVersionId: version.id }, select: { sectionRef: true, sectionNo: true, sectionTitle: true, sortOrder: true, contentHash: true, outlineVersion: { select: { outlineRef: true } } } }),
        tx.documentVersionBlock.count({ where: { documentVersionId: version.id, qualityLevel: 'FAILED' } }),
      ])
      const counts = { contents: contentRows.length, blocks: blockRows.length, chunks: chunkRows.length, outlines: outlineRows.length, sections: sectionRows.length }
      const rootProjection = this.readRootProjection(version.rootCompatibilityProjection)
      if (!version.source || version.source.sha256 !== version.sourceFileHash || version.source.sizeBytes !== version.sourceFileSizeBytes || badBlocks > 0 || !this.isCompleteManifest(version.documentKind, version.artifactManifest, counts) || !this.hasStableArtifactRows(version.versionRef, contentRows, blockRows, chunkRows, outlineRows, sectionRows) || !version.structureContentHash || this.structureContentHash(contentRows, blockRows, chunkRows, outlineRows, sectionRows) !== version.structureContentHash || !rootProjection || !this.isRootProjectionConsistent(version, rootProjection, version.artifactManifest, contentRows, blockRows, chunkRows, outlineRows, sectionRows)) {
        throw new ConflictException('版本私有产物或质量门禁不完整')
      }
      const root = await tx.knowledgeDocument.findUnique({ where: { id: version.documentId }, select: { currentReadyVersionId: true, knowledgeBaseId: true } })
      if (!root) throw new NotFoundException('文档不存在')
      const current = input.expectedCurrentVersionRef ?? null
      if (current === null && root.currentReadyVersionId !== null) throw new ConflictException('当前 ready 指针已变化')
      if (current !== null) {
        const old = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef: current }, select: { id: true, documentId: true, status: true } })
        if (!old || old.documentId !== version.documentId || old.status !== 'ready' || old.generation >= version.generation || root.currentReadyVersionId !== old.id) throw new ConflictException('当前 ready 指针已变化或候选 generation 倒退')
      }
      await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock($1)', root.knowledgeBaseId)
      const promoted = await tx.knowledgeDocumentVersion.updateMany({
        where: { id: version.id, status: 'building', stateVersion: input.expectedStateVersion, attemptTokenHash: sha256(input.attemptToken) },
        data: { status: 'ready', readyAt: new Date(), stateVersion: { increment: 1 } },
      })
      if (promoted.count !== 1) throw new ConflictException('版本 worker attempt 已过期或状态已变化')
      await promotionWork?.(tx, version.versionRef)
      const rootProjectionUpdate = this.rootProjectionUpdate(rootProjection)
      const projection = await tx.knowledgeDocument.updateMany({ where: { id: version.documentId, currentReadyVersionId: root.currentReadyVersionId }, data: rootProjectionUpdate })
      if (projection.count !== 1) throw new ConflictException('当前 ready 指针已变化')
      await this.refreshKnowledgeBaseProjection(tx, root.knowledgeBaseId, version.documentId, version.id)
      // The pointer is deliberately last.  A failed root/KB projection leaves
      // the previous ready generation visible after the transaction rolls back.
      const pointer = await tx.knowledgeDocument.updateMany({ where: { id: version.documentId, currentReadyVersionId: root.currentReadyVersionId }, data: { currentReadyVersionId: version.id, currentReadyVersionDocumentId: version.documentId } })
      if (pointer.count !== 1) throw new ConflictException('当前 ready 指针已变化')
      if (receipt) await this.advanceReceipt(tx, receipt, receiptGuard!, { status: 'ready', terminalAt: new Date(), leaseTokenHash: null, leaseExpiresAt: null })
      return { versionRef: version.versionRef, status: 'ready' as const }
    }, promotionWork ? { isolationLevel: 'Serializable', timeout: 60_000 } : { timeout: 60_000 })
  }

  async beginRetrieval(input: BeginRetrievalInput) {
    if (!input.idempotencyKey || !input.modelAlias || !Number.isInteger(input.dimension) || input.dimension < 1 || !/^[a-f0-9]{64}$/.test(input.inputContentHash)) throw new ConflictException('retrieval generation 输入不合法')
    const token = randomUUID()
    const db = this.prisma as any
    return db.$transaction(async (tx: any) => {
      const version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef: input.versionRef } })
      if (!version) throw new NotFoundException('文档版本不存在')
      if (!['building', 'ready'].includes(version.status) || version.retrievalMode !== 'vector' || version.retrievalModelAlias !== input.modelAlias || version.retrievalDimension !== input.dimension) throw new ConflictException('版本 retrieval 策略不匹配')
      await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock($1)', version.id)
      const fingerprint = sha256(stableJson({ versionRef: input.versionRef, modelAlias: input.modelAlias, dimension: input.dimension, inputContentHash: input.inputContentHash }))
      const existing = await tx.documentEmbeddingGeneration.findFirst({ where: { documentVersionId: version.id, idempotencyKey: input.idempotencyKey } })
      if (existing) {
        if (existing.canonicalInputFingerprint !== fingerprint) throw new ConflictException('retrieval 幂等键已用于不同输入')
        return { embeddingGenerationRef: existing.embeddingGenerationRef, generation: existing.generation, stateVersion: existing.stateVersion, status: existing.status as RetrievalAttempt['status'] }
      }
      const chunks = await tx.documentVersionChunk.findMany({ where: { documentVersionId: version.id }, select: { chunkIndex: true, contentHash: true } })
      if (chunks.length === 0 || this.retrievalInputHash(chunks) !== input.inputContentHash) throw new ConflictException('retrieval generation 输入内容哈希不匹配')
      const latest = await tx.documentEmbeddingGeneration.aggregate({ where: { documentVersionId: version.id }, _max: { generation: true } })
      const generation = (latest._max.generation ?? 0) + 1
      const record = await tx.documentEmbeddingGeneration.create({ data: { embeddingGenerationRef: `document-embedding:${version.versionRef}:${generation}`, documentVersionId: version.id, generation, idempotencyKey: input.idempotencyKey, canonicalInputFingerprint: fingerprint, modelAlias: input.modelAlias, dimension: input.dimension, inputContentHash: input.inputContentHash, attemptTokenHash: sha256(token), status: 'building' } })
      return { embeddingGenerationRef: record.embeddingGenerationRef, generation, stateVersion: record.stateVersion, attemptToken: token, status: 'building' as const }
    })
  }

  async resumeRetrieval(embeddingGenerationRef: string, expectedStateVersion: number): Promise<RetrievalAttempt> {
    const token = randomUUID()
    const db = this.prisma as any
    return db.$transaction(async (tx: any) => {
      const generation = await tx.documentEmbeddingGeneration.findUnique({ where: { embeddingGenerationRef } })
      if (!generation) throw new NotFoundException('retrieval generation 不存在')
      await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock($1)', generation.documentVersionId)
      const updated = await tx.documentEmbeddingGeneration.updateMany({ where: { id: generation.id, status: 'building', stateVersion: expectedStateVersion }, data: { attemptTokenHash: sha256(token), stateVersion: { increment: 1 } } })
      if (updated.count !== 1) throw new ConflictException('retrieval worker attempt 已过期或状态已变化')
      return { embeddingGenerationRef, generation: generation.generation, stateVersion: expectedStateVersion + 1, attemptToken: token, status: 'building' }
    })
  }

  async markRetrievalFailed(embeddingGenerationRef: string, attemptToken: string, expectedStateVersion: number) {
    const result = await (this.prisma as any).documentEmbeddingGeneration.updateMany({ where: { embeddingGenerationRef, status: 'building', stateVersion: expectedStateVersion, attemptTokenHash: sha256(attemptToken) }, data: { status: 'failed', stateVersion: { increment: 1 } } })
    if (result.count !== 1) throw new ConflictException('retrieval worker attempt 已过期或状态已变化')
    return { status: 'failed' as const }
  }

  async writeRetrievalVectors(input: WriteRetrievalVectorsInput) {
    const db = this.prisma as any
    return db.$transaction(async (tx: any) => {
      let generation = await tx.documentEmbeddingGeneration.findUnique({ where: { embeddingGenerationRef: input.embeddingGenerationRef } })
      if (!generation || generation.status !== 'building' || generation.stateVersion !== input.expectedStateVersion || generation.attemptTokenHash !== sha256(input.attemptToken)) throw new ConflictException('retrieval worker attempt 已过期或状态已变化')
      const chunks = await tx.documentVersionChunk.findMany({ where: { documentVersionId: generation.documentVersionId }, select: { id: true, chunkIndex: true, contentHash: true } })
      if (this.retrievalInputHash(chunks) !== generation.inputContentHash) throw new ConflictException('retrieval generation 输入内容哈希已漂移')
      if (chunks.length === 0 || input.vectors.length !== chunks.length || new Set(input.vectors.map(vector => vector.chunkId)).size !== chunks.length || input.vectors.some(vector => vector.dimension !== generation.dimension || !Array.isArray(vector.vector) || vector.vector.length !== generation.dimension || vector.vector.some(value => !Number.isFinite(value)) || vector.vectorHash !== canonicalVectorHash(vector.vector) || !/^[a-f0-9]{64}$/.test(vector.inputContentHash))) throw new ConflictException('retrieval vector 不完整')
      const chunkHashes = new Map(chunks.map((chunk: any) => [chunk.id, chunk.contentHash]))
      if (input.vectors.some(vector => chunkHashes.get(vector.chunkId) !== vector.inputContentHash)) throw new ConflictException('retrieval vector 内容哈希不匹配')
      await tx.documentEmbeddingVector.createMany({ data: input.vectors.map(vector => ({ ...vector, documentVersionId: generation.documentVersionId, embeddingGenerationId: generation.id })) })
      const updated = await tx.documentEmbeddingGeneration.updateMany({ where: { id: generation.id, status: 'building', stateVersion: input.expectedStateVersion, attemptTokenHash: sha256(input.attemptToken) }, data: { stateVersion: { increment: 1 } } })
      if (updated.count !== 1) throw new ConflictException('retrieval worker attempt 已过期或状态已变化')
      return { stateVersion: input.expectedStateVersion + 1 }
    })
  }

  async promoteRetrieval(input: PromoteRetrievalInput) {
    const db = this.prisma as any
    return db.$transaction(async (tx: any) => {
      let generation = await tx.documentEmbeddingGeneration.findUnique({ where: { embeddingGenerationRef: input.embeddingGenerationRef } })
      if (!generation || generation.status !== 'building' || generation.stateVersion !== input.expectedStateVersion || generation.attemptTokenHash !== sha256(input.attemptToken)) throw new ConflictException('retrieval worker attempt 已过期或状态已变化')
      await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock($1)', generation.documentVersionId)
      await tx.$executeRawUnsafe?.('SELECT "id" FROM rag."document_embedding_generations" WHERE "id" = $1 FOR UPDATE', generation.id)
      generation = await tx.documentEmbeddingGeneration.findUnique({ where: { embeddingGenerationRef: input.embeddingGenerationRef } })
      if (!generation || generation.status !== 'building' || generation.stateVersion !== input.expectedStateVersion || generation.attemptTokenHash !== sha256(input.attemptToken)) throw new ConflictException('retrieval worker attempt 已过期或状态已变化')
      const [chunks, vectors] = await Promise.all([
        tx.documentVersionChunk.findMany({ where: { documentVersionId: generation.documentVersionId }, select: { id: true, chunkIndex: true, contentHash: true } }),
        tx.documentEmbeddingVector.findMany({ where: { embeddingGenerationId: generation.id, documentVersionId: generation.documentVersionId }, select: { chunkId: true, inputContentHash: true, dimension: true, vector: true, vectorHash: true } }),
      ])
      const chunkHashes = new Map(chunks.map((chunk: any) => [chunk.id, chunk.contentHash]))
      if (chunks.length === 0) throw new ConflictException('VECTOR_PROMOTION_SOURCE_EMPTY')
      if (this.retrievalInputHash(chunks) !== generation.inputContentHash) throw new ConflictException('VECTOR_PROMOTION_SOURCE_HASH_DRIFT')
      if (vectors.length !== chunks.length) throw new ConflictException('VECTOR_PROMOTION_VECTOR_COUNT_MISMATCH')
      if (new Set(vectors.map((vector: any) => vector.chunkId)).size !== chunks.length) throw new ConflictException('VECTOR_PROMOTION_VECTOR_DUPLICATE')
      if (vectors.some((vector: any) => vector.dimension !== generation.dimension)) throw new ConflictException('VECTOR_PROMOTION_VECTOR_DIMENSION_MISMATCH')
      if (vectors.some((vector: any) => !Array.isArray(vector.vector) || vector.vector.length !== generation.dimension || vector.vector.some((value: unknown) => typeof value !== 'number' || !Number.isFinite(value)))) throw new ConflictException('VECTOR_PROMOTION_VECTOR_SHAPE_INVALID')
      if (vectors.some((vector: any) => vector.vectorHash !== canonicalVectorHash(vector.vector))) throw new ConflictException('VECTOR_PROMOTION_VECTOR_HASH_MISMATCH')
      if (vectors.some((vector: any) => chunkHashes.get(vector.chunkId) !== vector.inputContentHash)) throw new ConflictException('VECTOR_PROMOTION_CONTENT_HASH_MISMATCH')
      const pointer = await tx.documentVersionRetrievalPointer.findUnique({ where: { documentVersionId: generation.documentVersionId } })
      if ((input.expectedPointerStateVersion ?? null) !== (pointer?.stateVersion ?? null)) throw new ConflictException('retrieval current 指针已变化')
      if (pointer) {
        const current = await tx.documentEmbeddingGeneration.findUnique({ where: { id: pointer.embeddingGenerationId }, select: { generation: true, status: true } })
        if (!current || current.status !== 'ready' || current.generation >= generation.generation) throw new ConflictException('retrieval 候选 generation 倒退或 current 指针已变化')
      }
      const promoted = await tx.documentEmbeddingGeneration.updateMany({ where: { id: generation.id, status: 'building', stateVersion: input.expectedStateVersion, attemptTokenHash: sha256(input.attemptToken) }, data: { status: 'ready', readyAt: new Date(), stateVersion: { increment: 1 } } })
      if (promoted.count !== 1) throw new ConflictException('retrieval worker attempt 已过期或状态已变化')
      if (pointer) {
        const moved = await tx.documentVersionRetrievalPointer.updateMany({ where: { documentVersionId: generation.documentVersionId, stateVersion: pointer.stateVersion }, data: { embeddingGenerationId: generation.id, stateVersion: { increment: 1 } } })
        if (moved.count !== 1) throw new ConflictException('retrieval current 指针已变化')
      } else await tx.documentVersionRetrievalPointer.create({ data: { documentVersionId: generation.documentVersionId, embeddingGenerationId: generation.id } })
      return { status: 'ready' as const }
    }, { timeout: 60_000 })
  }

  async cleanupNonReady(versionRef: string, approvedById: number, reason: string, retentionBefore: Date) {
    const db = this.prisma as any
    if (!this.sourceStorage?.cleanupUnbound) throw new ConflictException('source cleanup capability 未装配')
    const prepared = await db.$transaction(async (tx: any) => {
      const completed = await tx.documentVersionCleanupAudit.findFirst({ where: { documentVersionRef: versionRef, status: 'completed' } })
      if (completed) return { cleanupRef: completed.cleanupRef, completed: true }
      let version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef }, include: { source: true } })
      if (!version) throw new NotFoundException('文档版本不存在')
      await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock($1)', version.documentId)
      version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef }, include: { source: true } })
      if (!version) throw new NotFoundException('文档版本不存在')
      if (version.source) await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock(hashtext($1))', version.source.storageObjectRef)
      if (!['building', 'failed'].includes(version.status) || !version.source || !reason || !(retentionBefore instanceof Date) || version.createdAt > retentionBefore) throw new ConflictException('版本不满足非 ready retention 清理条件')
      if (version.status === 'building') {
        const claimed = await tx.knowledgeDocumentVersion.updateMany({
          where: { id: version.id, status: 'building', stateVersion: version.stateVersion },
          data: { status: 'failed', failureCode: 'cleanup_pending', attemptTokenHash: sha256(randomUUID()), stateVersion: { increment: 1 } },
        })
        if (claimed.count !== 1) throw new ConflictException('版本清理 claim 已过期或状态已变化')
        version = { ...version, status: 'failed', failureCode: 'cleanup_pending', stateVersion: version.stateVersion + 1 }
      } else if (!version.failureCode) {
        throw new ConflictException('failed 版本缺少终态失败原因')
      }
      await this.assertNoCleanupReferences(tx, version)
      const previous = await tx.documentVersionCleanupAudit.findFirst({ where: { documentVersionRef: versionRef, status: { in: ['pending', 'storage_deleted', 'failed'] } }, orderBy: { createdAt: 'desc' } })
      if (previous) return { cleanupRef: previous.cleanupRef, storageObjectRef: version.source.storageObjectRef, storageDeletedAt: previous.storageDeletedAt, completed: false }
      const audit = await tx.documentVersionCleanupAudit.create({ data: { cleanupRef: `document-cleanup:${randomUUID()}`, documentVersionRef: versionRef, targetRef: version.source.storageObjectRef, reason, approvedByRef: `user:${approvedById}`, status: 'pending' } })
      return { cleanupRef: audit.cleanupRef, storageObjectRef: version.source.storageObjectRef, storageDeletedAt: null, completed: false }
    })
    if (prepared.completed) return { cleanupRef: prepared.cleanupRef, status: 'completed' as const }
    if (!prepared.storageDeletedAt) {
      try {
        await this.sourceStorage.cleanupUnbound({ storageObjectRef: prepared.storageObjectRef, authorization: await this.cleanupAuthorization(prepared.storageObjectRef) })
        await db.documentVersionCleanupAudit.update({ where: { cleanupRef: prepared.cleanupRef }, data: { status: 'storage_deleted', storageDeletedAt: new Date(), failureCode: null } })
      } catch {
        await db.documentVersionCleanupAudit.update({ where: { cleanupRef: prepared.cleanupRef }, data: { status: 'failed', failureCode: 'storage_cleanup_failed' } })
        throw new ConflictException('source blob 清理失败，可使用同一版本重试')
      }
    }
    await db.$transaction(async (tx: any) => {
      const version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef }, include: { source: true } })
      if (!version || !['building', 'failed'].includes(version.status) || !version.source) throw new ConflictException('版本清理状态已变化')
      await this.assertNoCleanupReferences(tx, version)
      await tx.documentVersionRetrievalPointer.deleteMany({ where: { documentVersionId: version.id } })
      await tx.documentEmbeddingVector.deleteMany({ where: { documentVersionId: version.id } })
      await tx.documentEmbeddingGeneration.deleteMany({ where: { documentVersionId: version.id } })
      await tx.documentSectionVersion.deleteMany({ where: { documentVersionId: version.id } })
      await tx.documentOutlineVersion.deleteMany({ where: { documentVersionId: version.id } })
      await tx.documentVersionChunk.deleteMany({ where: { documentVersionId: version.id } })
      await tx.documentVersionBlock.deleteMany({ where: { documentVersionId: version.id } })
      await tx.documentVersionContent.deleteMany({ where: { documentVersionId: version.id } })
      await tx.documentVersionSource.deleteMany({ where: { documentVersionId: version.id } })
      await tx.knowledgeDocumentVersion.delete({ where: { id: version.id } })
      await tx.documentVersionCleanupAudit.update({ where: { cleanupRef: prepared.cleanupRef }, data: { status: 'completed', completedAt: new Date() } })
    })
    return { cleanupRef: prepared.cleanupRef }
  }

  private assertBeginInput(input: BeginDocumentVersionInput) {
    if (!Number.isInteger(input.documentId) || input.documentId < 1 || !input.idempotencyKey) throw new ConflictException('版本输入不合法')
    if (!/^[a-f0-9]{64}$/.test(input.source.sha256) || !/^[a-f0-9]{64}$/.test(input.policyFingerprint) || !Number.isInteger(input.source.sizeBytes) || input.source.sizeBytes < 0) throw new ConflictException('不可变 source 或策略快照不合法')
    if ((input.retrievalMode === 'vector') !== Boolean(input.retrievalModelAlias && Number.isInteger(input.retrievalDimension) && input.retrievalDimension! > 0)) throw new ConflictException('检索策略快照不合法')
  }

  private beginFingerprint(input: BeginDocumentVersionInput, source: { fileName: string; mediaType: string; sizeBytes: number; sha256: string }) {
    return sha256(stableJson({
      documentId: input.documentId, documentKind: input.documentKind, retrievalMode: input.retrievalMode,
      retrievalModelAlias: input.retrievalModelAlias ?? null, retrievalDimension: input.retrievalDimension ?? null,
      parserVersion: input.parserVersion ?? null, displayTitleSnapshot: input.displayTitleSnapshot ?? null,
      policyFingerprint: input.policyFingerprint, source,
    }))
  }

  private async requireBuildingAttempt(tx: any, versionRef: string, attemptToken: string, expectedStateVersion: number) {
    const version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef }, include: { source: true } })
    if (!version) throw new NotFoundException('文档版本不存在')
    if (version.status !== 'building' || version.stateVersion !== expectedStateVersion || version.attemptTokenHash !== sha256(attemptToken)) throw new ConflictException('版本 worker attempt 已过期或状态已变化')
    return version
  }

  private async requireReceiptAttempt(tx: any, guard: ReceiptAttemptGuard, version: { versionRef: string; documentId: number }) {
    const receipt = await tx.documentVersionWriteReceipt?.findUnique?.({ where: { commandRef: guard.commandRef } })
    if (!receipt
      || receipt.versionRef !== version.versionRef
      || receipt.documentId !== version.documentId
      || receipt.status !== 'building'
      || receipt.stateVersion !== guard.expectedReceiptStateVersion
      || receipt.leaseTokenHash !== sha256(guard.leaseToken)
      || !(receipt.leaseExpiresAt instanceof Date ? receipt.leaseExpiresAt : new Date(receipt.leaseExpiresAt)).valueOf()
      || new Date(receipt.leaseExpiresAt).valueOf() <= Date.now()) {
      throw new ConflictException('receipt worker attempt 已过期或状态已变化')
    }
    return receipt
  }

  private async advanceReceipt(tx: any, receipt: any, guard: ReceiptAttemptGuard, data: Record<string, unknown>) {
    const updated = await tx.documentVersionWriteReceipt.updateMany({
      where: {
        id: receipt.id, status: 'building', stateVersion: guard.expectedReceiptStateVersion,
        leaseTokenHash: sha256(guard.leaseToken),
      },
      data: { ...data, stateVersion: { increment: 1 } },
    })
    if (updated.count !== 1) throw new ConflictException('receipt worker attempt 已过期或状态已变化')
  }

  private assertArtifactInput(versionRef: string, kind: string, manifest: Record<string, unknown>, contents: Array<any>, blocks: Array<any>, chunks: Array<any>, outlines: Array<any>, sections: Array<any>) {
    const contentValid = contents.every(row => typeof row.content === 'string' && sha256(row.content) === row.contentHash && Number.isInteger(row.charCount) && row.charCount === row.content.length && this.isNonNegativeIntegerOrNull(row.pageNumber) && this.isNonNegativeIntegerOrNull(row.rowIndex) && this.isNonNegativeIntegerOrNull(row.sectionIndex) && (row.sheetName === undefined || row.sheetName === null || typeof row.sheetName === 'string') && (row.title === undefined || row.title === null || typeof row.title === 'string'))
    const blockValid = blocks.every(row => typeof row.content === 'string' && typeof row.normalizedContent === 'string' && sha256(row.normalizedContent) === row.contentHash && typeof row.isPreviewVisible === 'boolean' && typeof row.isRagEligible === 'boolean')
    const chunkValid = chunks.every(row => typeof row.content === 'string' && sha256(row.content) === row.contentHash && Number.isInteger(row.tokenCount) && row.tokenCount >= 0)
    const outlineValid = outlines.every(row => this.isNonNegativeIntegerOrNull(row.chunkStartIndex) && this.isNonNegativeIntegerOrNull(row.chunkEndIndex) && this.isNonNegativeIntegerOrNull(row.pageStart) && this.isNonNegativeIntegerOrNull(row.pageEnd) && (row.chunkStartIndex == null || row.chunkEndIndex == null || row.chunkStartIndex <= row.chunkEndIndex) && (row.pageStart == null || row.pageEnd == null || row.pageStart <= row.pageEnd) && typeof row.confidence === 'string' && row.confidence.length > 0 && sha256(row.sourceText || `${row.chapterLabel}\n${row.chapterTitle}`) === row.contentHash)
    const sectionValid = sections.every(row => this.isNonNegativeIntegerOrNull(row.pageNumber) && sha256(row.sectionTitle) === row.contentHash)
    if (!manifest || contents.length === 0 || blocks.length === 0 || chunks.length === 0 || (kind === 'textbook' && (outlines.length === 0 || sections.length === 0)) || (kind === 'generic' && (manifest.outline !== 'not_applicable' || manifest.section !== 'not_applicable')) || !contentValid || !blockValid || !chunkValid || !outlineValid || !sectionValid || !this.hasStableArtifactRows(versionRef, contents, blocks, chunks, outlines, sections)) throw new ConflictException('版本私有产物 manifest 不合法')
  }

  private isNonNegativeIntegerOrNull(value: unknown) {
    return value === undefined || value === null || (Number.isInteger(value) && (value as number) >= 0)
  }

  private hasStableArtifactRows(versionRef: string, contents: Array<any>, blocks: Array<any>, chunks: Array<any>, outlines: Array<any>, sections: Array<any>) {
    const hash = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
    return contents.every(row => row.contentRef === `document-content-version:${versionRef}:${row.sortOrder}` && Number.isInteger(row.sortOrder) && row.sortOrder >= 0 && hash(row.contentHash) && (row.content === undefined || sha256(row.content) === row.contentHash))
      && blocks.every(row => row.blockRef === `document-block-version:${versionRef}:${row.blockIndex}` && Number.isInteger(row.blockIndex) && row.blockIndex >= 0 && hash(row.contentHash) && ['PASS', 'WARNING', 'FAILED'].includes(row.qualityLevel) && (row.normalizedContent === undefined || sha256(row.normalizedContent) === row.contentHash))
      && chunks.every(row => row.chunkRef === `document-chunk-version:${versionRef}:${row.chunkIndex}` && Number.isInteger(row.chunkIndex) && row.chunkIndex >= 0 && hash(row.contentHash) && (row.content === undefined || sha256(row.content) === row.contentHash))
      && outlines.every(row => row.outlineRef === `document-outline-version:${versionRef}:${row.chapterNo}` && Number.isInteger(row.chapterNo) && row.chapterNo >= 1 && hash(row.contentHash) && (row.chapterTitle === undefined || sha256(row.sourceText || `${row.chapterLabel}\n${row.chapterTitle}`) === row.contentHash))
      && sections.every(row => {
        const outlineRef = row.outlineRef ?? row.outlineVersion?.outlineRef
        return typeof outlineRef === 'string' && row.sectionRef === `document-section-version:${outlineRef}:${row.sectionNo}` && outlineRef.startsWith(`document-outline-version:${versionRef}:`) && typeof row.sectionNo === 'string' && row.sectionNo.length > 0 && hash(row.contentHash) && (row.sectionTitle === undefined || sha256(row.sectionTitle) === row.contentHash)
      })
  }

  private structureContentHash(contents: Array<any>, blocks: Array<any>, chunks: Array<any>, outlines: Array<any>, sections: Array<any>) {
    // Generation refs necessarily differ for every retry.  The compiler and
    // writer therefore hash only immutable ordering coordinates and content
    // hashes; stable refs are validated separately at both boundaries.
    const by = (rows: Array<any>, index: string) => rows.slice().sort((left, right) => left[index] - right[index]).map(row => ({ index: row[index], hash: row.contentHash }))
    const outlineKey = (row: any) => {
      const ref = row.outlineRef ?? row.outlineVersion?.outlineRef
      return `outline:${String(ref).split(':').at(-1)}`
    }
    return sha256(stableJson({
      contents: by(contents, 'sortOrder'), blocks: by(blocks, 'blockIndex'), chunks: by(chunks, 'chunkIndex'), outlines: by(outlines, 'chapterNo'),
      sections: sections.slice().sort((left, right) => outlineKey(left).localeCompare(outlineKey(right)) || left.sortOrder - right.sortOrder || String(left.sectionNo).localeCompare(String(right.sectionNo))).map(row => ({ outlineKey: outlineKey(row), sectionNo: row.sectionNo, sortOrder: row.sortOrder, hash: row.contentHash })),
    }))
  }

  private isCompleteManifest(kind: string, manifest: unknown, counts: { contents: number; blocks: number; chunks: number; outlines: number; sections: number }) {
    const value = manifest as Record<string, unknown> | null
    if (!value || value.contents !== counts.contents || value.blocks !== counts.blocks || value.chunks !== counts.chunks) return false
    return kind === 'textbook'
      ? value.outlines === counts.outlines && value.sections === counts.sections && counts.outlines > 0 && counts.sections > 0
      : value.outline === 'not_applicable' && value.section === 'not_applicable' && counts.outlines === 0 && counts.sections === 0
  }

  private assertRootProjection(version: any, projection: RootCompatibilityProjection, manifest: Record<string, unknown>, contents: Array<any>, blocks: Array<any>, chunks: Array<any>, outlines: Array<any>, sections: Array<any>) {
    if (!this.isRootProjectionConsistent(version, projection, manifest, contents, blocks, chunks, outlines, sections)) throw new ConflictException('root compatibility projection 与版本私有产物不一致')
  }

  private readRootProjection(value: unknown): RootCompatibilityProjection | null {
    if (!value || typeof value !== 'object') return null
    const candidate = value as RootCompatibilityProjection
    const string = (field: keyof RootCompatibilityProjection) => typeof candidate[field] === 'string'
    const integer = (field: keyof RootCompatibilityProjection) => Number.isInteger(candidate[field]) && (candidate[field] as number) >= 0
    if (!string('fileName') || !string('fileType') || !string('filePath') || !string('fileHash') || !integer('fileSizeBytes') || !integer('chunkStatus') || !integer('totalChunks') || !integer('totalPages') || !integer('totalSheets') || !integer('totalRows') || !integer('qualityStatus') || (candidate.failureReason !== null && typeof candidate.failureReason !== 'string') || (candidate.qualityCheckedAt !== null && (typeof candidate.qualityCheckedAt !== 'string' || Number.isNaN(Date.parse(candidate.qualityCheckedAt))))) return null
    return candidate
  }

  private normalizeRootProjection(projection: RootCompatibilityProjection): RootCompatibilityProjection {
    return { ...projection, qualityCheckedAt: projection.qualityCheckedAt instanceof Date ? projection.qualityCheckedAt.toISOString() : projection.qualityCheckedAt }
  }

  private isRootProjectionConsistent(version: any, projection: RootCompatibilityProjection, manifest: unknown, contents: Array<any>, blocks: Array<any>, chunks: Array<any>, outlines: Array<any>, sections: Array<any>) {
    const normalized = this.readRootProjection(projection)
    if (!normalized || !version.source) return false
    // Parser projections may include blank PDF pages/sheets that produce no
    // content row.  Private rows can prove only a lower bound for those two
    // totals; CSV/XLSX rows are one content record per row and stay exact.
    const observedMaxPage = Math.max(0, ...contents.map(row => row.pageNumber ?? 0))
    const observedSheets = new Set(contents.map(row => row.sheetName).filter((value): value is string => typeof value === 'string' && value.length > 0)).size
    const observedRows = contents.filter(row => Number.isInteger(row.rowIndex)).length
    const qualityStatus = blocks.some(row => row.qualityLevel === 'FAILED') ? 3 : blocks.some(row => row.qualityLevel === 'WARNING') ? 2 : 1
    return normalized.fileName === version.sourceFileNameSnapshot
      && normalized.fileType === version.sourceFileType
      && normalized.fileSizeBytes === version.sourceFileSizeBytes
      && normalized.filePath === version.source.storageObjectRef
      && normalized.fileHash === version.sourceFileHash
      && normalized.chunkStatus === 2
      && normalized.totalChunks === chunks.length
      && normalized.totalPages >= observedMaxPage
      && normalized.totalSheets >= observedSheets
      && normalized.totalRows === observedRows
      && normalized.failureReason === null
      && normalized.qualityStatus === qualityStatus
      && normalized.qualityCheckedAt !== null
      && this.isCompleteManifest(version.documentKind, manifest, { contents: contents.length, blocks: blocks.length, chunks: chunks.length, outlines: outlines.length, sections: sections.length })
  }

  private rootProjectionUpdate(projection: RootCompatibilityProjection) {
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
      qualityCheckedAt: projection.qualityCheckedAt ? new Date(projection.qualityCheckedAt) : null,
    }
  }

  /** Reconcile derived state only for an authenticated replay of the current ready import. */
  async reconcileReadyImport(input: { commandRef: string; knowledgeBaseId: number; actorId: number; documentId: number; versionRef: string; sourceHash: string; allowHistoricalReplay?: boolean }) {
    return (this.prisma as any).$transaction(async (tx: any) => {
      await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock($1)', input.documentId)
      await tx.$executeRawUnsafe('SELECT "id" FROM rag."knowledge_documents" WHERE "id" = $1 FOR UPDATE', input.documentId)
      const receipt = await tx.documentVersionWriteReceipt.findUnique({ where: { commandRef: input.commandRef } })
      const root = await tx.knowledgeDocument.findUnique({ where: { id: input.documentId } })
      const version = await tx.knowledgeDocumentVersion.findUnique({ where: { versionRef: input.versionRef } })
      if (!receipt || receipt.entryKind !== 'verified_import' || receipt.status !== 'ready'
        || receipt.actorId !== input.actorId || receipt.knowledgeBaseId !== input.knowledgeBaseId
        || receipt.documentId !== input.documentId || receipt.versionRef !== input.versionRef || receipt.sourceSha256 !== input.sourceHash
        || !root || root.knowledgeBaseId !== input.knowledgeBaseId || root.fileHash !== input.sourceHash
        || !version || version.status !== 'ready' || version.documentId !== root.id || version.sourceFileHash !== input.sourceHash) throw new ConflictException('导入回执不是匹配的当前 ready 版本')
      // A completed receipt remains an immutable, authenticated reference even
      // when a later reviewed revision becomes current.  It must replay as its
      // original ready version, but only the current version may repair the
      // root-derived KB projection.
      if (root.currentReadyVersionId !== version.id) {
        if (input.allowHistoricalReplay) return false
        throw new ConflictException('导入回执不是匹配的当前 ready 版本')
      }
      await this.refreshKnowledgeBaseProjection(tx, input.knowledgeBaseId, root.id, version.id)
      return true
    }, { isolationLevel: 'Serializable', timeout: 60_000 })
  }

  private async refreshKnowledgeBaseProjection(tx: any, knowledgeBaseId: number, promotedDocumentId: number, promotedVersionId: number) {
    // A failed historical root is not an active source. Counting it here leaves
    // an otherwise ready textbook permanently unavailable in the student UI.
    const roots = await tx.knowledgeDocument.findMany({ where: { knowledgeBaseId, qualityStatus: { not: 3 } }, select: { id: true, currentReadyVersionId: true, chunkStatus: true, totalChunks: true, fileSizeBytes: true, _count: { select: { versions: true, chunks: true } } } })
    const ids = roots.map((root: any) => root.id === promotedDocumentId ? promotedVersionId : root.currentReadyVersionId).filter((id: unknown): id is number => Number.isInteger(id))
    const versions = ids.length ? await tx.knowledgeDocumentVersion.findMany({ where: { id: { in: ids }, status: 'ready' }, select: { id: true, documentId: true } }) : []
    const readyRoots = roots.filter((root: any) => versions.some((version: any) => version.documentId === root.id && version.id === (root.id === promotedDocumentId ? promotedVersionId : root.currentReadyVersionId)))
    const chunks = ids.length ? await tx.documentVersionChunk.count({ where: { documentVersionId: { in: ids } } }) : 0
    const sizes = ids.length ? await tx.knowledgeDocumentVersion.aggregate({ where: { id: { in: ids } }, _sum: { sourceFileSizeBytes: true } }) : { _sum: { sourceFileSizeBytes: 0 } }
    const legacyRoots = roots.filter((root: any) => root.id !== promotedDocumentId && !Number.isInteger(root.currentReadyVersionId))
    const legacyChunks = legacyRoots.reduce((sum: number, root: any) => sum + root.totalChunks, 0)
    const legacySize = legacyRoots.reduce((sum: bigint, root: any) => sum + BigInt(root.fileSizeBytes), 0n)
    const allVersionedReady = roots.length > 0 && readyRoots.length === roots.length
    const legacyReady = legacyRoots.filter((root: any) => root._count.versions === 0 && root.chunkStatus === 2 && root._count.chunks > 0 && root._count.chunks === root.totalChunks)
    const allReady = roots.length > 0 && readyRoots.length + legacyReady.length === roots.length
    await tx.knowledgeBase.update({
      where: { id: knowledgeBaseId },
      data: {
        totalChunks: chunks + legacyChunks,
        totalSizeBytes: BigInt(sizes._sum.sourceFileSizeBytes ?? 0) + legacySize,
        parseStatus: roots.length === 0 ? 0 : allReady ? 2 : 1,
        // Versioned lexical imports have already passed their retrieval gate;
        // retain the compatibility status consumed by the course catalog.
        ...(allVersionedReady ? { embeddingStatus: 2 } : {}),
      },
    })
  }

  private retrievalInputHash(chunks: Array<{ chunkIndex: number; contentHash: string }>) {
    return sha256(stableJson(chunks.slice().sort((left, right) => left.chunkIndex - right.chunkIndex).map(chunk => ({ chunkIndex: chunk.chunkIndex, contentHash: chunk.contentHash }))))
  }

  private async assertNoCleanupReferences(tx: any, version: { id: number; source?: { storageObjectRef: string } | null }) {
    const [backfillItems, retrievalPointers, currentRoots, otherSources, readySources] = await Promise.all([
      tx.documentVersionBackfillAuditItem.count({ where: { documentVersionId: version.id } }),
      tx.documentVersionRetrievalPointer.count({ where: { documentVersionId: version.id } }),
      tx.knowledgeDocument.count({ where: { currentReadyVersionId: version.id } }),
      version.source && tx.documentVersionSource.count ? tx.documentVersionSource.count({ where: { storageObjectRef: version.source.storageObjectRef, documentVersionId: { not: version.id } } }) : 0,
      version.source && tx.knowledgeDocumentVersion.count ? tx.knowledgeDocumentVersion.count({ where: { status: 'ready', source: { storageObjectRef: version.source.storageObjectRef } } }) : 0,
    ])
    if (backfillItems > 0 || retrievalPointers > 0 || currentRoots > 0 || otherSources > 0 || readySources > 0) throw new ConflictException('版本仍被 audit/retry/binding/current 引用，不能清理')
  }

  private async cleanupAuthorization(storageObjectRef: string) {
    if (!this.sourceStorage?.authorizeCleanup) throw new ConflictException('source cleanup authorization capability 未装配')
    return this.sourceStorage.authorizeCleanup(storageObjectRef)
  }

  /** A staged object has no version row.  Persist cleanup progress when the
   * database is available, but never let a secondary cleanup error hide the
   * original begin failure. */
  private async cleanupUnboundAfterBeginFailure(input: BeginDocumentVersionInput, storageObjectRef: string, reason: string) {
    const db = this.prisma as any
    const storage = this.sourceStorage
    if (!storage) return
    const documentVersionRef = `unbound-source:${input.documentId}:${sha256(input.idempotencyKey)}`
    let cleanupRef: string | undefined
    try {
      const prepared = db.documentVersionCleanupAudit && db.$transaction
        ? await db.$transaction(async (tx: any) => {
          await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock($1)', input.documentId)
          await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock(hashtext($1))', storageObjectRef)
          const existing = await tx.documentVersionCleanupAudit.findFirst({ where: { documentVersionRef, targetRef: storageObjectRef }, orderBy: { createdAt: 'desc' } })
          if (existing?.status === 'completed') return { cleanupRef: existing.cleanupRef, cleanup: false }
          const references = tx.documentVersionSource?.count ? await tx.documentVersionSource.count({ where: { storageObjectRef } }) : 0
          if (references > 0) {
            const audit = existing ?? await tx.documentVersionCleanupAudit.create({ data: {
              cleanupRef: `document-cleanup:${randomUUID()}`, documentVersionRef, targetRef: storageObjectRef, reason,
              approvedByRef: `user:${input.createdById}`, status: 'pending',
            } })
            await tx.documentVersionCleanupAudit.update({ where: { cleanupRef: audit.cleanupRef }, data: { status: 'completed', completedAt: new Date(), failureCode: 'source_referenced' } })
            return { cleanupRef: audit.cleanupRef, cleanup: false }
          }
          const audit = existing ?? await tx.documentVersionCleanupAudit.create({ data: {
            cleanupRef: `document-cleanup:${randomUUID()}`, documentVersionRef, targetRef: storageObjectRef, reason,
            approvedByRef: `user:${input.createdById}`, status: 'pending',
          } })
          if (existing?.status === 'failed') await tx.documentVersionCleanupAudit.update({ where: { cleanupRef: audit.cleanupRef }, data: { status: 'pending', failureCode: null } })
          return { cleanupRef: audit.cleanupRef, cleanup: true }
        })
        : { cleanupRef: undefined, cleanup: true }
      cleanupRef = prepared.cleanupRef
      if (!prepared.cleanup) return
      const authorization = await this.cleanupAuthorization(storageObjectRef)
      await storage.cleanupUnbound({ storageObjectRef, authorization })
      if (cleanupRef) await db.documentVersionCleanupAudit.update({ where: { cleanupRef }, data: { status: 'completed', completedAt: new Date(), failureCode: null } })
    } catch (cleanupError: any) {
      if (cleanupRef) await db.documentVersionCleanupAudit.update({ where: { cleanupRef }, data: { status: 'failed', failureCode: 'storage_cleanup_failed' } }).catch(() => undefined)
    }
  }
}

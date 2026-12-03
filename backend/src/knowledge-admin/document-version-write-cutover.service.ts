import { ConflictException, Inject, Injectable, Optional } from '@nestjs/common'
import { createHash, randomUUID } from 'node:crypto'
import { PrismaClient, type Prisma } from '@prisma/client'
import { DOCUMENT_VERSION_SOURCE_STORAGE, DocumentVersionSourceStorage } from './document-versioning.ports'
import { DocumentImportService } from './document-import.service'
import { DocumentVersioningService, type DocumentPromotionWork } from './document-versioning.service'
import type { ParsedDocumentCandidate } from './document-version-artifact-compiler'
import type { TextbookPdfCompileOptions } from './textbook-pdf-pages'

type EntryKind = 'upload' | 'confirm' | 'archive' | 'zip_member' | 'verified_import'
type RecordAcceptedJob = (tx: Prisma.TransactionClient, command: AcceptedWriteCommand) => Promise<void>

export type AcceptedWriteCommand = {
  commandRef: string
  documentId: number
  versionRef?: string
  status: 'accepted' | 'building' | 'ready' | 'failed'
  duplicate: boolean
  sourceHash: string
  document?: { id: number; fileName: string; fileType: string; fileSizeBytes: number; fileHash: string; chunkStatus: number; totalChunks: number }
}

export type OnlineWriteInput = {
  entryKind: EntryKind
  knowledgeBaseId: number
  actorId: number
  incomingPath: string
  fileName: string
  fileType: string
  previewReceipt?: string
  archiveCommandRef?: string
  archiveMemberPosition?: number
  normalizedName?: string
  /** Verified imports must match this hash before any root/reservation write. */
  expectedSourceHash?: string
  /** A reviewed textbook manifest revision permits a new immutable version for the same source PDF. */
  reviewFingerprint?: string
  /** Rebuilds an existing textbook root in place; only verified imports may set this. */
  targetDocumentId?: number
}

/** The sole online owner of source reservations, command receipts and workers. */
@Injectable()
export class DocumentVersionWriteCutover {
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    @Inject(DOCUMENT_VERSION_SOURCE_STORAGE) private readonly sourceStorage: DocumentVersionSourceStorage,
    @Optional() private readonly documentImport?: DocumentImportService,
    @Optional() private readonly versioning?: DocumentVersioningService,
  ) {}

  static isEnabled(value = process.env.DOCUMENT_VERSIONING_WRITE_CUTOVER): boolean {
    return value === 'enabled'
  }

  async acceptArchive(input: Omit<OnlineWriteInput, 'entryKind'>): Promise<AcceptedWriteCommand> {
    return this.accept({ ...input, entryKind: 'archive' })
  }

  async acceptVerifiedTextbook(input: Omit<OnlineWriteInput, 'entryKind'> & { expectedSourceHash: string; reviewFingerprint: string }, recordJob?: RecordAcceptedJob): Promise<AcceptedWriteCommand> {
    return this.accept({ ...input, entryKind: 'verified_import' }, recordJob)
  }

  /** Read-only replay classification; accept() still verifies the actual source bytes. */
  async hasReadyVerifiedTextbookReplay(input: Omit<OnlineWriteInput, 'entryKind'> & { expectedSourceHash: string; reviewFingerprint: string; sourceSizeBytes: number }) {
    const command = { ...input, entryKind: 'verified_import' as const }
    this.assertInput(command)
    const canonicalIdentity = await this.canonicalIdentity(command, input.expectedSourceHash)
    const receipt = await (this.prisma as any).documentVersionWriteReceipt.findUnique({ where: { entryKind_canonicalIdentity: { entryKind: 'verified_import', canonicalIdentity } } })
    if (!receipt) return false
    if (receipt.canonicalFingerprint !== this.fingerprint({ ...command, canonicalIdentity }, input.expectedSourceHash, input.sourceSizeBytes)
      || (input.targetDocumentId !== undefined && receipt.documentId !== input.targetDocumentId)) throw new ConflictException('idempotency_conflict')
    return receipt.status === 'ready'
  }

  async reconcileReadyVerifiedTextbook(receipt: AcceptedWriteCommand, context: { knowledgeBaseId: number; actorId: number }) {
    if (!this.versioning || !receipt.versionRef || receipt.status !== 'ready' || !receipt.duplicate) throw new ConflictException('当前 ready 导入投影修复 capability 未装配')
    return this.versioning.reconcileReadyImport({ ...context, commandRef: receipt.commandRef, documentId: receipt.documentId, versionRef: receipt.versionRef, sourceHash: receipt.sourceHash, allowHistoricalReplay: true })
  }

  async accept(input: OnlineWriteInput, recordJob?: RecordAcceptedJob): Promise<AcceptedWriteCommand> {
    this.assertInput(input)
    if (!this.sourceStorage.acceptStaging) throw new ConflictException('版本化 staging capability 未装配')
    const staged = await this.sourceStorage.acceptStaging({
      incomingPath: input.incomingPath,
      receiptScope: input.entryKind + ':' + input.knowledgeBaseId,
    })
    let cleanupRequired = true
    try {
      if (input.expectedSourceHash && staged.sha256 !== input.expectedSourceHash) {
        throw new ConflictException('已审核清单与教材原文件哈希不一致')
      }
      const { command, discardStaging } = await (this.prisma as any).$transaction(async (tx: any) => {
        const canonicalIdentity = await this.canonicalIdentity(input, staged.sha256, tx)
        const fingerprint = this.fingerprint({ ...input, canonicalIdentity }, staged.sha256, staged.sizeBytes)
        await this.lock(tx, input.knowledgeBaseId, staged.sha256)
        const existing = await tx.documentVersionWriteReceipt.findUnique?.({
          where: { entryKind_canonicalIdentity: { entryKind: input.entryKind, canonicalIdentity } },
          include: { document: true },
        })
        if (existing) {
          if (existing.canonicalFingerprint !== fingerprint) throw new ConflictException('idempotency_conflict')
          if (input.targetDocumentId !== undefined && existing.documentId !== input.targetDocumentId) throw new ConflictException('idempotency_conflict')
          const command = this.summary(existing, true)
          await recordJob?.(tx, command)
          return { command, discardStaging: true }
        }
        if (input.entryKind === 'archive') {
          const receipt = await tx.documentVersionWriteReceipt.create({ data: {
            commandRef: 'document-write:' + randomUUID(), entryKind: 'archive', canonicalIdentity, canonicalFingerprint: fingerprint,
            knowledgeBaseId: input.knowledgeBaseId, actorId: input.actorId, sourceSha256: staged.sha256,
            sourceSizeBytes: staged.sizeBytes, status: 'accepted',
          } })
          return { command: this.summary(receipt, false), discardStaging: false }
        }
        let reservation = await tx.documentVersionSourceReservation.findUnique?.({
          where: { knowledgeBaseId_sourceSha256: { knowledgeBaseId: input.knowledgeBaseId, sourceSha256: staged.sha256 } },
        })
        const duplicate = Boolean(reservation)
        let document: any
        if (input.targetDocumentId) {
          document = await tx.knowledgeDocument.findFirst({ where: { id: input.targetDocumentId, knowledgeBaseId: input.knowledgeBaseId } })
          if (!document || document.fileType !== 'pdf') throw new ConflictException('原位替换目标必须是同知识库内的现有 PDF 文档')
          if (document.fileHash !== staged.sha256) throw new ConflictException('原位替换目标 PDF SHA-256 与导入原文件不一致')
          if (reservation && reservation.documentId !== document.id) throw new ConflictException('原文件哈希已绑定到其他文档，拒绝跨文档替换')
          if (!reservation) {
            reservation = await tx.documentVersionSourceReservation.create({ data: {
              knowledgeBaseId: input.knowledgeBaseId, sourceSha256: staged.sha256,
              documentId: document.id, createdById: input.actorId,
            } })
          }
        }
        if (!reservation) {
          document = await tx.knowledgeDocument.create({
            data: {
              knowledgeBaseId: input.knowledgeBaseId, fileName: this.normalizedName(input.fileName), fileType: input.fileType,
              fileSizeBytes: staged.sizeBytes, filePath: staged.storageObjectRef, fileHash: staged.sha256,
              uploadedById: input.actorId, chunkStatus: 0, totalChunks: 0,
            },
          })
          reservation = await tx.documentVersionSourceReservation.create({
            data: {
              knowledgeBaseId: input.knowledgeBaseId, sourceSha256: staged.sha256,
              documentId: document.id, createdById: input.actorId,
            },
          })
        } else {
          document = await tx.knowledgeDocument.findUnique({ where: { id: reservation.documentId } })
          if (!document) throw new ConflictException('source reservation 根文档不存在')
        }
        const receipt = await tx.documentVersionWriteReceipt.create({
          data: {
            commandRef: 'document-write:' + randomUUID(), entryKind: input.entryKind,
            canonicalIdentity, canonicalFingerprint: fingerprint,
            knowledgeBaseId: input.knowledgeBaseId, actorId: input.actorId,
            sourceSha256: staged.sha256, sourceSizeBytes: staged.sizeBytes,
            stagingObjectRef: staged.storageObjectRef, reservationId: reservation.id,
            documentId: reservation.documentId, status: 'accepted',
          },
        })
        const command = this.summary({ ...receipt, sourceSha256: staged.sha256, document }, duplicate)
        await recordJob?.(tx, command)
        return { command, discardStaging: duplicate && input.entryKind !== 'verified_import' }
      })
      // A new reviewed-manifest revision reuses the immutable document root,
      // but still needs its staging source to compile the next version.
      cleanupRequired = discardStaging
      if (cleanupRequired) await this.cleanupAcceptedStaging(staged.storageObjectRef)
      cleanupRequired = false
      return command
    } catch (error: any) {
      if (cleanupRequired) await this.cleanupAcceptedStaging(staged.storageObjectRef)
      if (error?.code === 'P2002') return this.replayAfterUniqueConflict(input, staged.sha256, staged.sizeBytes)
      throw error
    }
  }

  /** The only online receipt recovery/compile use case. */
  async compile(commandRef: string, now = new Date()): Promise<AcceptedWriteCommand> {
    if (!commandRef || !this.documentImport) throw new ConflictException('版本化 online compiler 未装配')
    let receipt = await (this.prisma as any).documentVersionWriteReceipt.findUnique({ where: { commandRef }, include: { document: true } })
    if (!receipt) throw new ConflictException('online receipt 不存在')
    if (receipt.status === 'ready' || receipt.status === 'failed') return this.summary(receipt, true)
    if (receipt.entryKind === 'archive') throw new ConflictException('archive receipt 没有可编译的文档成员')
    if (receipt.entryKind === 'verified_import') throw new ConflictException('已审核教材必须携带页级候选内容')
    let retryStateVersion = receipt.status === 'accepted' && receipt.stateVersion > 1 ? receipt.stateVersion : undefined
    if (receipt.status === 'building') {
      if (!this.versioning) throw new ConflictException('版本化 receipt recovery capability 未装配')
      const recovered = await this.versioning.recoverExpiredReceiptBound(commandRef, receipt.stateVersion, now)
      receipt = await (this.prisma as any).documentVersionWriteReceipt.findUnique({ where: { commandRef }, include: { document: true } })
      if (!receipt || receipt.status !== 'accepted' || receipt.stateVersion !== recovered.stateVersion) {
        throw new ConflictException('online receipt recovery 已变化')
      }
      retryStateVersion = recovered.stateVersion
    }
    if (!receipt.stagingObjectRef || !receipt.documentId) throw new ConflictException('online receipt staging 状态不可用')
    const compiled = await (this.documentImport as any).compileVersionedCandidate({
      documentId: receipt.documentId, stagingObjectRef: receipt.stagingObjectRef,
      receipt: { commandRef, expectedStateVersion: receipt.stateVersion, ...(retryStateVersion === undefined ? {} : { retryStateVersion }) },
    })
    if (compiled.status !== 'ready') throw new ConflictException('版本化候选未完成')
    const completed = await (this.prisma as any).documentVersionWriteReceipt.findUnique({ where: { commandRef }, include: { document: true } })
    if (!completed) throw new ConflictException('online receipt 在编译后丢失')
    return this.summary(completed, false)
  }

  /** The candidate stays in-memory only for this synchronous authenticated
   * command; the immutable source and every published artifact are persisted
   * by the existing receipt-bound versioning flow. */
  async compileVerifiedTextbook(commandRef: string, parsed: ParsedDocumentCandidate, promotionWork?: DocumentPromotionWork): Promise<AcceptedWriteCommand> {
    return this.compileTextbookCommand(commandRef, { parsed, promotionWork })
  }

  compileTextbookPdf(commandRef: string, physicalPdf: TextbookPdfCompileOptions) {
    return this.compileTextbookCommand(commandRef, { physicalPdf })
  }

  private async compileTextbookCommand(commandRef: string, candidate: { parsed: ParsedDocumentCandidate; promotionWork?: DocumentPromotionWork } | { physicalPdf: TextbookPdfCompileOptions }): Promise<AcceptedWriteCommand> {
    if (!commandRef || !this.documentImport) throw new ConflictException('版本化在线编译 capability 未装配')
    let receipt = await (this.prisma as any).documentVersionWriteReceipt.findUnique({ where: { commandRef }, include: { document: true } })
    if (!receipt || receipt.entryKind !== 'verified_import') throw new ConflictException('已审核教材 receipt 不存在')
    if (receipt.status === 'ready') return this.summary(receipt, true)
    const previousVersionRef = receipt.versionRef ?? undefined
    // An initial receipt starts at state 1.  Any accepted receipt with a
    // later state was durably reopened from a failed generation, so derive
    // its retry identity from persisted state as well as this request path.
    let retryStateVersion = receipt.status === 'accepted' && receipt.stateVersion > 1
      ? receipt.stateVersion
      : undefined
    if (receipt.status === 'failed') {
      if (!this.versioning) throw new ConflictException('版本化 receipt recovery capability 未装配')
      const recovered = await this.versioning.recoverFailedReceiptBound(commandRef, receipt.stateVersion)
      receipt = await (this.prisma as any).documentVersionWriteReceipt.findUnique({ where: { commandRef }, include: { document: true } })
      if (!receipt || receipt.entryKind !== 'verified_import' || receipt.status !== 'accepted' || receipt.stateVersion !== recovered.stateVersion) {
        throw new ConflictException('已审核教材 receipt recovery 已变化')
      }
      retryStateVersion = recovered.stateVersion
    }
    if (receipt.status === 'building') {
      if (!this.versioning) throw new ConflictException('版本化 receipt recovery capability 未装配')
      const recovered = await this.versioning.recoverExpiredReceiptBound(commandRef, receipt.stateVersion)
      receipt = await (this.prisma as any).documentVersionWriteReceipt.findUnique({ where: { commandRef }, include: { document: true } })
      if (!receipt || receipt.entryKind !== 'verified_import' || receipt.status !== 'accepted' || receipt.stateVersion !== recovered.stateVersion) {
        throw new ConflictException('已审核教材 receipt recovery 已变化')
      }
      retryStateVersion = recovered.stateVersion
    }
    if (!receipt.stagingObjectRef || !receipt.documentId) throw new ConflictException('已审核教材 staging 状态不可用')
    const source = {
      documentId: receipt.documentId,
      stagingObjectRef: receipt.stagingObjectRef,
      receipt: { commandRef, expectedStateVersion: receipt.stateVersion, ...(retryStateVersion === undefined ? {} : { retryStateVersion }) },
    }
    const compiled = 'physicalPdf' in candidate
      ? await this.documentImport.compileTextbookPdf({ ...source, ...candidate, previousVersionRef })
      : await this.documentImport.compileVerifiedTextbookCandidate({ ...source, ...candidate })
    if (compiled.status !== 'ready') throw new ConflictException('physicalPdf' in candidate ? compiled.failureCode : `已审核教材候选未通过: ${compiled.failureCode}`)
    const completed = await (this.prisma as any).documentVersionWriteReceipt.findUnique({ where: { commandRef }, include: { document: true } })
    if (!completed) throw new ConflictException('已审核教材 receipt 在编译后丢失')
    return this.summary(completed, false)
  }

  /** Archive bytes are identity-only. Once its members are accepted, discard them without giving callers storage access. */
  async finalizeArchive(commandRef: string): Promise<AcceptedWriteCommand> {
    const receipt = await (this.prisma as any).documentVersionWriteReceipt.findUnique({ where: { commandRef }, include: { document: true } })
    if (!receipt || receipt.entryKind !== 'archive') throw new ConflictException('archive receipt 不存在')
    if (!receipt.stagingObjectRef) return this.summary(receipt, true)
    await this.cleanupAcceptedStaging(receipt.stagingObjectRef)
    const cleared = await (this.prisma as any).documentVersionWriteReceipt.updateMany({
      where: { id: receipt.id, entryKind: 'archive', stagingObjectRef: receipt.stagingObjectRef },
      data: { stagingObjectRef: null },
    })
    if (cleared.count !== 1) throw new ConflictException('archive receipt 清理状态已变化')
    return this.summary({ ...receipt, stagingObjectRef: null }, false)
  }

  private assertInput(input: OnlineWriteInput) {
    if (!Number.isSafeInteger(input.knowledgeBaseId) || input.knowledgeBaseId < 1 || !Number.isSafeInteger(input.actorId) || input.actorId < 1 || !input.fileName || !input.fileType) throw new ConflictException('版本化创建命令输入不合法')
    if (input.entryKind === 'confirm' && !input.previewReceipt) throw new ConflictException('确认命令缺少 preview receipt')
    if (input.expectedSourceHash !== undefined && !/^[a-f0-9]{64}$/.test(input.expectedSourceHash)) throw new ConflictException('教材哈希不合法')
    if (input.targetDocumentId !== undefined && (input.entryKind !== 'verified_import' || !Number.isSafeInteger(input.targetDocumentId) || input.targetDocumentId < 1)) throw new ConflictException('原位替换目标不合法')
    if (input.entryKind === 'verified_import' && (!input.expectedSourceHash || !/^[a-f0-9]{64}$/.test(input.reviewFingerprint || ''))) throw new ConflictException('已审核教材缺少复核版本指纹')
    if (input.entryKind === 'zip_member' && (!input.archiveCommandRef || !Number.isSafeInteger(input.archiveMemberPosition) || input.archiveMemberPosition! < 0 || !input.normalizedName)) throw new ConflictException('ZIP member 命令缺少 archive identity')
  }

  private async canonicalIdentity(input: OnlineWriteInput, sha256: string, db: any = this.prisma) {
    const prefix = `${input.entryKind}:v1:${input.knowledgeBaseId}`
    if (input.entryKind === 'confirm') return `${prefix}:${input.previewReceipt}:${sha256}`
    if (input.entryKind === 'verified_import') return `${prefix}:${input.targetDocumentId || 'new'}:${sha256}:${input.reviewFingerprint}`
    if (input.entryKind !== 'zip_member') return `${prefix}:${sha256}`
    const archive = await db.documentVersionWriteReceipt.findUnique({ where: { commandRef: input.archiveCommandRef! } })
    if (!archive || archive.entryKind !== 'archive' || archive.knowledgeBaseId !== input.knowledgeBaseId || archive.actorId !== input.actorId) throw new ConflictException('ZIP archive receipt 不可用')
    return `${prefix}:${input.archiveCommandRef}:${input.archiveMemberPosition}:${this.normalizedName(input.normalizedName!)}:${sha256}`
  }

  private summary(receipt: any, duplicate: boolean): AcceptedWriteCommand {
    const result: AcceptedWriteCommand = { commandRef: receipt.commandRef, documentId: receipt.documentId ?? 0, versionRef: receipt.versionRef ?? undefined, status: receipt.status, duplicate, sourceHash: receipt.sourceSha256 }
    if (receipt.document) result.document = {
      id: receipt.document.id, fileName: receipt.document.fileName, fileType: receipt.document.fileType, fileSizeBytes: receipt.document.fileSizeBytes, fileHash: receipt.document.fileHash, chunkStatus: receipt.document.chunkStatus, totalChunks: receipt.document.totalChunks,
    }
    return result
  }

  private async replayAfterUniqueConflict(input: OnlineWriteInput, sha256: string, sizeBytes: number): Promise<AcceptedWriteCommand> {
    const canonicalIdentity = await this.canonicalIdentity(input, sha256)
    const fingerprint = this.fingerprint({ ...input, canonicalIdentity }, sha256, sizeBytes)
    const receipt = await (this.prisma as any).documentVersionWriteReceipt.findUnique({ where: { entryKind_canonicalIdentity: { entryKind: input.entryKind, canonicalIdentity } }, include: { document: true } })
    if (!receipt || receipt.canonicalFingerprint !== fingerprint) throw new ConflictException('idempotency_conflict')
    return this.summary(receipt, true)
  }

  private normalizedName(value: string) { return value.normalize('NFC').trim().replace(/\\/g, '/').replace(/\/+/g, '/') }

  private fingerprint(input: OnlineWriteInput & { canonicalIdentity: string }, sha256: string, sizeBytes: number) {
    const value: Record<string, unknown> = {
      actorId: input.actorId, archiveCommandRef: input.archiveCommandRef ?? null, archiveMemberPosition: input.archiveMemberPosition ?? null,
      canonicalIdentity: input.canonicalIdentity, entryKind: input.entryKind, fileName: this.normalizedName(input.fileName), fileType: input.fileType,
      knowledgeBaseId: input.knowledgeBaseId, normalizedName: input.normalizedName ? this.normalizedName(input.normalizedName) : null, previewReceipt: input.previewReceipt ?? null, sha256, sizeBytes,
    }
    if (input.expectedSourceHash !== undefined) value.expectedSourceHash = input.expectedSourceHash
    if (input.reviewFingerprint !== undefined) value.reviewFingerprint = input.reviewFingerprint
    return createHash('sha256').update(JSON.stringify(value)).digest('hex')
  }

  private async cleanupAcceptedStaging(storageObjectRef: string) {
    await this.sourceStorage.cleanupStaging({ storageObjectRef, authorization: await this.sourceStorage.authorizeStagingCleanup(storageObjectRef) })
  }

  private async lock(tx: any, knowledgeBaseId: number, sourceSha256: string) {
    await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock($1)', knowledgeBaseId)
    await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock(hashtext($1))', 'document-source-reservation:v1:' + knowledgeBaseId + ':' + sourceSha256)
  }
}

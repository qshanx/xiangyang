import { createHash, randomUUID } from 'crypto'
import { LearningCoreError } from '../../public/v1'
import type { LearningEvidenceFact, LearningEvidenceWriter } from '../../evidence/public/v1'
import type { ReviewedWholePaperAttemptScopeStore, ReviewedWholePaperStore, ReviewedWholePaperAggregate, ReviewedWholePaperCreateAttemptResult, ReviewedWholePaperPendingPublicationRecovery, ReviewedWholePaperPublicationFinalization, ReviewedWholePaperPublicationReservation, ReviewedWholePaperPublicationWorkItem, ReviewedWholePaperRecognitionResult } from '../../implementation/reviewed-whole-paper-store'
import {
  createReviewedWholePaperAttempt,
  createReviewedWholePaperPageBlocks,
  assertReviewedWholePaperPageBlocks,
  decodeReviewedWholePaperAttempt,
  decodeReviewedWholePaperItem,
  decodeReviewedWholePaperPageBlock,
  decodeReviewedWholePaperPublicationReceipt,
  decodeReviewedWholePaperRevision,
  sameReviewedWholePaperPageBlocks,
  sameReviewedWholePaperAttemptCreation,
  type ReviewedWholePaperAttemptState,
  type ReviewedWholePaperItemState,
  type ReviewedWholePaperPageBlockState,
  type ReviewedWholePaperRevisionState,
} from '../../implementation/reviewed-whole-paper-state'

type AttemptRow = any
type ItemRow = any
type RevisionRow = any
type ReceiptRow = any
type PageBlockRow = any

type Transaction = {
  $executeRawUnsafe(query: string, ...values: unknown[]): Promise<unknown>
  reviewedWholePaperAttempt: { findUnique(args: any): Promise<AttemptRow | null>, create(args: any): Promise<AttemptRow>, updateMany(args: any): Promise<{ count: number }> }
  reviewedWholePaperItem: { findMany(args: any): Promise<ItemRow[]>, updateMany(args: any): Promise<{ count: number }>, upsert(args: any): Promise<ItemRow> }
  reviewedWholePaperRevision: { findFirst(args: any): Promise<RevisionRow | null>, findMany(args: any): Promise<RevisionRow[]>, create(args: any): Promise<RevisionRow> }
  reviewedWholePaperOcrPageBlock: { findMany(args: any): Promise<PageBlockRow[]>, create(args: any): Promise<PageBlockRow> }
  reviewedWholePaperPublicationReceipt: { findFirst(args: any): Promise<ReceiptRow | null>, findMany(args: any): Promise<ReceiptRow[]>, create(args: any): Promise<ReceiptRow>, updateMany(args: any): Promise<{ count: number }> }
}

type PrismaStore = Transaction & { $transaction<T>(work: (transaction: Transaction) => Promise<T>): Promise<T> }
type TransactionalLearningEvidence = LearningEvidenceWriter & { inTransaction(transaction: unknown): LearningEvidenceWriter }

/** Prisma implementation for the private #110 owner only. It exposes no rows or snapshots. */
export class PrismaReviewedWholePaperStore implements ReviewedWholePaperStore, ReviewedWholePaperAttemptScopeStore {
  constructor(
    private readonly prisma: PrismaStore,
    private readonly evidence: TransactionalLearningEvidence,
  ) {}

  async createAttempt(input: Parameters<ReviewedWholePaperStore['createAttempt']>[0]): Promise<ReviewedWholePaperCreateAttemptResult> {
    const created = createReviewedWholePaperAttempt(input)
    try {
      return await this.prisma.$transaction(async transaction => {
        await transaction.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', `reviewed-whole-paper:${created.attemptRef}`)
        const existing = await transaction.reviewedWholePaperAttempt.findUnique({ where: { attemptRef: created.attemptRef } })
        if (existing) {
          if (!sameReviewedWholePaperAttemptCreation(this.toAttempt(existing), created)) {
            throw new LearningCoreError('idempotency_conflict', '整卷批改创建引用已被其他请求使用')
          }
          return { attempt: await this.readAggregate(transaction, existing), replayed: true }
        }
        const row = await transaction.reviewedWholePaperAttempt.create({ data: {
          attemptRef: created.attemptRef, operatorRef: created.operatorRef, privacyOwnerRef: created.privacyOwnerRef,
          learnerRef: created.learnerRef, classRef: created.classRef, bindingRef: created.bindingRef,
          courseRef: created.courseRef, assetRef: created.assetRef, assetContentHash: created.assetContentHash,
          state: created.state, attemptVersion: created.attemptVersion, activeRevision: created.activeRevision,
          ocrGeneration: created.ocrGeneration,
        } })
        return { attempt: await this.readAggregate(transaction, row), replayed: false }
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw this.unavailable(error, '整卷批改暂时无法创建')
    }
  }

  async findAttempt({ attemptRef, privacyOwnerRef }: Parameters<ReviewedWholePaperStore['findAttempt']>[0]) {
    return this.inAttemptTransaction(attemptRef, async (transaction, attempt) => {
      if (this.toAttempt(attempt).privacyOwnerRef !== privacyOwnerRef) throw new LearningCoreError('not_found', '整卷批改不存在')
      return this.readAggregate(transaction, attempt)
    })
  }

  async readAttemptScope({ attemptRef, privacyOwnerRef }: Parameters<ReviewedWholePaperAttemptScopeStore['readAttemptScope']>[0]) {
    return this.inAttemptTransaction(attemptRef, async (_transaction, attempt) => {
      const decoded = this.toAttempt(attempt)
      if (decoded.privacyOwnerRef !== privacyOwnerRef) throw new LearningCoreError('not_found', '整卷批改不存在')
      return {
        attemptRef: decoded.attemptRef,
        privacyOwnerRef: decoded.privacyOwnerRef,
        learnerRef: decoded.learnerRef,
        classRef: decoded.classRef,
        courseRef: decoded.courseRef,
        bindingRef: decoded.bindingRef,
        attemptVersion: decoded.attemptVersion,
      }
    })
  }

  async appendRevision(input: Parameters<ReviewedWholePaperStore['appendRevision']>[0]) {
    return this.inAttemptTransaction(input.attemptRef, async (transaction, attempt) => {
      const aggregate = await this.readAggregate(transaction, attempt)
      this.assertMutable(aggregate)
      if (aggregate.attemptVersion !== input.expectedAttemptVersion) throw new LearningCoreError('invalid_state', '整卷批改内容已更新，请重新读取')
      const items = input.items.map(item => decodeReviewedWholePaperItem(item))
      const revision = decodeReviewedWholePaperRevision(input.revision)
      this.assertRevision(revision, items, aggregate, this.toAttempt(attempt))
      const existing = await transaction.reviewedWholePaperRevision.findFirst({ where: { attemptId: attempt.id, revision: revision.revision } })
      if (existing) throw new LearningCoreError('invalid_state', '整卷批改修订已存在')

      const currentByRef = new Map(aggregate.items.map(item => [item.itemRef, item]))
      if (aggregate.items.some(item => item.state === 'active' && !items.some(next => next.itemRef === item.itemRef))) {
        throw new LearningCoreError('invalid_state', '整卷批改不能静默移除既有题目')
      }
      for (const item of items) {
        const current = currentByRef.get(item.itemRef)
        if (current && (current.state === 'removed' && item.state !== 'removed' || item.itemVersion !== current.itemVersion + 1)) {
          throw new LearningCoreError('invalid_state', '整卷题目版本已变化')
        }
        if (!current && item.itemVersion !== 1) throw new LearningCoreError('invalid_state', '整卷新题目版本无效')
      }

      // The partial active-ordinal unique index permits a safe reorder only after
      // the current active set is temporarily retired inside this transaction.
      await transaction.reviewedWholePaperItem.updateMany({ where: { attemptId: attempt.id, state: 'active' }, data: { state: 'removed' } })
      for (const item of items) {
        await transaction.reviewedWholePaperItem.upsert({
          where: { attemptId_itemRef: { attemptId: attempt.id, itemRef: item.itemRef } },
          create: this.itemData(attempt.id, item),
          update: this.itemData(attempt.id, item),
        })
      }
      await transaction.reviewedWholePaperRevision.create({ data: {
        attemptId: attempt.id,
        revision: revision.revision,
        privacyOwnerRef: revision.privacyOwnerRef,
        itemCount: revision.itemCount,
        totalMaxPointsCenti: revision.totalMaxPointsCenti,
        totalEarnedPointsCenti: revision.totalEarnedPointsCenti,
        followUpItemCount: revision.followUpItemCount,
        snapshotHash: revision.snapshotHash,
        privateSnapshot: this.snapshot(items),
      } })
      const updated = await transaction.reviewedWholePaperAttempt.updateMany({
        where: { id: attempt.id, attemptVersion: input.expectedAttemptVersion, state: { notIn: ['confirmed', 'abandoned', 'expired'] } },
        data: { state: aggregate.pageBlocks.length ? 'ready_to_confirm' : aggregate.state, attemptVersion: input.expectedAttemptVersion + 1, activeRevision: revision.revision },
      })
      if (updated.count !== 1) throw new LearningCoreError('invalid_state', '整卷批改内容已更新，请重新读取')
      const saved = await transaction.reviewedWholePaperAttempt.findUnique({ where: { id: attempt.id } })
      if (!saved) throw new LearningCoreError('not_found', '整卷批改不存在')
      return this.readAggregate(transaction, saved)
    })
  }

  async abandon(input: Parameters<ReviewedWholePaperStore['abandon']>[0]) {
    return this.inAttemptTransaction(input.attemptRef, async (transaction, attempt) => {
      const aggregate = await this.readAggregate(transaction, attempt)
      if (aggregate.privacyOwnerRef !== input.privacyOwnerRef) throw new LearningCoreError('not_found', '整卷批改不存在')
      this.assertMutable(aggregate)
      if (aggregate.attemptVersion !== input.expectedAttemptVersion) {
        throw new LearningCoreError('invalid_state', '整卷批改内容已更新，请重新读取')
      }
      const updated = await transaction.reviewedWholePaperAttempt.updateMany({
        where: {
          id: attempt.id, privacyOwnerRef: input.privacyOwnerRef, attemptVersion: input.expectedAttemptVersion,
          state: { notIn: ['confirmed', 'abandoned', 'expired'] },
        },
        data: { state: 'abandoned', attemptVersion: input.expectedAttemptVersion + 1 },
      })
      if (updated.count !== 1) throw new LearningCoreError('invalid_state', '整卷批改内容已更新，请重新读取')
      const saved = await transaction.reviewedWholePaperAttempt.findUnique({ where: { id: attempt.id } })
      if (!saved) throw new LearningCoreError('not_found', '整卷批改不存在')
      return this.readAggregate(transaction, saved)
    })
  }

  async reservePublication(input: Parameters<ReviewedWholePaperStore['reservePublication']>[0]): Promise<ReviewedWholePaperPublicationReservation> {
    return this.inAttemptTransaction(input.attemptRef, async (transaction, attempt) => {
      const aggregate = await this.readAggregate(transaction, attempt)
      const publicationKey = `whole-paper:${input.attemptRef}:${input.revision}`
      const keyed = await transaction.reviewedWholePaperPublicationReceipt.findFirst({ where: { attemptId: attempt.id, idempotencyKey: input.idempotencyKey } })
      if (keyed) return this.replayReceipt(keyed, input, publicationKey)
      this.assertMutable(aggregate)
      if (aggregate.attemptVersion !== input.expectedAttemptVersion) throw new LearningCoreError('invalid_state', '整卷批改内容已更新，请重新读取')
      const revision = aggregate.revisions.find(candidate => candidate.revision === input.revision)
      if (!revision || revision.privacyOwnerRef !== input.privacyOwnerRef || aggregate.activeRevision !== input.revision) {
        throw new LearningCoreError('invalid_state', '整卷批改修订不可发布')
      }
      const published = await transaction.reviewedWholePaperPublicationReceipt.findFirst({ where: { publicationKey } })
      if (published) {
        this.toReceipt(published, input.attemptRef, input.revision)
        throw new LearningCoreError('idempotency_conflict', '整卷批改修订已有发布收据')
      }
      const revisionRow = await transaction.reviewedWholePaperRevision.findFirst({ where: { attemptId: attempt.id, revision: input.revision, privacyOwnerRef: input.privacyOwnerRef } })
      if (!revisionRow) throw new LearningCoreError('invalid_state', '整卷批改修订不可发布')
      if (this.hasLegacySnapshotItems(revisionRow.privateSnapshot)) throw new LearningCoreError('invalid_state', '旧整卷快照需重新人工批改后才能确认')
      const created = await transaction.reviewedWholePaperPublicationReceipt.create({ data: {
        receiptRef: randomUUID(), attemptId: attempt.id, revisionId: revisionRow.id,
        publicationKey, idempotencyKey: input.idempotencyKey, commandFingerprint: input.commandFingerprint,
        privacyOwnerRef: input.privacyOwnerRef, status: 'pending',
      } })
      const publishing = await transaction.reviewedWholePaperAttempt.updateMany({
        where: { id: attempt.id, privacyOwnerRef: input.privacyOwnerRef, attemptVersion: input.expectedAttemptVersion, state: { notIn: ['confirmed', 'abandoned', 'expired'] } },
        data: { state: 'publishing' },
      })
      if (publishing.count !== 1) throw new LearningCoreError('invalid_state', '整卷批改内容已更新，请重新读取')
      const receipt = this.toReceipt(created, input.attemptRef, input.revision)
      return { receiptRef: receipt.receiptRef, publicationKey: receipt.publicationKey, state: receipt.state, replayed: false }
    })
  }

  async preparePublicationCompletion(input: Parameters<ReviewedWholePaperStore['preparePublicationCompletion']>[0]): Promise<ReviewedWholePaperPublicationWorkItem> {
    return this.inAttemptTransaction(input.attemptRef, async (transaction, attempt) => {
      return (await this.pendingPublication(transaction, attempt, input)).workItem
    })
  }

  async finalizePublication(input: Parameters<ReviewedWholePaperStore['finalizePublication']>[0]): Promise<ReviewedWholePaperPublicationFinalization> {
    return this.inAttemptTransaction(input.attemptRef, async (transaction, attempt) => {
      const current = this.toAttempt(attempt)
      if (current.privacyOwnerRef !== input.privacyOwnerRef) throw new LearningCoreError('not_found', '整卷批改不存在')
      if (!/^system:[a-z][a-z0-9_-]{0,79}$/.test(input.finalizedByRef)) {
        throw new LearningCoreError('invalid_command', '整卷批改发布完成者无效')
      }
      const receiptRow = await transaction.reviewedWholePaperPublicationReceipt.findFirst({
        where: { receiptRef: input.receiptRef, attemptId: attempt.id, privacyOwnerRef: input.privacyOwnerRef },
      })
      if (!receiptRow) throw new LearningCoreError('not_found', '整卷批改发布收据不存在')
      const revisionRow = await transaction.reviewedWholePaperRevision.findFirst({
        where: { id: receiptRow.revisionId, attemptId: attempt.id, privacyOwnerRef: input.privacyOwnerRef },
      })
      if (!revisionRow) throw new LearningCoreError('dependency_unavailable', '整卷批改发布收据归属异常')
      const revision = this.toRevision(revisionRow, current)
      const receipt = this.toReceipt(receiptRow, input.attemptRef, revision.revision)
      if (receipt.state === 'published') {
        if (current.state !== 'confirmed' || current.activeRevision !== revision.revision
          || receipt.publicationKey !== `whole-paper:${input.attemptRef}:${revision.revision}`
          || !receiptRow.evidenceRef || receiptRow.finalizedByRef !== input.finalizedByRef || !receiptRow.finalizedAt) {
          throw new LearningCoreError('dependency_unavailable', '整卷批改发布收据损坏')
        }
        return { receiptRef: receipt.receiptRef, evidenceRef: receiptRow.evidenceRef, state: 'published', replayed: true }
      }
      const { workItem } = await this.pendingPublication(transaction, attempt, input)
      if (current.attemptVersion !== input.expectedAttemptVersion) throw new LearningCoreError('invalid_state', '整卷批改内容已更新，请重新读取')
      const finalizedAt = this.canonicalInstant(input.occurredAt)
      const fact: LearningEvidenceFact = {
        idempotencyKey: workItem.evidenceIdempotencyKey,
        learnerRef: workItem.learnerRef,
        behaviorType: 'paper_assessment_submitted',
        source: { type: 'reviewed_whole_paper', ref: workItem.attemptRef },
        contentRefs: [],
        knowledgePointRefs: workItem.knowledgePointRefs,
        occurredAt: finalizedAt,
        result: {
          status: 'completed', stateVersion: input.expectedAttemptVersion + 1,
          itemCount: workItem.itemCount, totalMaxPointsCenti: workItem.totalMaxPointsCenti,
          totalEarnedPointsCenti: workItem.totalEarnedPointsCenti, followUpItemCount: workItem.followUpItemCount,
        },
      }
      const evidence = await this.evidence.inTransaction(transaction).record([fact], {
        requestId: input.requestId, correlationId: input.correlationId, ...(input.causationId ? { causationId: input.causationId } : {}),
      })
      const recorded = evidence.results[0]
      if (!recorded || recorded.status === 'conflict') throw new LearningCoreError('idempotency_conflict', '整卷批改发布事实幂等键冲突')
      const receiptUpdated = await transaction.reviewedWholePaperPublicationReceipt.updateMany({
        where: { id: receiptRow.id, status: 'pending', evidenceRef: null, finalizedByRef: null, finalizedAt: null },
        data: { status: 'published', evidenceRef: recorded.evidenceRef, finalizedByRef: input.finalizedByRef, finalizedAt: new Date(finalizedAt) },
      })
      if (receiptUpdated.count !== 1) throw new LearningCoreError('invalid_state', '整卷批改发布收据已更新')
      const attemptUpdated = await transaction.reviewedWholePaperAttempt.updateMany({
        where: { id: attempt.id, privacyOwnerRef: input.privacyOwnerRef, state: 'publishing', attemptVersion: input.expectedAttemptVersion },
        data: { state: 'confirmed', attemptVersion: input.expectedAttemptVersion + 1 },
      })
      if (attemptUpdated.count !== 1) throw new LearningCoreError('invalid_state', '整卷批改内容已更新，请重新读取')
      return { receiptRef: receipt.receiptRef, evidenceRef: recorded.evidenceRef, state: 'published', replayed: recorded.status === 'duplicate' }
    })
  }

  async listPendingPublicationRecoveries({ limit }: Parameters<ReviewedWholePaperStore['listPendingPublicationRecoveries']>[0]): Promise<ReviewedWholePaperPendingPublicationRecovery[]> {
    const take = this.recoveryLimit(limit)
    try {
      const rows = await this.prisma.reviewedWholePaperPublicationReceipt.findMany({
        where: { status: 'pending', attempt: { is: { state: 'publishing' } } },
        include: { attempt: true },
        orderBy: [{ attempt: { attemptRef: 'asc' } }, { receiptRef: 'asc' }],
        take,
      })
      return rows.map(row => {
        const attempt = this.toAttempt(row.attempt)
        if (row.status !== 'pending' || attempt.state !== 'publishing' || row.privacyOwnerRef !== attempt.privacyOwnerRef
          || typeof row.receiptRef !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(row.receiptRef)) {
          throw new LearningCoreError('dependency_unavailable', '整卷批改待恢复发布收据损坏')
        }
        return {
          attemptRef: attempt.attemptRef, privacyOwnerRef: attempt.privacyOwnerRef,
          expectedAttemptVersion: attempt.attemptVersion, receiptRef: row.receiptRef,
        }
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw this.unavailable(error, '整卷批改待恢复发布收据暂不可读取')
    }
  }

  async beginRecognition(input: Parameters<ReviewedWholePaperStore['beginRecognition']>[0]) {
    return this.inAttemptTransaction(input.attemptRef, async (transaction, attempt) => {
      const aggregate = await this.readAggregate(transaction, attempt)
      if (aggregate.privacyOwnerRef !== input.privacyOwnerRef) throw new LearningCoreError('not_found', '整卷批改不存在')
      if (aggregate.attemptVersion !== input.expectedAttemptVersion || aggregate.state !== 'created' || aggregate.ocrGeneration !== 0 || aggregate.pageBlocks.length) {
        throw new LearningCoreError('invalid_state', '整卷批改无法开始识别')
      }
      const updated = await transaction.reviewedWholePaperAttempt.updateMany({
        where: { id: attempt.id, privacyOwnerRef: input.privacyOwnerRef, state: 'created', attemptVersion: input.expectedAttemptVersion, ocrGeneration: 0 },
        data: { state: 'recognizing', ocrGeneration: 1, attemptVersion: input.expectedAttemptVersion + 1 },
      })
      if (updated.count !== 1) throw new LearningCoreError('invalid_state', '整卷批改内容已更新，请重新读取')
      const saved = await transaction.reviewedWholePaperAttempt.findUnique({ where: { id: attempt.id } })
      if (!saved) throw new LearningCoreError('not_found', '整卷批改不存在')
      return this.readAggregate(transaction, saved)
    })
  }

  async completeRecognition(input: Parameters<ReviewedWholePaperStore['completeRecognition']>[0]): Promise<ReviewedWholePaperRecognitionResult> {
    return this.inAttemptTransaction(input.attemptRef, async (transaction, attempt) => {
      const aggregate = await this.readAggregate(transaction, attempt)
      if (aggregate.privacyOwnerRef !== input.privacyOwnerRef) throw new LearningCoreError('not_found', '整卷批改不存在')
      const blocks = createReviewedWholePaperPageBlocks({ assetContentHash: this.toAttempt(attempt).assetContentHash, ocrGeneration: input.ocrGeneration, pages: input.pages })
      if (aggregate.state === 'review_required' && aggregate.ocrGeneration === input.ocrGeneration) {
        if (!sameReviewedWholePaperPageBlocks(aggregate.pageBlocks, blocks)) throw new LearningCoreError('invalid_state', '整卷批改识别结果已变化')
        return { attempt: aggregate, blocks: aggregate.pageBlocks, replayed: true }
      }
      if (aggregate.attemptVersion !== input.expectedAttemptVersion || aggregate.state !== 'recognizing' || aggregate.ocrGeneration !== input.ocrGeneration || aggregate.pageBlocks.length) {
        throw new LearningCoreError('invalid_state', '整卷批改无法完成识别')
      }
      for (const block of blocks) await transaction.reviewedWholePaperOcrPageBlock.create({ data: {
        attemptId: attempt.id, privacyOwnerRef: input.privacyOwnerRef, ocrGeneration: block.ocrGeneration,
        pageNumber: block.pageNumber, blockRef: block.blockRef, normalizedText: block.normalizedText,
        normalizedTextHash: block.normalizedTextHash, segmentationInputHash: block.segmentationInputHash,
      } })
      const updated = await transaction.reviewedWholePaperAttempt.updateMany({
        where: { id: attempt.id, privacyOwnerRef: input.privacyOwnerRef, state: 'recognizing', attemptVersion: input.expectedAttemptVersion, ocrGeneration: input.ocrGeneration },
        data: { state: 'review_required', attemptVersion: input.expectedAttemptVersion + 1 },
      })
      if (updated.count !== 1) throw new LearningCoreError('invalid_state', '整卷批改内容已更新，请重新读取')
      const saved = await transaction.reviewedWholePaperAttempt.findUnique({ where: { id: attempt.id } })
      if (!saved) throw new LearningCoreError('not_found', '整卷批改不存在')
      const result = await this.readAggregate(transaction, saved)
      return { attempt: result, blocks: result.pageBlocks, replayed: false }
    })
  }

  async failRecognition(input: Parameters<ReviewedWholePaperStore['failRecognition']>[0]) {
    return this.inAttemptTransaction(input.attemptRef, async (transaction, attempt) => {
      const aggregate = await this.readAggregate(transaction, attempt)
      if (aggregate.privacyOwnerRef !== input.privacyOwnerRef) throw new LearningCoreError('not_found', '整卷批改不存在')
      if (aggregate.attemptVersion !== input.expectedAttemptVersion || aggregate.state !== 'recognizing' || aggregate.ocrGeneration !== input.ocrGeneration || aggregate.pageBlocks.length) {
        throw new LearningCoreError('invalid_state', '整卷批改无法标记识别失败')
      }
      const updated = await transaction.reviewedWholePaperAttempt.updateMany({
        where: { id: attempt.id, privacyOwnerRef: input.privacyOwnerRef, state: 'recognizing', attemptVersion: input.expectedAttemptVersion, ocrGeneration: input.ocrGeneration },
        data: { state: 'recognition_failed', attemptVersion: input.expectedAttemptVersion + 1 },
      })
      if (updated.count !== 1) throw new LearningCoreError('invalid_state', '整卷批改内容已更新，请重新读取')
      const saved = await transaction.reviewedWholePaperAttempt.findUnique({ where: { id: attempt.id } })
      if (!saved) throw new LearningCoreError('not_found', '整卷批改不存在')
      return this.readAggregate(transaction, saved)
    })
  }

  private async pendingPublication(
    transaction: Transaction,
    attempt: AttemptRow,
    input: { attemptRef: string, receiptRef: string, privacyOwnerRef: string },
  ): Promise<{ workItem: ReviewedWholePaperPublicationWorkItem, receiptRow: ReceiptRow }> {
    const aggregate = await this.readAggregate(transaction, attempt)
    const current = this.toAttempt(attempt)
    if (aggregate.privacyOwnerRef !== input.privacyOwnerRef) throw new LearningCoreError('not_found', '整卷批改不存在')
    if (aggregate.state !== 'publishing') throw new LearningCoreError('invalid_state', '整卷批改当前不能完成发布')
    const receiptRow = await transaction.reviewedWholePaperPublicationReceipt.findFirst({
      where: { receiptRef: input.receiptRef, attemptId: attempt.id, privacyOwnerRef: input.privacyOwnerRef },
    })
    if (!receiptRow) throw new LearningCoreError('not_found', '整卷批改发布收据不存在')
    const revisionRow = await transaction.reviewedWholePaperRevision.findFirst({
      where: { id: receiptRow.revisionId, attemptId: attempt.id, privacyOwnerRef: input.privacyOwnerRef },
    })
    if (!revisionRow) throw new LearningCoreError('dependency_unavailable', '整卷批改发布收据归属异常')
    const revision = this.toRevision(revisionRow, current)
    if (this.hasLegacySnapshotItems(revisionRow.privateSnapshot)) throw new LearningCoreError('invalid_state', '旧整卷快照需重新人工批改后才能确认')
    const revisionItems = this.snapshotItems(revisionRow.privateSnapshot)
    const receipt = this.toReceipt(receiptRow, input.attemptRef, revision.revision)
    if (receipt.state !== 'pending' || receipt.publicationKey !== `whole-paper:${input.attemptRef}:${revision.revision}`
      || aggregate.activeRevision !== revision.revision || receiptRow.evidenceRef || receiptRow.finalizedByRef || receiptRow.finalizedAt) {
      throw new LearningCoreError('invalid_state', '整卷批改发布收据不可完成')
    }
    return {
      receiptRow,
      workItem: {
        kind: 'paper_assessment_submitted', receiptRef: receipt.receiptRef, attemptRef: input.attemptRef,
        publicationKey: receipt.publicationKey, learnerRef: current.learnerRef, revision: revision.revision,
        itemCount: revision.itemCount, totalMaxPointsCenti: revision.totalMaxPointsCenti,
        totalEarnedPointsCenti: revision.totalEarnedPointsCenti, followUpItemCount: revision.followUpItemCount,
        knowledgePointRefs: [...new Set(revisionItems.filter(item => item.state === 'active').flatMap(item => item.snapshotBinding ? [item.snapshotBinding.knowledgePointRef] : []))].sort(),
        evidenceIdempotencyKey: `reviewed-whole-paper-publication:${receipt.receiptRef}`,
      },
    }
  }

  private async inAttemptTransaction<T>(attemptRef: string, work: (transaction: Transaction, attempt: AttemptRow) => Promise<T>) {
    try {
      return await this.prisma.$transaction(async transaction => {
        await transaction.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', `reviewed-whole-paper:${attemptRef}`)
        const attempt = await transaction.reviewedWholePaperAttempt.findUnique({ where: { attemptRef } })
        if (!attempt) throw new LearningCoreError('not_found', '整卷批改不存在')
        this.toAttempt(attempt)
        return work(transaction, attempt)
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw this.unavailable(error, '整卷批改暂时无法保存')
    }
  }

  private async readAggregate(transaction: Pick<Transaction, 'reviewedWholePaperItem' | 'reviewedWholePaperRevision' | 'reviewedWholePaperOcrPageBlock'>, attempt: AttemptRow): Promise<ReviewedWholePaperAggregate> {
    const decodedAttempt = this.toAttempt(attempt)
    const [itemRows, revisionRows, pageBlockRows] = await Promise.all([
      transaction.reviewedWholePaperItem.findMany({ where: { attemptId: attempt.id }, orderBy: [{ itemOrdinal: 'asc' }, { id: 'asc' }] }),
      transaction.reviewedWholePaperRevision.findMany({ where: { attemptId: attempt.id }, orderBy: { revision: 'asc' } }),
      transaction.reviewedWholePaperOcrPageBlock.findMany({ where: { attemptId: attempt.id }, orderBy: [{ ocrGeneration: 'asc' }, { pageNumber: 'asc' }] }),
    ])
    const items = itemRows.map(row => this.toItem(row))
    const revisions = revisionRows.map(row => this.toRevision(row, decodedAttempt))
    const pageBlocks = pageBlockRows.map(row => this.toPageBlock(row, decodedAttempt))
    if (new Set(items.map(item => item.itemRef)).size !== items.length || new Set(revisions.map(revision => revision.revision)).size !== revisions.length
      || revisions.some(revision => revision.privacyOwnerRef !== decodedAttempt.privacyOwnerRef)
      || (decodedAttempt.activeRevision > 0 && !revisions.some(revision => revision.revision === decodedAttempt.activeRevision))) {
      throw new LearningCoreError('dependency_unavailable', '整卷批改记录损坏')
    }
    this.assertPageBlocks(decodedAttempt, pageBlocks)
    return { attemptRef: decodedAttempt.attemptRef, privacyOwnerRef: decodedAttempt.privacyOwnerRef, state: decodedAttempt.state, attemptVersion: decodedAttempt.attemptVersion, activeRevision: decodedAttempt.activeRevision, ocrGeneration: decodedAttempt.ocrGeneration, items, revisions, pageBlocks }
  }

  private toAttempt(row: AttemptRow): ReviewedWholePaperAttemptState {
    return decodeReviewedWholePaperAttempt({
      attemptRef: row.attemptRef, operatorRef: row.operatorRef, privacyOwnerRef: row.privacyOwnerRef,
      learnerRef: row.learnerRef, classRef: row.classRef, bindingRef: row.bindingRef, courseRef: row.courseRef,
      assetRef: row.assetRef, assetContentHash: row.assetContentHash, state: row.state,
      attemptVersion: row.attemptVersion, activeRevision: row.activeRevision, ocrGeneration: row.ocrGeneration,
    })
  }

  private toItem(row: ItemRow): ReviewedWholePaperItemState {
    const bindingValues = [row.questionRef, row.questionSnapshotRef, row.questionSnapshotVersion, row.questionSnapshotHash, row.answerRuleHash, row.lessonRef, row.knowledgePointRef, row.answerIsCorrect]
    const hasBinding = bindingValues.every(value => value !== null && value !== undefined)
    const isLegacyBinding = !hasBinding
      && row.questionRef == null && row.answerRuleHash == null && row.answerIsCorrect == null
      && [row.questionSnapshotRef, row.questionSnapshotVersion, row.questionSnapshotHash, row.lessonRef, row.knowledgePointRef].some(value => value !== null && value !== undefined)
    return decodeReviewedWholePaperItem({
      itemRef: row.itemRef, ordinal: row.itemOrdinal, state: row.state, itemVersion: row.itemVersion,
      ...(row.maxPointsCenti === null && row.earnedPointsCenti === null ? {} : { maxPointsCenti: row.maxPointsCenti, earnedPointsCenti: row.earnedPointsCenti }),
      // Legacy bindings lack immutable question/answer-rule material. They are
      // readable as score-only and cannot be used by a new publication.
      ...(row.followUpDisposition === null ? {} : { followUpDisposition: isLegacyBinding && row.followUpDisposition === 'follow_up' ? 'score_only' : row.followUpDisposition }),
      ...(row.questionText === null && row.studentAnswer === null ? {} : { questionText: row.questionText, studentAnswer: row.studentAnswer }),
      ...(hasBinding ? { snapshotBinding: {
        questionRef: row.questionRef, snapshotRef: row.questionSnapshotRef, snapshotVersion: row.questionSnapshotVersion,
        snapshotHash: row.questionSnapshotHash, answerRuleHash: row.answerRuleHash, lessonRef: row.lessonRef,
        knowledgePointRef: row.knowledgePointRef, answerIsCorrect: row.answerIsCorrect,
      } } : {}),
    })
  }

  private toPageBlock(row: PageBlockRow, attempt: ReviewedWholePaperAttemptState) {
    if (row.privacyOwnerRef !== attempt.privacyOwnerRef) throw new LearningCoreError('dependency_unavailable', '整卷批改识别归属异常')
    try {
      return decodeReviewedWholePaperPageBlock({
        blockRef: row.blockRef, ocrGeneration: row.ocrGeneration, pageNumber: row.pageNumber,
        normalizedText: row.normalizedText, normalizedTextHash: row.normalizedTextHash,
        segmentationInputHash: row.segmentationInputHash,
      })
    } catch { throw new LearningCoreError('dependency_unavailable', '整卷批改识别记录损坏') }
  }

  private toRevision(row: RevisionRow, attempt: ReviewedWholePaperAttemptState): ReviewedWholePaperRevisionState {
    const revision = decodeReviewedWholePaperRevision({
      revision: row.revision, privacyOwnerRef: row.privacyOwnerRef, itemCount: row.itemCount,
      totalMaxPointsCenti: row.totalMaxPointsCenti, totalEarnedPointsCenti: row.totalEarnedPointsCenti,
      followUpItemCount: row.followUpItemCount, snapshotHash: row.snapshotHash, privateSnapshot: row.privateSnapshot,
    })
    if (revision.privacyOwnerRef !== attempt.privacyOwnerRef) throw new LearningCoreError('dependency_unavailable', '整卷批改修订归属异常')
    const items = this.snapshotItems(row.privateSnapshot)
    if (this.hasLegacySnapshotItems(row.privateSnapshot)) this.assertLegacyRevision(revision, items, attempt)
    else this.assertRevision(revision, items, { attemptRef: attempt.attemptRef, privacyOwnerRef: attempt.privacyOwnerRef, state: attempt.state, attemptVersion: attempt.attemptVersion, activeRevision: revision.revision - 1, ocrGeneration: attempt.ocrGeneration, items, revisions: [], pageBlocks: [] }, attempt)
    return revision
  }

  private toReceipt(row: ReceiptRow, attemptRef: string, revision: number) {
    return decodeReviewedWholePaperPublicationReceipt({
      receiptRef: row.receiptRef, attemptRef, revision, publicationKey: row.publicationKey,
      idempotencyKey: row.idempotencyKey, commandFingerprint: row.commandFingerprint,
      privacyOwnerRef: row.privacyOwnerRef, state: row.status,
    })
  }

  private replayReceipt(row: ReceiptRow, input: Parameters<ReviewedWholePaperStore['reservePublication']>[0], publicationKey: string): ReviewedWholePaperPublicationReservation {
    const receipt = this.toReceipt(row, input.attemptRef, input.revision)
    if (receipt.commandFingerprint !== input.commandFingerprint || receipt.publicationKey !== publicationKey || receipt.privacyOwnerRef !== input.privacyOwnerRef) {
      throw new LearningCoreError('idempotency_conflict', '整卷批改发布幂等键冲突')
    }
    return { receiptRef: receipt.receiptRef, publicationKey: receipt.publicationKey, state: receipt.state, replayed: true }
  }

  private assertMutable(aggregate: ReviewedWholePaperAggregate) {
    if (['confirmed', 'abandoned', 'expired'].includes(aggregate.state)) throw new LearningCoreError('invalid_state', '整卷批改已终结，不能修改')
  }

  private assertPageBlocks(attempt: ReviewedWholePaperAttemptState, blocks: ReviewedWholePaperPageBlockState[]) {
    try { assertReviewedWholePaperPageBlocks(attempt.assetContentHash, blocks) } catch { throw new LearningCoreError('dependency_unavailable', '整卷批改识别记录损坏') }
    if (blocks.some(block => block.ocrGeneration !== attempt.ocrGeneration)
      || new Set(blocks.map(block => `${block.ocrGeneration}:${block.pageNumber}`)).size !== blocks.length
      || blocks.some((block, index) => block.pageNumber !== index + 1)
      || blocks.length > 30 || blocks.reduce((total, block) => total + Array.from(block.normalizedText).length, 0) > 200_000
      || (['review_required', 'grading', 'ready_to_confirm', 'publishing', 'confirmed'].includes(attempt.state) && !blocks.length)
      || (['created', 'recognizing', 'recognition_failed'].includes(attempt.state) && blocks.length)) {
      throw new LearningCoreError('dependency_unavailable', '整卷批改识别记录损坏')
    }
  }

  private assertRevision(revision: ReviewedWholePaperRevisionState, items: ReviewedWholePaperItemState[], aggregate: ReviewedWholePaperAggregate, attempt: ReviewedWholePaperAttemptState) {
    const active = items.filter(item => item.state === 'active')
    if (revision.privacyOwnerRef !== attempt.privacyOwnerRef
      || revision.revision !== aggregate.activeRevision + 1
      || active.length < 1 || active.length > 100
      || new Set(active.map(item => item.itemRef)).size !== active.length
      || new Set(active.map(item => item.ordinal)).size !== active.length) {
      throw new LearningCoreError('invalid_state', '整卷批改修订无效')
    }
    const totals = active.reduce((result, item) => ({
      max: result.max + (item.maxPointsCenti ?? 0), earned: result.earned + (item.earnedPointsCenti ?? 0),
      followUp: result.followUp + (item.followUpDisposition === 'follow_up' ? 1 : 0),
      complete: result.complete && item.maxPointsCenti !== undefined && item.earnedPointsCenti !== undefined && item.followUpDisposition !== undefined,
    }), { max: 0, earned: 0, followUp: 0, complete: true })
    if (!totals.complete || revision.itemCount !== active.length || revision.totalMaxPointsCenti !== totals.max
      || revision.totalEarnedPointsCenti !== totals.earned || revision.followUpItemCount !== totals.followUp
      || revision.snapshotHash !== this.snapshotHash(items)) {
      throw new LearningCoreError('invalid_state', '整卷批改汇总与题目不一致')
    }
  }

  private assertLegacyRevision(revision: ReviewedWholePaperRevisionState, items: ReviewedWholePaperItemState[], attempt: ReviewedWholePaperAttemptState) {
    const active = items.filter(item => item.state === 'active')
    const totals = active.reduce((result, item) => ({
      max: result.max + (item.maxPointsCenti ?? 0), earned: result.earned + (item.earnedPointsCenti ?? 0),
      complete: result.complete && item.maxPointsCenti !== undefined && item.earnedPointsCenti !== undefined,
    }), { max: 0, earned: 0, complete: true })
    if (revision.privacyOwnerRef !== attempt.privacyOwnerRef || active.length < 1 || active.length > 100
      || !totals.complete || revision.itemCount !== active.length || revision.totalMaxPointsCenti !== totals.max
      || revision.totalEarnedPointsCenti !== totals.earned) {
      throw new LearningCoreError('invalid_state', '旧整卷批改修订无效')
    }
  }

  private itemData(attemptId: number, item: ReviewedWholePaperItemState) {
    return {
      attemptId, itemRef: item.itemRef, itemOrdinal: item.ordinal, state: item.state, itemVersion: item.itemVersion,
      maxPointsCenti: item.maxPointsCenti ?? null, earnedPointsCenti: item.earnedPointsCenti ?? null,
      followUpDisposition: item.followUpDisposition ?? null,
      questionText: item.questionText ?? null, studentAnswer: item.studentAnswer ?? null,
      questionRef: item.snapshotBinding?.questionRef ?? null,
      questionSnapshotRef: item.snapshotBinding?.snapshotRef ?? null,
      questionSnapshotVersion: item.snapshotBinding?.snapshotVersion ?? null,
      questionSnapshotHash: item.snapshotBinding?.snapshotHash ?? null,
      answerRuleHash: item.snapshotBinding?.answerRuleHash ?? null,
      lessonRef: item.snapshotBinding?.lessonRef ?? null, knowledgePointRef: item.snapshotBinding?.knowledgePointRef ?? null,
      answerIsCorrect: item.snapshotBinding?.answerIsCorrect ?? null,
    }
  }

  private snapshot(items: ReviewedWholePaperItemState[]) { return { schemaVersion: 1, items } }
  private snapshotHash(items: ReviewedWholePaperItemState[]) { return createHash('sha256').update(JSON.stringify(this.snapshot(items))).digest('hex') }

  private canonicalInstant(value: string): string {
    const instant = new Date(value)
    if (Number.isNaN(instant.getTime()) || instant.toISOString() !== value) {
      throw new LearningCoreError('invalid_command', '整卷批改发布时间必须为规范 UTC 时间')
    }
    return value
  }

  private recoveryLimit(value: number): number {
    if (!Number.isSafeInteger(value) || value < 1 || value > 100) {
      throw new LearningCoreError('invalid_command', '整卷批改恢复批量大小无效')
    }
    return value
  }

  private snapshotItems(value: unknown): ReviewedWholePaperItemState[] {
    if (!value || typeof value !== 'object' || Array.isArray(value) || (value as any).schemaVersion !== 1 || !Array.isArray((value as any).items)) {
      throw new LearningCoreError('dependency_unavailable', '整卷批改修订快照损坏')
    }
    return (value as any).items.map((item: unknown) => {
      if (!this.isLegacySnapshotItem(item)) return decodeReviewedWholePaperItem(item)
      const legacy = item as Record<string, unknown>
      const { snapshotBinding: _snapshotBinding, ...scoreOnly } = legacy
      return decodeReviewedWholePaperItem({
        ...scoreOnly,
        ...(legacy.followUpDisposition === 'follow_up' ? { followUpDisposition: 'score_only' } : {}),
      })
    })
  }

  private hasLegacySnapshotItems(value: unknown) {
    return !!value && typeof value === 'object' && !Array.isArray(value)
      && Array.isArray((value as { items?: unknown }).items)
      && (value as { items: unknown[] }).items.some(item => this.isLegacySnapshotItem(item))
  }

  private isLegacySnapshotItem(value: unknown) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    const binding = (value as { snapshotBinding?: unknown }).snapshotBinding
    if (!binding || typeof binding !== 'object' || Array.isArray(binding)) return false
    const legacy = binding as Record<string, unknown>
    return legacy.questionRef == null && legacy.answerRuleHash == null && legacy.answerIsCorrect == null
      && [legacy.snapshotRef, legacy.snapshotVersion, legacy.snapshotHash, legacy.lessonRef, legacy.knowledgePointRef].some(item => item != null)
  }

  private unavailable(cause: unknown, message: string) {
    const error = new LearningCoreError('dependency_unavailable', message) as LearningCoreError & { cause?: unknown }
    error.cause = cause
    return error
  }
}

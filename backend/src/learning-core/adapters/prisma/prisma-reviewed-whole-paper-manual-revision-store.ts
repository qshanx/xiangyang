import { LearningCoreError } from '../../public/v1'
import {
  createReviewedWholePaperManualSourceFromOcr,
  createReviewedWholePaperManualSourceFromRevision,
  decodeReviewedWholePaperManualRevision,
  type ReviewedWholePaperManualRevision,
} from '../../implementation/reviewed-whole-paper-manual-revision'
import type {
  ReviewedWholePaperManualRevisionAppendResult,
  ReviewedWholePaperManualRevisionStore,
} from '../../implementation/reviewed-whole-paper-manual-revision-store'
import { decodeReviewedWholePaperAttempt, decodeReviewedWholePaperPageBlock, type ReviewedWholePaperAttemptState, type ReviewedWholePaperTeacherRef } from '../../implementation/reviewed-whole-paper-state'

type AttemptRow = any
type ManualRevisionRow = any
type PageBlockRow = any
type Transaction = {
  $executeRawUnsafe(query: string, ...values: unknown[]): Promise<unknown>
  reviewedWholePaperAttempt: { findUnique(args: any): Promise<AttemptRow | null>, updateMany(args: any): Promise<{ count: number }> }
  reviewedWholePaperManualRevision: { findUnique(args: any): Promise<ManualRevisionRow | null>, findFirst(args: any): Promise<ManualRevisionRow | null>, create(args: any): Promise<ManualRevisionRow> }
  reviewedWholePaperOcrPageBlock: { findMany(args: any): Promise<PageBlockRow[]> }
}
type PrismaStore = Transaction & { $transaction<T>(work: (transaction: Transaction) => Promise<T>): Promise<T> }

/** Private durable owner for #110 OCR-text manual revisions only. */
export class PrismaReviewedWholePaperManualRevisionStore implements ReviewedWholePaperManualRevisionStore {
  constructor(private readonly prisma: PrismaStore) {}

  async readSource(input: Parameters<ReviewedWholePaperManualRevisionStore['readSource']>[0]) {
    if (!Number.isSafeInteger(input.sourceRevision) || input.sourceRevision < 0
      || !Number.isSafeInteger(input.sourceAttemptVersion) || input.sourceAttemptVersion < 1) {
      throw new LearningCoreError('invalid_state', '整卷人工复核来源已变化，请重新读取')
    }
    return this.inAttemptTransaction(input.attemptRef, async (transaction, attempt) => {
      const current = this.attempt(attempt)
      this.assertOwnerAndState(current, input.privacyOwnerRef)
      if (input.sourceRevision === 0) {
        if (input.sourceAttemptVersion !== current.attemptVersion) {
          const firstRevision = await transaction.reviewedWholePaperManualRevision.findFirst({
            where: {
              attemptId: attempt.id,
              privacyOwnerRef: input.privacyOwnerRef,
              sourceRevision: 0,
              sourceAttemptVersion: input.sourceAttemptVersion,
            },
          })
          if (!firstRevision) throw new LearningCoreError('invalid_state', '整卷人工复核来源已变化，请重新读取')
        }
        return this.ocrSource(transaction, current, input.sourceAttemptVersion)
      }
      const row = await transaction.reviewedWholePaperManualRevision.findFirst({
        where: { attemptId: attempt.id, privacyOwnerRef: input.privacyOwnerRef, revision: input.sourceRevision },
      })
      if (!row) throw new LearningCoreError('invalid_state', '整卷人工复核来源已变化，请重新读取')
      return createReviewedWholePaperManualSourceFromRevision(this.row(row, current))
    })
  }

  async append(input: Parameters<ReviewedWholePaperManualRevisionStore['append']>[0]): Promise<ReviewedWholePaperManualRevisionAppendResult> {
    const submitted = this.decode(input.revision)
    return this.inAttemptTransaction(submitted.attemptRef, async (transaction, attempt) => {
      const current = this.attempt(attempt)
      this.assertOwnerAndState(current, input.privacyOwnerRef)
      this.assertAttemptBinding(submitted, current)

      const byRef = await transaction.reviewedWholePaperManualRevision.findUnique({ where: { revisionRef: submitted.revisionRef } })
      if (byRef) {
        if (byRef.attemptId !== current.id || byRef.privacyOwnerRef !== input.privacyOwnerRef) {
          throw new LearningCoreError('idempotency_conflict', '整卷人工复核引用冲突')
        }
        return this.replay(this.row(byRef, current), submitted)
      }

      if (submitted.sourceAttemptVersion !== current.attemptVersion) {
        throw new LearningCoreError('invalid_state', '整卷人工复核内容已更新，请重新读取')
      }
      const latest = await transaction.reviewedWholePaperManualRevision.findFirst({
        where: { attemptId: attempt.id, privacyOwnerRef: input.privacyOwnerRef }, orderBy: { revision: 'desc' },
      })
      const source = latest
        ? createReviewedWholePaperManualSourceFromRevision(this.row(latest, current))
        : await this.ocrSource(transaction, current)
      if (submitted.sourceRevision !== source.sourceRevision || submitted.inputHash !== source.inputHash
        || submitted.sourceAttemptVersion !== source.sourceAttemptVersion) {
        throw new LearningCoreError('invalid_state', '整卷人工复核来源已变化，请重新读取')
      }

      const existingRevision = await transaction.reviewedWholePaperManualRevision.findFirst({ where: { attemptId: attempt.id, revision: submitted.revision } })
      if (existingRevision) throw new LearningCoreError('idempotency_conflict', '整卷人工复核版本已被其他请求使用')
      await transaction.reviewedWholePaperManualRevision.create({ data: this.data(attempt.id, input.privacyOwnerRef, submitted) })
      const updated = await transaction.reviewedWholePaperAttempt.updateMany({
        where: { id: attempt.id, privacyOwnerRef: input.privacyOwnerRef, state: { in: ['review_required', 'grading'] }, attemptVersion: submitted.sourceAttemptVersion },
        data: { attemptVersion: submitted.attemptVersion },
      })
      if (updated.count !== 1) throw new LearningCoreError('invalid_state', '整卷人工复核内容已更新，请重新读取')
      return { revision: submitted, replayed: false }
    })
  }

  async findLatest(input: Parameters<ReviewedWholePaperManualRevisionStore['findLatest']>[0]): Promise<ReviewedWholePaperManualRevision | undefined> {
    return this.inAttemptTransaction(input.attemptRef, async (transaction, attempt) => {
      const current = this.attempt(attempt)
      this.assertOwnerAndState(current, input.privacyOwnerRef)
      const row = await transaction.reviewedWholePaperManualRevision.findFirst({
        where: { attemptId: attempt.id, privacyOwnerRef: input.privacyOwnerRef }, orderBy: { revision: 'desc' },
      })
      return row ? this.row(row, current) : undefined
    })
  }

  private async inAttemptTransaction<T>(attemptRef: string, work: (transaction: Transaction, attempt: AttemptRow) => Promise<T>): Promise<T> {
    try {
      return await this.prisma.$transaction(async transaction => {
        await transaction.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', `reviewed-whole-paper:${attemptRef}`)
        const attempt = await transaction.reviewedWholePaperAttempt.findUnique({ where: { attemptRef } })
        if (!attempt) throw new LearningCoreError('not_found', '整卷批改不存在')
        return work(transaction, attempt)
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      const unavailable = new LearningCoreError('dependency_unavailable', '整卷人工复核暂时无法保存') as LearningCoreError & { cause?: unknown }
      unavailable.cause = error
      throw unavailable
    }
  }

  private async ocrSource(transaction: Transaction, attempt: ReviewedWholePaperAttemptState & { id: number }, attemptVersion = attempt.attemptVersion) {
    const rows = await transaction.reviewedWholePaperOcrPageBlock.findMany({
      where: { attemptId: attempt.id, ocrGeneration: attempt.ocrGeneration }, orderBy: { pageNumber: 'asc' },
    })
    const blocks = rows.map(row => decodeReviewedWholePaperPageBlock({
      blockRef: row.blockRef, ocrGeneration: row.ocrGeneration, pageNumber: row.pageNumber,
      normalizedText: row.normalizedText, normalizedTextHash: row.normalizedTextHash,
      segmentationInputHash: row.segmentationInputHash,
    }))
    return createReviewedWholePaperManualSourceFromOcr({
      attemptRef: attempt.attemptRef, assetRef: attempt.assetRef, assetContentHash: attempt.assetContentHash,
      attemptVersion, blocks,
    })
  }

  private attempt(row: AttemptRow): ReviewedWholePaperAttemptState & { id: number } {
    const attempt = decodeReviewedWholePaperAttempt({
      attemptRef: row.attemptRef, operatorRef: row.operatorRef, privacyOwnerRef: row.privacyOwnerRef,
      learnerRef: row.learnerRef, classRef: row.classRef, bindingRef: row.bindingRef, courseRef: row.courseRef,
      assetRef: row.assetRef, assetContentHash: row.assetContentHash, state: row.state,
      attemptVersion: row.attemptVersion, activeRevision: row.activeRevision, ocrGeneration: row.ocrGeneration,
    })
    if (!Number.isSafeInteger(row.id) || row.id < 1) throw new LearningCoreError('dependency_unavailable', '整卷批改记录损坏')
    return { ...attempt, id: row.id }
  }

  private row(row: ManualRevisionRow, attempt: ReviewedWholePaperAttemptState): ReviewedWholePaperManualRevision {
    if (row.privacyOwnerRef !== attempt.privacyOwnerRef) throw new LearningCoreError('dependency_unavailable', '整卷人工复核归属异常')
    const snapshot = row.privateSnapshot
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot) || (snapshot as any).schemaVersion !== 1) {
      throw new LearningCoreError('dependency_unavailable', '整卷人工复核快照损坏')
    }
    try {
      return decodeReviewedWholePaperManualRevision({
        revisionRef: row.revisionRef, attemptRef: attempt.attemptRef, assetRef: attempt.assetRef, assetContentHash: attempt.assetContentHash,
        inputHash: row.inputHash, outputHash: row.outputHash, snapshotHash: row.snapshotHash,
        sourceRevision: row.sourceRevision, revision: row.revision, sourceAttemptVersion: row.sourceAttemptVersion,
        attemptVersion: row.attemptVersion, operations: row.operations,
        pages: (snapshot as any).pages, segments: (snapshot as any).segments,
      })
    } catch {
      throw new LearningCoreError('dependency_unavailable', '整卷人工复核快照损坏')
    }
  }

  private data(attemptId: number, privacyOwnerRef: ReviewedWholePaperTeacherRef, revision: ReviewedWholePaperManualRevision) {
    return {
      revisionRef: revision.revisionRef, attemptId, privacyOwnerRef, sourceRevision: revision.sourceRevision,
      revision: revision.revision, sourceAttemptVersion: revision.sourceAttemptVersion, attemptVersion: revision.attemptVersion,
      inputHash: revision.inputHash, outputHash: revision.outputHash, snapshotHash: revision.snapshotHash,
      operations: revision.operations, privateSnapshot: { schemaVersion: 1, pages: revision.pages, segments: revision.segments },
    }
  }

  private assertOwnerAndState(attempt: ReviewedWholePaperAttemptState, privacyOwnerRef: ReviewedWholePaperTeacherRef) {
    if (attempt.privacyOwnerRef !== privacyOwnerRef) throw new LearningCoreError('not_found', '整卷批改不存在')
    if (attempt.state !== 'review_required' && attempt.state !== 'grading') throw new LearningCoreError('invalid_state', '整卷批改当前不能人工复核')
  }

  private assertAttemptBinding(revision: ReviewedWholePaperManualRevision, attempt: ReviewedWholePaperAttemptState) {
    if (revision.attemptRef !== attempt.attemptRef || revision.assetRef !== attempt.assetRef || revision.assetContentHash !== attempt.assetContentHash) {
      throw new LearningCoreError('invalid_state', '整卷人工复核来源不匹配')
    }
  }

  private replay(current: ReviewedWholePaperManualRevision, submitted: ReviewedWholePaperManualRevision): ReviewedWholePaperManualRevisionAppendResult {
    if (current.inputHash !== submitted.inputHash || current.outputHash !== submitted.outputHash
      || current.snapshotHash !== submitted.snapshotHash || current.sourceRevision !== submitted.sourceRevision
      || current.sourceAttemptVersion !== submitted.sourceAttemptVersion || current.attemptVersion !== submitted.attemptVersion
      || current.attemptRef !== submitted.attemptRef || current.assetRef !== submitted.assetRef || current.assetContentHash !== submitted.assetContentHash) {
      throw new LearningCoreError('idempotency_conflict', '整卷人工复核引用冲突')
    }
    return { revision: current, replayed: true }
  }

  private decode(value: unknown): ReviewedWholePaperManualRevision {
    try { return decodeReviewedWholePaperManualRevision(value) } catch { throw new LearningCoreError('invalid_state', '整卷人工复核快照无效') }
  }
}

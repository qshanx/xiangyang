import { createHash, randomUUID } from 'crypto'
import { LearningCoreError } from '../../public/v1'
import { InMemoryLearningEvidence } from '../../evidence/adapters/in-memory-learning-evidence'
import type { LearningEvidenceFact, LearningEvidenceWriter } from '../../evidence/public/v1'
import type { ReviewedWholePaperAggregate, ReviewedWholePaperAttemptScopeStore, ReviewedWholePaperCreateAttemptResult, ReviewedWholePaperPendingPublicationRecovery, ReviewedWholePaperPublicationFinalization, ReviewedWholePaperPublicationReservation, ReviewedWholePaperPublicationWorkItem, ReviewedWholePaperRecognitionResult, ReviewedWholePaperStore } from '../../implementation/reviewed-whole-paper-store'
import {
  createReviewedWholePaperAttempt,
  createReviewedWholePaperPageBlocks,
  sameReviewedWholePaperPageBlocks,
  assertReviewedWholePaperPageBlocks,
  decodeReviewedWholePaperAttempt,
  decodeReviewedWholePaperItem,
  decodeReviewedWholePaperPageBlock,
  decodeReviewedWholePaperPublicationReceipt,
  decodeReviewedWholePaperRevision,
  sameReviewedWholePaperAttemptCreation,
  type ReviewedWholePaperAttemptState,
  type ReviewedWholePaperItemState,
  type ReviewedWholePaperPageBlockState,
  type ReviewedWholePaperRevisionState,
  type ReviewedWholePaperTeacherRef,
} from '../../implementation/reviewed-whole-paper-state'

type Entry = {
  attempt: ReviewedWholePaperAttemptState
  items: ReviewedWholePaperItemState[]
  revisions: Array<{ state: ReviewedWholePaperRevisionState, items: ReviewedWholePaperItemState[] }>
  pageBlocks: ReviewedWholePaperPageBlockState[]
  receipts: Array<ReviewedWholePaperPublicationReservation & {
    idempotencyKey: string
    commandFingerprint: string
    privacyOwnerRef: ReviewedWholePaperTeacherRef
    evidenceRef?: string
    finalizedByRef?: string
    finalizedAt?: string
  }>
}

export type InMemoryReviewedWholePaperSeed = {
  attempt: ReviewedWholePaperAttemptState
  items: ReviewedWholePaperItemState[]
  revisions: Array<ReviewedWholePaperRevisionState | { state: ReviewedWholePaperRevisionState, items: ReviewedWholePaperItemState[] }>
  receipts?: Entry['receipts']
  pageBlocks?: ReviewedWholePaperPageBlockState[]
}

/** Deterministic private adapter used only by focused owner tests. */
export class InMemoryReviewedWholePaperStore implements ReviewedWholePaperStore, ReviewedWholePaperAttemptScopeStore {
  private entries = new Map<string, Entry>()
  private tail: Promise<void> = Promise.resolve()

  constructor(
    seed: InMemoryReviewedWholePaperSeed[] = [],
    private readonly evidence: LearningEvidenceWriter = new InMemoryLearningEvidence(),
  ) {
    for (const entry of seed) this.seed(entry)
  }

  seed(seed: InMemoryReviewedWholePaperSeed) {
    const attempt = decodeReviewedWholePaperAttempt(seed.attempt)
    const entry: Entry = {
      attempt, items: seed.items.map(item => decodeReviewedWholePaperItem(item)),
      revisions: seed.revisions.map(revision => {
        const seeded = 'state' in revision ? revision : { state: revision, items: seed.items }
        return { state: decodeReviewedWholePaperRevision(seeded.state), items: this.clone(seeded.items) }
      }),
      pageBlocks: (seed.pageBlocks || []).map(block => decodeReviewedWholePaperPageBlock(block)),
      receipts: this.clone(seed.receipts || []),
    }
    this.assertEntry(entry)
    this.entries.set(attempt.attemptRef, this.clone(entry))
  }

  async createAttempt(input: Parameters<ReviewedWholePaperStore['createAttempt']>[0]): Promise<ReviewedWholePaperCreateAttemptResult> {
    const created = createReviewedWholePaperAttempt(input)
    return this.serial(async () => {
      const existing = this.entries.get(created.attemptRef)
      if (existing) {
        this.assertEntry(existing)
        if (!sameReviewedWholePaperAttemptCreation(existing.attempt, created)) {
          throw new LearningCoreError('idempotency_conflict', '整卷批改创建引用已被其他请求使用')
        }
        return { attempt: this.aggregate(existing), replayed: true }
      }
      const entry = { attempt: created, items: [], revisions: [], pageBlocks: [], receipts: [] }
      this.entries.set(created.attemptRef, this.clone(entry))
      return { attempt: this.aggregate(entry), replayed: false }
    })
  }

  async findAttempt({ attemptRef, privacyOwnerRef }: Parameters<ReviewedWholePaperStore['findAttempt']>[0]) {
    return this.serial(async () => {
      const entry = this.entries.get(attemptRef)
      if (!entry || entry.attempt.privacyOwnerRef !== privacyOwnerRef) throw new LearningCoreError('not_found', '整卷批改不存在')
      this.assertEntry(entry)
      return this.aggregate(entry)
    })
  }

  async readAttemptScope({ attemptRef, privacyOwnerRef }: Parameters<ReviewedWholePaperAttemptScopeStore['readAttemptScope']>[0]) {
    return this.serial(async () => {
      const entry = this.requireOwned(attemptRef, privacyOwnerRef)
      return this.clone({
        attemptRef: entry.attempt.attemptRef,
        privacyOwnerRef: entry.attempt.privacyOwnerRef,
        learnerRef: entry.attempt.learnerRef,
        classRef: entry.attempt.classRef,
        courseRef: entry.attempt.courseRef,
        bindingRef: entry.attempt.bindingRef,
        attemptVersion: entry.attempt.attemptVersion,
      })
    })
  }

  async appendRevision(input: Parameters<ReviewedWholePaperStore['appendRevision']>[0]) {
    return this.serial(async () => {
      const entry = this.require(input.attemptRef)
      this.assertMutable(entry)
      if (entry.attempt.attemptVersion !== input.expectedAttemptVersion) throw new LearningCoreError('invalid_state', '整卷批改内容已更新，请重新读取')
      const items = input.items.map(item => decodeReviewedWholePaperItem(item))
      const revision = decodeReviewedWholePaperRevision(input.revision)
      this.assertRevision(revision, items, entry)
      if (entry.revisions.some(currentRevision => currentRevision.state.revision === revision.revision)) throw new LearningCoreError('invalid_state', '整卷批改修订已存在')
      const current = new Map(entry.items.map(item => [item.itemRef, item]))
      if (entry.items.some(item => item.state === 'active' && !items.some(next => next.itemRef === item.itemRef))) throw new LearningCoreError('invalid_state', '整卷批改不能静默移除既有题目')
      for (const item of items) {
        const previous = current.get(item.itemRef)
        if (previous && (previous.state === 'removed' && item.state !== 'removed' || item.itemVersion !== previous.itemVersion + 1)) throw new LearningCoreError('invalid_state', '整卷题目版本已变化')
        if (!previous && item.itemVersion !== 1) throw new LearningCoreError('invalid_state', '整卷新题目版本无效')
      }
      entry.items = [...entry.items.filter(item => item.state === 'removed' && !items.some(next => next.itemRef === item.itemRef)), ...items]
      entry.revisions.push({ state: revision, items: this.clone(items) })
      entry.attempt = {
        ...entry.attempt,
        state: entry.pageBlocks.length ? 'ready_to_confirm' : entry.attempt.state,
        attemptVersion: entry.attempt.attemptVersion + 1,
        activeRevision: revision.revision,
      }
      this.assertEntry(entry)
      return this.aggregate(entry)
    })
  }

  async abandon(input: Parameters<ReviewedWholePaperStore['abandon']>[0]) {
    return this.serial(async () => {
      const entry = this.requireOwned(input.attemptRef, input.privacyOwnerRef)
      this.assertMutable(entry)
      if (entry.attempt.attemptVersion !== input.expectedAttemptVersion) {
        throw new LearningCoreError('invalid_state', '整卷批改内容已更新，请重新读取')
      }
      entry.attempt = { ...entry.attempt, state: 'abandoned', attemptVersion: entry.attempt.attemptVersion + 1 }
      this.assertEntry(entry)
      return this.aggregate(entry)
    })
  }

  async reservePublication(input: Parameters<ReviewedWholePaperStore['reservePublication']>[0]): Promise<ReviewedWholePaperPublicationReservation> {
    return this.serial(async () => {
      const entry = this.require(input.attemptRef)
      const publicationKey = `whole-paper:${input.attemptRef}:${input.revision}`
      const existing = entry.receipts.find(receipt => receipt.idempotencyKey === input.idempotencyKey)
      if (existing) {
        if (existing.commandFingerprint !== input.commandFingerprint || existing.publicationKey !== publicationKey || existing.privacyOwnerRef !== input.privacyOwnerRef) throw new LearningCoreError('idempotency_conflict', '整卷批改发布幂等键冲突')
        return this.clone({ receiptRef: existing.receiptRef, publicationKey: existing.publicationKey, state: existing.state, replayed: true })
      }
      this.assertMutable(entry)
      if (entry.attempt.attemptVersion !== input.expectedAttemptVersion) throw new LearningCoreError('invalid_state', '整卷批改内容已更新，请重新读取')
      const revision = entry.revisions.find(item => item.state.revision === input.revision)?.state
      if (!revision || entry.attempt.activeRevision !== input.revision || revision.privacyOwnerRef !== input.privacyOwnerRef) throw new LearningCoreError('invalid_state', '整卷批改修订不可发布')
      if (entry.receipts.some(receipt => receipt.publicationKey === publicationKey)) throw new LearningCoreError('idempotency_conflict', '整卷批改修订已有发布收据')
      const receipt = { receiptRef: randomUUID(), publicationKey, state: 'pending' as const, replayed: false, idempotencyKey: input.idempotencyKey, commandFingerprint: input.commandFingerprint, privacyOwnerRef: input.privacyOwnerRef }
      entry.receipts.push(receipt)
      entry.attempt = { ...entry.attempt, state: 'publishing' }
      return this.clone({ receiptRef: receipt.receiptRef, publicationKey, state: receipt.state, replayed: false })
    })
  }

  async preparePublicationCompletion(input: Parameters<ReviewedWholePaperStore['preparePublicationCompletion']>[0]): Promise<ReviewedWholePaperPublicationWorkItem> {
    return this.serial(async () => {
      const entry = this.requireOwned(input.attemptRef, input.privacyOwnerRef)
      return this.pendingWorkItem(entry, input)
    })
  }

  async finalizePublication(input: Parameters<ReviewedWholePaperStore['finalizePublication']>[0]): Promise<ReviewedWholePaperPublicationFinalization> {
    return this.serial(async () => {
      const entry = this.requireOwned(input.attemptRef, input.privacyOwnerRef)
      if (!/^system:[a-z][a-z0-9_-]{0,79}$/.test(input.finalizedByRef)) {
        throw new LearningCoreError('invalid_command', '整卷批改发布完成者无效')
      }
      const receipt = entry.receipts.find(candidate => candidate.receiptRef === input.receiptRef)
      if (!receipt) throw new LearningCoreError('not_found', '整卷批改发布收据不存在')
      if (receipt.state === 'published') {
        if (entry.attempt.state !== 'confirmed' || !receipt.evidenceRef || receipt.finalizedByRef !== input.finalizedByRef || !receipt.finalizedAt) {
          throw new LearningCoreError('dependency_unavailable', '整卷批改发布收据损坏')
        }
        return { receiptRef: receipt.receiptRef, evidenceRef: receipt.evidenceRef, state: 'published', replayed: true }
      }
      const workItem = this.pendingWorkItem(entry, input)
      if (entry.attempt.attemptVersion !== input.expectedAttemptVersion) throw new LearningCoreError('invalid_state', '整卷批改内容已更新，请重新读取')
      const finalizedAt = this.canonicalInstant(input.occurredAt)
      const fact: LearningEvidenceFact = {
        idempotencyKey: workItem.evidenceIdempotencyKey,
        learnerRef: workItem.learnerRef,
        behaviorType: 'paper_assessment_submitted',
        source: { type: 'reviewed_whole_paper', ref: workItem.attemptRef },
        contentRefs: [], knowledgePointRefs: workItem.knowledgePointRefs, occurredAt: finalizedAt,
        result: {
          status: 'completed', stateVersion: input.expectedAttemptVersion + 1,
          itemCount: workItem.itemCount, totalMaxPointsCenti: workItem.totalMaxPointsCenti,
          totalEarnedPointsCenti: workItem.totalEarnedPointsCenti, followUpItemCount: workItem.followUpItemCount,
        },
      }
      const next = this.clone(entry)
      const nextReceipt = next.receipts.find(candidate => candidate.receiptRef === input.receiptRef)!
      nextReceipt.state = 'published'
      nextReceipt.evidenceRef = 'learning-evidence:1'
      nextReceipt.finalizedByRef = input.finalizedByRef
      nextReceipt.finalizedAt = finalizedAt
      next.attempt = { ...next.attempt, state: 'confirmed', attemptVersion: input.expectedAttemptVersion + 1 }
      this.assertEntry(next)
      const recorded = (await this.evidence.record([fact], {
        requestId: input.requestId, correlationId: input.correlationId, ...(input.causationId ? { causationId: input.causationId } : {}),
      })).results[0]
      if (!recorded || recorded.status === 'conflict') throw new LearningCoreError('idempotency_conflict', '整卷批改发布事实幂等键冲突')
      receipt.state = 'published'
      receipt.evidenceRef = recorded.evidenceRef
      receipt.finalizedByRef = input.finalizedByRef
      receipt.finalizedAt = finalizedAt
      entry.attempt = { ...entry.attempt, state: 'confirmed', attemptVersion: input.expectedAttemptVersion + 1 }
      return { receiptRef: receipt.receiptRef, evidenceRef: recorded.evidenceRef, state: 'published', replayed: recorded.status === 'duplicate' }
    })
  }

  async listPendingPublicationRecoveries({ limit }: Parameters<ReviewedWholePaperStore['listPendingPublicationRecoveries']>[0]): Promise<ReviewedWholePaperPendingPublicationRecovery[]> {
    const take = this.recoveryLimit(limit)
    return this.serial(async () => [...this.entries.values()]
      .flatMap(entry => {
        this.assertEntry(entry)
        if (entry.attempt.state !== 'publishing') return []
        return entry.receipts
          .filter(receipt => receipt.state === 'pending' && receipt.privacyOwnerRef === entry.attempt.privacyOwnerRef)
          .map(receipt => ({
            attemptRef: entry.attempt.attemptRef, privacyOwnerRef: entry.attempt.privacyOwnerRef,
            expectedAttemptVersion: entry.attempt.attemptVersion, receiptRef: receipt.receiptRef,
          }))
      })
      .sort((left, right) => left.attemptRef.localeCompare(right.attemptRef) || left.receiptRef.localeCompare(right.receiptRef))
      .slice(0, take)
      .map(candidate => this.clone(candidate)))
  }

  async beginRecognition(input: Parameters<ReviewedWholePaperStore['beginRecognition']>[0]) {
    return this.serial(async () => {
      const entry = this.requireOwned(input.attemptRef, input.privacyOwnerRef)
      if (entry.attempt.attemptVersion !== input.expectedAttemptVersion || entry.attempt.state !== 'created' || entry.attempt.ocrGeneration !== 0 || entry.pageBlocks.length) {
        throw new LearningCoreError('invalid_state', '整卷批改无法开始识别')
      }
      entry.attempt = { ...entry.attempt, state: 'recognizing', ocrGeneration: 1, attemptVersion: entry.attempt.attemptVersion + 1 }
      this.assertEntry(entry)
      return this.aggregate(entry)
    })
  }

  async completeRecognition(input: Parameters<ReviewedWholePaperStore['completeRecognition']>[0]): Promise<ReviewedWholePaperRecognitionResult> {
    return this.serial(async () => {
      const entry = this.requireOwned(input.attemptRef, input.privacyOwnerRef)
      const blocks = createReviewedWholePaperPageBlocks({ assetContentHash: entry.attempt.assetContentHash, ocrGeneration: input.ocrGeneration, pages: input.pages })
      if (entry.attempt.state === 'review_required' && entry.attempt.ocrGeneration === input.ocrGeneration) {
        if (!sameReviewedWholePaperPageBlocks(entry.pageBlocks, blocks)) throw new LearningCoreError('invalid_state', '整卷批改识别结果已变化')
        return { attempt: this.aggregate(entry), blocks: this.clone(entry.pageBlocks), replayed: true }
      }
      if (entry.attempt.attemptVersion !== input.expectedAttemptVersion || entry.attempt.state !== 'recognizing' || entry.attempt.ocrGeneration !== input.ocrGeneration || entry.pageBlocks.length) {
        throw new LearningCoreError('invalid_state', '整卷批改无法完成识别')
      }
      entry.pageBlocks = this.clone(blocks)
      entry.attempt = { ...entry.attempt, state: 'review_required', attemptVersion: entry.attempt.attemptVersion + 1 }
      this.assertEntry(entry)
      return { attempt: this.aggregate(entry), blocks: this.clone(blocks), replayed: false }
    })
  }

  async failRecognition(input: Parameters<ReviewedWholePaperStore['failRecognition']>[0]) {
    return this.serial(async () => {
      const entry = this.requireOwned(input.attemptRef, input.privacyOwnerRef)
      if (entry.attempt.attemptVersion !== input.expectedAttemptVersion || entry.attempt.state !== 'recognizing' || entry.attempt.ocrGeneration !== input.ocrGeneration || entry.pageBlocks.length) {
        throw new LearningCoreError('invalid_state', '整卷批改无法标记识别失败')
      }
      entry.attempt = { ...entry.attempt, state: 'recognition_failed', attemptVersion: entry.attempt.attemptVersion + 1 }
      this.assertEntry(entry)
      return this.aggregate(entry)
    })
  }

  private require(attemptRef: string) {
    const entry = this.entries.get(attemptRef)
    if (!entry) throw new LearningCoreError('not_found', '整卷批改不存在')
    this.assertEntry(entry)
    return entry
  }

  private requireOwned(attemptRef: string, privacyOwnerRef: ReviewedWholePaperTeacherRef) {
    const entry = this.require(attemptRef)
    if (entry.attempt.privacyOwnerRef !== privacyOwnerRef) throw new LearningCoreError('not_found', '整卷批改不存在')
    return entry
  }

  private aggregate(entry: Entry): ReviewedWholePaperAggregate {
    return this.clone({ attemptRef: entry.attempt.attemptRef, privacyOwnerRef: entry.attempt.privacyOwnerRef, state: entry.attempt.state, attemptVersion: entry.attempt.attemptVersion, activeRevision: entry.attempt.activeRevision, ocrGeneration: entry.attempt.ocrGeneration, items: entry.items, revisions: entry.revisions.map(revision => revision.state), pageBlocks: entry.pageBlocks })
  }

  private pendingWorkItem(
    entry: Entry,
    input: { attemptRef: string, receiptRef: string, privacyOwnerRef: ReviewedWholePaperTeacherRef },
  ): ReviewedWholePaperPublicationWorkItem {
    if (entry.attempt.state !== 'publishing') throw new LearningCoreError('invalid_state', '整卷批改当前不能完成发布')
    const receipt = entry.receipts.find(candidate => candidate.receiptRef === input.receiptRef)
    if (!receipt) throw new LearningCoreError('not_found', '整卷批改发布收据不存在')
    const revision = Number(receipt.publicationKey.split(':').pop())
    const revisionEntry = entry.revisions.find(candidate => candidate.state.revision === revision)
    const state = revisionEntry?.state
    if (receipt.state !== 'pending' || receipt.privacyOwnerRef !== input.privacyOwnerRef
      || receipt.publicationKey !== `whole-paper:${input.attemptRef}:${revision}` || !state
      || entry.attempt.activeRevision !== revision || receipt.evidenceRef || receipt.finalizedByRef || receipt.finalizedAt) {
      throw new LearningCoreError('invalid_state', '整卷批改发布收据不可完成')
    }
    return this.clone({
      kind: 'paper_assessment_submitted', receiptRef: receipt.receiptRef, attemptRef: input.attemptRef,
      publicationKey: receipt.publicationKey, learnerRef: entry.attempt.learnerRef, revision,
      itemCount: state.itemCount, totalMaxPointsCenti: state.totalMaxPointsCenti,
      totalEarnedPointsCenti: state.totalEarnedPointsCenti, followUpItemCount: state.followUpItemCount,
      knowledgePointRefs: [...new Set(revisionEntry.items.filter(item => item.state === 'active').flatMap(item => item.snapshotBinding ? [item.snapshotBinding.knowledgePointRef] : []))].sort(),
      evidenceIdempotencyKey: `reviewed-whole-paper-publication:${receipt.receiptRef}`,
    })
  }

  private assertEntry(entry: Entry) {
    if (entry.revisions.some(revision => revision.state.privacyOwnerRef !== entry.attempt.privacyOwnerRef)
      || (entry.attempt.activeRevision > 0 && !entry.revisions.some(revision => revision.state.revision === entry.attempt.activeRevision))) {
      throw new LearningCoreError('dependency_unavailable', '整卷批改记录损坏')
    }
    try { assertReviewedWholePaperPageBlocks(entry.attempt.assetContentHash, entry.pageBlocks) } catch { throw new LearningCoreError('dependency_unavailable', '整卷批改识别记录损坏') }
    if (entry.pageBlocks.some(block => block.ocrGeneration !== entry.attempt.ocrGeneration)
      || new Set(entry.pageBlocks.map(block => `${block.ocrGeneration}:${block.pageNumber}`)).size !== entry.pageBlocks.length
      || entry.pageBlocks.some((block, index) => block.pageNumber !== index + 1)
      || entry.pageBlocks.length > 30
      || entry.pageBlocks.reduce((total, block) => total + Array.from(block.normalizedText).length, 0) > 200_000
      || (['review_required', 'grading', 'ready_to_confirm', 'publishing', 'confirmed'].includes(entry.attempt.state) && !entry.pageBlocks.length)
      || (['created', 'recognizing', 'recognition_failed'].includes(entry.attempt.state) && entry.pageBlocks.length)) {
      throw new LearningCoreError('dependency_unavailable', '整卷批改识别记录损坏')
    }
    for (const revision of entry.revisions) this.assertRevision(revision.state, revision.items, { ...entry, attempt: { ...entry.attempt, activeRevision: revision.state.revision - 1 } })
    for (const receipt of entry.receipts) {
      const revision = Number(receipt.publicationKey.split(':').pop())
      decodeReviewedWholePaperPublicationReceipt({ ...receipt, attemptRef: entry.attempt.attemptRef, revision })
      if (!entry.revisions.some(item => item.state.revision === revision && item.state.privacyOwnerRef === receipt.privacyOwnerRef)) {
        throw new LearningCoreError('dependency_unavailable', '整卷批改发布收据归属异常')
      }
      const published = receipt.state === 'published'
      if ((published && (!/^learning-evidence:[1-9]\d*$/.test(receipt.evidenceRef || '')
        || !/^system:[a-z][a-z0-9_-]{0,79}$/.test(receipt.finalizedByRef || '')
        || !this.isCanonicalInstant(receipt.finalizedAt)))
        || (!published && (receipt.evidenceRef || receipt.finalizedByRef || receipt.finalizedAt))
        || (published && entry.attempt.state !== 'confirmed')) {
        throw new LearningCoreError('dependency_unavailable', '整卷批改发布收据损坏')
      }
    }
  }

  private assertMutable(entry: Entry) {
    if (['confirmed', 'abandoned', 'expired'].includes(entry.attempt.state)) throw new LearningCoreError('invalid_state', '整卷批改已终结，不能修改')
  }

  private assertRevision(revision: ReviewedWholePaperRevisionState, items: ReviewedWholePaperItemState[], entry: Entry) {
    const active = items.filter(item => item.state === 'active')
    if (revision.privacyOwnerRef !== entry.attempt.privacyOwnerRef || revision.revision !== entry.attempt.activeRevision + 1
      || active.length < 1 || active.length > 100 || new Set(active.map(item => item.itemRef)).size !== active.length || new Set(active.map(item => item.ordinal)).size !== active.length) {
      throw new LearningCoreError('invalid_state', '整卷批改修订无效')
    }
    const totals = active.reduce((result, item) => ({ max: result.max + (item.maxPointsCenti ?? 0), earned: result.earned + (item.earnedPointsCenti ?? 0), followUp: result.followUp + (item.followUpDisposition === 'follow_up' ? 1 : 0), complete: result.complete && item.maxPointsCenti !== undefined && item.earnedPointsCenti !== undefined && item.followUpDisposition !== undefined }), { max: 0, earned: 0, followUp: 0, complete: true })
    if (!totals.complete || revision.itemCount !== active.length || revision.totalMaxPointsCenti !== totals.max || revision.totalEarnedPointsCenti !== totals.earned || revision.followUpItemCount !== totals.followUp || revision.snapshotHash !== this.snapshotHash(items)) throw new LearningCoreError('invalid_state', '整卷批改汇总与题目不一致')
  }

  private snapshotHash(items: ReviewedWholePaperItemState[]) { return createHash('sha256').update(JSON.stringify({ schemaVersion: 1, items })).digest('hex') }

  private canonicalInstant(value: string): string {
    if (!this.isCanonicalInstant(value)) throw new LearningCoreError('invalid_command', '整卷批改发布时间必须为规范 UTC 时间')
    return value
  }

  private recoveryLimit(value: number): number {
    if (!Number.isSafeInteger(value) || value < 1 || value > 100) {
      throw new LearningCoreError('invalid_command', '整卷批改恢复批量大小无效')
    }
    return value
  }

  private isCanonicalInstant(value: unknown): value is string {
    if (typeof value !== 'string') return false
    const instant = new Date(value)
    return !Number.isNaN(instant.getTime()) && instant.toISOString() === value
  }

  private async serial<T>(work: () => Promise<T>): Promise<T> {
    const previous = this.tail
    let release: () => void = () => undefined
    const current = new Promise<void>(resolve => { release = resolve })
    this.tail = previous.then(() => current)
    await previous
    const snapshot = this.clone([...this.entries.entries()])
    try { return await work() } catch (error) { this.entries = new Map(snapshot); throw error } finally { release() }
  }

  private clone<T>(value: T): T { return JSON.parse(JSON.stringify(value)) as T }
}

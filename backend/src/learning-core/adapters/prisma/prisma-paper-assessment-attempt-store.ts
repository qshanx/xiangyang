import { LearningCoreError } from '../../public/v1'
import type { PaperAssessmentAttempt, PaperAssessmentAttemptStore } from '../../implementation/ports'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'

type Store = {
  paperAssessmentAttempt: {
    findUnique(args: any): Promise<any>
    create(args: any): Promise<any>
    update(args: any): Promise<any>
    updateMany(args: any): Promise<{ count: number }>
  }
}

export class PrismaPaperAssessmentAttemptStore implements PaperAssessmentAttemptStore {
  constructor(private readonly store: Store) {}

  async begin(request: Parameters<PaperAssessmentAttemptStore['begin']>[0]) {
    const operatorId = requireCanonicalNumericLearningRef(request.operatorRef, request.operatorRef.split(':')[0])
    const existing = await this.store.paperAssessmentAttempt.findUnique({
      where: { operatorId_idempotencyKey: { operatorId, idempotencyKey: request.idempotencyKey } },
    })
    if (existing) {
      if (existing.payloadHash !== request.payloadHash) throw new LearningCoreError('idempotency_conflict', '试卷上传幂等键与已有尝试冲突')
      return { attempt: this.toAttempt(existing), replayed: true }
    }
    try {
      const created = await this.store.paperAssessmentAttempt.create({
        data: {
          operatorId,
          operatorRole: request.operatorRef.split(':')[0],
          learnerId: requireCanonicalNumericLearningRef(request.learnerRef, 'student'),
          lessonId: requireCanonicalNumericLearningRef(request.unitRef, 'lesson'),
          source: request.source,
          authorizationScope: request.authorizationScope,
          uploadKey: request.upload.storageKey,
          uploadFileName: request.upload.fileName,
          uploadMimeType: request.upload.mimeType,
          contentHash: request.upload.contentHash,
          state: 'ocr_pending',
          ocrCandidates: [],
          idempotencyKey: request.idempotencyKey,
          payloadHash: request.payloadHash,
        },
      })
      return { attempt: this.toAttempt(created), replayed: false }
    } catch (error: any) {
      // A same-key concurrent creator may win between findUnique and create.
      if (error?.code === 'P2002') {
        const replay = await this.store.paperAssessmentAttempt.findUnique({
          where: { operatorId_idempotencyKey: { operatorId, idempotencyKey: request.idempotencyKey } },
        })
        if (replay?.payloadHash === request.payloadHash) return { attempt: this.toAttempt(replay), replayed: true }
      }
      throw new LearningCoreError('dependency_unavailable', '试卷尝试暂时无法保存')
    }
  }

  async completeOcr({ attemptRef, candidates }: Parameters<PaperAssessmentAttemptStore['completeOcr']>[0]) {
    return this.toAttempt(await this.store.paperAssessmentAttempt.update({
      where: { id: requireCanonicalNumericLearningRef(attemptRef, 'paper-assessment') },
      data: { state: 'ocr_completed', ocrCandidates: { candidates, candidateVersion: 1, candidateReviewReceipts: [] } },
    }))
  }

  async failOcr({ attemptRef }: Parameters<PaperAssessmentAttemptStore['failOcr']>[0]) {
    return this.toAttempt(await this.store.paperAssessmentAttempt.update({
      where: { id: requireCanonicalNumericLearningRef(attemptRef, 'paper-assessment') },
      data: { state: 'ocr_failed', ocrCandidates: { candidates: [], candidateVersion: 1, candidateReviewReceipts: [] } },
    }))
  }

  async find(attemptRef: string) {
    const row = await this.store.paperAssessmentAttempt.findUnique({
      where: { id: requireCanonicalNumericLearningRef(attemptRef, 'paper-assessment') },
    })
    return row ? this.toAttempt(row) : undefined
  }

  async reviewCandidate(request: Parameters<PaperAssessmentAttemptStore['reviewCandidate']>[0]) {
    const id = requireCanonicalNumericLearningRef(request.attemptRef, 'paper-assessment')
    const existing = await this.store.paperAssessmentAttempt.findUnique({ where: { id } })
    if (!existing) throw new LearningCoreError('not_found', '试卷尝试不存在')
    const current = this.toAttempt(existing)
    const receipt = current.candidateReviewReceipts?.find(item => item.idempotencyKey === request.idempotencyKey)
    if (receipt) {
      if (receipt.payloadHash !== request.payloadHash) throw new LearningCoreError('idempotency_conflict', '试卷候选核对幂等键与已有提交冲突')
      return current
    }
    if (current.ocr.status !== 'completed' || current.confirmation) throw new LearningCoreError('invalid_state', '试卷当前不能核对候选')
    if (current.candidateVersion !== request.expectedCandidateVersion) throw new LearningCoreError('invalid_state', '试卷候选版本已变化，请重新读取')
    const candidates = current.ocr.candidates.map(candidate => {
      if (candidate.candidateRef !== request.candidateRef) return candidate
      const { options: _oldOptions, ...rest } = candidate
      return { ...rest, text: request.text, answer: request.answer, ...(request.options ? { options: request.options } : {}) }
    })
    if (!current.ocr.candidates.some(candidate => candidate.candidateRef === request.candidateRef)) {
      throw new LearningCoreError('forbidden', '候选不属于当前试卷')
    }
    const selectionInvalidated = Boolean(current.reviewedSelection)
    const candidateVersion = current.candidateVersion + 1
    const receipts = [...(current.candidateReviewReceipts || []), {
      idempotencyKey: request.idempotencyKey, payloadHash: request.payloadHash,
      candidateRef: request.candidateRef, candidateVersion, selectionInvalidated,
    }]
    try {
      const updated = await this.store.paperAssessmentAttempt.updateMany({
        where: { id, state: { in: ['ocr_completed', 'selection_ready'] }, confirmationIdempotencyKey: null, ocrCandidates: { equals: existing.ocrCandidates } },
        data: { state: 'ocr_completed', ocrCandidates: { candidates, candidateVersion, candidateReviewReceipts: receipts } },
      })
      if (updated.count !== 1) {
        const later = await this.store.paperAssessmentAttempt.findUnique({ where: { id } })
        const replay = later && this.toAttempt(later).candidateReviewReceipts?.find(item => item.idempotencyKey === request.idempotencyKey)
        if (replay?.payloadHash === request.payloadHash) return this.toAttempt(later)
        throw new LearningCoreError('invalid_state', '试卷候选版本已变化，请重新读取')
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '试卷候选核对暂时无法保存')
    }
    const saved = await this.store.paperAssessmentAttempt.findUnique({ where: { id } })
    if (!saved) throw new LearningCoreError('not_found', '试卷尝试不存在')
    return this.toAttempt(saved)
  }

  async recordReviewedSelection(request: Parameters<PaperAssessmentAttemptStore['recordReviewedSelection']>[0]) {
    const id = requireCanonicalNumericLearningRef(request.attemptRef, 'paper-assessment')
    const existing = await this.store.paperAssessmentAttempt.findUnique({ where: { id } })
    if (!existing) throw new LearningCoreError('not_found', '试卷尝试不存在')
    const current = this.toAttempt(existing)
    const selection = {
      selectionRef: request.selectionRef,
      responses: request.responses,
      knowledgePointRefs: request.knowledgePointRefs,
      candidateVersion: request.candidateVersion,
    }
    if (current.reviewedSelection) {
      if (JSON.stringify(current.reviewedSelection) !== JSON.stringify(selection)) {
        throw new LearningCoreError('idempotency_conflict', '试卷三题选择与已有结果冲突')
      }
      return current
    }
    if (current.ocr.status !== 'completed' || current.confirmation || current.candidateVersion !== request.candidateVersion) {
      throw new LearningCoreError('invalid_state', '试卷当前不能选择题目')
    }
    try {
      await this.store.paperAssessmentAttempt.updateMany({
        where: { id, state: 'ocr_completed', confirmationIdempotencyKey: null, ocrCandidates: { equals: existing.ocrCandidates } },
        data: {
          state: 'selection_ready',
          ocrCandidates: { candidates: current.ocr.candidates, candidateVersion: current.candidateVersion, candidateReviewReceipts: current.candidateReviewReceipts || [], reviewedSelection: selection },
        },
      })
    } catch {
      throw new LearningCoreError('dependency_unavailable', '试卷三题选择暂时无法保存')
    }
    const saved = await this.store.paperAssessmentAttempt.findUnique({ where: { id } })
    if (!saved) throw new LearningCoreError('not_found', '试卷尝试不存在')
    const result = this.toAttempt(saved)
    if (JSON.stringify(result.reviewedSelection) !== JSON.stringify(selection)) {
      throw new LearningCoreError('idempotency_conflict', '试卷三题选择与已有结果冲突')
    }
    return result
  }

  async claimConfirmation(request: Parameters<PaperAssessmentAttemptStore['claimConfirmation']>[0]) {
    const id = requireCanonicalNumericLearningRef(request.attemptRef, 'paper-assessment')
    const existing = await this.store.paperAssessmentAttempt.findUnique({ where: { id } })
    if (!existing) throw new LearningCoreError('not_found', '试卷尝试不存在')
    if (existing.confirmationIdempotencyKey) {
      return this.matchingClaim(existing, request)
    }
    try {
      await this.store.paperAssessmentAttempt.updateMany({
        where: { id, confirmationIdempotencyKey: null },
        data: {
          confirmationState: 'claimed', confirmationIdempotencyKey: request.idempotencyKey,
          confirmationPayloadHash: request.payloadHash, confirmedByRef: request.confirmedByRef,
        },
      })
    } catch (error: any) {
      if (error?.code === 'P2002') throw new LearningCoreError('idempotency_conflict', '试卷确认幂等键与已有提交冲突')
      throw new LearningCoreError('dependency_unavailable', '试卷确认暂时无法保存')
    }
    return this.matchingClaim(
      await this.store.paperAssessmentAttempt.findUnique({ where: { id } }),
      request,
    )
  }

  async claimReviewedConfirmation(request: Parameters<PaperAssessmentAttemptStore['claimReviewedConfirmation']>[0]) {
    const id = requireCanonicalNumericLearningRef(request.attemptRef, 'paper-assessment')
    const existing = await this.store.paperAssessmentAttempt.findUnique({ where: { id } })
    if (!existing) throw new LearningCoreError('not_found', '试卷尝试不存在')
    this.assertReviewedSnapshot(existing, request)
    if (existing.confirmationIdempotencyKey) return this.matchingClaim(existing, request)
    try {
      await this.store.paperAssessmentAttempt.updateMany({
        where: {
          id,
          state: 'selection_ready',
          confirmationIdempotencyKey: null,
          ocrCandidates: { equals: existing.ocrCandidates },
        },
        data: {
          confirmationState: 'claimed', confirmationIdempotencyKey: request.idempotencyKey,
          confirmationPayloadHash: request.payloadHash, confirmedByRef: request.confirmedByRef,
        },
      })
    } catch (error: any) {
      if (error?.code === 'P2002') throw new LearningCoreError('idempotency_conflict', '试卷确认幂等键与已有提交冲突')
      throw new LearningCoreError('dependency_unavailable', '试卷确认暂时无法保存')
    }
    const saved = await this.store.paperAssessmentAttempt.findUnique({ where: { id } })
    if (!saved) throw new LearningCoreError('not_found', '试卷尝试不存在')
    this.assertReviewedSnapshot(saved, request)
    return this.matchingClaim(saved, request)
  }

  async finalizeConfirmation(request: Parameters<PaperAssessmentAttemptStore['finalizeConfirmation']>[0]) {
    const id = requireCanonicalNumericLearningRef(request.attemptRef, 'paper-assessment')
    try {
      await this.store.paperAssessmentAttempt.updateMany({
        where: {
          id,
          confirmationState: 'claimed',
          confirmationIdempotencyKey: request.idempotencyKey,
          confirmationPayloadHash: request.payloadHash,
        },
        data: { state: 'confirmed', confirmationState: 'confirmed', confirmationOutcome: request.outcome, confirmedAt: new Date() },
      })
    } catch {
      throw new LearningCoreError('dependency_unavailable', '试卷确认暂时无法完成')
    }
    const row = await this.store.paperAssessmentAttempt.findUnique({ where: { id } })
    if (!row) throw new LearningCoreError('not_found', '试卷尝试不存在')
    if (row.confirmationIdempotencyKey !== request.idempotencyKey || row.confirmationPayloadHash !== request.payloadHash) {
      throw new LearningCoreError('idempotency_conflict', '试卷确认幂等键与已有提交冲突')
    }
    if (row.confirmationState !== 'confirmed') throw new LearningCoreError('invalid_state', '试卷确认状态不完整')
    return this.toAttempt(row)
  }

  private matchingClaim(row: any, request: Parameters<PaperAssessmentAttemptStore['claimConfirmation']>[0]) {
    if (!row) throw new LearningCoreError('not_found', '试卷尝试不存在')
    if (row.confirmationIdempotencyKey !== request.idempotencyKey
      || row.confirmationPayloadHash !== request.payloadHash
      || row.confirmedByRef !== request.confirmedByRef) {
      throw new LearningCoreError('idempotency_conflict', '试卷确认幂等键与已有提交冲突')
    }
    return this.toAttempt(row)
  }

  private assertReviewedSnapshot(row: any, request: Parameters<PaperAssessmentAttemptStore['claimReviewedConfirmation']>[0]) {
    const attempt = this.toAttempt(row)
    if (row.state !== 'selection_ready' || attempt.candidateVersion !== request.expectedCandidateVersion
      || JSON.stringify(attempt.reviewedSelection) !== JSON.stringify(request.expectedReviewedSelection)) {
      throw new LearningCoreError('invalid_state', '试卷三题选择已失效，请重新选择')
    }
  }

  private toAttempt(row: any): PaperAssessmentAttempt {
    const ocr = this.readOcrCandidates(row.ocrCandidates)
    return {
      attemptRef: `paper-assessment:${row.id}`, operatorRef: `${row.operatorRole}:${row.operatorId}`,
      learnerRef: `student:${row.learnerId}`, unitRef: `lesson:${row.lessonId}`,
      source: row.source, authorizationScope: row.authorizationScope,
      upload: { storageKey: row.uploadKey, fileName: row.uploadFileName, mimeType: row.uploadMimeType, contentHash: row.contentHash },
      ocr: {
        status: row.state === 'ocr_pending'
          ? 'pending'
          : row.state === 'ocr_completed' || row.state === 'selection_ready' || row.state === 'confirmed'
            ? 'completed'
            : 'failed',
        candidates: ocr.candidates,
      },
      candidateVersion: ocr.candidateVersion,
      ...(ocr.candidateReviewReceipts.length ? { candidateReviewReceipts: ocr.candidateReviewReceipts } : {}),
      ...(ocr.reviewedSelection ? { reviewedSelection: ocr.reviewedSelection } : {}),
      ...(row.confirmationIdempotencyKey ? { confirmation: { state: row.confirmationState, idempotencyKey: row.confirmationIdempotencyKey, payloadHash: row.confirmationPayloadHash, confirmedByRef: row.confirmedByRef, ...(row.confirmationOutcome ? { outcome: row.confirmationOutcome } : {}) } } : {}),
    }
  }

  private readOcrCandidates(value: unknown): {
    candidates: PaperAssessmentAttempt['ocr']['candidates']
    candidateVersion: number
    candidateReviewReceipts: NonNullable<PaperAssessmentAttempt['candidateReviewReceipts']>
    reviewedSelection?: NonNullable<PaperAssessmentAttempt['reviewedSelection']>
  } {
    if (Array.isArray(value)) return { candidates: value, candidateVersion: 1, candidateReviewReceipts: [] }
    if (!value || typeof value !== 'object' || !Array.isArray((value as any).candidates)) return { candidates: [], candidateVersion: 1, candidateReviewReceipts: [] }
    const reviewedSelection = (value as any).reviewedSelection
    return {
      candidates: (value as any).candidates,
      candidateVersion: Number.isSafeInteger((value as any).candidateVersion) && (value as any).candidateVersion > 0 ? (value as any).candidateVersion : 1,
      candidateReviewReceipts: Array.isArray((value as any).candidateReviewReceipts) ? (value as any).candidateReviewReceipts : [],
      ...(reviewedSelection && typeof reviewedSelection === 'object'
        && typeof reviewedSelection.selectionRef === 'string'
        && Array.isArray(reviewedSelection.responses)
        && Array.isArray(reviewedSelection.knowledgePointRefs)
        ? { reviewedSelection }
        : {}),
    }
  }
}

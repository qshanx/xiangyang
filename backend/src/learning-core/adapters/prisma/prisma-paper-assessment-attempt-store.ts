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
      data: { state: 'ocr_completed', ocrCandidates: { candidates } },
    }))
  }

  async failOcr({ attemptRef }: Parameters<PaperAssessmentAttemptStore['failOcr']>[0]) {
    return this.toAttempt(await this.store.paperAssessmentAttempt.update({
      where: { id: requireCanonicalNumericLearningRef(attemptRef, 'paper-assessment') },
      data: { state: 'ocr_failed', ocrCandidates: { candidates: [] } },
    }))
  }

  async find(attemptRef: string) {
    const row = await this.store.paperAssessmentAttempt.findUnique({
      where: { id: requireCanonicalNumericLearningRef(attemptRef, 'paper-assessment') },
    })
    return row ? this.toAttempt(row) : undefined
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
    }
    if (current.reviewedSelection) {
      if (JSON.stringify(current.reviewedSelection) !== JSON.stringify(selection)) {
        throw new LearningCoreError('idempotency_conflict', '试卷三题选择与已有结果冲突')
      }
      return current
    }
    if (current.ocr.status !== 'completed' || current.confirmation) {
      throw new LearningCoreError('invalid_state', '试卷当前不能选择题目')
    }
    try {
      await this.store.paperAssessmentAttempt.updateMany({
        where: { id, state: 'ocr_completed', confirmationIdempotencyKey: null },
        data: {
          state: 'selection_ready',
          ocrCandidates: { candidates: current.ocr.candidates, reviewedSelection: selection },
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
      ...(ocr.reviewedSelection ? { reviewedSelection: ocr.reviewedSelection } : {}),
      ...(row.confirmationIdempotencyKey ? { confirmation: { state: row.confirmationState, idempotencyKey: row.confirmationIdempotencyKey, payloadHash: row.confirmationPayloadHash, confirmedByRef: row.confirmedByRef, ...(row.confirmationOutcome ? { outcome: row.confirmationOutcome } : {}) } } : {}),
    }
  }

  private readOcrCandidates(value: unknown): {
    candidates: PaperAssessmentAttempt['ocr']['candidates']
    reviewedSelection?: NonNullable<PaperAssessmentAttempt['reviewedSelection']>
  } {
    if (Array.isArray(value)) return { candidates: value }
    if (!value || typeof value !== 'object' || !Array.isArray((value as any).candidates)) return { candidates: [] }
    const reviewedSelection = (value as any).reviewedSelection
    return {
      candidates: (value as any).candidates,
      ...(reviewedSelection && typeof reviewedSelection === 'object'
        && typeof reviewedSelection.selectionRef === 'string'
        && Array.isArray(reviewedSelection.responses)
        && Array.isArray(reviewedSelection.knowledgePointRefs)
        ? { reviewedSelection }
        : {}),
    }
  }
}

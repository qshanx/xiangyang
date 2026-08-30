import { LearningCoreError } from '../../public/v1'
import type { PaperAssessmentAttempt, PaperAssessmentAttemptStore } from '../../implementation/ports'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'

type Store = {
  paperAssessmentAttempt: {
    findUnique(args: any): Promise<any>
    create(args: any): Promise<any>
    update(args: any): Promise<any>
    updateMany(args: any): Promise<{ count: number }>
    findMany?(args: any): Promise<any[]>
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
          ...(request.teacherScope ? { teacherScope: request.teacherScope } : {}),
          ...this.persistedUpload(request.upload),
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
    this.assertLegacyClaimable(existing)
    if (existing.confirmationIdempotencyKey) {
      return this.matchingClaim(existing, request)
    }
    try {
      await this.store.paperAssessmentAttempt.updateMany({
        where: { id, state: 'ocr_completed', confirmationIdempotencyKey: null },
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
    this.assertLegacyClaimable(saved)
    return this.matchingClaim(saved, request)
  }

  async claimReviewedConfirmation(request: Parameters<PaperAssessmentAttemptStore['claimReviewedConfirmation']>[0]) {
    const id = requireCanonicalNumericLearningRef(request.attemptRef, 'paper-assessment')
    const existing = await this.store.paperAssessmentAttempt.findUnique({ where: { id } })
    if (!existing) throw new LearningCoreError('not_found', '试卷尝试不存在')
    this.assertReviewedSnapshot(existing, request)
    if (existing.confirmationIdempotencyKey) {
      if (this.toAttempt(existing).reviewedRecovery?.phase === 'terminal_failed') throw new LearningCoreError('invalid_state', '试卷安全确认恢复已终止，请重新选择后提交')
      return this.matchingClaim(existing, request)
    }
    const current = this.toAttempt(existing)
    const recovery = {
      phase: 'validated' as const,
      attempts: 0,
      retryAt: new Date(Date.parse(request.claimedAt) + 30_000).toISOString(),
      context: request.context,
    }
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
          ocrCandidates: this.ocrPayload(current, recovery),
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
    const existing = await this.store.paperAssessmentAttempt.findUnique({ where: { id } })
    if (!existing) throw new LearningCoreError('not_found', '试卷尝试不存在')
    const current = this.toAttempt(existing)
    if (current.reviewedRecovery && current.reviewedRecovery.phase !== 'micro_assessment_committed') {
      throw new LearningCoreError('invalid_state', '试卷安全确认尚未提交')
    }
    try {
      await this.store.paperAssessmentAttempt.updateMany({
        where: {
          id,
          confirmationState: 'claimed',
          confirmationIdempotencyKey: request.idempotencyKey,
          confirmationPayloadHash: request.payloadHash,
          ...(current.reviewedRecovery ? { ocrCandidates: { equals: existing.ocrCandidates } } : {}),
        },
        data: {
          state: 'confirmed', confirmationState: 'confirmed', confirmationOutcome: request.outcome, confirmedAt: new Date(),
          ...(current.reviewedRecovery ? { ocrCandidates: this.ocrPayload(current, { ...current.reviewedRecovery, lease: undefined }) } : {}),
        },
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

  async listRecoverableReviewedConfirmations(request: Parameters<PaperAssessmentAttemptStore['listRecoverableReviewedConfirmations']>[0]) {
    if (!this.store.paperAssessmentAttempt.findMany) return []
    const rows = await this.store.paperAssessmentAttempt.findMany({
      where: { state: 'selection_ready', confirmationState: 'claimed' },
      orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
      take: request.limit,
    })
    return rows.map(row => this.toAttempt(row)).filter(attempt => this.recoverable(attempt, request.now))
  }

  async claimReviewedRecoveryLease(request: Parameters<PaperAssessmentAttemptStore['claimReviewedRecoveryLease']>[0]) {
    const id = requireCanonicalNumericLearningRef(request.attemptRef, 'paper-assessment')
    const existing = await this.store.paperAssessmentAttempt.findUnique({ where: { id } })
    if (!existing) throw new LearningCoreError('not_found', '试卷尝试不存在')
    const current = this.toAttempt(existing)
    if (!this.recoverable(current, request.now)) return undefined
    const recovery = current.reviewedRecovery!
    const nextRecovery = {
      ...recovery,
      attempts: recovery.attempts + 1,
      lease: { workerRef: request.workerRef, leaseUntil: request.leaseUntil },
    }
    const updated = await this.store.paperAssessmentAttempt.updateMany({
      where: {
        id, state: 'selection_ready', confirmationState: 'claimed',
        confirmationIdempotencyKey: current.confirmation!.idempotencyKey,
        confirmationPayloadHash: current.confirmation!.payloadHash,
        ocrCandidates: { equals: existing.ocrCandidates },
      },
      data: { ocrCandidates: this.ocrPayload(current, nextRecovery) },
    })
    if (updated.count !== 1) return undefined
    const saved = await this.store.paperAssessmentAttempt.findUnique({ where: { id } })
    return saved ? this.toAttempt(saved) : undefined
  }

  async renewReviewedRecoveryLease(request: Parameters<PaperAssessmentAttemptStore['renewReviewedRecoveryLease']>[0]) {
    const id = requireCanonicalNumericLearningRef(request.attemptRef, 'paper-assessment')
    const existing = await this.store.paperAssessmentAttempt.findUnique({ where: { id } })
    if (!existing) return undefined
    const current = this.toAttempt(existing)
    if (!this.ownsLiveLease(current, request.workerRef, request.leaseUntil, request.now)) return undefined
    const updated = await this.store.paperAssessmentAttempt.updateMany({
      where: { id, state: 'selection_ready', confirmationState: 'claimed', ocrCandidates: { equals: existing.ocrCandidates } },
      data: { ocrCandidates: this.ocrPayload(current, { ...current.reviewedRecovery!, lease: { workerRef: request.workerRef, leaseUntil: request.renewedLeaseUntil } }) },
    })
    if (updated.count !== 1) return undefined
    const saved = await this.store.paperAssessmentAttempt.findUnique({ where: { id } })
    return saved ? this.toAttempt(saved) : undefined
  }

  async commitReviewedMicroAssessment(request: Parameters<PaperAssessmentAttemptStore['commitReviewedMicroAssessment']>[0]) {
    const id = requireCanonicalNumericLearningRef(request.attemptRef, 'paper-assessment')
    const existing = await this.store.paperAssessmentAttempt.findUnique({ where: { id } })
    if (!existing) throw new LearningCoreError('not_found', '试卷尝试不存在')
    const current = this.toAttempt(existing)
    const recovery = current.reviewedRecovery
    const leaseMatches = !recovery?.lease
      || Boolean(request.workerRef && request.leaseUntil && this.ownsLiveLease(current, request.workerRef, request.leaseUntil, request.now))
    if (!recovery || recovery.phase !== 'validated' || !leaseMatches
      || current.confirmation?.state !== 'claimed' || current.confirmation.idempotencyKey !== request.idempotencyKey
      || current.confirmation.payloadHash !== request.payloadHash) {
      throw new LearningCoreError('invalid_state', '试卷确认恢复状态已变化')
    }
    const nextRecovery = {
      ...recovery,
      phase: 'micro_assessment_committed' as const,
      microAssessment: { outcome: request.outcome, outcomeHash: request.outcomeHash, ...(request.outcomeRef ? { outcomeRef: request.outcomeRef } : {}) },
    }
    const updated = await this.store.paperAssessmentAttempt.updateMany({
      where: { id, state: 'selection_ready', confirmationState: 'claimed', confirmationIdempotencyKey: request.idempotencyKey, confirmationPayloadHash: request.payloadHash, ocrCandidates: { equals: existing.ocrCandidates } },
      data: { ocrCandidates: this.ocrPayload(current, nextRecovery) },
    })
    if (updated.count !== 1) throw new LearningCoreError('invalid_state', '试卷确认恢复状态已变化')
    const saved = await this.store.paperAssessmentAttempt.findUnique({ where: { id } })
    if (!saved) throw new LearningCoreError('not_found', '试卷尝试不存在')
    return this.toAttempt(saved)
  }

  async releaseReviewedPreCommit(request: Parameters<PaperAssessmentAttemptStore['releaseReviewedPreCommit']>[0]) {
    const id = requireCanonicalNumericLearningRef(request.attemptRef, 'paper-assessment')
    const existing = await this.store.paperAssessmentAttempt.findUnique({ where: { id } })
    if (!existing) return
    const current = this.toAttempt(existing)
    if (current.reviewedRecovery?.phase !== 'validated' || !this.ownsLiveLease(current, request.workerRef, request.leaseUntil, request.now)) return
    await this.store.paperAssessmentAttempt.updateMany({
      where: { id, state: 'selection_ready', confirmationState: 'claimed', ocrCandidates: { equals: existing.ocrCandidates } },
      data: { confirmationState: null, confirmationIdempotencyKey: null, confirmationPayloadHash: null, confirmedByRef: null, ocrCandidates: this.ocrPayload(current) },
    })
  }

  async retryReviewedRecovery(request: Parameters<PaperAssessmentAttemptStore['retryReviewedRecovery']>[0]) {
    const id = requireCanonicalNumericLearningRef(request.attemptRef, 'paper-assessment')
    const existing = await this.store.paperAssessmentAttempt.findUnique({ where: { id } })
    if (!existing) return
    const current = this.toAttempt(existing)
    if (!this.ownsLiveLease(current, request.workerRef, request.leaseUntil, request.now)) return
    const recovery = current.reviewedRecovery!
    const nextRecovery = request.terminal || recovery.attempts >= request.maxAttempts
      ? { ...recovery, phase: 'terminal_failed' as const, lease: undefined }
      : { ...recovery, retryAt: request.retryAt, lease: undefined }
    await this.store.paperAssessmentAttempt.updateMany({
      where: {
        id, state: 'selection_ready', confirmationState: 'claimed',
        confirmationIdempotencyKey: current.confirmation!.idempotencyKey,
        confirmationPayloadHash: current.confirmation!.payloadHash,
        ocrCandidates: { equals: existing.ocrCandidates },
      },
      data: { ocrCandidates: this.ocrPayload(current, nextRecovery) },
    })
  }

  async finalizeReviewedRecovery(request: Parameters<PaperAssessmentAttemptStore['finalizeReviewedRecovery']>[0]) {
    const id = requireCanonicalNumericLearningRef(request.attemptRef, 'paper-assessment')
    const existing = await this.store.paperAssessmentAttempt.findUnique({ where: { id } })
    if (!existing) throw new LearningCoreError('not_found', '试卷尝试不存在')
    const current = this.toAttempt(existing)
    if (!this.ownsLiveLease(current, request.workerRef, request.leaseUntil, request.now)
      || current.confirmation?.idempotencyKey !== request.idempotencyKey
      || current.confirmation.payloadHash !== request.payloadHash
      || current.reviewedRecovery?.phase !== 'micro_assessment_committed') {
      throw new LearningCoreError('invalid_state', '试卷确认恢复租约已失效')
    }
    const updated = await this.store.paperAssessmentAttempt.updateMany({
      where: {
        id, state: 'selection_ready', confirmationState: 'claimed',
        confirmationIdempotencyKey: request.idempotencyKey,
        confirmationPayloadHash: request.payloadHash,
        ocrCandidates: { equals: existing.ocrCandidates },
      },
      data: {
        state: 'confirmed', confirmationState: 'confirmed', confirmationOutcome: current.reviewedRecovery.microAssessment!.outcome, confirmedAt: new Date(),
        ocrCandidates: this.ocrPayload(current, { ...current.reviewedRecovery!, lease: undefined }),
      },
    })
    if (updated.count !== 1) throw new LearningCoreError('invalid_state', '试卷确认恢复租约已失效')
    const saved = await this.store.paperAssessmentAttempt.findUnique({ where: { id } })
    if (!saved) throw new LearningCoreError('not_found', '试卷尝试不存在')
    return this.toAttempt(saved)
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

  private assertLegacyClaimable(row: any): void {
    if (!row) throw new LearningCoreError('not_found', '试卷尝试不存在')
    if (this.toAttempt(row).reviewedSelection || row.state === 'selection_ready') {
      throw new LearningCoreError('invalid_state', '已选择安全三题的试卷只能使用安全确认入口')
    }
    if (row.state !== 'ocr_completed') throw new LearningCoreError('invalid_state', '试卷识别失败，无法确认提交')
  }

  private assertReviewedSnapshot(row: any, request: Parameters<PaperAssessmentAttemptStore['claimReviewedConfirmation']>[0]) {
    const attempt = this.toAttempt(row)
    if (row.state !== 'selection_ready' || attempt.candidateVersion !== request.expectedCandidateVersion
      || JSON.stringify(attempt.reviewedSelection) !== JSON.stringify(request.expectedReviewedSelection)) {
      throw new LearningCoreError('invalid_state', '试卷三题选择已失效，请重新选择')
    }
  }

  private toAttempt(row: any): PaperAssessmentAttempt {
    if (!['ocr_pending', 'ocr_completed', 'ocr_failed', 'selection_ready', 'confirmed'].includes(row.state)) {
      throw new LearningCoreError('invalid_state', '试卷状态无效')
    }
    const confirmation = this.readConfirmation(row)
    const ocr = this.readOcrCandidates(row.ocrCandidates)
    return {
      attemptRef: `paper-assessment:${row.id}`, operatorRef: `${row.operatorRole}:${row.operatorId}`,
      learnerRef: `student:${row.learnerId}`, unitRef: `lesson:${row.lessonId}`,
      source: row.source, authorizationScope: row.authorizationScope,
      ...(this.readTeacherScope(row.teacherScope) ? { teacherScope: this.readTeacherScope(row.teacherScope) } : {}),
      upload: this.readUpload(row),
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
      ...(ocr.reviewedRecovery ? { reviewedRecovery: ocr.reviewedRecovery } : {}),
      ...(confirmation ? { confirmation } : {}),
    }
  }

  private readConfirmation(row: any): PaperAssessmentAttempt['confirmation'] | undefined {
    const hasAnyReceiptField = [
      row.confirmationIdempotencyKey,
      row.confirmationState,
      row.confirmationPayloadHash,
      row.confirmedByRef,
      row.confirmationOutcome,
    ].some(value => value !== null && value !== undefined)
    if (!hasAnyReceiptField) {
      if (row.state === 'confirmed') throw new LearningCoreError('invalid_state', '试卷确认回执不完整')
      return undefined
    }
    if (typeof row.confirmationIdempotencyKey !== 'string' || row.confirmationIdempotencyKey.length === 0
      || (row.confirmationState !== 'claimed' && row.confirmationState !== 'confirmed')
      || typeof row.confirmationPayloadHash !== 'string' || !/^[a-f0-9]{64}$/.test(row.confirmationPayloadHash)
      || typeof row.confirmedByRef !== 'string' || !/^(student|teacher):[1-9]\d*$/.test(row.confirmedByRef)
      || (row.confirmationState === 'confirmed' && (!row.confirmationOutcome || typeof row.confirmationOutcome !== 'object' || Array.isArray(row.confirmationOutcome)))
      || (row.confirmationState === 'claimed' && row.confirmationOutcome !== null && row.confirmationOutcome !== undefined)
      || (row.confirmationState === 'confirmed' && row.state !== 'confirmed')
      || (row.confirmationState === 'claimed' && !['ocr_completed', 'selection_ready'].includes(row.state))) {
      throw new LearningCoreError('invalid_state', '试卷确认回执不完整')
    }
    return {
      state: row.confirmationState,
      idempotencyKey: row.confirmationIdempotencyKey,
      payloadHash: row.confirmationPayloadHash,
      confirmedByRef: row.confirmedByRef,
      ...(row.confirmationOutcome ? { outcome: row.confirmationOutcome } : {}),
    }
  }

  private persistedUpload(upload: PaperAssessmentAttempt['upload']) {
    if ('assetRef' in upload) {
      // Existing columns retain the opaque ref without a schema migration. These fixed markers are not client-visible metadata.
      return { uploadKey: upload.assetRef, uploadFileName: 'paper-intake-asset', uploadMimeType: 'application/octet-stream', contentHash: '0'.repeat(64) }
    }
    return { uploadKey: upload.storageKey, uploadFileName: upload.fileName, uploadMimeType: upload.mimeType, contentHash: upload.contentHash }
  }

  private readUpload(row: any): PaperAssessmentAttempt['upload'] {
    if (/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(row.uploadKey)
      && row.uploadFileName === 'paper-intake-asset'
      && row.uploadMimeType === 'application/octet-stream'
      && row.contentHash === '0'.repeat(64)) {
      return { assetRef: row.uploadKey }
    }
    return { storageKey: row.uploadKey, fileName: row.uploadFileName, mimeType: row.uploadMimeType, contentHash: row.contentHash }
  }

  private readTeacherScope(value: unknown): PaperAssessmentAttempt['teacherScope'] {
    if (!value || typeof value !== 'object') return undefined
    const scope = value as Record<string, unknown>
    const teachingScopeVersion = scope.teachingScopeVersion
    return typeof scope.classRef === 'string' && /^class:[1-9]\d*$/.test(scope.classRef)
      && typeof scope.teachingScopeRef === 'string' && /^course-content-binding:[0-9a-f-]{36}$/i.test(scope.teachingScopeRef)
      && typeof teachingScopeVersion === 'number' && Number.isSafeInteger(teachingScopeVersion) && teachingScopeVersion > 0
      ? { classRef: scope.classRef, teachingScopeRef: scope.teachingScopeRef, teachingScopeVersion }
      : undefined
  }

  private readOcrCandidates(value: unknown): {
    candidates: PaperAssessmentAttempt['ocr']['candidates']
    candidateVersion: number
    candidateReviewReceipts: NonNullable<PaperAssessmentAttempt['candidateReviewReceipts']>
    reviewedSelection?: NonNullable<PaperAssessmentAttempt['reviewedSelection']>
    reviewedRecovery?: NonNullable<PaperAssessmentAttempt['reviewedRecovery']>
  } {
    if (Array.isArray(value)) return { candidates: value, candidateVersion: 1, candidateReviewReceipts: [] }
    if (!value || typeof value !== 'object' || !Array.isArray((value as any).candidates)) return { candidates: [], candidateVersion: 1, candidateReviewReceipts: [] }
    const reviewedSelection = (value as any).reviewedSelection
    const reviewedRecovery = (value as any).reviewedRecovery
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
      ...(reviewedRecovery && typeof reviewedRecovery === 'object'
        && ['validated', 'micro_assessment_committed', 'terminal_failed'].includes(reviewedRecovery.phase)
        && Number.isSafeInteger(reviewedRecovery.attempts)
        && typeof reviewedRecovery.retryAt === 'string'
        && reviewedRecovery.context && typeof reviewedRecovery.context.requestId === 'string'
        && typeof reviewedRecovery.context.idempotencyKey === 'string'
        && typeof reviewedRecovery.context.correlationId === 'string'
        && typeof reviewedRecovery.context.occurredAt === 'string'
        ? { reviewedRecovery }
        : {}),
    }
  }

  private ocrPayload(attempt: PaperAssessmentAttempt, reviewedRecovery?: PaperAssessmentAttempt['reviewedRecovery']) {
    return {
      candidates: attempt.ocr.candidates,
      candidateVersion: attempt.candidateVersion,
      candidateReviewReceipts: attempt.candidateReviewReceipts || [],
      ...(attempt.reviewedSelection ? { reviewedSelection: attempt.reviewedSelection } : {}),
      ...(reviewedRecovery ? { reviewedRecovery } : {}),
    }
  }

  private recoverable(attempt: PaperAssessmentAttempt, now: string): boolean {
    const recovery = attempt.reviewedRecovery
    return attempt.confirmation?.state === 'claimed'
      && Boolean(attempt.reviewedSelection)
      && Boolean(recovery)
      && recovery!.phase !== 'terminal_failed'
      && recovery!.retryAt <= now
      && (!recovery!.lease || recovery!.lease.leaseUntil <= now)
  }

  private ownsLiveLease(attempt: PaperAssessmentAttempt, workerRef: string, leaseUntil: string, now: string): boolean {
    const recovery = attempt.reviewedRecovery
    return attempt.confirmation?.state === 'claimed'
      && recovery?.lease?.workerRef === workerRef
      && recovery.lease.leaseUntil === leaseUntil
      && now < leaseUntil
  }
}

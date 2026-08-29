import { LearningCoreError } from '../../public/v1'
import type { PaperAssessmentAttempt, PaperAssessmentAttemptStore } from '../../implementation/ports'

export class InMemoryPaperAssessmentAttemptStore implements PaperAssessmentAttemptStore {
  private nextId = 1
  private readonly attempts = new Map<string, PaperAssessmentAttempt & { payloadHash: string; idempotencyKey: string }>()

  async begin(request: Parameters<PaperAssessmentAttemptStore['begin']>[0]) {
    const key = `${request.operatorRef}:${request.idempotencyKey}`
    const existing = [...this.attempts.values()].find(attempt => `${attempt.operatorRef}:${attempt.idempotencyKey}` === key)
    if (existing) {
      if (existing.payloadHash !== request.payloadHash) throw new LearningCoreError('idempotency_conflict', '试卷上传幂等键与已有尝试冲突')
      return { attempt: this.copy(existing), replayed: true }
    }
    const attempt: PaperAssessmentAttempt & { payloadHash: string; idempotencyKey: string } = {
      attemptRef: `paper-assessment:${this.nextId++}`,
      operatorRef: request.operatorRef,
      learnerRef: request.learnerRef,
      unitRef: request.unitRef,
      source: request.source,
      authorizationScope: request.authorizationScope,
      ...(request.teacherScope ? { teacherScope: { ...request.teacherScope } } : {}),
      upload: { ...request.upload },
      ocr: { status: 'pending', candidates: [] },
      candidateVersion: 1,
      payloadHash: request.payloadHash,
      idempotencyKey: request.idempotencyKey,
    }
    this.attempts.set(attempt.attemptRef, attempt)
    return { attempt: this.copy(attempt), replayed: false }
  }

  async completeOcr(request: Parameters<PaperAssessmentAttemptStore['completeOcr']>[0]) {
    const attempt = this.require(request.attemptRef)
    attempt.ocr = { status: 'completed', candidates: request.candidates.map(candidate => ({ ...candidate })) }
    return this.copy(attempt)
  }

  async failOcr(request: Parameters<PaperAssessmentAttemptStore['failOcr']>[0]) {
    const attempt = this.require(request.attemptRef)
    attempt.ocr = { status: 'failed', candidates: [] }
    return this.copy(attempt)
  }

  async find(attemptRef: string) {
    const attempt = this.attempts.get(attemptRef)
    return attempt ? this.copy(attempt) : undefined
  }

  async reviewCandidate(request: Parameters<PaperAssessmentAttemptStore['reviewCandidate']>[0]) {
    const attempt = this.require(request.attemptRef)
    const receipt = attempt.candidateReviewReceipts?.find(item => item.idempotencyKey === request.idempotencyKey)
    if (receipt) {
      if (receipt.payloadHash !== request.payloadHash) throw new LearningCoreError('idempotency_conflict', '试卷候选核对幂等键与已有提交冲突')
      return this.copy(attempt)
    }
    if (attempt.ocr.status !== 'completed' || attempt.confirmation) throw new LearningCoreError('invalid_state', '试卷当前不能核对候选')
    if (attempt.candidateVersion !== request.expectedCandidateVersion) throw new LearningCoreError('invalid_state', '试卷候选版本已变化，请重新读取')
    const candidate = attempt.ocr.candidates.find(item => item.candidateRef === request.candidateRef)
    if (!candidate) throw new LearningCoreError('forbidden', '候选不属于当前试卷')
    const selectionInvalidated = Boolean(attempt.reviewedSelection)
    candidate.text = request.text
    candidate.answer = request.answer
    if (request.options) candidate.options = request.options.map(option => ({ ...option }))
    else delete candidate.options
    delete attempt.reviewedSelection
    attempt.candidateVersion += 1
    attempt.candidateReviewReceipts = [...(attempt.candidateReviewReceipts || []), {
      idempotencyKey: request.idempotencyKey,
      payloadHash: request.payloadHash,
      candidateRef: request.candidateRef,
      candidateVersion: attempt.candidateVersion,
      selectionInvalidated,
    }]
    return this.copy(attempt)
  }

  async recordReviewedSelection(request: Parameters<PaperAssessmentAttemptStore['recordReviewedSelection']>[0]) {
    const attempt = this.require(request.attemptRef)
    if (attempt.reviewedSelection) {
      if (JSON.stringify(attempt.reviewedSelection) !== JSON.stringify({
        selectionRef: request.selectionRef,
        responses: request.responses,
        knowledgePointRefs: request.knowledgePointRefs,
        candidateVersion: request.candidateVersion,
      })) throw new LearningCoreError('idempotency_conflict', '试卷三题选择与已有结果冲突')
      return this.copy(attempt)
    }
    if (attempt.ocr.status !== 'completed' || attempt.confirmation || attempt.candidateVersion !== request.candidateVersion) {
      throw new LearningCoreError('invalid_state', '试卷当前不能选择题目')
    }
    attempt.reviewedSelection = {
      selectionRef: request.selectionRef,
      responses: request.responses.map(response => ({ ...response })),
      knowledgePointRefs: [...request.knowledgePointRefs],
      candidateVersion: request.candidateVersion,
    }
    return this.copy(attempt)
  }

  async claimConfirmation(request: Parameters<PaperAssessmentAttemptStore['claimConfirmation']>[0]) {
    const attempt = this.require(request.attemptRef)
    if (attempt.reviewedSelection) {
      throw new LearningCoreError('invalid_state', '已选择安全三题的试卷只能使用安全确认入口')
    }
    if (attempt.confirmation) {
      if (attempt.confirmation.idempotencyKey !== request.idempotencyKey || attempt.confirmation.payloadHash !== request.payloadHash) {
        throw new LearningCoreError('idempotency_conflict', '试卷确认幂等键与已有提交冲突')
      }
      return this.copy(attempt)
    }
    attempt.confirmation = { state: 'claimed', idempotencyKey: request.idempotencyKey, payloadHash: request.payloadHash, confirmedByRef: request.confirmedByRef, outcome: undefined as any }
    return this.copy(attempt)
  }

  async claimReviewedConfirmation(request: Parameters<PaperAssessmentAttemptStore['claimReviewedConfirmation']>[0]) {
    const attempt = this.require(request.attemptRef)
    if (attempt.ocr.status !== 'completed' || attempt.candidateVersion !== request.expectedCandidateVersion
      || JSON.stringify(attempt.reviewedSelection) !== JSON.stringify(request.expectedReviewedSelection)) {
      throw new LearningCoreError('invalid_state', '试卷三题选择已失效，请重新选择')
    }
    if (attempt.confirmation) {
      if (attempt.reviewedRecovery?.phase === 'terminal_failed') throw new LearningCoreError('invalid_state', '试卷安全确认恢复已终止，请重新选择后提交')
      if (attempt.confirmation.idempotencyKey !== request.idempotencyKey || attempt.confirmation.payloadHash !== request.payloadHash
        || attempt.confirmation.confirmedByRef !== request.confirmedByRef) {
        throw new LearningCoreError('idempotency_conflict', '试卷确认幂等键与已有提交冲突')
      }
      return this.copy(attempt)
    }
    attempt.confirmation = { state: 'claimed', idempotencyKey: request.idempotencyKey, payloadHash: request.payloadHash, confirmedByRef: request.confirmedByRef, outcome: undefined as any }
    attempt.reviewedRecovery = {
      phase: 'validated', attempts: 0, retryAt: new Date(Date.parse(request.claimedAt) + 30_000).toISOString(),
      context: { ...request.context },
    }
    return this.copy(attempt)
  }

  async finalizeConfirmation(request: Parameters<PaperAssessmentAttemptStore['finalizeConfirmation']>[0]) {
    const attempt = this.require(request.attemptRef)
    if (!attempt.confirmation || attempt.confirmation.idempotencyKey !== request.idempotencyKey || attempt.confirmation.payloadHash !== request.payloadHash) throw new LearningCoreError('idempotency_conflict', '试卷确认幂等键与已有提交冲突')
    if (attempt.reviewedRecovery && attempt.reviewedRecovery.phase !== 'micro_assessment_committed') throw new LearningCoreError('invalid_state', '试卷安全确认尚未提交')
    attempt.confirmation = { ...attempt.confirmation, state: 'confirmed', outcome: request.outcome }
    if (attempt.reviewedRecovery) attempt.reviewedRecovery = { ...attempt.reviewedRecovery, lease: undefined }
    return this.copy(attempt)
  }

  async listRecoverableReviewedConfirmations(request: Parameters<PaperAssessmentAttemptStore['listRecoverableReviewedConfirmations']>[0]) {
    return [...this.attempts.values()]
      .filter(attempt => this.recoverable(attempt, request.now))
      .slice(0, request.limit)
      .map(attempt => this.copy(attempt))
  }

  async claimReviewedRecoveryLease(request: Parameters<PaperAssessmentAttemptStore['claimReviewedRecoveryLease']>[0]) {
    const attempt = this.require(request.attemptRef)
    if (!this.recoverable(attempt, request.now)) return undefined
    const recovery = attempt.reviewedRecovery!
    attempt.reviewedRecovery = {
      ...recovery,
      attempts: recovery.attempts + 1,
      lease: { workerRef: request.workerRef, leaseUntil: request.leaseUntil },
    }
    return this.copy(attempt)
  }

  async renewReviewedRecoveryLease(request: Parameters<PaperAssessmentAttemptStore['renewReviewedRecoveryLease']>[0]) {
    const attempt = this.require(request.attemptRef)
    if (!this.ownsLiveLease(attempt, request.workerRef, request.leaseUntil, request.now)) return undefined
    attempt.reviewedRecovery = { ...attempt.reviewedRecovery!, lease: { workerRef: request.workerRef, leaseUntil: request.renewedLeaseUntil } }
    return this.copy(attempt)
  }

  async commitReviewedMicroAssessment(request: Parameters<PaperAssessmentAttemptStore['commitReviewedMicroAssessment']>[0]) {
    const attempt = this.require(request.attemptRef)
    const recovery = attempt.reviewedRecovery
    if (!recovery || recovery.phase !== 'validated' || attempt.confirmation?.state !== 'claimed'
      || attempt.confirmation.idempotencyKey !== request.idempotencyKey || attempt.confirmation.payloadHash !== request.payloadHash
      || (recovery.lease && (!request.workerRef || !request.leaseUntil || !this.ownsLiveLease(attempt, request.workerRef, request.leaseUntil, request.now)))) {
      throw new LearningCoreError('invalid_state', '试卷确认恢复状态已变化')
    }
    attempt.reviewedRecovery = {
      ...recovery,
      phase: 'micro_assessment_committed',
      microAssessment: { outcome: request.outcome, outcomeHash: request.outcomeHash, ...(request.outcomeRef ? { outcomeRef: request.outcomeRef } : {}) },
    }
    return this.copy(attempt)
  }

  async releaseReviewedPreCommit(request: Parameters<PaperAssessmentAttemptStore['releaseReviewedPreCommit']>[0]) {
    const attempt = this.require(request.attemptRef)
    if (!attempt.reviewedRecovery || attempt.reviewedRecovery.phase !== 'validated'
      || !this.ownsLiveLease(attempt, request.workerRef, request.leaseUntil, request.now)) return
    delete attempt.confirmation
    delete attempt.reviewedRecovery
  }

  async retryReviewedRecovery(request: Parameters<PaperAssessmentAttemptStore['retryReviewedRecovery']>[0]) {
    const attempt = this.require(request.attemptRef)
    if (!this.ownsLiveLease(attempt, request.workerRef, request.leaseUntil, request.now)) return
    const recovery = attempt.reviewedRecovery!
    attempt.reviewedRecovery = request.terminal || recovery.attempts >= request.maxAttempts
      ? { ...recovery, phase: 'terminal_failed', lease: undefined }
      : { ...recovery, retryAt: request.retryAt, lease: undefined }
  }

  async finalizeReviewedRecovery(request: Parameters<PaperAssessmentAttemptStore['finalizeReviewedRecovery']>[0]) {
    const attempt = this.require(request.attemptRef)
    if (!this.ownsLiveLease(attempt, request.workerRef, request.leaseUntil, request.now)
      || attempt.confirmation?.idempotencyKey !== request.idempotencyKey
      || attempt.confirmation.payloadHash !== request.payloadHash
      || attempt.reviewedRecovery?.phase !== 'micro_assessment_committed') {
      throw new LearningCoreError('invalid_state', '试卷确认恢复租约已失效')
    }
    attempt.confirmation = { ...attempt.confirmation, state: 'confirmed', outcome: attempt.reviewedRecovery.microAssessment!.outcome }
    attempt.reviewedRecovery = { ...attempt.reviewedRecovery!, lease: undefined }
    return this.copy(attempt)
  }

  private require(attemptRef: string) {
    const attempt = this.attempts.get(attemptRef)
    if (!attempt) throw new LearningCoreError('not_found', '试卷尝试不存在')
    return attempt
  }

  private copy(attempt: PaperAssessmentAttempt): PaperAssessmentAttempt {
    return JSON.parse(JSON.stringify(attempt)) as PaperAssessmentAttempt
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

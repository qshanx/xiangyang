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
      upload: { ...request.upload },
      ocr: { status: 'pending', candidates: [] },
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

  async recordReviewedSelection(request: Parameters<PaperAssessmentAttemptStore['recordReviewedSelection']>[0]) {
    const attempt = this.require(request.attemptRef)
    if (attempt.reviewedSelection) {
      if (JSON.stringify(attempt.reviewedSelection) !== JSON.stringify({
        selectionRef: request.selectionRef,
        responses: request.responses,
        knowledgePointRefs: request.knowledgePointRefs,
      })) throw new LearningCoreError('idempotency_conflict', '试卷三题选择与已有结果冲突')
      return this.copy(attempt)
    }
    if (attempt.ocr.status !== 'completed' || attempt.confirmation) {
      throw new LearningCoreError('invalid_state', '试卷当前不能选择题目')
    }
    attempt.reviewedSelection = {
      selectionRef: request.selectionRef,
      responses: request.responses.map(response => ({ ...response })),
      knowledgePointRefs: [...request.knowledgePointRefs],
    }
    return this.copy(attempt)
  }

  async claimConfirmation(request: Parameters<PaperAssessmentAttemptStore['claimConfirmation']>[0]) {
    const attempt = this.require(request.attemptRef)
    if (attempt.confirmation) {
      if (attempt.confirmation.idempotencyKey !== request.idempotencyKey || attempt.confirmation.payloadHash !== request.payloadHash) {
        throw new LearningCoreError('idempotency_conflict', '试卷确认幂等键与已有提交冲突')
      }
      return this.copy(attempt)
    }
    attempt.confirmation = { state: 'claimed', idempotencyKey: request.idempotencyKey, payloadHash: request.payloadHash, confirmedByRef: request.confirmedByRef, outcome: undefined as any }
    return this.copy(attempt)
  }

  async finalizeConfirmation(request: Parameters<PaperAssessmentAttemptStore['finalizeConfirmation']>[0]) {
    const attempt = this.require(request.attemptRef)
    if (!attempt.confirmation || attempt.confirmation.idempotencyKey !== request.idempotencyKey || attempt.confirmation.payloadHash !== request.payloadHash) throw new LearningCoreError('idempotency_conflict', '试卷确认幂等键与已有提交冲突')
    attempt.confirmation = { ...attempt.confirmation, state: 'confirmed', outcome: request.outcome }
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
}

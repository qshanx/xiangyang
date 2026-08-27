import { createHash } from 'node:crypto'
import {
  LearningCoreError,
  type ConfirmPaperAssessmentCommand,
  type MicroAssessmentOutcome,
  type PaperAssessmentOutcome,
  type PaperAssessmentPreparation,
  type PreparePaperAssessmentCommand,
} from '../public/v1'
import type {
  PaperAssessmentAccess,
  PaperAssessmentAttempt,
  PaperAssessmentAttemptStore,
  PaperAssessmentOcrPort,
  PaperAssessmentUploadPort,
} from './ports'
import { isCanonicalNumericLearningRef } from './canonical-learning-ref'
import type { MicroAssessmentHandler } from './micro-assessment-handler'

/** Owns non-evidence intake; confirmed answers use the existing micro-test chain. */
export class PaperAssessmentHandler {
  constructor(
    private readonly attempts: PaperAssessmentAttemptStore,
    private readonly ocr: PaperAssessmentOcrPort,
    private readonly microAssessment: MicroAssessmentHandler,
    private readonly access?: PaperAssessmentAccess,
    private readonly uploads?: PaperAssessmentUploadPort,
  ) {}

  async prepare(command: PreparePaperAssessmentCommand): Promise<PaperAssessmentPreparation> {
    try {
      this.validatePrepare(command)
      const authorizationScope = await this.authorize(command.actor, command.learnerRef, command.unitRef)
      if (!await this.uploads?.verify({ storageKey: command.upload.storageKey, contentHash: command.upload.contentHash })) throw new LearningCoreError('invalid_command', '试卷文件校验失败')
      const started = await this.attempts.begin({
        operatorRef: command.actor.actorId,
        learnerRef: command.learnerRef,
        unitRef: command.unitRef,
        source: command.source,
        authorizationScope,
        upload: command.upload,
        idempotencyKey: command.context.idempotencyKey,
        payloadHash: this.hash({ learnerRef: command.learnerRef, unitRef: command.unitRef, source: command.source, contentHash: command.upload.contentHash }),
      })
      if (started.replayed || started.attempt.ocr.status !== 'pending') return this.toPreparation(started.attempt)
      try {
        const recognized = await this.ocr.recognize(command.upload)
        const attempt = recognized.status === 'completed'
          ? await this.attempts.completeOcr({ attemptRef: started.attempt.attemptRef, candidates: this.validCandidates(recognized.candidates || []) })
          : await this.attempts.failOcr({ attemptRef: started.attempt.attemptRef })
        return this.toPreparation(attempt)
      } catch {
        return this.toPreparation(await this.attempts.failOcr({ attemptRef: started.attempt.attemptRef }))
      }
    } finally {
      if (this.uploads) await this.uploads.cleanup({ storageKey: command.upload.storageKey }).catch(() => undefined)
    }
  }

  async confirm(command: ConfirmPaperAssessmentCommand): Promise<PaperAssessmentOutcome> {
    this.validateConfirm(command)
    const attempt = await this.attempts.find(command.attemptRef)
    if (!attempt) throw new LearningCoreError('not_found', '试卷尝试不存在')
    await this.authorize(command.actor, attempt.learnerRef, attempt.unitRef)
    if (attempt.ocr.status !== 'completed') throw new LearningCoreError('invalid_state', '试卷识别失败，无法确认提交')
    const payloadHash = this.hash({ attemptRef: command.attemptRef, responses: command.responses, confirmedByRef: command.actor.actorId })
    const claimed = await this.attempts.claimConfirmation({ attemptRef: attempt.attemptRef, idempotencyKey: command.context.idempotencyKey, payloadHash, confirmedByRef: command.actor.actorId })
    if (claimed.confirmation?.idempotencyKey !== command.context.idempotencyKey
      || claimed.confirmation.payloadHash !== payloadHash
      || claimed.confirmation.confirmedByRef !== command.actor.actorId) {
      throw new LearningCoreError('idempotency_conflict', '试卷确认幂等键与已有提交冲突')
    }
    if (claimed.confirmation?.state === 'confirmed') {
      if (!claimed.confirmation.outcome) throw new LearningCoreError('invalid_state', '试卷确认状态不完整')
      return this.toOutcome(claimed, claimed.confirmation.outcome)
    }
    const outcome = await this.microAssessment.execute({
      type: 'submit_micro_assessment',
      actor: { actorId: attempt.learnerRef, role: 'student' },
      context: { ...command.context, idempotencyKey: `paper-assessment:${attempt.attemptRef}` },
      unitRef: attempt.unitRef,
      assessmentRef: attempt.attemptRef,
      contentRefs: [attempt.unitRef],
      knowledgePointRefs: [],
      responses: command.responses,
    })
    return this.toOutcome(await this.attempts.finalizeConfirmation({
      attemptRef: attempt.attemptRef,
      idempotencyKey: command.context.idempotencyKey,
      payloadHash,
      outcome,
    }), outcome)
  }

  private async authorize(actor: PreparePaperAssessmentCommand['actor'], learnerRef: string, unitRef: string): Promise<'self' | 'teacher_class'> {
    if (actor.role === 'student') {
      if (await this.access?.authorizeStudent({ actorRef: actor.actorId, learnerRef, unitRef }) === 'self') return 'self'
      throw new LearningCoreError('forbidden', '学生无权提交该课时试卷')
    }
    if (actor.role !== 'teacher') throw new LearningCoreError('forbidden', '仅学生本人或授权教师可上传、确认试卷')
    const scope = await this.access?.authorize({ actorRef: actor.actorId, learnerRef })
    if (scope !== 'teacher_class') throw new LearningCoreError('forbidden', '无权代学生上传或确认试卷')
    return scope
  }

  private validatePrepare(command: PreparePaperAssessmentCommand): void {
    if (!isCanonicalNumericLearningRef(command.learnerRef, 'student') || !isCanonicalNumericLearningRef(command.unitRef, 'lesson')
      || !command.upload.storageKey.trim() || !command.upload.fileName.trim() || !command.upload.mimeType.trim() || !/^[a-f0-9]{64}$/.test(command.upload.contentHash) || !command.context.idempotencyKey.trim()) {
      throw new LearningCoreError('invalid_command', '试卷上传请求格式错误')
    }
    if (command.actor.role === 'student') {
      if (command.actor.actorId !== command.learnerRef || command.source !== 'student_self_upload') throw new LearningCoreError('forbidden', '学生只能上传自己的试卷')
      return
    }
    if (command.actor.role !== 'teacher' || !isCanonicalNumericLearningRef(command.actor.actorId, 'teacher') || command.source !== 'teacher_collected_upload') {
      throw new LearningCoreError('forbidden', '仅学生本人或授权教师可上传试卷')
    }
  }

  private validateConfirm(command: ConfirmPaperAssessmentCommand): void {
    if (!isCanonicalNumericLearningRef(command.attemptRef, 'paper-assessment') || !command.context.idempotencyKey.trim()
      || command.responses.length !== 3 || command.responses.some(response => !isCanonicalNumericLearningRef(response.questionRef, 'question'))
      || new Set(command.responses.map(response => response.questionRef)).size !== command.responses.length) {
      throw new LearningCoreError('invalid_command', '试卷确认请求格式错误')
    }
  }

  private validCandidates(candidates: Array<{ candidateRef: string; text: string; confidence?: number; page?: number }>) {
    return candidates.filter(candidate => /^ocr-candidate:[1-9]\d*$/.test(candidate.candidateRef) && candidate.text.trim().length > 0
      && (candidate.confidence === undefined || (candidate.confidence >= 0 && candidate.confidence <= 1)))
  }

  private toPreparation(attempt: PaperAssessmentAttempt): PaperAssessmentPreparation {
    return {
      attemptRef: attempt.attemptRef, learnerRef: attempt.learnerRef, unitRef: attempt.unitRef, source: attempt.source,
      authorizationScope: attempt.authorizationScope,
      ocr: { status: attempt.ocr.status, candidates: attempt.ocr.status === 'completed' ? attempt.ocr.candidates : [], confirmationRequired: true },
    }
  }

  private toOutcome(attempt: PaperAssessmentAttempt, outcome: MicroAssessmentOutcome): PaperAssessmentOutcome {
    return { ...outcome, attemptRef: attempt.attemptRef, learnerRef: attempt.learnerRef, operatorRef: attempt.operatorRef, confirmedByRef: attempt.confirmation?.confirmedByRef || attempt.operatorRef, source: attempt.source, authorizationScope: attempt.authorizationScope }
  }

  private hash(value: unknown): string {
    return createHash('sha256').update(JSON.stringify(value)).digest('hex')
  }
}

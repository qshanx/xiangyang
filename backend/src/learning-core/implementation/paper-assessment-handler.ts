import { createHash } from 'node:crypto'
import {
  LearningCoreError,
  type ConfirmPaperAssessmentCommand,
  type ConfirmReviewedPaperAssessmentCommand,
  type MicroAssessmentOutcome,
  type PaperAssessmentOutcome,
  type PaperAssessmentPreparation,
  type PaperAssessmentProjection,
  type PaperAssessmentQuery,
  type PreparePaperAssessmentCommand,
  type ReviewPaperAssessmentCandidateCommand,
  type PaperAssessmentCandidateReview,
  type SelectReviewedPaperAssessmentCommand,
} from '../public/v1'
import type {
  PaperAssessmentAccess,
  PaperAssessmentAttempt,
  PaperAssessmentAttemptStore,
  PaperAssessmentOcrPort,
  PaperQuestionSuggestionResolver,
  PaperQuestionSelectionResolver,
  PaperAssessmentUploadPort,
  PaperSelectionGrader,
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
    private readonly questionSuggestions?: PaperQuestionSuggestionResolver,
    private readonly questionSelection?: PaperQuestionSelectionResolver,
    private readonly selectionGrader?: PaperSelectionGrader,
    private readonly clock: () => string = () => new Date().toISOString(),
  ) {}

  async prepare(command: PreparePaperAssessmentCommand): Promise<PaperAssessmentPreparation> {
    try {
      this.validatePrepare(command)
      const authorization = await this.authorize(command.actor, command.learnerRef, command.unitRef, command.teacherScope, command.context)
      if (this.isLegacyUpload(command.upload) && !await this.uploads?.verify({ storageKey: command.upload.storageKey, contentHash: command.upload.contentHash })) throw new LearningCoreError('invalid_command', '试卷文件校验失败')
      const started = await this.attempts.begin({
        operatorRef: command.actor.actorId,
        learnerRef: command.learnerRef,
        unitRef: command.unitRef,
        source: command.source,
        authorizationScope: authorization.scope,
        ...(authorization.teacherScope ? { teacherScope: authorization.teacherScope } : {}),
        upload: command.upload,
        idempotencyKey: command.context.idempotencyKey,
        payloadHash: this.hash({ learnerRef: command.learnerRef, unitRef: command.unitRef, source: command.source, upload: command.upload, ...(authorization.teacherScope ? { teacherScope: authorization.teacherScope } : {}) }),
      })
      if (started.replayed || started.attempt.ocr.status !== 'pending') return this.toPreparation(started.attempt)
      try {
        const recognized = await this.ocr.recognize(this.isLegacyUpload(command.upload)
          ? { kind: 'legacy_private_upload', storageKey: command.upload.storageKey, fileName: command.upload.fileName, mimeType: command.upload.mimeType }
          : { kind: 'paper_intake_asset', learnerRef: command.learnerRef, assetRef: command.upload.assetRef, attemptRef: started.attempt.attemptRef })
        const attempt = recognized.status === 'completed'
          ? await this.attempts.completeOcr({ attemptRef: started.attempt.attemptRef, candidates: this.validCandidates(recognized.candidates || []) })
          : await this.attempts.failOcr({ attemptRef: started.attempt.attemptRef })
        return this.toPreparation(attempt)
      } catch {
        return this.toPreparation(await this.attempts.failOcr({ attemptRef: started.attempt.attemptRef }))
      }
    } finally {
      if (this.isLegacyUpload(command.upload) && this.uploads) await this.uploads.cleanup({ storageKey: command.upload.storageKey }).catch(() => undefined)
    }
  }

  async confirm(command: ConfirmPaperAssessmentCommand): Promise<PaperAssessmentOutcome> {
    this.validateConfirm(command)
    const attempt = await this.attempts.find(command.attemptRef)
    if (!attempt) throw new LearningCoreError('not_found', '试卷尝试不存在')
    await this.authorizeAttempt(command.actor, attempt, command.context)
    if (attempt.reviewedSelection) {
      throw new LearningCoreError('invalid_state', '已选择安全三题的试卷只能使用安全确认入口')
    }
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

  async selectReviewed(command: SelectReviewedPaperAssessmentCommand): Promise<{ attemptRef: string; selectionRef: string; selectedCount: 3 }> {
    this.validateReviewedSelection(command)
    const attempt = await this.requireAttempt(command)
    if (attempt.ocr.status !== 'completed' || attempt.confirmation) {
      throw new LearningCoreError('invalid_state', '试卷当前不能选择题目')
    }
    const candidateByRef = new Map(attempt.ocr.candidates.map(candidate => [candidate.candidateRef, candidate]))
    if (command.choices.some(choice => !candidateByRef.has(choice.candidateRef))) {
      throw new LearningCoreError('forbidden', '试卷选择包含不属于当前尝试的识别题')
    }
    if (!this.questionSelection) throw new LearningCoreError('dependency_unavailable', '试卷题目选择服务暂不可用')
    const fixed = await this.questionSelection.fixPaperSelection({
      requesterRef: attempt.learnerRef,
      learnerRef: attempt.learnerRef,
      lessonRef: attempt.unitRef,
      attemptRef: attempt.attemptRef,
      selectionBusinessKey: `paper-assessment:${attempt.attemptRef}`,
      choices: command.choices.map(choice => ({
        candidateRef: choice.candidateRef,
        suggestionRef: choice.suggestionRef,
        recognizedText: candidateByRef.get(choice.candidateRef)!.text,
      })),
    })
    if (fixed.items.length !== 3 || fixed.items.some((item, index) => !item.questionRef || !command.choices[index])) {
      throw new LearningCoreError('dependency_unavailable', '试卷题目匹配结果不完整')
    }
    const saved = await this.attempts.recordReviewedSelection({
      attemptRef: attempt.attemptRef,
      selectionRef: fixed.selectionRef,
      responses: fixed.items.map((item, index) => ({
        candidateRef: command.choices[index].candidateRef,
        questionRef: item.questionRef,
        answer: command.choices[index].answer.trim(),
      })),
      knowledgePointRefs: [...new Set(fixed.items.map(item => item.primaryKnowledgePointRef))],
      candidateVersion: attempt.candidateVersion,
    })
    return { attemptRef: saved.attemptRef, selectionRef: saved.reviewedSelection!.selectionRef, selectedCount: 3 }
  }

  async confirmReviewed(command: ConfirmReviewedPaperAssessmentCommand): Promise<PaperAssessmentOutcome> {
    this.validateReviewedConfirmation(command)
    const attempt = await this.requireAttempt(command)
    const selection = attempt.reviewedSelection
    if (!selection) throw new LearningCoreError('invalid_state', '请先完成三题选择')
    if (!attempt.confirmation && !this.selectionGrader) {
      throw new LearningCoreError('dependency_unavailable', '试卷题目判分服务暂不可用')
    }
    const payloadHash = this.hash({ attemptRef: attempt.attemptRef, selectionRef: selection.selectionRef, responses: selection.responses, confirmedByRef: command.actor.actorId })
    const claimed = await this.attempts.claimReviewedConfirmation({
      attemptRef: attempt.attemptRef,
      expectedCandidateVersion: attempt.candidateVersion,
      expectedReviewedSelection: selection,
      idempotencyKey: command.context.idempotencyKey,
      payloadHash,
      confirmedByRef: command.actor.actorId,
      context: command.context,
      claimedAt: this.clock(),
    })
    if (claimed.confirmation?.idempotencyKey !== command.context.idempotencyKey
      || claimed.confirmation.payloadHash !== payloadHash
      || claimed.confirmation.confirmedByRef !== command.actor.actorId) {
      throw new LearningCoreError('idempotency_conflict', '试卷确认幂等键与已有提交冲突')
    }
    if (claimed.confirmation.state === 'confirmed') {
      if (!claimed.confirmation.outcome) throw new LearningCoreError('invalid_state', '试卷确认状态不完整')
      return this.toOutcome(claimed, claimed.confirmation.outcome)
    }
    if (claimed.reviewedRecovery?.phase === 'terminal_failed') {
      throw new LearningCoreError('invalid_state', '试卷安全确认恢复已终止，请重新选择后提交')
    }
    if (claimed.reviewedRecovery?.phase === 'micro_assessment_committed') {
      const outcome = claimed.reviewedRecovery.microAssessment?.outcome
      if (!outcome) throw new LearningCoreError('invalid_state', '试卷安全确认恢复结果不完整')
      return this.toOutcome(await this.attempts.finalizeConfirmation({
        attemptRef: attempt.attemptRef,
        idempotencyKey: command.context.idempotencyKey,
        payloadHash,
        outcome,
      }), outcome)
    }
    if (!this.selectionGrader) throw new LearningCoreError('dependency_unavailable', '试卷题目判分服务暂不可用')
    const outcome = await this.executeClaimedReviewedConfirmation(claimed, command.context)
    const committed = await this.attempts.commitReviewedMicroAssessment({
      attemptRef: attempt.attemptRef,
      idempotencyKey: command.context.idempotencyKey,
      payloadHash,
      outcome,
      outcomeHash: this.hash(outcome),
      ...(outcome.evidenceRefs[0] ? { outcomeRef: outcome.evidenceRefs[0] } : {}),
      now: this.clock(),
    })
    return this.toOutcome(await this.attempts.finalizeConfirmation({
      attemptRef: attempt.attemptRef,
      idempotencyKey: command.context.idempotencyKey,
      payloadHash,
      outcome: committed.reviewedRecovery!.microAssessment!.outcome,
    }), committed.reviewedRecovery!.microAssessment!.outcome)
  }

  private async executeClaimedReviewedConfirmation(attempt: PaperAssessmentAttempt, context: ConfirmReviewedPaperAssessmentCommand['context']): Promise<MicroAssessmentOutcome> {
    const selection = attempt.reviewedSelection
    if (!selection || !this.selectionGrader) throw new LearningCoreError('dependency_unavailable', '试卷题目判分服务暂不可用')
    let trustedGradingSnapshot: Array<{ questionRef: string; correctAnswer: string }> | undefined
    const outcome = await this.microAssessment.executeWithGrader({
      type: 'submit_micro_assessment',
      actor: { actorId: attempt.learnerRef, role: 'student' },
      context: { ...context, idempotencyKey: `paper-assessment-reviewed:${attempt.attemptRef}` },
      unitRef: attempt.unitRef,
      assessmentRef: attempt.attemptRef,
      contentRefs: [attempt.unitRef],
      knowledgePointRefs: selection.knowledgePointRefs,
      responses: selection.responses.map(response => ({ questionRef: response.questionRef, answer: response.answer })),
    }, {
      grade: async ({ responses }) => ({
        items: (await this.selectionGrader!.grade({
          selectionRef: selection.selectionRef,
          responses: responses.map(response => ({ questionRef: response.questionRef, answer: response.answer })),
        })).map(item => {
          if (!item.correctAnswer.trim()) throw new LearningCoreError('dependency_unavailable', '试卷固定判分快照不完整')
          trustedGradingSnapshot = [...(trustedGradingSnapshot || []), { questionRef: item.questionRef, correctAnswer: item.correctAnswer }]
          return { questionRef: item.questionRef, correct: item.correct }
        }),
        knowledgePointRefs: selection.knowledgePointRefs,
      }),
    }, {
      trustedGradingSnapshot: () => trustedGradingSnapshot || [],
    })
    return outcome
  }

  async reviewCandidate(command: ReviewPaperAssessmentCandidateCommand): Promise<PaperAssessmentCandidateReview> {
    this.validateCandidateReview(command)
    const attempt = await this.requireAttempt(command)
    const text = this.normalizeCandidateText(command.text)
    const options = command.options?.map(option => ({ label: this.normalizeCandidateText(option.label), content: this.normalizeCandidateText(option.content) }))
    const answer = this.normalizeCandidateText(command.answer)
    const payloadHash = this.hash({ attemptRef: attempt.attemptRef, candidateRef: command.candidateRef, expectedCandidateVersion: command.expectedCandidateVersion, text, options: options || null, answer })
    const saved = await this.attempts.reviewCandidate({
      attemptRef: attempt.attemptRef,
      candidateRef: command.candidateRef,
      expectedCandidateVersion: command.expectedCandidateVersion,
      text,
      ...(options ? { options } : {}),
      answer,
      idempotencyKey: command.context.idempotencyKey,
      payloadHash,
    })
    const receipt = saved.candidateReviewReceipts?.find(item => item.idempotencyKey === command.context.idempotencyKey)
    if (!receipt || receipt.payloadHash !== payloadHash) throw new LearningCoreError('invalid_state', '试卷候选核对状态不完整')
    return { attemptRef: saved.attemptRef, candidateRef: receipt.candidateRef, candidateVersion: receipt.candidateVersion, selectionInvalidated: receipt.selectionInvalidated }
  }

  async read(query: PaperAssessmentQuery): Promise<PaperAssessmentProjection> {
    if ((query.actor.role !== 'student' && query.actor.role !== 'teacher') || !isCanonicalNumericLearningRef(query.actor.actorId, query.actor.role)
      || !isCanonicalNumericLearningRef(query.attemptRef, 'paper-assessment')) {
      throw new LearningCoreError('forbidden', '仅学生本人可读取试卷识别结果')
    }
    const attempt = await this.attempts.find(query.attemptRef)
    if (!attempt) throw new LearningCoreError('not_found', '试卷尝试不存在')
    await this.authorizeAttempt(query.actor, attempt, query.context)
    if (attempt.confirmation?.state === 'confirmed') {
      return {
        view: 'paper_assessment',
        attemptRef: attempt.attemptRef,
        unitRef: attempt.unitRef,
        candidateVersion: attempt.candidateVersion,
        state: 'confirmed',
        candidates: [],
      }
    }
    const candidates = attempt.ocr.status === 'completed'
      ? await Promise.all(attempt.ocr.candidates.map(async candidate => ({
        candidateRef: candidate.candidateRef,
        text: candidate.text,
        clarity: this.clarity(candidate.confidence),
        ...(candidate.page === undefined ? {} : { page: candidate.page }),
        ...(candidate.options ? { options: candidate.options.map(option => ({ ...option })) } : {}),
        ...(candidate.answer ? { answer: candidate.answer } : {}),
        suggestions: await this.suggest(attempt, candidate),
      })))
      : []
    return {
      view: 'paper_assessment',
      attemptRef: attempt.attemptRef,
      unitRef: attempt.unitRef,
      candidateVersion: attempt.candidateVersion,
      state: attempt.confirmation?.state === 'confirmed'
        ? 'confirmed'
        : attempt.ocr.status === 'pending'
          ? 'ocr_pending'
          : attempt.ocr.status === 'failed'
            ? 'ocr_failed'
          : 'review_required',
      ...(attempt.confirmation?.state === 'claimed' && attempt.reviewedRecovery
        ? { recovery: {
          state: attempt.reviewedRecovery.lease
            ? 'processing' as const
            : attempt.reviewedRecovery.phase === 'terminal_failed'
              ? 'failed' as const
              : 'pending' as const,
          ...(!attempt.reviewedRecovery.lease && attempt.reviewedRecovery.phase !== 'terminal_failed' ? { retryAt: attempt.reviewedRecovery.retryAt } : {}),
        } }
        : {}),
      candidates,
    }
  }

  private async authorize(actor: PreparePaperAssessmentCommand['actor'], learnerRef: string, unitRef: string, teacherScope: PreparePaperAssessmentCommand['teacherScope'] | undefined, context: Pick<CommandContext, 'requestId' | 'correlationId' | 'occurredAt'>): Promise<{ scope: 'self' | 'teacher_class'; teacherScope?: NonNullable<PaperAssessmentAttempt['teacherScope']> }> {
    if (actor.role === 'student') {
      if (await this.access?.authorizeStudent({ actorRef: actor.actorId, learnerRef, unitRef }) === 'self') return { scope: 'self' }
      throw new LearningCoreError('forbidden', '学生无权提交该课时试卷')
    }
    if (actor.role !== 'teacher') throw new LearningCoreError('forbidden', '仅学生本人或授权教师可上传、确认试卷')
    if (teacherScope) {
      if (!isCanonicalNumericLearningRef(teacherScope.classRef, 'class')) throw new LearningCoreError('forbidden', '教师试卷班级范围无效')
      const resolved = await this.access?.authorizeTeacher?.({ actorRef: actor.actorId, learnerRef, unitRef, classRef: teacherScope.classRef, context })
      if (!resolved) throw new LearningCoreError('forbidden', '无权代学生上传或确认试卷')
      return { scope: 'teacher_class', teacherScope: resolved }
    }
    if (await this.access?.authorize?.({ actorRef: actor.actorId, learnerRef }) === 'teacher_class') return { scope: 'teacher_class' }
    throw new LearningCoreError('forbidden', '无权代学生上传或确认试卷')
  }

  private validatePrepare(command: PreparePaperAssessmentCommand): void {
    if (!isCanonicalNumericLearningRef(command.learnerRef, 'student') || !isCanonicalNumericLearningRef(command.unitRef, 'lesson')
      || !this.validUpload(command.upload) || !command.context.idempotencyKey.trim()) {
      throw new LearningCoreError('invalid_command', '试卷上传请求格式错误')
    }
    if (command.actor.role === 'student') {
      if (command.actor.actorId !== command.learnerRef || command.source !== 'student_self_upload' || this.isLegacyUpload(command.upload)) throw new LearningCoreError('forbidden', '学生只能上传自己的试卷')
      return
    }
    if (command.actor.role !== 'teacher' || !isCanonicalNumericLearningRef(command.actor.actorId, 'teacher') || command.source !== 'teacher_collected_upload'
      || (!this.isLegacyUpload(command.upload) && !command.teacherScope)) {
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

  private validateReviewedSelection(command: SelectReviewedPaperAssessmentCommand): void {
    if ((command.actor.role !== 'student' && command.actor.role !== 'teacher') || !isCanonicalNumericLearningRef(command.actor.actorId, command.actor.role)
      || !isCanonicalNumericLearningRef(command.attemptRef, 'paper-assessment') || !command.context.idempotencyKey.trim()
      || command.choices.length !== 3 || new Set(command.choices.map(choice => choice.candidateRef)).size !== 3
      || command.choices.some(choice => !/^ocr-candidate:[1-9]\d*$/.test(choice.candidateRef)
        || !/^paper-question-suggestion:[a-f0-9]{40}$/.test(choice.suggestionRef)
        || !choice.answer.trim() || this.codePointLength(choice.answer) > 4000)) {
      throw new LearningCoreError('invalid_command', '试卷三题选择请求格式错误')
    }
  }

  private validateReviewedConfirmation(command: ConfirmReviewedPaperAssessmentCommand): void {
    if ((command.actor.role !== 'student' && command.actor.role !== 'teacher') || !isCanonicalNumericLearningRef(command.actor.actorId, command.actor.role)
      || !isCanonicalNumericLearningRef(command.attemptRef, 'paper-assessment') || !command.context.idempotencyKey.trim()) {
      throw new LearningCoreError('invalid_command', '试卷安全确认请求格式错误')
    }
  }

  private validateCandidateReview(command: ReviewPaperAssessmentCandidateCommand): void {
    if ((command.actor.role !== 'student' && command.actor.role !== 'teacher') || !isCanonicalNumericLearningRef(command.actor.actorId, command.actor.role)
      || !isCanonicalNumericLearningRef(command.attemptRef, 'paper-assessment')
      || !/^ocr-candidate:[1-9]\d*$/.test(command.candidateRef)
      || !Number.isSafeInteger(command.expectedCandidateVersion) || command.expectedCandidateVersion < 1
      || !command.context.idempotencyKey.trim() || !this.boundedText(command.text, 4000) || !this.boundedText(command.answer, 4000)
      || (command.options !== undefined && (!Array.isArray(command.options) || command.options.length < 2 || command.options.length > 8
        || command.options.some(option => !this.boundedText(option?.label, 10) || !this.boundedText(option?.content, 4000))))) {
      throw new LearningCoreError('invalid_command', '试卷候选核对请求格式错误')
    }
  }

  private async requireAttempt(command: SelectReviewedPaperAssessmentCommand | ConfirmReviewedPaperAssessmentCommand | ReviewPaperAssessmentCandidateCommand): Promise<PaperAssessmentAttempt> {
    const attempt = await this.attempts.find(command.attemptRef)
    if (!attempt) throw new LearningCoreError('not_found', '试卷尝试不存在')
    await this.authorizeAttempt(command.actor, attempt, command.context)
    return attempt
  }

  private async authorizeAttempt(actor: PreparePaperAssessmentCommand['actor'], attempt: PaperAssessmentAttempt, context: Pick<CommandContext, 'requestId' | 'correlationId' | 'occurredAt'>) {
    if (actor.role === 'student') {
      if (attempt.learnerRef !== actor.actorId) throw new LearningCoreError('forbidden', '学生只能操作自己的试卷')
      await this.authorize(actor, attempt.learnerRef, attempt.unitRef, undefined, context)
      return
    }
    if (actor.role !== 'teacher') throw new LearningCoreError('forbidden', '仅原代收教师可继续未确认试卷')
    if (!attempt.teacherScope) {
      if (attempt.operatorRef !== actor.actorId) throw new LearningCoreError('forbidden', '仅原代收教师可继续未确认试卷')
      await this.authorize(actor, attempt.learnerRef, attempt.unitRef, undefined, context)
      return
    }
    if (attempt.operatorRef !== actor.actorId) throw new LearningCoreError('forbidden', '仅原代收教师可继续未确认试卷')
    const current = await this.authorize(actor, attempt.learnerRef, attempt.unitRef, { classRef: attempt.teacherScope.classRef }, context)
    if (current.scope !== 'teacher_class' || !current.teacherScope || current.teacherScope.teachingScopeRef !== attempt.teacherScope.teachingScopeRef || current.teacherScope.teachingScopeVersion !== attempt.teacherScope.teachingScopeVersion) {
      throw new LearningCoreError('forbidden', '教师试卷教学范围已失效')
    }
  }

  private validCandidates(candidates: Array<{ candidateRef: string; text: string; confidence?: number; page?: number }>) {
    if (candidates.length > 100) throw new LearningCoreError('invalid_state', '试卷识别结果过大')
    if (candidates.some(candidate => !/^ocr-candidate:[1-9]\d*$/.test(candidate.candidateRef)
      || !candidate.text.trim() || this.codePointLength(candidate.text) > 4000
      || (candidate.confidence !== undefined && (!Number.isFinite(candidate.confidence) || candidate.confidence < 0 || candidate.confidence > 1))
      || (candidate.page !== undefined && (!Number.isSafeInteger(candidate.page) || candidate.page < 1)))
      || new Set(candidates.map(candidate => candidate.candidateRef)).size !== candidates.length) {
      throw new LearningCoreError('invalid_state', '试卷识别结果无效')
    }
    return candidates.map(candidate => ({ ...candidate }))
  }

  private toPreparation(attempt: PaperAssessmentAttempt): PaperAssessmentPreparation {
    return {
      attemptRef: attempt.attemptRef, learnerRef: attempt.learnerRef, unitRef: attempt.unitRef, source: attempt.source,
      authorizationScope: attempt.authorizationScope,
      ocr: {
        status: attempt.ocr.status,
        candidates: attempt.ocr.status === 'completed'
          ? attempt.ocr.candidates.map(candidate => ({
            candidateRef: candidate.candidateRef,
            text: candidate.text,
            clarity: this.clarity(candidate.confidence),
            ...(candidate.page === undefined ? {} : { page: candidate.page }),
          }))
          : [],
        confirmationRequired: true,
      },
    }
  }

  private toOutcome(attempt: PaperAssessmentAttempt, outcome: MicroAssessmentOutcome): PaperAssessmentOutcome {
    return { ...outcome, attemptRef: attempt.attemptRef, learnerRef: attempt.learnerRef, operatorRef: attempt.operatorRef, confirmedByRef: attempt.confirmation?.confirmedByRef || attempt.operatorRef, source: attempt.source, authorizationScope: attempt.authorizationScope }
  }

  private hash(value: unknown): string {
    return createHash('sha256').update(JSON.stringify(value)).digest('hex')
  }

  private isLegacyUpload(upload: PreparePaperAssessmentCommand['upload']): upload is { storageKey: string; fileName: string; mimeType: string; contentHash: string } {
    return 'storageKey' in upload
  }

  private validUpload(upload: PreparePaperAssessmentCommand['upload']) {
    return this.isLegacyUpload(upload)
      ? Boolean(upload.storageKey.trim() && upload.fileName.trim() && upload.mimeType.trim() && /^[a-f0-9]{64}$/.test(upload.contentHash))
      : /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(upload.assetRef)
  }

  private clarity(confidence: number | undefined): 'clear' | 'needs_review' {
    return confidence !== undefined && confidence >= 0.9 ? 'clear' : 'needs_review'
  }

  private codePointLength(value: string) { return Array.from(value).length }

  private normalizeCandidateText(value: string) { return value.normalize('NFKC').replace(/\s+/gu, ' ').trim() }
  private boundedText(value: unknown, max: number) { return typeof value === 'string' && this.normalizeCandidateText(value).length > 0 && this.codePointLength(this.normalizeCandidateText(value)) <= max }

  private async suggest(attempt: PaperAssessmentAttempt, candidate: PaperAssessmentAttempt['ocr']['candidates'][number]) {
    if (!this.questionSuggestions) throw new LearningCoreError('dependency_unavailable', '试卷题目匹配服务暂不可用')
    return this.questionSuggestions.suggestForPaperCandidate({
      requesterRef: attempt.learnerRef,
      learnerRef: attempt.learnerRef,
      lessonRef: attempt.unitRef,
      candidateRef: candidate.candidateRef,
      recognizedText: candidate.text,
      limit: 5,
    })
  }
}

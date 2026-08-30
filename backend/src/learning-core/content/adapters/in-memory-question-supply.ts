import { createHash } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'
import type {
  PaperQuestionSuggestion,
  PaperQuestionSuggestionRequest,
  QuestionSupply,
  ReviewedQuestionLessonAvailability,
  ReviewedQuestionPresentation,
  ReviewedQuestionSelectionRequest,
  ReviewedQuestionSupplyResult,
} from '../public/v1/question-supply.interface'
import type { FixPaperQuestionSelectionRequest, FixedPaperQuestionSelection, PaperQuestionSelectionOwner } from '../implementation/paper-question-selection-owner'
import type { QuestionReviewOutcome, QuestionReviewOwner, ReviewQuestionCommand } from '../implementation/question-review-owner'
import type { ReviewedWholePaperQuestionMatchRequest, ReviewedWholePaperQuestionSnapshotOwner } from '../implementation/reviewed-whole-paper-question-snapshot-owner'

export type InMemoryReviewedQuestion = Omit<ReviewedQuestionPresentation, 'snapshotRef' | 'snapshotHash'> & {
  correctAnswer: string
  analysis: string
  origin: string
  reviewStatus: 'pending_review' | 'approved' | 'rejected' | 'retired'
  reviewVersion: number
}

type StoredSelection = { fingerprint: string; result: Extract<ReviewedQuestionSupplyResult, { status: 'ready' }> }

/** Deterministic adapter for contract tests; it intentionally never returns answers. */
export class InMemoryQuestionSupply implements QuestionSupply, PaperQuestionSelectionOwner, ReviewedWholePaperQuestionSnapshotOwner {
  private readonly selections = new Map<string, StoredSelection>()

  constructor(private readonly questions: InMemoryReviewedQuestion[]) {}

  async select(request: ReviewedQuestionSelectionRequest): Promise<ReviewedQuestionSupplyResult> {
    this.validateSelect(request)
    const key = `${request.learnerRef}:${request.selectionBusinessKey}`
    const fingerprint = this.hash(request)
    const existing = this.selections.get(key)
    if (existing) {
      if (existing.fingerprint !== fingerprint) throw new LearningCoreError('idempotency_conflict', '题目选择幂等键与已有请求冲突')
      return existing.result
    }
    const excluded = new Set(request.excludeQuestionRefs || [])
    const candidates = this.questions
      .filter(question => this.isUsable(question)
        && question.chapterRef === request.chapterRef
        && question.primaryKnowledgePointRef === request.knowledgePointRef
        && !excluded.has(question.questionRef))
      .sort((left, right) => Math.abs(left.difficulty - request.targetDifficulty) - Math.abs(right.difficulty - request.targetDifficulty)
        || this.id(left.questionRef) - this.id(right.questionRef))
    if (candidates.length < request.count) return { status: 'insufficient', required: request.count, available: candidates.length }
    const result = {
      status: 'ready' as const,
      selectionRef: `question-selection:${this.selections.size + 1}`,
      policyVersion: 'reviewed-question-selection.v1' as const,
      items: candidates.slice(0, request.count).map(question => this.presentation(question)),
    }
    this.selections.set(key, { fingerprint, result })
    return result
  }

  async suggestForPaperCandidate(request: PaperQuestionSuggestionRequest): Promise<PaperQuestionSuggestion[]> {
    this.validatePaperSuggestion(request)
    const recognized = this.normalize(request.recognizedText)
    return this.questions
      .filter(question => this.isUsable(question)
        && this.id(question.chapterRef) === this.id(request.lessonRef)
        && this.normalize(question.stem) === recognized)
      .sort((left, right) => this.id(left.questionRef) - this.id(right.questionRef))
      .slice(0, request.limit)
      .map(question => ({
        suggestionRef: `paper-question-suggestion:${this.hash({ lessonRef: request.lessonRef, candidateRef: request.candidateRef, questionRef: question.questionRef, reviewVersion: question.reviewVersion }).slice(0, 40)}`,
        sourceLabel: question.sourceLabel,
        type: question.type,
        stem: question.stem,
        options: question.options.map(option => ({ label: option.label, content: option.content })),
      }))
  }

  async countAvailableForLessons(request: { lessonRefs: string[] }): Promise<ReviewedQuestionLessonAvailability[]> {
    if (!Array.isArray(request?.lessonRefs) || request.lessonRefs.length > 500 || request.lessonRefs.some(ref => !/^lesson:[1-9]\d*$/.test(ref)) || new Set(request.lessonRefs).size !== request.lessonRefs.length) {
      throw new LearningCoreError('invalid_command', '题目可用数量请求格式错误')
    }
    return request.lessonRefs.map(lessonRef => ({
      lessonRef,
      availableQuestionCount: this.questions.filter(question => this.isUsable(question) && this.id(question.chapterRef) === this.id(lessonRef)).length,
    }))
  }

  async matchReviewedWholePaperQuestion(request: ReviewedWholePaperQuestionMatchRequest) {
    if (!/^teacher:[1-9]\d*$/.test(request?.teacherRef || '') || !/^student:[1-9]\d*$/.test(request?.learnerRef || '')
      || !/^class:[1-9]\d*$/.test(request?.classRef || '') || !/^course:[1-9]\d*$/.test(request?.courseRef || '')
      || !/^course-content-binding:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(request?.bindingRef || '')
      || !/^lesson:[1-9]\d*$/.test(request?.lessonRef || '') || !this.bounded(request.questionText, 20_000) || !this.bounded(request.studentAnswer, 4_000)) {
      throw new LearningCoreError('invalid_command', '整卷题目匹配请求格式错误')
    }
    const candidates = this.questions.filter(question => this.isUsable(question)
      && this.id(question.chapterRef) === this.id(request.lessonRef)
      && this.normalize(question.stem) === this.normalize(request.questionText))
    if (candidates.length !== 1) return { kind: 'unmatched' as const }
    const question = candidates[0]
    const presentation = this.presentation(question)
    return {
      kind: 'matched' as const, questionRef: question.questionRef as `question:${number}`,
      snapshotRef: presentation.snapshotRef as `question-snapshot:${number}:${number}`,
      snapshotVersion: question.reviewVersion, snapshotHash: presentation.snapshotHash,
      answerRuleHash: this.hash({ policyVersion: 'reviewed-whole-paper-answer-rule.v1', questionRef: question.questionRef, snapshotVersion: question.reviewVersion, correctAnswer: this.normalize(question.correctAnswer) }),
      lessonRef: request.lessonRef, knowledgePointRef: question.primaryKnowledgePointRef as `knowledge-point:${number}`,
      answerIsCorrect: this.normalize(question.correctAnswer) === this.normalize(request.studentAnswer),
    }
  }

  async fixPaperSelection(request: FixPaperQuestionSelectionRequest): Promise<FixedPaperQuestionSelection> {
    this.validatePaperSelection(request)
    const key = `${request.learnerRef}:${request.selectionBusinessKey}`
    const fingerprint = this.hash(request)
    const existing = this.selections.get(key)
    if (existing) {
      if (existing.fingerprint !== fingerprint) throw new LearningCoreError('idempotency_conflict', '试卷题目选择已变化')
      if (existing.result.status !== 'ready') throw new LearningCoreError('invalid_state', '试卷题目选择不完整')
      return { selectionRef: existing.result.selectionRef, items: existing.result.items }
    }
    const items = request.choices.map(choice => {
      const question = this.questions.find(item => this.isUsable(item) && this.id(item.chapterRef) === this.id(request.lessonRef)
        && this.normalize(item.stem) === this.normalize(choice.recognizedText)
        && `paper-question-suggestion:${this.hash({ lessonRef: request.lessonRef, candidateRef: choice.candidateRef, questionRef: item.questionRef, reviewVersion: item.reviewVersion }).slice(0, 40)}` === choice.suggestionRef)
      if (!question) throw new LearningCoreError('invalid_state', '试卷题目建议已失效')
      return this.presentation(question)
    })
    if (new Set(items.map(item => item.questionRef)).size !== 3) throw new LearningCoreError('invalid_command', '试卷题目不能重复')
    const result = { status: 'ready' as const, selectionRef: `question-selection:${this.hash({ learnerRef: request.learnerRef, businessKey: request.selectionBusinessKey }).slice(0, 40)}`, policyVersion: 'reviewed-question-selection.v1' as const, items }
    this.selections.set(key, { fingerprint, result })
    return { selectionRef: result.selectionRef, items }
  }

  private isUsable(question: InMemoryReviewedQuestion) {
    const objective = ['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank'].includes(question.type)
    return question.reviewStatus === 'approved' && objective && [1, 2, 3].includes(question.difficulty)
      && question.stem.trim().length > 0 && question.correctAnswer.trim().length > 0 && question.analysis.trim().length > 0 && question.origin.trim().length > 0 && question.sourceLabel.trim().length > 0
      && (question.type === 'fill_blank'
        ? question.options.length === 0
        : question.options.length >= 2 && question.options.every(option => option.label.trim() && option.content.trim()) && question.options.some(option => option.label === question.correctAnswer || option.content === question.correctAnswer))
  }

  private presentation(question: InMemoryReviewedQuestion): ReviewedQuestionPresentation {
    const snapshotHash = this.hash(question)
    return { questionRef: question.questionRef, snapshotRef: `question-snapshot:${this.id(question.questionRef)}:${question.reviewVersion}`, snapshotHash, chapterRef: question.chapterRef, primaryKnowledgePointRef: question.primaryKnowledgePointRef, sourceLabel: question.sourceLabel, type: question.type, difficulty: question.difficulty, stem: question.stem, options: question.options.map(option => ({ label: option.label, content: option.content })) }
  }

  private validateSelect(request: ReviewedQuestionSelectionRequest) {
    const requesterIsStudent = /^student:[1-9]\d*$/.test(request.requesterRef) && request.requesterRef === request.learnerRef
    if (!requesterIsStudent || !/^chapter:[1-9]\d*$/.test(request.chapterRef) || !/^knowledge-point:[1-9]\d*$/.test(request.knowledgePointRef)
      || ![1, 2, 3].includes(request.targetDifficulty) || !Number.isSafeInteger(request.count) || request.count < 1 || request.count > 8
      || !['targeted_practice', 'paper_assessment'].includes(request.purpose) || !this.bounded(request.selectionBusinessKey, 160) || (request.excludeQuestionRefs || []).some(ref => !/^question:[1-9]\d*$/.test(ref))) throw new LearningCoreError('invalid_command', '题目选择请求格式错误')
  }

  private validatePaperSuggestion(request: PaperQuestionSuggestionRequest) {
    const requesterIsStudent = /^student:[1-9]\d*$/.test(request.requesterRef) && request.requesterRef === request.learnerRef
    if (!requesterIsStudent || !/^lesson:[1-9]\d*$/.test(request.lessonRef) || !/^ocr-candidate:[1-9]\d*$/.test(request.candidateRef)
      || !this.bounded(request.recognizedText, 4000) || !Number.isSafeInteger(request.limit) || request.limit < 1 || request.limit > 5) {
      throw new LearningCoreError('invalid_command', '试卷题目匹配请求格式错误')
    }
  }
  private validatePaperSelection(request: FixPaperQuestionSelectionRequest) {
    const self = /^student:[1-9]\d*$/.test(request.requesterRef) && request.requesterRef === request.learnerRef
    if (!self || !/^lesson:[1-9]\d*$/.test(request.lessonRef) || !/^paper-assessment:[1-9]\d*$/.test(request.attemptRef)
      || !this.bounded(request.selectionBusinessKey, 160) || request.choices.length !== 3
      || new Set(request.choices.map(item => item.candidateRef)).size !== 3
      || request.choices.some(item => !/^ocr-candidate:[1-9]\d*$/.test(item.candidateRef) || !/^paper-question-suggestion:[a-f0-9]{40}$/.test(item.suggestionRef) || !this.bounded(item.recognizedText, 4000))) throw new LearningCoreError('invalid_command', '试卷题目选择请求格式错误')
  }

  private id(ref: string) { return Number(ref.slice(ref.indexOf(':') + 1)) }
  private normalize(value: string) { return value.normalize('NFKC').replace(/\s+/gu, ' ').trim().toLocaleLowerCase('zh-CN') }
  private bounded(value: unknown, max: number) { return typeof value === 'string' && value.trim().length > 0 && value.length <= max }
  private hash(value: unknown) { return createHash('sha256').update(JSON.stringify(value)).digest('hex') }
}

export class InMemoryQuestionReviewOwner implements QuestionReviewOwner {
  private readonly reviews = new Map<string, { fingerprint: string; outcome: QuestionReviewOutcome }>()
  constructor(private readonly questions: InMemoryReviewedQuestion[]) {}

  async review(command: ReviewQuestionCommand): Promise<QuestionReviewOutcome> {
    if (!/^admin:[1-9]\d*$/.test(command.actorRef) || !/^question:[1-9]\d*$/.test(command.questionRef)
      || !Number.isSafeInteger(command.expectedReviewVersion) || command.expectedReviewVersion < 0 || !['approve', 'reject', 'retire'].includes(command.decision)
      || !this.bounded(command.idempotencyKey, 160) || (command.reason !== undefined && !this.bounded(command.reason, 500))) {
      throw new LearningCoreError('invalid_command', '题目审核请求格式错误')
    }
    const receiptKey = `${command.actorRef}:${command.idempotencyKey}`
    const fingerprint = this.hash(command)
    const receipt = this.reviews.get(receiptKey)
    if (receipt) {
      if (receipt.fingerprint !== fingerprint) throw new LearningCoreError('idempotency_conflict', '题目审核幂等键与已有请求冲突')
      return receipt.outcome
    }
    const question = this.questions.find(item => item.questionRef === command.questionRef)
    if (!question) throw new LearningCoreError('not_found', '题目不存在')
    if (question.reviewVersion !== command.expectedReviewVersion) throw new LearningCoreError('invalid_state', '题目审核版本已变化')
    if (command.decision === 'approve' && !this.isCompleteObjective(question)) {
      throw new LearningCoreError('invalid_state', '题目不完整，无法审核通过')
    }
    question.reviewStatus = command.decision === 'approve' ? 'approved' : command.decision === 'reject' ? 'rejected' : 'retired'
    question.reviewVersion += 1
    const outcome = { questionRef: question.questionRef, reviewStatus: question.reviewStatus, reviewVersion: question.reviewVersion, contentHash: this.hash(question) }
    this.reviews.set(receiptKey, { fingerprint, outcome })
    return outcome
  }

  private isCompleteObjective(question: InMemoryReviewedQuestion) {
    const objective = ['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank'].includes(question.type)
    const completeOptions = question.type === 'fill_blank'
      ? question.options.length === 0
      : question.options.length >= 2 && question.options.every(option => option.label.trim() && option.content.trim()) && question.options.some(option => option.label === question.correctAnswer || option.content === question.correctAnswer)
    return objective && [1, 2, 3].includes(question.difficulty) && Boolean(question.stem.trim() && question.correctAnswer.trim() && question.analysis.trim() && question.origin.trim() && question.sourceLabel.trim() && completeOptions)
  }
  private bounded(value: unknown, max: number) { return typeof value === 'string' && value.trim().length > 0 && value.length <= max }
  private hash(value: unknown) { return createHash('sha256').update(JSON.stringify(value)).digest('hex') }
}

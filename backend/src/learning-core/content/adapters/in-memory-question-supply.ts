import { createHash } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'
import type {
  PaperQuestionSuggestion,
  PaperQuestionSuggestionRequest,
  QuestionSupply,
  ReviewedQuestionPresentation,
  ReviewedQuestionSelectionRequest,
  ReviewedQuestionSupplyResult,
} from '../public/v1/question-supply.interface'
import type { QuestionReviewOutcome, QuestionReviewOwner, ReviewQuestionCommand } from '../implementation/question-review-owner'

export type InMemoryReviewedQuestion = Omit<ReviewedQuestionPresentation, 'snapshotRef' | 'snapshotHash'> & {
  correctAnswer: string
  analysis: string
  origin: string
  reviewStatus: 'pending_review' | 'approved' | 'rejected' | 'retired'
  reviewVersion: number
}

type StoredSelection = { fingerprint: string; result: Extract<ReviewedQuestionSupplyResult, { status: 'ready' }> }

/** Deterministic adapter for contract tests; it intentionally never returns answers. */
export class InMemoryQuestionSupply implements QuestionSupply {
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

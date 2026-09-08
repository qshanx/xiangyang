import { createHash } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'
import { isCompleteReviewedQuestionContent } from '../implementation/reviewed-question-content'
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
import type { LearningAssessmentQuestionSelectionOwner } from '../implementation/learning-assessment-question-selection-owner'
import { isWrittenResponseContent } from '../implementation/written-response-content'
import type { TeacherTaskQuestionSelectionOwner } from '../implementation/teacher-task-question-selection-owner'

export type InMemoryReviewedQuestion = Omit<ReviewedQuestionPresentation, 'snapshotRef' | 'snapshotHash'> & {
  content?: unknown
  correctAnswer: string
  analysis: string
  origin: string
  reviewStatus: 'pending_review' | 'approved' | 'rejected' | 'retired'
  reviewVersion: number
}

type StoredSelection = { fingerprint: string; result: Extract<ReviewedQuestionSupplyResult, { status: 'ready' }> }
type StoredAssessmentSelection = {
  fingerprint: string
  result: Awaited<ReturnType<LearningAssessmentQuestionSelectionOwner['selectForLearningAssessment']>>
}

/** Deterministic adapter for contract tests; it intentionally never returns answers. */
export class InMemoryQuestionSupply implements QuestionSupply, PaperQuestionSelectionOwner, ReviewedWholePaperQuestionSnapshotOwner, LearningAssessmentQuestionSelectionOwner, TeacherTaskQuestionSelectionOwner {
  private readonly selections = new Map<string, StoredSelection>()
  private readonly assessmentSelections = new Map<string, StoredAssessmentSelection>()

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

  async selectForLearningAssessment(request: Parameters<LearningAssessmentQuestionSelectionOwner['selectForLearningAssessment']>[0]) {
    this.validateLearningAssessmentSelection(request)
    const key = `${request.learnerRef}:${request.selectionBusinessKey}`
    const fingerprint = this.hash(request)
    const existing = this.assessmentSelections.get(key)
    if (existing) {
      if (existing.fingerprint !== fingerprint) throw new LearningCoreError('idempotency_conflict', '课前课后测题目选择已变化')
      return existing.result
    }
    const candidates = this.questions
      .filter(question => this.isAssessmentUsable(question)
        && this.id(question.chapterRef) === this.id(request.lessonRef)
        && question.primaryKnowledgePointRef === request.knowledgePointRef)
      .sort((left, right) => Math.abs(left.difficulty - 2) - Math.abs(right.difficulty - 2) || this.id(left.questionRef) - this.id(right.questionRef))
    const selected = request.kind === 'pre_class'
      ? candidates.filter(question => this.isUsable(question)).slice(0, 3)
      : this.postClassSelection(candidates)
    const expected = request.kind === 'pre_class' ? 3 : 5
    if (selected.length !== expected) {
      throw new LearningCoreError('dependency_unavailable', request.kind === 'pre_class'
        ? '题库暂不足以生成三题课前小测'
        : '题库暂不足以生成两道选择、两道填空和一道解答题的课后测')
    }
    const result = {
      selectionRef: `learning-assessment-selection:${this.hash({ request, questions: selected.map(item => [item.questionRef, item.reviewVersion]) }).slice(0, 40)}`,
      items: selected.map(question => this.presentation(question)),
      gradingSnapshot: selected.map(question => question.type === 'written_response'
        ? { questionRef: question.questionRef, kind: 'written_response' as const, correctAnswer: question.correctAnswer, scoringRubric: [...(question.content as { scoringRubric: Array<{ criterion: string; points: number }> }).scoringRubric] }
        : { questionRef: question.questionRef, kind: 'objective' as const, correctAnswer: question.correctAnswer }),
    }
    this.assessmentSelections.set(key, { fingerprint, result })
    return result
  }

  async selectForLessonPostClass(request: Parameters<LearningAssessmentQuestionSelectionOwner['selectForLessonPostClass']>[0]) {
    if (!/^student:[1-9]\d*$/.test(request?.learnerRef || '') || !/^lesson:[1-9]\d*$/.test(request?.lessonRef || '')
      || !Array.isArray(request?.knowledgePointRefs) || request.knowledgePointRefs.length < 1
      || request.knowledgePointRefs.some(ref => !/^knowledge-point:[1-9]\d*$/.test(ref))
      || !Array.isArray(request?.excludeQuestionRefs) || request.excludeQuestionRefs.some(ref => !/^question:[1-9]\d*$/.test(ref))
      || !this.bounded(request?.selectionBusinessKey, 160)) {
      throw new LearningCoreError('invalid_command', '整课课后测题目选择请求格式错误')
    }
    const excluded = new Set(request.excludeQuestionRefs)
    const kpOrder = new Map(request.knowledgePointRefs.map((ref, index) => [ref, index]))
    const candidates = this.questions
      .filter(question => this.isAssessmentUsable(question)
        && this.id(question.chapterRef) === this.id(request.lessonRef)
        && kpOrder.has(question.primaryKnowledgePointRef)
        && !excluded.has(question.questionRef))
      .sort((left, right) => (kpOrder.get(left.primaryKnowledgePointRef)! - kpOrder.get(right.primaryKnowledgePointRef)!)
        || Math.abs(left.difficulty - 2) - Math.abs(right.difficulty - 2) || this.id(left.questionRef) - this.id(right.questionRef))
    const objective = (question: InMemoryReviewedQuestion) => ['choice', 'single_choice', 'multiple_choice', 'true_false'].includes(question.type)
    const selected: InMemoryReviewedQuestion[] = []
    const used = new Set<string>()
    for (const type of ['objective', 'fill_blank'] as const) {
      for (const ref of request.knowledgePointRefs) {
        const budget = 2
        const taken = selected.filter(question => type === 'objective' ? objective(question) : question.type === 'fill_blank').length
        if (taken >= budget) break
        const found = candidates.find(question => !used.has(question.questionRef) && question.primaryKnowledgePointRef === ref
          && (type === 'objective' ? objective(question) : question.type === 'fill_blank'))
        if (found) { used.add(found.questionRef); selected.push(found) }
      }
    }
    const written = candidates.find(question => !used.has(question.questionRef) && question.type === 'written_response')
    if (written) { used.add(written.questionRef); selected.push(written) }
    if (selected.length < 3) throw new LearningCoreError('dependency_unavailable', '题库暂不足以生成整课课后小测（需至少 3 题）')
    const chosen = selected.slice(0, 5)
    return {
      selectionRef: `learning-assessment-selection:${this.hash({ request, questions: chosen.map(item => [item.questionRef, item.reviewVersion]) }).slice(0, 40)}`,
      items: chosen.map(question => this.presentation(question)),
      gradingSnapshot: chosen.map(question => question.type === 'written_response'
        ? { questionRef: question.questionRef, kind: 'written_response' as const, correctAnswer: question.correctAnswer, scoringRubric: [...(question.content as { scoringRubric: Array<{ criterion: string; points: number }> }).scoringRubric] }
        : { questionRef: question.questionRef, kind: 'objective' as const, correctAnswer: question.correctAnswer }),
    }
  }

  async selectForTeacherTask(request: Parameters<TeacherTaskQuestionSelectionOwner['selectForTeacherTask']>[0]) {
    if (!/^student:[1-9]\d*$/.test(request?.anchorLearnerRef || '') || !/^lesson:[1-9]\d*$/.test(request?.lessonRef || '')
      || !/^knowledge-point:[1-9]\d*$/.test(request?.knowledgePointRef || '') || !Number.isSafeInteger(request?.count)
      || request.count < 1 || request.count > 8 || !this.bounded(request.selectionBusinessKey, 160)
      || (request.questionRefs !== undefined && (request.questionRefs.length !== request.count || new Set(request.questionRefs).size !== request.questionRefs.length
        || request.questionRefs.some(ref => !/^question:[1-9]\d*$/.test(ref))))) {
      throw new LearningCoreError('invalid_command', '教师任务选题请求格式错误')
    }
    const candidates = this.questions
      .filter(question => this.isUsable(question)
        && this.id(question.chapterRef) === this.id(request.lessonRef)
        && question.primaryKnowledgePointRef === request.knowledgePointRef
        && (request.questionRefs === undefined || request.questionRefs.includes(question.questionRef)))
      .sort((left, right) => Math.abs(left.difficulty - 2) - Math.abs(right.difficulty - 2)
        || this.id(left.questionRef) - this.id(right.questionRef))
    if (candidates.length < request.count) {
      return { status: 'insufficient' as const, required: request.count, available: candidates.length }
    }
    const selected = request.questionRefs === undefined ? candidates.slice(0, request.count)
      : request.questionRefs.map(ref => candidates.find(question => question.questionRef === ref)).filter((question): question is typeof candidates[number] => question !== undefined)
    return {
      status: 'ready' as const,
      selectionRef: `question-selection:${this.hash({ anchorLearnerRef: request.anchorLearnerRef, selectionBusinessKey: request.selectionBusinessKey }).slice(0, 40)}`,
      items: selected.map(question => this.presentation(question)),
      gradingSnapshot: selected.map(question => ({ questionRef: question.questionRef, correctAnswer: question.correctAnswer })),
    }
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

  private isAssessmentUsable(question: InMemoryReviewedQuestion) {
    return question.reviewStatus === 'approved' && [1, 2, 3].includes(question.difficulty)
      && isCompleteReviewedQuestionContent({
        type: question.type,
        title: question.stem,
        correctAnswer: question.correctAnswer,
        analysis: question.analysis,
        difficulty: question.difficulty,
        chapterId: this.id(question.chapterRef),
        knowledgePointId: this.id(question.primaryKnowledgePointRef),
        origin: question.origin,
        sourceLabel: question.sourceLabel,
        content: question.content,
        options: question.options.map(option => ({ label: option.label, content: option.content, isCorrect: option.label === question.correctAnswer || option.content === question.correctAnswer ? 1 : 0 })),
      })
  }

  private postClassSelection(candidates: InMemoryReviewedQuestion[]) {
    const choices = candidates.filter(question => ['choice', 'single_choice', 'multiple_choice', 'true_false'].includes(question.type)).slice(0, 2)
    const blanks = candidates.filter(question => question.type === 'fill_blank').slice(0, 2)
    const written = candidates.filter(question => question.type === 'written_response' && isWrittenResponseContent(question.content)).slice(0, 1)
    return [...choices, ...blanks, ...written]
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

  private validateLearningAssessmentSelection(request: Parameters<LearningAssessmentQuestionSelectionOwner['selectForLearningAssessment']>[0]) {
    if (!/^student:[1-9]\d*$/.test(request?.learnerRef || '') || !/^lesson:[1-9]\d*$/.test(request?.lessonRef || '')
      || !/^knowledge-point:[1-9]\d*$/.test(request?.knowledgePointRef || '')
      || !['pre_class', 'post_class'].includes(request?.kind || '') || !this.bounded(request?.selectionBusinessKey, 160)) {
      throw new LearningCoreError('invalid_command', '课前课后测题目选择请求格式错误')
    }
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
    if (command.decision === 'approve' && !this.isCompleteForReview(question)) {
      throw new LearningCoreError('invalid_state', '题目不完整，无法审核通过')
    }
    question.reviewStatus = command.decision === 'approve' ? 'approved' : command.decision === 'reject' ? 'rejected' : 'retired'
    question.reviewVersion += 1
    const outcome = { questionRef: question.questionRef, reviewStatus: question.reviewStatus, reviewVersion: question.reviewVersion, contentHash: this.hash(question) }
    this.reviews.set(receiptKey, { fingerprint, outcome })
    return outcome
  }

  private isCompleteForReview(question: InMemoryReviewedQuestion) {
    return isCompleteReviewedQuestionContent({
      type: question.type,
      title: question.stem,
      correctAnswer: question.correctAnswer,
      analysis: question.analysis,
      difficulty: question.difficulty,
      chapterId: this.id(question.chapterRef),
      knowledgePointId: this.id(question.primaryKnowledgePointRef),
      origin: question.origin,
      sourceLabel: question.sourceLabel,
      content: question.content,
      options: question.options.map(option => ({
        label: option.label,
        content: option.content,
        isCorrect: option.label === question.correctAnswer || option.content === question.correctAnswer ? 1 : 0,
      })),
    })
  }
  private id(ref: string) { return Number(ref.slice(ref.indexOf(':') + 1)) }
  private bounded(value: unknown, max: number) { return typeof value === 'string' && value.trim().length > 0 && value.length <= max }
  private hash(value: unknown) { return createHash('sha256').update(JSON.stringify(value)).digest('hex') }
}

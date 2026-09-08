import { randomUUID } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'
import type { ReviewedQuestionPresentation } from '../../content/public/v1/question-supply.interface'
import type { LearningAssessmentQuestionSelectionOwner } from '../../content/implementation/learning-assessment-question-selection-owner'
import type { WrittenResponseScoringCriterion } from '../../content/implementation/written-response-content'

type GradingItem =
  | { questionRef: string; kind: 'objective'; correctAnswer: string }
  | { questionRef: string; kind: 'written_response'; correctAnswer: string; scoringRubric: WrittenResponseScoringCriterion[] }

type StoredAssessment = {
  assessmentRef: string
  learnerRef: string
  lessonRef: string
  knowledgePointRef: string
  courseRef: string
  kind: 'pre_class' | 'post_class'
  learningRoundRef?: string
  businessKey: string
  selectionRef: string
  questions: ReviewedQuestionPresentation[]
  grading: GradingItem[]
  state: 'in_progress' | 'completed'
  answers?: Array<{ questionRef: string; answer: string }>
  outcome?: AssessmentOutcome
}

type AssessmentOutcome = {
  objectiveScore: string
  writtenReviewRequired: boolean
  items: Array<{ questionRef: string; status: 'correct' | 'incorrect' | 'pending_rubric_review'; correctAnswer?: string; rubricFeedback?: string }>
}

export type LearningAssessmentStore = {
  findByBusinessKey(input: { learnerRef: string; businessKey: string }): Promise<StoredAssessment | null>
  findOwned(input: { learnerRef: string; assessmentRef: string }): Promise<StoredAssessment | null>
  create(input: StoredAssessment): Promise<StoredAssessment>
  saveDraft(input: { learnerRef: string; assessmentRef: string; answers: Array<{ questionRef: string; answer: string }> }): Promise<StoredAssessment>
  complete(input: { learnerRef: string; assessmentRef: string; answers: Array<{ questionRef: string; answer: string }>; outcome: AssessmentOutcome }): Promise<StoredAssessment>
  applyRubricOutcome(input: { learnerRef: string; assessmentRef: string; outcome: AssessmentOutcome }): Promise<StoredAssessment>
}

/**
 * Assessment lifecycle stays independent from a chat or a learning round.
 * The handler is intentionally small: selection owns question validity,
 * persistence owns durability, and only this handler may pair answers with
 * the private grading snapshot.
 */
export class LearningAssessmentHandler {
  constructor(private readonly store: LearningAssessmentStore, private readonly questions: LearningAssessmentQuestionSelectionOwner) {}

  async create(command: {
    learnerRef: string
    lessonRef: string
    knowledgePointRef: string
    courseRef: string
    kind: 'pre_class' | 'post_class'
    learningRoundRef?: string
  }) {
    this.validateCreate(command)
    const businessKey = command.kind === 'pre_class'
      ? `pre-class:${command.lessonRef}:${command.knowledgePointRef}`
      : `post-class:${command.learningRoundRef}`
    const existing = await this.store.findByBusinessKey({ learnerRef: command.learnerRef, businessKey })
    if (existing) return this.view(existing)
    const selected = await this.questions.selectForLearningAssessment({
      learnerRef: command.learnerRef,
      lessonRef: command.lessonRef,
      knowledgePointRef: command.knowledgePointRef,
      kind: command.kind,
      selectionBusinessKey: businessKey,
    })
    if (selected.items.length === 0 || selected.items.length !== selected.gradingSnapshot.length
      || new Set(selected.items.map(item => item.questionRef)).size !== selected.items.length
      || selected.items.some((item, index) => item.questionRef !== selected.gradingSnapshot[index].questionRef)) {
      throw new LearningCoreError('invalid_state', '评测题目快照无效')
    }
    const created = await this.store.create({
      assessmentRef: `learning-assessment:${randomUUID()}`,
      learnerRef: command.learnerRef,
      lessonRef: command.lessonRef,
      knowledgePointRef: command.knowledgePointRef,
      courseRef: command.courseRef,
      kind: command.kind,
      ...(command.learningRoundRef === undefined ? {} : { learningRoundRef: command.learningRoundRef }),
      businessKey,
      selectionRef: selected.selectionRef,
      questions: selected.items.map(item => ({ ...item, options: item.options.map(option => ({ ...option })) })),
      grading: selected.gradingSnapshot.map(item => item.kind === 'written_response'
        ? { ...item, scoringRubric: item.scoringRubric.map(criterion => ({ ...criterion })) }
        : { ...item }),
      state: 'in_progress',
    })
    return this.view(created)
  }

  /**
   * Issue #530 step-4 quiz: composes 3-5 reviewed items across every learned
   * knowledge point of the lesson and excludes the pre-class question refs
   * already consumed by this attempt. The businessKey is the five-step
   * attempt, so refreshes replay the same questions and first score.
   */
  async createLessonPostClass(command: {
    learnerRef: string
    lessonRef: string
    courseRef: string
    knowledgePointRefs: string[]
    excludeQuestionRefs: string[]
    fiveStepAttempt: number
  }) {
    this.validateRef(command.learnerRef, 'student')
    this.validateRef(command.lessonRef, 'lesson')
    this.validateRef(command.courseRef, 'course')
    if (!Array.isArray(command.knowledgePointRefs) || command.knowledgePointRefs.length < 1
      || command.knowledgePointRefs.some(ref => !this.isRef(ref, 'knowledge-point'))
      || !Array.isArray(command.excludeQuestionRefs)
      || command.excludeQuestionRefs.some(ref => !this.isRef(ref, 'question'))
      || !Number.isSafeInteger(command.fiveStepAttempt) || command.fiveStepAttempt < 1) {
      throw new LearningCoreError('invalid_command', '整课课后测创建请求无效')
    }
    const businessKey = `post-class:five-step:${command.lessonRef}:${command.fiveStepAttempt}`
    const existing = await this.store.findByBusinessKey({ learnerRef: command.learnerRef, businessKey })
    if (existing) return this.view(existing)
    const selected = await this.questions.selectForLessonPostClass({
      learnerRef: command.learnerRef,
      lessonRef: command.lessonRef,
      knowledgePointRefs: command.knowledgePointRefs,
      excludeQuestionRefs: command.excludeQuestionRefs,
      selectionBusinessKey: businessKey,
    })
    if (selected.items.length === 0 || selected.items.length !== selected.gradingSnapshot.length
      || new Set(selected.items.map(item => item.questionRef)).size !== selected.items.length
      || selected.items.some((item, index) => item.questionRef !== selected.gradingSnapshot[index].questionRef)) {
      throw new LearningCoreError('invalid_state', '评测题目快照无效')
    }
    const created = await this.store.create({
      assessmentRef: `learning-assessment:${randomUUID()}`,
      learnerRef: command.learnerRef,
      lessonRef: command.lessonRef,
      knowledgePointRef: command.knowledgePointRefs[0],
      courseRef: command.courseRef,
      kind: 'post_class',
      businessKey,
      selectionRef: selected.selectionRef,
      questions: selected.items.map(item => ({ ...item, options: item.options.map(option => ({ ...option })) })),
      grading: selected.gradingSnapshot.map(item => item.kind === 'written_response'
        ? { ...item, scoringRubric: item.scoringRubric.map(criterion => ({ ...criterion })) }
        : { ...item }),
      state: 'in_progress',
    })
    return this.view(created)
  }

  /** Persists AI (or manual) rubric verdicts for pending written items and closes the review. */
  async applyRubricReview(command: {
    learnerRef: string
    assessmentRef: string
    judged: Array<{ questionRef: string; status: 'correct' | 'incorrect'; feedback?: string }>
  }) {
    this.validateRef(command.learnerRef, 'student')
    this.validateRef(command.assessmentRef, 'learning-assessment')
    if (!Array.isArray(command.judged) || command.judged.length < 1
      || command.judged.some(item => !item || typeof item !== 'object' || !this.isRef(item.questionRef, 'question')
        || !['correct', 'incorrect'].includes(item.status)
        || (item.feedback !== undefined && (typeof item.feedback !== 'string' || item.feedback.length > 4_000)))) {
      throw new LearningCoreError('invalid_command', '简答判定结果格式错误')
    }
    const assessment = await this.store.findOwned({ learnerRef: command.learnerRef, assessmentRef: command.assessmentRef })
    if (!assessment) throw new LearningCoreError('not_found', '评测会话不存在')
    if (assessment.state !== 'completed' || !assessment.outcome) throw new LearningCoreError('invalid_state', '评测尚未完成，不能写入判定')
    const writtenRefs = new Set(assessment.grading.filter(item => item.kind === 'written_response').map(item => item.questionRef))
    if (!writtenRefs.size) throw new LearningCoreError('invalid_state', '该评测没有待判定的简答题')
    if (command.judged.some(item => !writtenRefs.has(item.questionRef))) throw new LearningCoreError('invalid_command', '判定条目不属于该评测的简答题')
    const judgedMap = new Map(command.judged.map(item => [item.questionRef, item]))
    const items = assessment.outcome.items.map(item => {
      if (!writtenRefs.has(item.questionRef)) return item
      const verdict = judgedMap.get(item.questionRef)
      if (!verdict || item.status !== 'pending_rubric_review') return item
      return { questionRef: item.questionRef, status: verdict.status, ...(verdict.feedback ? { rubricFeedback: verdict.feedback } : {}) }
    })
    const stillPending = items.some(item => item.status === 'pending_rubric_review')
    const updated = await this.store.applyRubricOutcome({
      learnerRef: command.learnerRef,
      assessmentRef: command.assessmentRef,
      outcome: { ...assessment.outcome, writtenReviewRequired: stillPending, items },
    })
    return this.result(updated)
  }

  async read(input: { learnerRef: string; assessmentRef: string }) {
    this.validateRef(input.learnerRef, 'student')
    this.validateRef(input.assessmentRef, 'learning-assessment')
    const assessment = await this.store.findOwned(input)
    if (!assessment) throw new LearningCoreError('not_found', '评测会话不存在')
    return this.view(assessment)
  }

  async submit(command: { learnerRef: string; assessmentRef: string; answers: Array<{ questionRef: string; answer: string }> }) {
    this.validateRef(command.learnerRef, 'student')
    this.validateRef(command.assessmentRef, 'learning-assessment')
    if (!Array.isArray(command.answers)) throw new LearningCoreError('invalid_command', '评测作答格式错误')
    const assessment = await this.store.findOwned(command)
    if (!assessment) throw new LearningCoreError('not_found', '评测会话不存在')
    if (assessment.state === 'completed') return this.result(assessment)
    const answers = command.answers.map(answer => this.answer(answer))
    if (answers.length !== assessment.questions.length || new Set(answers.map(answer => answer.questionRef)).size !== answers.length
      || answers.some((answer, index) => answer.questionRef !== assessment.questions[index].questionRef)) {
      throw new LearningCoreError('invalid_command', '评测作答不完整或与题目不匹配')
    }
    const outcome = this.grade(assessment.grading, answers)
    const completed = await this.store.complete({ learnerRef: command.learnerRef, assessmentRef: command.assessmentRef, answers, outcome })
    return this.result(completed)
  }

  async saveDraft(command: { learnerRef: string; assessmentRef: string; answers: Array<{ questionRef: string; answer: string }> }) {
    this.validateRef(command.learnerRef, 'student')
    this.validateRef(command.assessmentRef, 'learning-assessment')
    if (!Array.isArray(command.answers)) throw new LearningCoreError('invalid_command', '评测作答格式错误')
    const assessment = await this.store.findOwned(command)
    if (!assessment) throw new LearningCoreError('not_found', '评测会话不存在')
    if (assessment.state === 'completed') return this.view(assessment)
    const answers = command.answers.map(answer => this.answer(answer))
    if (new Set(answers.map(answer => answer.questionRef)).size !== answers.length
      || answers.some(answer => !assessment.questions.some(question => question.questionRef === answer.questionRef))) {
      throw new LearningCoreError('invalid_command', '评测作答与题目不匹配')
    }
    return this.view(await this.store.saveDraft({ learnerRef: command.learnerRef, assessmentRef: command.assessmentRef, answers }))
  }

  private grade(grading: GradingItem[], answers: Array<{ questionRef: string; answer: string }>): AssessmentOutcome {
    let objectiveCorrect = 0
    let objectiveTotal = 0
    const items = grading.map((item, index) => {
      const answer = answers[index]
      if (item.kind === 'written_response') return { questionRef: item.questionRef, status: 'pending_rubric_review' as const }
      objectiveTotal += 1
      const correct = normalize(answer.answer) === normalize(item.correctAnswer)
      if (correct) objectiveCorrect += 1
      return correct
        ? { questionRef: item.questionRef, status: 'correct' as const }
        : { questionRef: item.questionRef, status: 'incorrect' as const, correctAnswer: item.correctAnswer }
    })
    return { objectiveScore: `${objectiveCorrect}/${objectiveTotal}`, writtenReviewRequired: grading.some(item => item.kind === 'written_response'), items }
  }

  private view(assessment: StoredAssessment) {
    return {
      assessmentRef: assessment.assessmentRef,
      kind: assessment.kind,
      state: assessment.state,
      lessonRef: assessment.lessonRef,
      knowledgePointRef: assessment.knowledgePointRef,
      ...(assessment.learningRoundRef === undefined ? {} : { learningRoundRef: assessment.learningRoundRef }),
      selectionRef: assessment.selectionRef,
      questions: assessment.questions.map(item => ({ ...item, options: item.options.map(option => ({ ...option })) })),
      ...(assessment.answers === undefined ? {} : { answers: assessment.answers.map(answer => ({ ...answer })) }),
      ...(assessment.outcome === undefined ? {} : { outcome: assessment.outcome }),
    }
  }

  private result(assessment: StoredAssessment) {
    if (!assessment.outcome) throw new LearningCoreError('invalid_state', '评测结果缺失')
    return { assessmentRef: assessment.assessmentRef, state: assessment.state, ...assessment.outcome }
  }

  private validateCreate(command: Parameters<LearningAssessmentHandler['create']>[0]) {
    this.validateRef(command.learnerRef, 'student')
    this.validateRef(command.lessonRef, 'lesson')
    this.validateRef(command.knowledgePointRef, 'knowledge-point')
    this.validateRef(command.courseRef, 'course')
    if (!['pre_class', 'post_class'].includes(command.kind)
      || command.kind === 'post_class' && (command.learningRoundRef === undefined || !this.isRef(command.learningRoundRef, 'learning-round'))
      || command.kind === 'pre_class' && command.learningRoundRef !== undefined) {
      throw new LearningCoreError('invalid_command', '评测创建请求无效')
    }
  }
  private answer(value: unknown) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new LearningCoreError('invalid_command', '评测作答格式错误')
    const answer = value as Record<string, unknown>
    if (Object.keys(answer).length !== 2 || !this.isRef(answer.questionRef, 'question') || typeof answer.answer !== 'string' || !answer.answer.trim() || answer.answer.length > 20_000) {
      throw new LearningCoreError('invalid_command', '评测作答格式错误')
    }
    return { questionRef: answer.questionRef as string, answer: answer.answer.trim() }
  }
  private validateRef(value: unknown, prefix: string) { if (!this.isRef(value, prefix)) throw new LearningCoreError('invalid_command', '评测引用格式错误') }
  private isRef(value: unknown, prefix: string) { return typeof value === 'string' && new RegExp(`^${prefix}:(?:[1-9]\\d*|[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$`, 'i').test(value) }
}

/** Test seam only. Production maps the same contract to LearningAssessment rows. */
export class InMemoryLearningAssessmentStore implements LearningAssessmentStore {
  private readonly rows: StoredAssessment[] = []
  async findByBusinessKey(input: { learnerRef: string; businessKey: string }) { return this.rows.find(row => row.learnerRef === input.learnerRef && row.businessKey === input.businessKey) ?? null }
  async findOwned(input: { learnerRef: string; assessmentRef: string }) { return this.rows.find(row => row.learnerRef === input.learnerRef && row.assessmentRef === input.assessmentRef) ?? null }
  async create(input: StoredAssessment) { this.rows.push(input); return input }
  async saveDraft(input: { learnerRef: string; assessmentRef: string; answers: Array<{ questionRef: string; answer: string }> }) {
    const row = await this.findOwned(input)
    if (!row) throw new LearningCoreError('not_found', '评测会话不存在')
    if (row.state === 'completed') return row
    row.answers = input.answers.map(answer => ({ ...answer }))
    return row
  }
  async complete(input: { learnerRef: string; assessmentRef: string; answers: Array<{ questionRef: string; answer: string }>; outcome: AssessmentOutcome }) {
    const row = await this.findOwned(input)
    if (!row) throw new LearningCoreError('not_found', '评测会话不存在')
    if (row.state === 'completed') return row
    row.state = 'completed'; row.answers = input.answers.map(answer => ({ ...answer })); row.outcome = input.outcome
    return row
  }
  async applyRubricOutcome(input: { learnerRef: string; assessmentRef: string; outcome: AssessmentOutcome }) {
    const row = await this.findOwned(input)
    if (!row) throw new LearningCoreError('not_found', '评测会话不存在')
    if (row.state !== 'completed') throw new LearningCoreError('invalid_state', '评测会话状态已变化，请刷新后重试')
    row.outcome = input.outcome
    return row
  }
}

function normalize(value: string) { return value.normalize('NFKC').replace(/\s+/gu, '').replace(/[。．]/gu, '').toLocaleLowerCase('zh-CN') }

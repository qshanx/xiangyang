export type LearningAssessmentKind = 'pre_class' | 'post_class'
export type LearningAssessmentQuestionType = 'choice' | 'single_choice' | 'multiple_choice' | 'true_false' | 'fill_blank' | 'written_response'

export type LearningAssessmentQuestion = Readonly<{
  questionRef: string
  type: LearningAssessmentQuestionType
  stem: string
  sourceLabel: string
  options: ReadonlyArray<Readonly<{ label: string; content: string }>>
}>

export type LearningAssessmentOutcomeItem = Readonly<{
  questionRef: string
  status: 'correct' | 'incorrect' | 'pending_rubric_review'
  correctAnswer?: string
}>

export type LearningAssessmentOutcome = Readonly<{
  objectiveScore: string
  writtenReviewRequired: boolean
  items: ReadonlyArray<LearningAssessmentOutcomeItem>
}>

export type LearningAssessment = Readonly<{
  assessmentRef: string
  kind: LearningAssessmentKind
  state: 'in_progress' | 'completed'
  lessonRef: string
  knowledgePointRef: string
  questions: ReadonlyArray<LearningAssessmentQuestion>
  answers?: ReadonlyArray<Readonly<{ questionRef: string; answer: string }>>
  outcome?: LearningAssessmentOutcome
}>

export function decodeLearningAssessment(value: unknown): LearningAssessment {
  if (!record(value)) {
    throw new Error('learning_assessment_invalid')
  }
  const row = value
  if (!text(row.assessmentRef) || !kind(row.kind) || !state(row.state) || !reference(row.lessonRef, 'lesson')
    || !reference(row.knowledgePointRef, 'knowledge-point') || !Array.isArray(row.questions)) throw new Error('learning_assessment_invalid')
  const outcome = row.outcome === undefined ? undefined : decodeOutcome(row.outcome)
  const answers = row.answers === undefined ? undefined : decodeAnswers(row.answers)
  return Object.freeze({
    assessmentRef: row.assessmentRef,
    kind: row.kind,
    state: row.state,
    lessonRef: row.lessonRef,
    knowledgePointRef: row.knowledgePointRef,
    questions: Object.freeze(row.questions.map(decodeQuestion)),
    ...(answers ? { answers } : {}),
    ...(outcome ? { outcome } : {}),
  })
}

function decodeAnswers(value: unknown) {
  if (!Array.isArray(value)) throw new Error('learning_assessment_answers_invalid')
  const refs = new Set<string>()
  return Object.freeze(value.map(item => {
    if (!record(item) || !reference(item.questionRef, 'question') || !text(item.answer) || refs.has(item.questionRef)) {
      throw new Error('learning_assessment_answer_invalid')
    }
    refs.add(item.questionRef)
    return Object.freeze({ questionRef: item.questionRef, answer: item.answer })
  }))
}

export function numericReference(value: string | undefined, prefix: string): number | undefined {
  const match = value ? new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(value) : null
  return match ? Number(match[1]) : undefined
}

function decodeQuestion(value: unknown): LearningAssessmentQuestion {
  if (!record(value) || !reference(value.questionRef, 'question') || !questionType(value.type) || !text(value.stem) || !text(value.sourceLabel) || !Array.isArray(value.options)) {
    throw new Error('learning_assessment_question_invalid')
  }
  const row = value
  const options = row.options.map((option: unknown) => {
    if (!record(option) || !text(option.label) || !text(option.content)) throw new Error('learning_assessment_option_invalid')
    const item = option
    return Object.freeze({ label: item.label, content: item.content })
  })
  if (row.type === 'fill_blank' || row.type === 'written_response') {
    if (options.length !== 0) throw new Error('learning_assessment_input_options_invalid')
  } else if (options.length < 2) throw new Error('learning_assessment_choice_options_invalid')
  return Object.freeze({ questionRef: row.questionRef, type: row.type, stem: row.stem, sourceLabel: row.sourceLabel, options: Object.freeze(options) })
}

function decodeOutcome(value: unknown): LearningAssessmentOutcome {
  if (!record(value) || !text(value.objectiveScore) || typeof value.writtenReviewRequired !== 'boolean' || !Array.isArray(value.items)) {
    throw new Error('learning_assessment_outcome_invalid')
  }
  const row = value
  return Object.freeze({
    objectiveScore: row.objectiveScore,
    writtenReviewRequired: row.writtenReviewRequired,
    items: Object.freeze(row.items.map((item: unknown) => {
      if (!record(item)) {
        throw new Error('learning_assessment_outcome_item_invalid')
      }
      const result = item
      if (!reference(result.questionRef, 'question') || !outcomeStatus(result.status)
        || (result.correctAnswer !== undefined && !text(result.correctAnswer))) throw new Error('learning_assessment_outcome_item_invalid')
      return Object.freeze({ questionRef: result.questionRef, status: result.status, ...(result.correctAnswer === undefined ? {} : { correctAnswer: result.correctAnswer }) })
    })),
  })
}

function record(value: unknown): value is Record<string, any> { return Boolean(value) && typeof value === 'object' && !Array.isArray(value) }
function text(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0 && value.length <= 20_000 }
function reference(value: unknown, prefix: string): value is string { return typeof value === 'string' && new RegExp(`^${prefix}:[1-9]\\d*$`).test(value) }
function kind(value: unknown): value is LearningAssessmentKind { return value === 'pre_class' || value === 'post_class' }
function state(value: unknown): value is LearningAssessment['state'] { return value === 'in_progress' || value === 'completed' }
function questionType(value: unknown): value is LearningAssessmentQuestionType { return ['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank', 'written_response'].includes(String(value)) }
function outcomeStatus(value: unknown): value is LearningAssessmentOutcomeItem['status'] { return value === 'correct' || value === 'incorrect' || value === 'pending_rubric_review' }

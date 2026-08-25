import type {
  CommandContext,
  MicroAssessmentGrade,
  MicroAssessmentResponse,
  TeachbackEvaluation,
  VariantPracticeQuestion,
} from '../public/v1'

export type CorrectionAttemptRequest = {
  learnerRef: string
  context: CommandContext
  wrongQuestionRef: string
  answer: string
  durationSeconds?: number
}

export type CorrectionAttemptResult = {
  stateVersion: number
  questionRef: string
  correct: boolean
  correctAnswer: string
  analysis: string | null
  wrongCount: number
  resolved: boolean
  variantPractice?: VariantPracticeQuestion
  evidenceRefs: string[]
}

export interface CorrectionAttemptProcessor {
  submit(request: CorrectionAttemptRequest): Promise<CorrectionAttemptResult>
}

export type VariantPracticeAttemptRequest = {
  learnerRef: string
  context: CommandContext
  unitRef: string
  wrongQuestionRef: string
  questionRef: string
  answer: string
}

export type VariantPracticeAttemptResult = {
  stateVersion: number
  correct: boolean
  correctAnswer: string
  analysis: string | null
  evidenceRefs: string[]
}

export interface VariantPracticeAttemptProcessor {
  submit(request: VariantPracticeAttemptRequest): Promise<VariantPracticeAttemptResult>
}

export interface MicroAssessmentGrader {
  grade(request: {
    learnerRef: string
    unitRef: string
    assessmentRef: string
    responses: MicroAssessmentResponse[]
  }): Promise<MicroAssessmentGrade>
}

export interface MicroAssessmentRecorder {
  record(request: {
    learnerRef: string
    context: CommandContext
    unitRef: string
    assessmentRef: string
    contentRefs: string[]
    knowledgePointRefs: string[]
    responses: MicroAssessmentResponse[]
    grade: MicroAssessmentGrade
    score: number
    allCorrect: boolean
    summary: string
    inputHash: string
  }): Promise<{
    wrongQuestionRefs: string[]
    evidenceRefs?: string[]
  }>
}

export interface TeachbackEvaluator {
  evaluate(request: {
    learnerRef: string
    unitRef: string
    assessmentRef: string
    questionRefs: string[]
    knowledgePointRefs: string[]
    explanation: string
    followUpQuestion?: string
    followUpAnswer?: string
    modelRef?: string
  }): Promise<TeachbackEvaluation>
}

export interface LearningTaskScheduler {
  schedule(request: {
    learnerRef: string
    unitRef: string
    cycleRef: string
    type: 'spaced_retest'
    dueAt: string
  }): Promise<{
    taskRef: string
    dueAt: string
  }>
}

export type SpacedRetestRecordRequest = {
  learnerRef: string
  context: CommandContext
  unitRef: string
  taskRef: string
  responses: MicroAssessmentResponse[]
  grade: MicroAssessmentGrade
  knowledgePointRefs: string[]
  score: number
  allCorrect: boolean
  summary: string
  inputHash: string
}

export type SpacedRetestRecordResult = {
  stateVersion: number
  correlationId: string
  grade: MicroAssessmentGrade
  knowledgePointRefs: string[]
  score: number
  allCorrect: boolean
  wrongQuestionRefs: string[]
  evidenceRefs: string[]
}

export interface SpacedRetestRecorder {
  findReplay(request: {
    learnerRef: string
    taskRef: string
    idempotencyKey: string
    inputHash: string
  }): Promise<SpacedRetestRecordResult | undefined>
  record(request: SpacedRetestRecordRequest): Promise<SpacedRetestRecordResult>
}

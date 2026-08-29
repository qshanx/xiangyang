import type {
  CommandContext,
  MicroAssessmentGrade,
  MicroAssessmentResponse,
  QuestionSupply,
  TeachbackEvaluation,
  VariantPracticeQuestion,
} from '../public/v1'

/** PaperAssessment may only ask this owner capability for read-only suggestions. */
export type PaperQuestionSuggestionResolver = Pick<QuestionSupply, 'suggestForPaperCandidate'>
import type { SpacedRetestQuestionsProjection, SpacedRetestQuestionsQuery } from '../public/v1'
import type {
  ReinforcementPracticeQuestionsProjection,
  ReinforcementPracticeQuestionsQuery,
} from '../public/v1'

export interface PaperAssessmentOcrPort {
  recognize(request: {
    storageKey: string
    fileName: string
    mimeType: string
  }): Promise<{
    status: 'completed' | 'failed'
    candidates?: Array<{ candidateRef: string; text: string; confidence?: number; page?: number }>
  }>
}

export interface PaperAssessmentAccess {
  authorize(request: {
    actorRef: string
    learnerRef: string
  }): Promise<'teacher_class' | undefined>
  authorizeStudent(request: { actorRef: string; learnerRef: string; unitRef: string }): Promise<'self' | undefined>
}

export interface PaperAssessmentUploadPort {
  verify(request: { storageKey: string; contentHash: string }): Promise<boolean>
  cleanup(request: { storageKey: string }): Promise<void>
}

export type PaperAssessmentAttempt = {
  attemptRef: string
  operatorRef: string
  learnerRef: string
  unitRef: string
  source: 'student_self_upload' | 'teacher_collected_upload'
  authorizationScope: 'self' | 'teacher_class'
  upload: {
    storageKey: string
    fileName: string; mimeType: string; contentHash: string
  }
  ocr: {
    status: 'pending' | 'completed' | 'failed'
    candidates: Array<{ candidateRef: string; text: string; confidence?: number; page?: number }>
  }
  confirmation?: {
    state: 'claimed' | 'confirmed'
    idempotencyKey: string
    payloadHash: string
    confirmedByRef: string
    outcome?: import('../public/v1').MicroAssessmentOutcome
  }
}

export interface PaperAssessmentAttemptStore {
  begin(request: Omit<PaperAssessmentAttempt, 'attemptRef' | 'ocr' | 'confirmation'> & {
    idempotencyKey: string
    payloadHash: string
  }): Promise<{ attempt: PaperAssessmentAttempt; replayed: boolean }>
  completeOcr(request: {
    attemptRef: string
    candidates: PaperAssessmentAttempt['ocr']['candidates']
  }): Promise<PaperAssessmentAttempt>
  failOcr(request: { attemptRef: string }): Promise<PaperAssessmentAttempt>
  find(attemptRef: string): Promise<PaperAssessmentAttempt | undefined>
  claimConfirmation(request: {
    attemptRef: string
    idempotencyKey: string
    payloadHash: string
    confirmedByRef: string
  }): Promise<PaperAssessmentAttempt>
  finalizeConfirmation(request: { attemptRef: string; idempotencyKey: string; payloadHash: string; outcome: import('../public/v1').MicroAssessmentOutcome }): Promise<PaperAssessmentAttempt>
}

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

export interface SpacedRetestQuestionSource {
  assertPendingTask(input: { learnerRef: string; taskRef: string; cycleRef: string }): Promise<void>
  loadQuestions(input: {
    lessonRef: string
    questionRefs: string[]
    knowledgePointRefs: string[]
  }): Promise<SpacedRetestQuestionsProjection['questions']>
}

export interface SpacedRetestQuestionReader {
  read(query: SpacedRetestQuestionsQuery): Promise<SpacedRetestQuestionsProjection>
}

export type ReinforcementPracticeScope = {
  lessonRef: string
  knowledgePointRef: string
  questionRefs: [string, string, string]
}

export interface ReinforcementPracticeSource {
  loadTaskScope(input: {
    learnerRef: string
    taskRef: string
    lessonRef: string
    knowledgePointRef: string
  }, options: { allowCompleted: boolean }): Promise<ReinforcementPracticeScope>
  loadQuestions(input: ReinforcementPracticeScope): Promise<ReinforcementPracticeQuestionsProjection['questions']>
}

export type ReinforcementPracticePersistence = {
  stateVersion: number
  correlationId: string
  grade: MicroAssessmentGrade
  score: number
  allCorrect: boolean
  wrongQuestionRefs: string[]
  evidenceRefs: string[]
}

export interface ReinforcementPracticeReplayFinder {
  findReplay(input: { learnerRef: string; taskRef: string; idempotencyKey: string; inputHash: string }): Promise<ReinforcementPracticePersistence | undefined>
}

export interface ReinforcementPracticeReader {
  read(query: ReinforcementPracticeQuestionsQuery): Promise<ReinforcementPracticeQuestionsProjection>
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

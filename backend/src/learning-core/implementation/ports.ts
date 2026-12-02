import type {
  CommandContext,
  MicroAssessmentGrade,
  MicroAssessmentResponse,
  QuestionSupply,
  TeachbackEvaluation,
  VariantPracticeQuestion,
  WrongQuestionReviewIntent,
  WrongQuestionReflectionReceipt,
} from '../public/v1'
import type { PaperQuestionSelectionOwner } from '../content/implementation/paper-question-selection-owner'

/** PaperAssessment may only ask this owner capability for paper suggestions and fixed selections. */
export type PaperQuestionSuggestionResolver = Pick<QuestionSupply, 'suggestForPaperCandidate'>
export type PaperQuestionSelectionResolver = PaperQuestionSelectionOwner
import type { SpacedRetestQuestionsProjection, SpacedRetestQuestionsQuery } from '../public/v1'
import type {
  ReinforcementPracticeQuestionsProjection,
  ReinforcementPracticeQuestionsQuery,
} from '../public/v1'

export interface PaperAssessmentOcrPort {
  recognize(request:
    | { kind: 'paper_intake_asset'; learnerRef: string; assetRef: string; attemptRef: string }
    | { kind?: 'legacy_private_upload'; storageKey: string; fileName: string; mimeType: string }
  ): Promise<{
    status: 'completed' | 'failed'
    candidates?: Array<{ candidateRef: string; text: string; confidence?: number; page?: number }>
  }>
}

/** Kept only for the teacher-collected compatibility route while it migrates to LearningAsset. */
export interface PaperAssessmentUploadPort {
  verify(request: { storageKey: string; contentHash: string }): Promise<boolean>
  cleanup(request: { storageKey: string }): Promise<void>
}

export interface PaperAssessmentAccess {
  /** Existing multipart teacher intake compatibility boundary. */
  authorize?(request: {
    actorRef: string
    learnerRef: string
  }): Promise<'teacher_class' | undefined>
  /** A0 scope binding; not exposed until LearningAsset can stage teacher bytes. */
  authorizeTeacher(request: {
    actorRef: string
    learnerRef: string
    unitRef: string
    classRef: string
    context: Pick<CommandContext, 'requestId' | 'correlationId' | 'occurredAt'>
  }): Promise<{ classRef: string; teachingScopeRef: string; teachingScopeVersion: number } | undefined>
  authorizeStudent(request: { actorRef: string; learnerRef: string; unitRef: string }): Promise<'self' | undefined>
}

export type PaperAssessmentAttempt = {
  attemptRef: string
  operatorRef: string
  learnerRef: string
  unitRef: string
  source: 'student_self_upload' | 'teacher_collected_upload'
  authorizationScope: 'self' | 'teacher_class'
  /** Teacher-only scope snapshot. It binds later OCR review and confirmation to the original class and teaching scope. */
  teacherScope?: { classRef: string; teachingScopeRef: string; teachingScopeVersion: number }
  /** New attempts persist only an opaque LearningAsset ref; old rows remain read-only compatibility data. */
  upload: { assetRef: string } | { storageKey: string; fileName: string; mimeType: string; contentHash: string }
  ocr: {
    status: 'pending' | 'completed' | 'failed'
    candidates: Array<{ candidateRef: string; text: string; confidence?: number; page?: number; options?: Array<{ label: string; content: string }>; answer?: string }>
  }
  candidateVersion: number
  candidateReviewReceipts?: Array<{ idempotencyKey: string; payloadHash: string; candidateRef: string; candidateVersion: number; selectionInvalidated: boolean }>
  reviewedSelection?: {
    selectionRef: string
    responses: Array<{ candidateRef: string; questionRef: string; answer: string }>
    knowledgePointRefs: string[]
    candidateVersion: number
  }
  confirmation?: {
    state: 'claimed' | 'confirmed'
    idempotencyKey: string
    payloadHash: string
    confirmedByRef: string
    outcome?: import('../public/v1').MicroAssessmentOutcome
  }
  /** Private durable recovery receipt for a reviewed confirmation that has already been claimed. */
  reviewedRecovery?: {
    phase: 'validated' | 'micro_assessment_committed' | 'terminal_failed'
    attempts: number
    retryAt: string
    context: CommandContext
    microAssessment?: {
      outcome: import('../public/v1').MicroAssessmentOutcome
      outcomeHash: string
      outcomeRef?: string
    }
    lease?: { workerRef: string; leaseUntil: string }
  }
}

export interface PaperAssessmentAttemptStore {
  begin(request: Omit<PaperAssessmentAttempt, 'attemptRef' | 'ocr' | 'candidateVersion' | 'candidateReviewReceipts' | 'reviewedSelection' | 'confirmation'> & {
    idempotencyKey: string
    payloadHash: string
  }): Promise<{ attempt: PaperAssessmentAttempt; replayed: boolean }>
  completeOcr(request: {
    attemptRef: string
    candidates: PaperAssessmentAttempt['ocr']['candidates']
  }): Promise<PaperAssessmentAttempt>
  failOcr(request: { attemptRef: string }): Promise<PaperAssessmentAttempt>
  find(attemptRef: string): Promise<PaperAssessmentAttempt | undefined>
  reviewCandidate(request: {
    attemptRef: string
    candidateRef: string
    expectedCandidateVersion: number
    text: string
    options?: Array<{ label: string; content: string }>
    answer: string
    idempotencyKey: string
    payloadHash: string
  }): Promise<PaperAssessmentAttempt>
  recordReviewedSelection(request: {
    attemptRef: string
    selectionRef: string
    responses: Array<{ candidateRef: string; questionRef: string; answer: string }>
    knowledgePointRefs: string[]
    candidateVersion: number
  }): Promise<PaperAssessmentAttempt>
  claimConfirmation(request: {
    attemptRef: string
    idempotencyKey: string
    payloadHash: string
    confirmedByRef: string
  }): Promise<PaperAssessmentAttempt>
  /** Atomically binds a reviewed confirmation to the exact candidate/selection snapshot read by the handler. */
  claimReviewedConfirmation(request: {
    attemptRef: string
    expectedCandidateVersion: number
    expectedReviewedSelection: NonNullable<PaperAssessmentAttempt['reviewedSelection']>
    idempotencyKey: string
    payloadHash: string
    confirmedByRef: string
    context: CommandContext
    claimedAt: string
  }): Promise<PaperAssessmentAttempt>
  finalizeConfirmation(request: { attemptRef: string; idempotencyKey: string; payloadHash: string; outcome: import('../public/v1').MicroAssessmentOutcome }): Promise<PaperAssessmentAttempt>
  /** Private worker operations; no role HTTP adapter may call these. */
  listRecoverableReviewedConfirmations(request: { now: string; limit: number }): Promise<PaperAssessmentAttempt[]>
  claimReviewedRecoveryLease(request: { attemptRef: string; workerRef: string; now: string; leaseUntil: string }): Promise<PaperAssessmentAttempt | undefined>
  renewReviewedRecoveryLease(request: { attemptRef: string; workerRef: string; now: string; leaseUntil: string; renewedLeaseUntil: string }): Promise<PaperAssessmentAttempt | undefined>
  commitReviewedMicroAssessment(request: { attemptRef: string; idempotencyKey: string; payloadHash: string; outcome: import('../public/v1').MicroAssessmentOutcome; outcomeHash: string; outcomeRef?: string; workerRef?: string; leaseUntil?: string; now: string }): Promise<PaperAssessmentAttempt>
  releaseReviewedPreCommit(request: { attemptRef: string; workerRef: string; leaseUntil: string; now: string }): Promise<void>
  retryReviewedRecovery(request: { attemptRef: string; workerRef: string; leaseUntil: string; now: string; retryAt: string; maxAttempts: number; terminal: boolean }): Promise<void>
  finalizeReviewedRecovery(request: { attemptRef: string; idempotencyKey: string; payloadHash: string; workerRef: string; leaseUntil: string; now: string }): Promise<PaperAssessmentAttempt>
}

/** Private evidence receipt reader. It is deliberately not part of root public/v1. */
export interface PaperAssessmentConfirmationReceiptReader {
  findReviewedConfirmation(input: { learnerRef: string; unitRef: string; attemptRef: string; idempotencyKey: string }): Promise<{ outcome: import('../public/v1').MicroAssessmentOutcome; outcomeRef?: string } | undefined>
}

export type CorrectionAttemptRequest = {
  learnerRef: string
  context: CommandContext
  wrongQuestionRef: string
  answer: string
  durationSeconds?: number
  review?: WrongQuestionReviewIntent
  reflection?: { submittedAnswer: string }
}

export type CorrectionAttemptResult = {
  stateVersion: number
  questionRef: string
  correct: boolean
  correctAnswer: string
  analysis: string | null
  wrongCount: number
  resolved: boolean
  mastered?: boolean
  effectRef: string
  beforeSourceRevision?: string
  afterSourceRevision?: string
  variantPractice?: VariantPracticeQuestion
  reflection?: WrongQuestionReflectionReceipt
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

export interface PaperSelectionGrader {
  grade(request: { selectionRef: string; responses: Array<{ questionRef: string; answer: string }> }): Promise<Array<{ questionRef: string; correct: boolean; correctAnswer: string }>>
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
    /** Owner-held answer snapshot for a fixed paper selection; never a public outcome field. */
    trustedGradingSnapshot?: Array<{ questionRef: string; correctAnswer: string }>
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
    /** Internal-only frozen source for a server-owned round; never an HTTP field. */
    trustedQuestionSnapshot?: Array<{
      questionRef: string
      stem: string
      correctAnswer: string
      analysis?: string | null
    }>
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

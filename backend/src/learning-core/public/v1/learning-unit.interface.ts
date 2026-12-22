import type { LearningCoreErrorCode } from './errors'
import type { ContentScope } from '../../content/public/v1'
import type { CoachAgentUi, CoachAgentUiUpdate, CoachUiSubmission } from './coach-agent-ui'

export type ActorContext = {
  actorId: string
  role: 'student' | 'parent' | 'teacher' | 'admin'
}

export type CommandContext = {
  requestId: string
  idempotencyKey: string
  correlationId: string
  causationId?: string
  occurredAt: string
}

export type LearningSourceCitation = {
  citationLabel: string
  knowledgeBaseRef?: string
  knowledgeBaseName?: string
  documentRef: string
  chunkRef?: string
  /** Immutable RAG version that produced this citation, when versioned reads are enabled. */
  documentVersionId?: number
  /** Stable document version identity from the resolved source row. */
  documentVersionRef?: string
  documentName?: string
  fileType?: string
  fileHash?: string
  chapter?: string
  section?: string
  sectionCode?: string
  pageStart?: number
  pageEnd?: number
  snippet: string
}

export type AskLearningCommand = {
  componentVersion?: string
  agentUiVersion?: 1 | 2
  agentSubmission?: CoachUiSubmission
  type: 'ask'
  actor: ActorContext
  context: CommandContext
  conversationRef: string
  content: string
  modelRef?: string
  studentName?: string
  knowledgeBaseRefs?: string[]
  contentScope?: ContentScope
  /**
   * 教师任务的稳定引用。提供后，LearningUnit 在内部恢复受信任的学习周期、
   * 教材范围和知识库，不接受调用方拼装这些上下文。
   */
  taskRef?: string
  attachments?: LearningAttachment[]
  /** 受限的学习呈现模式；普通问答不携带该字段。 */
  learningMode?: 'socratic_guidance'
  /** 当前轮次的知识点标题，用于限定检索与苏格拉底引导主题。 */
  learningTarget?: string
}

/** A distinct non-stream Ask so ordinary Ask callers retain their precise outcome type. */
export type CoachLearningCommand = AskLearningCommand & {
  coaching: {
    roundRef: string
    expectedRoundVersion: number
    /** Unrecognized values are deliberately mapped to retry_current_step by the private policy. */
    intent: string
  }
  /** Server-only parsed Last-Event-ID cursor for durable SSE replay. */
  streamAfterEventId?: number
}

/** V1 compatibility command; the numeric route id is converted before this boundary. */
export type RenameTutorConversationCommand = {
  type: 'rename_tutor_conversation'
  actor: ActorContext
  context: CommandContext
  conversationRef: string
  title: string
}

/** V1 compatibility command; omitted fields remain unchanged, including a legacy empty PATCH. */
export type UpdateTutorConversationContextCommand = {
  type: 'update_tutor_conversation_context'
  actor: ActorContext
  context: CommandContext
  conversationRef: string
  title?: string
  knowledgeBaseRefs?: string[]
  /** Student-owned preference for how this conversation's coach should respond. */
  learningRequirements?: string | null
}

/** Safe V1 compatibility projection; it is not a Prisma ChatSession row. */
export type TutorConversationRenameOutcome = {
  conversationRef: string
  learningProjectId?: number | null
  learningRequirements?: string | null
  projectId: number | null
  title: string | null
  subjectId: number | null
  subject: string | null
  grade: string | null
  selectedKbIds: string | null
  selectedModelId: number | null
  totalMessages: number
  totalTokens: number
  status: number
  startedAt: string
  endedAt: string | null
  createdAt: string
  updatedAt: string
}

/** V1 compatibility command; the adapter converts only validated numeric HTTP fields to stable refs. */
export type CreateTutorConversationCommand = {
  type: 'create_tutor_conversation'
  actor: ActorContext
  context: CommandContext
  title?: string
  subject: string
  grade: string
  knowledgeBaseRefs?: string[]
  /** Opt-in for an unbound ordinary conversation. An explicit empty selection wins. */
  initialTextbookQuestion?: string
  modelRef?: string
  learningProjectId?: number
  learningProjectVersion?: number
  /** A draft instruction selected before the first message is sent. */
  learningRequirements?: string | null
}

/** Safe V1 compatibility projection; numeric identity is restored by the HTTP adapter only. */
export type TutorConversationCreateOutcome = TutorConversationRenameOutcome & {
  selectedModel: { id: number; name: string; displayName: string | null; usageTag: string | null } | null
}

/** V1 compatibility command; model eligibility remains owned by TutorConversation. */
export type SetTutorConversationModelCommand = {
  type: 'set_tutor_conversation_model'
  actor: ActorContext
  context: CommandContext
  conversationRef: string
  modelRef: string
}

/** Safe outcome; the HTTP adapter restores the legacy numeric session/model fields. */
export type TutorConversationModelOutcome = {
  conversationRef: string
  modelRef: string
}

/** V1 compatibility read; model eligibility and safe projection remain owned by TutorConversation. */
export type TutorConversationModelsQuery = {
  view: 'tutor_conversation_models'
  actor: ActorContext
  context: Pick<CommandContext, 'requestId' | 'correlationId' | 'occurredAt'>
}

/** Deliberately excludes provider, modelCode, credentials, endpoints, weights, and management metadata. */
export type TutorConversationModelsProjection = {
  view: 'tutor_conversation_models'
  models: Array<{
    modelRef: string
    displayName: string
    usageTag: string | null
    label: string
  }>
}

/** V1 compatibility command; closing retains the conversation and its history. */
export type CloseTutorConversationCommand = {
  type: 'close_tutor_conversation'
  actor: ActorContext
  context: CommandContext
  conversationRef: string
}

/** V1 compatibility command; it closes every active conversation owned by the student without deleting history. */
export type CloseAllTutorConversationsCommand = {
  type: 'close_all_tutor_conversations'
  actor: ActorContext
  context: CommandContext
}

/** Legacy DELETE response, deliberately distinct from a physical deletion result. */
export type TutorConversationCloseOutcome = {
  conversationRef: string
  message: '删除成功'
}

/** HTTP restores its legacy field name while the owner reports the actual soft-close count. */
export type TutorConversationCloseAllOutcome = {
  closedCount: number
}

/** V1 compatibility read; the actor may only list their active conversations. */
export type TutorConversationsQuery = {
  view: 'tutor_conversations'
  actor: ActorContext
  context: Pick<CommandContext, 'requestId' | 'correlationId' | 'occurredAt'>
  subject?: string
}

/** Safe V1 compatibility projection; numeric ids and userId remain HTTP-only. */
export type TutorConversationsProjection = {
  view: 'tutor_conversations'
  conversations: Array<TutorConversationRenameOutcome & {
    selectedModel: { id: number; name: string; displayName: string | null; usageTag: string | null } | null
    messageCount: number
  }>
}

/** V1 compatibility read; messages remain scoped to the requesting student's conversation. */
export type TutorConversationMessagesQuery = {
  view: 'tutor_conversation_messages'
  actor: ActorContext
  context: Pick<CommandContext, 'requestId' | 'correlationId' | 'occurredAt'>
  conversationRef: string
  limit: number
  cursor?: string
  direction?: 'older'
}

/** Safe V1 compatibility projection; numeric ids are restored only by the HTTP adapter. */
export type TutorConversationMessagesProjection = {
  view: 'tutor_conversation_messages'
  messages: Array<{
    agentUi?: CoachAgentUi
    agentRetry?: CoachUiSubmission
    pdfReadPage?: number
    messageRef: string
    role: string
    content: string
    attachments: unknown | null
    sources: unknown | null
    contentType: string | null
    inputTokens: number | null
    outputTokens: number | null
    latencyMs: number | null
    sequence: number
    createdAt: string
    /** Present only for persisted assistant replies. */
    answerRef?: string
  }>
  nextCursor: string | null
}

export type MicroAssessmentResponse = {
  questionRef: string
  answer: string
}

/** A round owns question identity and grading; the student answers in fixed order only. */
export type LearningAnswerWorkspaceLocator = {
  workspaceKind: 'micro_assessment' | 'correction' | 'variant_practice' | 'spaced_retest'
  ownerRef: string
}

/** Opaque locators are fixed by LearningRound's persisted selection, never by a database id from the client. */
export type LearningAnswerWorkspaceAnswer =
  | { ordinal: number; inputKind: 'single_choice' | 'boolean'; optionRef: string }
  | { ordinal: number; inputKind: 'multiple_choice'; optionRefs: string[] }
  | { ordinal: number; inputKind: 'fill_blank'; values: Array<{ blankRef: string; value: string }> }

/** Presentation and every submit boundary use the same Unicode code-point limit. */
export const LEARNING_ANSWER_WORKSPACE_FILL_BLANK_MAX_LENGTH = 2000

export type LearningAnswerWorkspacePresentation = {
  schemaVersion: 1
  locator: LearningAnswerWorkspaceLocator
  workspaceKind: LearningAnswerWorkspaceLocator['workspaceKind']
  workspaceState: 'answering'
  ownerVersion: { kind: 'learning_round'; roundStateVersion: number }
  title: string
  progress: { current: number; total: number }
  questions: Array<
    | { ordinal: number; inputKind: 'single_choice'; prompt: string; options: Array<{ optionRef: string; label: string; content: string }>; required: true }
    | { ordinal: number; inputKind: 'multiple_choice'; prompt: string; options: Array<{ optionRef: string; label: string; content: string }>; required: true; minSelections: number; maxSelections: number }
    | { ordinal: number; inputKind: 'boolean'; prompt: string; options: [{ optionRef: string; label: string; content: string }, { optionRef: string; label: string; content: string }]; required: true }
    | { ordinal: number; inputKind: 'fill_blank'; prompt: string; blanks: Array<{ blankRef: string; label: string; maxLength: number }>; required: true }
  >
  primaryAction: { type: 'submit_micro_assessment' | 'submit_correction' | 'submit_variant_practice' | 'submit_spaced_retest' }
  secondaryAction: { type: 'return_to_learn' }
}

export type ReadAnswerWorkspaceQuery = {
  view: 'learning_answer_workspace'
  actor: ActorContext
  context: Pick<CommandContext, 'requestId' | 'correlationId' | 'occurredAt'>
  locator: LearningAnswerWorkspaceLocator
}

type SubmitLearningRoundMicroAssessmentBase = {
  type: 'submit_learning_round_micro_assessment'
  actor: ActorContext
  context: CommandContext
  roundRef: string
  expectedRoundVersion: number
}

/** Legacy string answers stay confined to the V1 adapter; the workspace uses opaque typed answers. */
export type SubmitLearningRoundMicroAssessmentCommand =
  | (SubmitLearningRoundMicroAssessmentBase & { selectionRef: string; answers: string[]; workspaceAnswers?: never })
  | (SubmitLearningRoundMicroAssessmentBase & { selectionRef?: never; answers?: never; workspaceAnswers: LearningAnswerWorkspaceAnswer[] })

/** Round-owned teachback restores every assessment binding on the server. */
export type SubmitLearningRoundTeachbackCommand = {
  type: 'submit_learning_round_teachback'
  actor: ActorContext
  context: CommandContext
  roundRef: string
  expectedRoundVersion: number
  explanation: string
}

/** The round restores the wrong-question identity; the client submits only its answer. */
type SubmitLearningRoundCorrectionBase = {
  type: 'submit_learning_round_correction'
  actor: ActorContext
  context: CommandContext
  roundRef: string
  expectedRoundVersion: number
  durationSeconds?: number
}
export type SubmitLearningRoundCorrectionCommand =
  | (SubmitLearningRoundCorrectionBase & { answer: string; workspaceAnswer?: never })
  | (SubmitLearningRoundCorrectionBase & { answer?: never; workspaceAnswer: LearningAnswerWorkspaceAnswer })

/** The round restores the fixed variant identity; the client submits only its answer. */
type SubmitLearningRoundVariantPracticeBase = {
  type: 'submit_learning_round_variant_practice'
  actor: ActorContext
  context: CommandContext
  roundRef: string
  expectedRoundVersion: number
}
export type SubmitLearningRoundVariantPracticeCommand =
  | (SubmitLearningRoundVariantPracticeBase & { answer: string; workspaceAnswer?: never })
  | (SubmitLearningRoundVariantPracticeBase & { answer?: never; workspaceAnswer: LearningAnswerWorkspaceAnswer })

export type SubmitMicroAssessmentCommand = {
  type: 'submit_micro_assessment'
  actor: ActorContext
  context: CommandContext
  unitRef: string
  assessmentRef: string
  contentRefs: string[]
  knowledgePointRefs: string[]
  responses: MicroAssessmentResponse[]
}

/**
 * OCR only proposes answers. A paper becomes a learning attempt only when the
 * learner explicitly confirms answers through the existing micro assessment
 * command, so recognition output can never become LearningEvidence by itself.
 */
export type PreparePaperAssessmentCommand = {
  type: 'prepare_paper_assessment'
  actor: ActorContext
  learnerRef: string
  context: CommandContext
  unitRef: string
  /** Student uploads carry only an opaque LearningAsset identity. The legacy teacher shape remains a temporary compatibility input. */
  upload: { assetRef: string } | { storageKey: string; fileName: string; mimeType: string; contentHash: string }
  source: 'student_self_upload' | 'teacher_collected_upload'
  /** Teacher input is only the selected class; ContentCatalog resolves the current teaching binding on the server. */
  teacherScope?: { classRef: string }
}

export type PaperAssessmentPreparation = {
  attemptRef: string
  learnerRef: string
  unitRef: string
  source: PreparePaperAssessmentCommand['source']
  authorizationScope: 'self' | 'teacher_class'
  ocr: {
    status: 'pending' | 'completed' | 'failed'
    candidates: Array<{ candidateRef: string; text: string; clarity: 'clear' | 'needs_review'; page?: number }>
    confirmationRequired: true
  }
}

/** Student-only safe read model for an existing OCR intake. */
export type PaperAssessmentQuery = {
  view: 'paper_assessment'
  actor: ActorContext
  attemptRef: string
  context: Pick<CommandContext, 'requestId' | 'correlationId' | 'occurredAt'>
}

export type PaperAssessmentProjection = {
  view: 'paper_assessment'
  attemptRef: string
  unitRef: string
  candidateVersion: number
  state: 'ocr_pending' | 'review_required' | 'ocr_failed' | 'confirmed'
  /** Safe status for a claimed reviewed confirmation. It never exposes worker or failure details. */
  recovery?: { state: 'pending' | 'processing' | 'failed'; retryAt?: string }
  candidates: Array<{
    candidateRef: string
    text: string
    clarity: 'clear' | 'needs_review'
    page?: number
    options?: Array<{ label: string; content: string }>
    answer?: string
    suggestions: Array<{
      suggestionRef: string
      sourceLabel: string
      type: string
      stem: string
      options: Array<{ label: string; content: string }>
    }>
  }>
}

/**
 * This is deliberately a separate command from OCR preparation.  The submitted
 * answers, rather than OCR candidates, are passed to the same micro-assessment
 * evidence/grade/correction pipeline as an ordinary three-question micro test.
 */
export type ConfirmPaperAssessmentCommand = {
  type: 'confirm_paper_assessment'
  actor: ActorContext
  context: CommandContext
  attemptRef: string
  responses: MicroAssessmentResponse[]
}

export type SelectReviewedPaperAssessmentCommand = {
  type: 'select_reviewed_paper_assessment'
  actor: ActorContext
  context: CommandContext
  attemptRef: string
  choices: Array<{ candidateRef: string; suggestionRef: string; answer: string }>
}

export type ConfirmReviewedPaperAssessmentCommand = {
  type: 'confirm_reviewed_paper_assessment'
  actor: ActorContext
  context: CommandContext
  attemptRef: string
}

/** Student-owned correction of one OCR candidate; opaque refs only, never a question identity. */
export type ReviewPaperAssessmentCandidateCommand = {
  type: 'review_paper_assessment_candidate'
  actor: ActorContext
  context: CommandContext
  attemptRef: string
  candidateRef: string
  expectedCandidateVersion: number
  text: string
  options?: Array<{ label: string; content: string }>
  answer: string
}

export type PaperAssessmentCandidateReview = {
  attemptRef: string
  candidateRef: string
  candidateVersion: number
  selectionInvalidated: boolean
}

export type PaperAssessmentOutcome = MicroAssessmentOutcome & {
  attemptRef: string
  learnerRef: string
  operatorRef: string
  confirmedByRef: string
  source: PreparePaperAssessmentCommand['source']
  authorizationScope: 'self' | 'teacher_class'
}

export type SubmitSpacedRetestCommand = {
  type: 'submit_spaced_retest'
  actor: ActorContext
  context: CommandContext
  unitRef: string
  taskRef: string
  responses: MicroAssessmentResponse[]
}

/** 复测读侧只提供本轮三题的作答投影，绝不返回答案或解析。 */
export type SpacedRetestQuestionsQuery = {
  view: 'spaced_retest_questions'
  actor: ActorContext
  context: Pick<CommandContext, 'requestId' | 'correlationId' | 'occurredAt'>
  lessonRef: string
  taskRef: string
  cycleRef: string
}

export type SpacedRetestQuestionsProjection = {
  view: 'spaced_retest_questions'
  lessonRef: string
  taskRef: string
  cycleRef: string
  questions: Array<{
    questionRef: string
    type: string
    stem: string
    options: Array<{ label: string; content: string }>
  }>
}

/** 计划中的薄弱巩固只读取物化任务已绑定的三题安全投影。 */
export type ReinforcementPracticeQuestionsQuery = {
  view: 'reinforcement_practice_questions'
  actor: ActorContext
  context: Pick<CommandContext, 'requestId' | 'correlationId' | 'occurredAt'>
  lessonRef: string
  taskRef: string
  knowledgePointRef: string
}

export type ReinforcementPracticeQuestionsProjection = {
  view: 'reinforcement_practice_questions'
  lessonRef: string
  taskRef: string
  knowledgePointRef: string
  questions: SpacedRetestQuestionsProjection['questions']
}

export type SubmitReinforcementPracticeCommand = {
  type: 'submit_reinforcement_practice'
  actor: ActorContext
  context: CommandContext
  unitRef: string
  taskRef: string
  knowledgePointRef: string
  responses: MicroAssessmentResponse[]
}

export type ReinforcementPracticeOutcome = {
  unitId: string
  correlationId: string
  stateVersion: number
  state: 'completed'
  reinforcement: {
    taskRef: string
    total: number
    correct: number
    score: number
    items: MicroAssessmentGrade['items']
  }
  wrongQuestionRefs: string[]
  evidenceRefs: string[]
  nextAction: 'continue'
}

/** #31 的五题强化周期；旧的三题计划强化保持原样。 */
export type StartReinforcementCycleCommand = {
  type: 'start_reinforcement_cycle'
  actor: ActorContext
  context: CommandContext
  lessonRef: string
  chapterRef: string
  knowledgePointRef: string
  selectionBusinessKey: string
}
export type SubmitReinforcementCycleCommand = {
  type: 'submit_reinforcement_cycle'
  actor: ActorContext
  context: CommandContext
  lessonRef: string
  chapterRef: string
  knowledgePointRef: string
  taskRef: string
  selectionBusinessKey: string
  responses: MicroAssessmentResponse[]
}
export type ReinforcementCycleProjection = {
  taskRef: string
  replayed: boolean
  selectionRef: string
  questions: SpacedRetestQuestionsProjection['questions']
}
export type ReinforcementCycleOutcome = {
  taskRef: string
  selectionRef: string
  correct: 5
  total: 5
  retestTaskRef: string
  earliestAt: string
  latestAt: string
  evidenceRefs: string[]
}
export type SubmitReinforcementRecheckCommand = SubmitReinforcementCycleCommand & { type: 'submit_reinforcement_recheck'; retestTaskRef: string }
export type ReinforcementRecheckOutcome = { taskRef: string; retestTaskRef: string; selectionRef: string; correct: number; state: 'awaiting_teachback' | 'needs_reinforcement'; evidenceRefs: string[] }

/**
 * The recovery seam deliberately accepts only the canonical task identity.
 * Lesson/chapter/knowledge-point and selection business keys are recovered from
 * the persisted task chain, never supplied by a role adapter.
 */
export type TaskBoundTargetedPracticeQuery = {
  view: 'task_bound_targeted_practice'
  actor: ActorContext
  context: Pick<CommandContext, 'requestId' | 'correlationId' | 'occurredAt'>
  taskRef: string
}
export type TaskBoundTargetedPracticeProjection = {
  view: 'task_bound_targeted_practice'
  taskRef: string
  selectionRef: string
  sourceRevision: string
  stage: 'first_five' | 'awaiting_recheck' | 'last_three' | 'completion_recovery' | 'completed'
  questions: SpacedRetestQuestionsProjection['questions']
}
export type SubmitTaskBoundTargetedPracticeCommand = {
  type: 'submit_task_bound_targeted_practice'
  actor: ActorContext
  context: CommandContext
  taskRef: string
  responses: MicroAssessmentResponse[]
}

/**
 * AI 教练首版的结构化轮次。它是 LearningUnit 的公开用例，而不是聊天会话
 * 或客户端状态机。task 来源只接受稳定 taskRef；其真实子类、课时和知识点
 * 均由 LearningUnit 在服务端重新解析，调用方不得拼装目标。
 */
export type LearningRoundState = 'active' | 'paused' | 'completed'
export type LearningRoundPhase = 'explanation' | 'micro_assessment' | 'correction' | 'variant_practice' | 'teachback' | 'spaced_retest_reteach' | 'completed'
export type LearningRoundRecoveryAction = {
  code: 'return_to_lesson'
  lessonRef: string
} | { code: 'return_to_tasks' } | { code: 'return_to_wrong_book' }
export type LearningRoundPrimaryAction = {
  code: 'start_learning' | 'pause_learning' | 'resume_learning' | 'continue_explanation' | 'complete_teacher_task' | 'view_completed_task' | 'submit_micro_assessment' | 'submit_correction' | 'submit_variant_practice' | 'explain_reasoning' | 'view_spaced_retest'
}
export type KnowledgePointLearningRoundTarget = {
  contract: 'goal-contract.v1'
  kind: 'knowledge_point'
  source: 'self_lesson' | 'teacher_task' | 'spaced_retest_task' | 'wrong_question'
  lessonRef: string
  courseRef: string
  lessonTitle: string
  knowledgePointRef: string
  knowledgePointTitle: string
  contentRefs: string[]
  completionPath: Array<'explanation' | 'correction' | 'variant_practice' | 'micro_assessment' | 'teachback' | 'spaced_retest'>
  /** Seals the target contract: a knowledge-point round cannot carry task-only proof fields. */
  taskRef?: never
  publicationRef?: never
  targetRef?: never
  completionPolicy?: never
}
/** A pending wrong question without a formal knowledge point can only be corrected. */
export type WrongQuestionCorrectionOnlyLearningRoundTarget = {
  contract: 'goal-contract.v1'
  kind: 'wrong_question_correction'
  source: 'wrong_question'
  wrongQuestionRef: string
  title: string
  completionPath: ['correction']
  lessonRef?: never
  courseRef?: never
  lessonTitle?: never
  knowledgePointRef?: never
  knowledgePointTitle?: never
  contentRefs?: never
  taskRef?: never
  publicationRef?: never
  targetRef?: never
  completionPolicy?: never
}
export type TeacherTaskLearningRoundTarget = {
  contract: 'goal-contract.v1'
  kind: 'teacher_task'
  source: 'teacher_task'
  taskRef: string
  publicationRef: string
  targetRef: string
  completionPolicy: 'student_confirmation'
  completionPath: ['explanation', 'student_confirmation']
  /** Seals the target contract: a task-only round must not masquerade as a knowledge-point goal. */
  lessonRef?: never
  courseRef?: never
  lessonTitle?: never
  knowledgePointRef?: never
  knowledgePointTitle?: never
  contentRefs?: never
}
export type LearningRoundTarget = KnowledgePointLearningRoundTarget | WrongQuestionCorrectionOnlyLearningRoundTarget | TeacherTaskLearningRoundTarget
export type LearningRoundResult = {
  roundRef: string
  target: LearningRoundTarget
  goalVersion: string
  roundVersion: number
  state: LearningRoundState
  phase: LearningRoundPhase
  /** Safe immutable prompt projection; grading data stays private to LearningUnit. */
  microAssessment?: {
    selectionRef: string
    questions: Array<{
      ordinal: number
      type: string
      stem: string
      options: Array<{ label: string; content: string }>
    }>
  }
  /** Safe fixed variant projection; its question identity stays private to the round. */
  variantPractice?: Omit<VariantPracticeQuestion, 'questionRef'>
  /** Present only while the server-owned low-score recovery is awaiting correction. */
  correction?: {
    ordinal: number
    type: string
    stem: string
    options: Array<{ label: string; content: string }>
  }
  primaryAction: LearningRoundPrimaryAction
  recoveryAction: LearningRoundRecoveryAction
  correlationId: string
}
/** A server-issued confirmation binds the switch to the exact active round version. */
export type LearningRoundConfirmSwitchAction = {
  code: 'confirm_switch'
  activeRoundRef: string
  expectedRoundVersion: number
}
export type LearningRoundSwitchConfirmation = {
  view: 'learning_round_switch_confirmation'
  activeRound: LearningRoundResult
  action: LearningRoundConfirmSwitchAction
}
export type LearningRoundCommandResult = LearningRoundResult | LearningRoundSwitchConfirmation
export type LearningRoundPreviewQuery = {
  view: 'learning_round_preview'
  actor: ActorContext
  context: Pick<CommandContext, 'requestId' | 'correlationId' | 'occurredAt'>
  lessonRef?: string
  knowledgePointRef?: string
  taskRef?: string
  wrongQuestionRef?: string
}
export type LearningRoundPreview = {
  view: 'learning_round_preview'
  target: LearningRoundTarget
  goalVersion: string
  entryAssessment: {
    kind: 'first_learning'
  } | {
    /** A prior lesson exists, but it was not completed on the learner's previous calendar day. */
    kind: 'previous_learning_review_unavailable'
  } | {
    kind: 'previous_learning_review_available'
    previousLessonRef: string
    previousKnowledgePointRef: string
    prompt: '是否要进行昨日内容小测？'
  }
  recommendedKnowledgePointRef?: string
  knowledgePointCandidates: Array<{
    knowledgePointRef: string
    title: string
  }>
  primaryAction: LearningRoundPrimaryAction
  recoveryAction: LearningRoundRecoveryAction
}
export type LearningRoundQuery = {
  view: 'learning_round'
  actor: ActorContext
  context: Pick<CommandContext, 'requestId' | 'correlationId' | 'occurredAt'>
} & (
  | {
      roundRef?: string
      /** A canonical lesson-scoped current read never reveals another active target. */
      lessonRef?: string
      taskRef?: never
    }
  | {
      /** Read the student's completed teacher knowledge-point round for this task. */
      taskRef: string
      roundRef?: never
      lessonRef?: never
    }
)
export type StartLearningRoundCommand = {
  type: 'start_learning_round'
  actor: ActorContext
  context: CommandContext
  lessonRef?: string
  knowledgePointRef?: string
  taskRef?: string
  wrongQuestionRef?: string
  expectedGoalVersion: string
  confirmSwitch?: LearningRoundConfirmSwitchAction
}
export type CompleteLearningRoundTeacherTaskCommand = {
  type: 'complete_learning_round_teacher_task'
  actor: ActorContext
  context: CommandContext
  roundRef: string
  expectedRoundVersion: number
}
export type PauseLearningRoundCommand = {
  type: 'pause_learning_round'
  actor: ActorContext
  context: CommandContext
  roundRef: string
  expectedRoundVersion: number
}
export type ResumeLearningRoundCommand = {
  type: 'resume_learning_round'
  actor: ActorContext
  context: CommandContext
  roundRef: string
  expectedRoundVersion: number
  confirmSwitch?: LearningRoundConfirmSwitchAction
}

export type WrongQuestionReviewIntent = {
  cycleId: number
  completedThrough: 0 | 3 | 7
}

export type WrongQuestionReflectionReceipt = {
  id: number
  status: 'correct' | 'incorrect' | 'pending'
  submittedAt: string
  submittedAnswer: string | null
}

/** A correction of a frozen question within one published Test Center attempt. */
export type TestCenterCorrectionIntent = {
  attemptId: string
  questionId: string
}

export type SubmitCorrectionCommand = {
  type: 'submit_correction'
  actor: ActorContext
  context: CommandContext
  wrongQuestionRef: string
  answer: string
  durationSeconds?: number
  review?: WrongQuestionReviewIntent
  reflection?: true
  testCenter?: TestCenterCorrectionIntent
}

export type SubmitVariantPracticeCommand = {
  type: 'submit_variant_practice'
  actor: ActorContext
  context: CommandContext
  unitRef: string
  wrongQuestionRef: string
  questionRef: string
  answer: string
}

export type MicroAssessmentGrade = {
  items: Array<{
    questionRef: string
    correct: boolean
    title?: string
    type?: string
    userAnswer?: string
    correctAnswer?: string
    analysis?: string | null
  }>
  knowledgePointRefs?: string[]
}

export type ExplainReasoningCommand = {
  type: 'explain_reasoning'
  actor: ActorContext
  context: CommandContext
  unitRef: string
  assessmentRef: string
  contentRefs: string[]
  knowledgePointRefs: string[]
  explanation: string
  followUpQuestion?: string
  followUpAnswer?: string
  modelRef?: string
}

export type TeachbackEvaluation = {
  conceptCorrect: boolean
  evidenceUsed: boolean
  logicalSteps: boolean
  followUpHandled: boolean
  feedback: string
  followUpQuestion?: string
}

export type LearningAttachment = {
  type: 'image' | 'pdf' | 'word' | 'excel' | 'csv' | 'txt'
  url: string
  fileName: string
  mimeType: string
  size?: number
}

export type LearningOutcome = {
  unitId: string
  correlationId: string
  stateVersion: number
  state: 'learning'
  answer: {
    content: string
    sources: LearningSourceCitation[]
  }
  messages?: {
    learner: LearningMessage
    tutor: LearningMessage
  }
  retrieval?: LearningRetrievalSummary
  evidenceRefs: string[]
  nextAction: 'continue'
  coachAction?: CoachActionProposal
  goalSuggestion?: {
    contract: 'goal-suggestion.v1'
    action: 'preview_goal'
    candidates: Array<{ lessonRef: string; lessonTitle: string; knowledgePointRef: string; title: string; reasonCode: 'exact_name' | 'contained_name' | 'bigram_overlap' | 'section_heading'; versionFence: string }>
  }
}

/** Server policy output for a round-aware non-streaming Ask. It never advances round state. */
export type CoachActionProposal = {
  contract: 'coach-action.v1'
  code: 'answer' | 'hint' | 'reteach' | 'start_micro_assessment' | 'submit_micro_assessment' | 'explain_reasoning' | 'retry_current_step'
  roundRef: string
  expectedRoundVersion: number
  phase: LearningRoundPhase
}

export type MicroAssessmentOutcome = {
  unitId: string
  correlationId: string
  stateVersion: number
  state: 'learning' | 'checking' | 'correcting'
  assessment: {
    assessmentRef: string
    total: number
    correct: number
    score: number
    items: MicroAssessmentGrade['items']
  }
  mastery: 'not_mastered' | 'reinforcing' | 'awaiting_teachback'
  wrongQuestionRefs: string[]
  evidenceRefs: string[]
  nextAction: 'reteach' | 'correction' | 'explain_reasoning'
}

/** Student-safe post-assessment summary. It deliberately excludes answers, evidence and wrong-question identities. */
export type LearningRoundAssessmentFeedback = {
  total: number
  correct: number
  score: number
  nextAction: MicroAssessmentOutcome['nextAction']
}

export type CorrectionOutcome = {
  unitId: string
  correlationId: string
  stateVersion: number
  state: 'checking' | 'correcting'
  /** The evidence record created by this exact correction effect. */
  effectRef: string
  /** Present when the canonical WrongQuestion lifecycle owner participated. */
  beforeSourceRevision?: string
  afterSourceRevision?: string
  correction: {
    wrongQuestionRef: string
    questionRef: string
    correct: boolean
    correctAnswer: string
    analysis: string | null
    wrongCount: number
    resolved: boolean
    mastered?: boolean
  }
  variantPractice?: VariantPracticeQuestion
  reflection?: WrongQuestionReflectionReceipt
  evidenceRefs: string[]
  nextAction: 'variant_practice' | 'repeat_micro_assessment' | 'retry_correction'
}

export type VariantPracticeQuestion = {
  questionRef: string
  type: string
  title: string
  difficulty: number
  options: Array<{ label: string; content: string }>
}

export type VariantPracticeOutcome = {
  unitId: string
  correlationId: string
  stateVersion: number
  state: 'checking' | 'correcting'
  variantPractice: {
    wrongQuestionRef: string
    questionRef: string
    correct: boolean
    correctAnswer: string
    analysis: string | null
  }
  mastery: 'reinforcing'
  evidenceRefs: string[]
  nextAction: 'repeat_micro_assessment' | 'retry_variant_practice'
}

export type TeachbackOutcome = {
  unitId: string
  correlationId: string
  stateVersion: number
  state: 'checking' | 'completed'
  teachback: {
    passed: boolean
    score: number
    dimensions: Omit<TeachbackEvaluation, 'feedback' | 'followUpQuestion'>
    feedback: string
    followUpQuestion?: string
  }
  mastery: 'awaiting_teachback' | 'initial_mastery'
  retest?: {
    earliestAt: string
    latestAt: string
  }
  nextTask?: {
    taskRef: string
    dueAt: string
  }
  evidenceRefs: string[]
  nextAction: 'explain_reasoning' | 'spaced_retest'
}

export type SpacedRetestOutcome = {
  unitId: string
  correlationId: string
  stateVersion: number
  state: 'completed' | 'correcting' | 'learning'
  retest: {
    taskRef: string
    total: number
    correct: number
    score: number
    items: MicroAssessmentGrade['items']
  }
  mastery: 'stable_mastery' | 'needs_reinforcement'
  wrongQuestionRefs: string[]
  evidenceRefs: string[]
  nextAction: 'continue' | 'correction' | 'reteach'
}

export type LearningMessage = {
  agentUi?: CoachAgentUi
  messageRef: string
  conversationRef: string
  role: 'user' | 'assistant'
  content: string
  sequence: number
  occurredAt: string
  /** Present only for persisted assistant replies. */
  answerRef?: string
}

export type LearningRetrievalSummary = {
  performed: true
  knowledgeBaseRef: string
  totalFound: number
  mode: 'section_location' | 'outline' | 'semantic'
}

// Ephemeral delivery feedback. It is not an answer event and is never replayed as learning evidence.
export type AskStreamOptions = {
  signal?: AbortSignal
  onProgress?: (stage: 'material' | 'coach') => void
  onTiming?: (mark: 'session' | 'history' | 'authorize' | 'version' | 'integrity' | 'catalog' | 'source' | 'reuse'
    | 'index' | 'layer' | 'preview' | 'read' | 'recognize' | 'recognized' | 'lookup' | 'returned'
    | 'model' | 'first' | 'end' | 'tool' | 'toolEnd' | 'text'
    | 'guideSource' | 'guideText' | 'guideCheck' | 'toolInput') => void
}

export type LearningStreamEvent =
  | { type: 'text_delta'; text: string; eventId?: number }
  | { type: 'agent_ui'; agentUi: CoachAgentUi; agentUiUpdates?: CoachAgentUiUpdate[]; eventId?: number }
  /** `outcome` is absent only for a durable journal replay: the original result was already committed. */
  | { type: 'completed'; outcome?: LearningOutcome; eventId?: number }
  | { type: 'failed'; code: LearningCoreErrorCode; message: string; eventId?: number; reason?: 'upstream_timeout' }

export interface LearningUnit {
  read(query: PaperAssessmentQuery): Promise<PaperAssessmentProjection>
  read(query: SpacedRetestQuestionsQuery): Promise<SpacedRetestQuestionsProjection>
  read(query: ReinforcementPracticeQuestionsQuery): Promise<ReinforcementPracticeQuestionsProjection>
  read(query: TaskBoundTargetedPracticeQuery): Promise<TaskBoundTargetedPracticeProjection>
  read(query: LearningRoundPreviewQuery): Promise<LearningRoundPreview>
  read(query: LearningRoundQuery): Promise<{ view: 'learning_round'; round: LearningRoundResult | null }>
  read(query: ReadAnswerWorkspaceQuery): Promise<LearningAnswerWorkspacePresentation>
  read(query: TutorConversationsQuery): Promise<TutorConversationsProjection>
  read(query: TutorConversationMessagesQuery): Promise<TutorConversationMessagesProjection>
  read(query: TutorConversationModelsQuery): Promise<TutorConversationModelsProjection>
  execute(command: CoachLearningCommand): Promise<LearningOutcome | CoachActionProposal>
  execute(command: AskLearningCommand): Promise<LearningOutcome>
  execute(command: CreateTutorConversationCommand): Promise<TutorConversationCreateOutcome>
  execute(command: SetTutorConversationModelCommand): Promise<TutorConversationModelOutcome>
  execute(command: RenameTutorConversationCommand): Promise<TutorConversationRenameOutcome>
  execute(command: UpdateTutorConversationContextCommand): Promise<TutorConversationRenameOutcome>
  execute(command: CloseTutorConversationCommand): Promise<TutorConversationCloseOutcome>
  execute(command: CloseAllTutorConversationsCommand): Promise<TutorConversationCloseAllOutcome>
  execute(command: PreparePaperAssessmentCommand): Promise<PaperAssessmentPreparation>
  execute(command: ConfirmPaperAssessmentCommand): Promise<PaperAssessmentOutcome>
  execute(command: SelectReviewedPaperAssessmentCommand): Promise<{ attemptRef: string; selectionRef: string; selectedCount: 3 }>
  execute(command: ConfirmReviewedPaperAssessmentCommand): Promise<PaperAssessmentOutcome>
  execute(command: ReviewPaperAssessmentCandidateCommand): Promise<PaperAssessmentCandidateReview>
  execute(command: SubmitMicroAssessmentCommand): Promise<MicroAssessmentOutcome>
  execute(command: SubmitLearningRoundMicroAssessmentCommand): Promise<MicroAssessmentOutcome>
  execute(command: SubmitLearningRoundTeachbackCommand): Promise<TeachbackOutcome>
  execute(command: SubmitLearningRoundCorrectionCommand): Promise<CorrectionOutcome>
  execute(command: SubmitLearningRoundVariantPracticeCommand): Promise<VariantPracticeOutcome>
  execute(command: SubmitCorrectionCommand): Promise<CorrectionOutcome>
  execute(command: SubmitVariantPracticeCommand): Promise<VariantPracticeOutcome>
  execute(command: ExplainReasoningCommand): Promise<TeachbackOutcome>
  execute(command: SubmitSpacedRetestCommand): Promise<SpacedRetestOutcome>
  execute(command: SubmitReinforcementPracticeCommand): Promise<ReinforcementPracticeOutcome>
  execute(command: StartReinforcementCycleCommand): Promise<ReinforcementCycleProjection>
  execute(command: SubmitReinforcementCycleCommand): Promise<ReinforcementCycleOutcome>
  execute(command: SubmitReinforcementRecheckCommand): Promise<ReinforcementRecheckOutcome>
  execute(command: SubmitTaskBoundTargetedPracticeCommand): Promise<ReinforcementCycleOutcome | ReinforcementRecheckOutcome>
  execute(command: StartLearningRoundCommand): Promise<LearningRoundCommandResult>
  execute(command: PauseLearningRoundCommand): Promise<LearningRoundResult>
  execute(command: ResumeLearningRoundCommand): Promise<LearningRoundCommandResult>
  execute(command: CompleteLearningRoundTeacherTaskCommand): Promise<LearningRoundResult>
  stream(command: AskLearningCommand, options?: AskStreamOptions): AsyncIterable<LearningStreamEvent>
  stream(command: CoachLearningCommand): AsyncIterable<LearningStreamEvent>
}

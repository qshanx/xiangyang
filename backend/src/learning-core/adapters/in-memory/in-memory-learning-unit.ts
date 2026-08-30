import type {
  AskLearningCommand,
  CoachLearningCommand,
  CoachActionProposal,
  CloseAllTutorConversationsCommand,
  CloseTutorConversationCommand,
  CorrectionOutcome,
  CreateTutorConversationCommand,
  ExplainReasoningCommand,
  LearningOutcome,
  Intervention,
  LearningSourceCitation,
  LearningStreamEvent,
  LearningUnit,
  RenameTutorConversationCommand,
  ConfirmPaperAssessmentCommand,
  ConfirmReviewedPaperAssessmentCommand,
  ReviewPaperAssessmentCandidateCommand,
  PaperAssessmentCandidateReview,
  PaperAssessmentOutcome,
  PaperAssessmentPreparation,
  PaperAssessmentProjection,
  PaperAssessmentQuery,
  PreparePaperAssessmentCommand,
  SelectReviewedPaperAssessmentCommand,
  MicroAssessmentOutcome,
  SubmitMicroAssessmentCommand,
  SubmitLearningRoundMicroAssessmentCommand,
  SubmitLearningRoundCorrectionCommand,
  SubmitLearningRoundVariantPracticeCommand,
  SubmitLearningRoundTeachbackCommand,
  SubmitCorrectionCommand,
  SubmitVariantPracticeCommand,
  SubmitSpacedRetestCommand,
  SubmitReinforcementPracticeCommand,
  ReinforcementPracticeOutcome,
  ReinforcementPracticeQuestionsProjection,
  ReinforcementPracticeQuestionsQuery,
  ReinforcementCycleOutcome,
  ReinforcementCycleProjection,
  StartReinforcementCycleCommand,
  SubmitReinforcementCycleCommand,
  SubmitReinforcementRecheckCommand,
  ReinforcementRecheckOutcome,
  TaskBoundTargetedPracticeProjection,
  TaskBoundTargetedPracticeQuery,
  SubmitTaskBoundTargetedPracticeCommand,
  LearningRoundPreview,
  LearningRoundPreviewQuery,
  LearningRoundQuery,
  LearningRoundCommandResult,
  LearningRoundResult,
  LearningAnswerWorkspacePresentation,
  ReadAnswerWorkspaceQuery,
  StartLearningRoundCommand,
  PauseLearningRoundCommand,
  ResumeLearningRoundCommand,
  CompleteLearningRoundTeacherTaskCommand,
  SetTutorConversationModelCommand,
  SpacedRetestOutcome,
  SpacedRetestQuestionsProjection,
  SpacedRetestQuestionsQuery,
  TeachbackOutcome,
  TutorConversationCloseAllOutcome,
  TutorConversationCloseOutcome,
  TutorConversationCreateOutcome,
  TutorConversationMessagesProjection,
  TutorConversationMessagesQuery,
  TutorConversationModelOutcome,
  TutorConversationModelsProjection,
  TutorConversationModelsQuery,
  TutorConversationRenameOutcome,
  TutorConversationsProjection,
  TutorConversationsQuery,
  UpdateTutorConversationContextCommand,
  VariantPracticeOutcome,
} from '../../public/v1'
import { validateAskCommand } from '../../implementation/validate-ask-command'
import { validateLearningSourceCitations } from '../../implementation/validate-learning-ref-result'
import { LearningCoreError } from '../../public/v1'
import type { LearningEvidence } from '../../evidence/public/v1'
import { MicroAssessmentHandler } from '../../implementation/micro-assessment-handler'
import { TeachbackHandler } from '../../implementation/teachback-handler'
import { CorrectionHandler } from '../../implementation/correction-handler'
import { VariantPracticeHandler } from '../../implementation/variant-practice-handler'
import type {
  CorrectionAttemptProcessor,
  VariantPracticeAttemptProcessor,
  MicroAssessmentGrader,
  MicroAssessmentRecorder,
  TeachbackEvaluator,
  SpacedRetestRecorder,
  PaperAssessmentAccess,
  PaperAssessmentAttemptStore,
  PaperAssessmentUploadPort,
  PaperAssessmentOcrPort,
  PaperSelectionGrader,
  SpacedRetestQuestionReader,
} from '../../implementation/ports'
import { SpacedRetestHandler } from '../../implementation/spaced-retest-handler'
import { PaperAssessmentHandler } from '../../implementation/paper-assessment-handler'
import { InMemoryPaperAssessmentAttemptStore } from './in-memory-paper-assessment-attempt-store'
import { InMemoryPaperAssessmentUpload } from './in-memory-paper-assessment-upload'

type InMemoryAnswer = {
  content: string
  sources?: LearningSourceCitation[]
}

function isSubmitReinforcementRecheckCommand(command: unknown): command is SubmitReinforcementRecheckCommand {
  return typeof command === 'object'
    && command !== null
    && (command as { type?: unknown }).type === 'submit_reinforcement_recheck'
}

type InMemoryLearningUnitOptions = {
  evidence?: LearningEvidence
  microAssessmentGrader?: MicroAssessmentGrader
  microAssessmentRecorder?: MicroAssessmentRecorder
  teachbackEvaluator?: TeachbackEvaluator
  correctionAttemptProcessor?: CorrectionAttemptProcessor
  variantPracticeAttemptProcessor?: VariantPracticeAttemptProcessor
  spacedRetestRecorder?: SpacedRetestRecorder
  intervention?: Intervention
  paperAssessmentOcr?: PaperAssessmentOcrPort
  paperAssessmentAccess?: PaperAssessmentAccess
  paperAssessmentAttempts?: PaperAssessmentAttemptStore
  paperAssessmentUploads?: PaperAssessmentUploadPort
  paperQuestionSuggestions?: import('../../implementation/ports').PaperQuestionSuggestionResolver
  paperQuestionSelection?: import('../../implementation/ports').PaperQuestionSelectionResolver
  paperSelectionGrader?: PaperSelectionGrader
  spacedRetestQuestions?: SpacedRetestQuestionReader
  reinforcementCycle?: { start(command: StartReinforcementCycleCommand): Promise<ReinforcementCycleProjection>; submit(command: SubmitReinforcementCycleCommand): Promise<ReinforcementCycleOutcome>; recheck(command: SubmitReinforcementRecheckCommand): Promise<ReinforcementRecheckOutcome>; read?(query: TaskBoundTargetedPracticeQuery): Promise<TaskBoundTargetedPracticeProjection>; submitTaskBound?(command: SubmitTaskBoundTargetedPracticeCommand): Promise<ReinforcementCycleOutcome | ReinforcementRecheckOutcome> }
  learningRound?: {
    read(query: LearningRoundPreviewQuery): Promise<LearningRoundPreview>
    read(query: LearningRoundQuery): Promise<{ view: 'learning_round'; round: LearningRoundResult | null }>
    read(query: ReadAnswerWorkspaceQuery): Promise<LearningAnswerWorkspacePresentation>
    execute(command: StartLearningRoundCommand): Promise<LearningRoundCommandResult>
    execute(command: PauseLearningRoundCommand): Promise<LearningRoundResult>
    execute(command: ResumeLearningRoundCommand): Promise<LearningRoundCommandResult>
    execute(command: CompleteLearningRoundTeacherTaskCommand): Promise<LearningRoundResult>
    replaySpacedRetestReceipt(command: SubmitLearningRoundMicroAssessmentCommand): Promise<SpacedRetestOutcome | undefined>
    prepareSpacedRetestRecovery(command: SubmitLearningRoundMicroAssessmentCommand): Promise<import('../../round/implementation/learning-round-handler').LearningRoundSpacedRetestExecution | undefined>
    prepareMicroAssessment(command: SubmitLearningRoundMicroAssessmentCommand): Promise<import('../../round/implementation/learning-round-handler').LearningRoundMicroAssessmentExecution | import('../../round/implementation/learning-round-handler').LearningRoundSpacedRetestExecution>
    completeMicroAssessment(command: SubmitLearningRoundMicroAssessmentCommand, outcome: MicroAssessmentOutcome): Promise<void>
    completeSpacedRetest(command: SubmitLearningRoundMicroAssessmentCommand, outcome: SpacedRetestOutcome): Promise<void>
    prepareCorrection(command: SubmitLearningRoundCorrectionCommand): Promise<import('../../round/implementation/learning-round-handler').LearningRoundCorrectionExecution>
    completeCorrection(command: SubmitLearningRoundCorrectionCommand, outcome: CorrectionOutcome): Promise<void>
    prepareVariantPractice(command: SubmitLearningRoundVariantPracticeCommand): Promise<import('../../round/implementation/learning-round-handler').LearningRoundVariantPracticeExecution>
    completeVariantPractice(command: SubmitLearningRoundVariantPracticeCommand, outcome: VariantPracticeOutcome): Promise<void>
    prepareTeachback(command: SubmitLearningRoundTeachbackCommand): Promise<import('../../round/implementation/learning-round-handler').LearningRoundTeachbackExecution>
    completeTeachback(command: SubmitLearningRoundTeachbackCommand, outcome: TeachbackOutcome): Promise<void>
    proposeCoachingAction?(command: CoachLearningCommand): Promise<{ allowAsk: boolean; proposal: CoachActionProposal }>
  }
  tutorConversation?: {
    create(command: CreateTutorConversationCommand): Promise<TutorConversationCreateOutcome>
    setModel(command: SetTutorConversationModelCommand): Promise<TutorConversationModelOutcome>
    rename(command: RenameTutorConversationCommand): Promise<TutorConversationRenameOutcome>
    updateContext(command: UpdateTutorConversationContextCommand): Promise<TutorConversationRenameOutcome>
    close(command: CloseTutorConversationCommand): Promise<TutorConversationCloseOutcome>
    closeAll(command: CloseAllTutorConversationsCommand): Promise<TutorConversationCloseAllOutcome>
    list(query: TutorConversationsQuery): Promise<TutorConversationsProjection>
    listMessages(query: TutorConversationMessagesQuery): Promise<TutorConversationMessagesProjection>
    listModels(query: TutorConversationModelsQuery): Promise<TutorConversationModelsProjection>
  }
}

export class InMemoryLearningUnit implements LearningUnit {
  private readonly paperAssessmentAttempts: PaperAssessmentAttemptStore

  constructor(
    private readonly answer: InMemoryAnswer,
    private readonly options: InMemoryLearningUnitOptions = {},
  ) {
    this.paperAssessmentAttempts = options.paperAssessmentAttempts || new InMemoryPaperAssessmentAttemptStore()
  }

  async read(query: PaperAssessmentQuery): Promise<PaperAssessmentProjection>
  async read(query: SpacedRetestQuestionsQuery): Promise<SpacedRetestQuestionsProjection>
  async read(query: ReinforcementPracticeQuestionsQuery): Promise<ReinforcementPracticeQuestionsProjection>
  async read(query: TaskBoundTargetedPracticeQuery): Promise<TaskBoundTargetedPracticeProjection>
  async read(query: LearningRoundPreviewQuery): Promise<LearningRoundPreview>
  async read(query: LearningRoundQuery): Promise<{ view: 'learning_round'; round: LearningRoundResult | null }>
  async read(query: ReadAnswerWorkspaceQuery): Promise<LearningAnswerWorkspacePresentation>
  async read(query: TutorConversationsQuery): Promise<TutorConversationsProjection>
  async read(query: TutorConversationMessagesQuery): Promise<TutorConversationMessagesProjection>
  async read(query: TutorConversationModelsQuery): Promise<TutorConversationModelsProjection>
  async read(query: PaperAssessmentQuery | SpacedRetestQuestionsQuery | ReinforcementPracticeQuestionsQuery | TaskBoundTargetedPracticeQuery | LearningRoundPreviewQuery | LearningRoundQuery | ReadAnswerWorkspaceQuery | TutorConversationsQuery | TutorConversationMessagesQuery | TutorConversationModelsQuery): Promise<PaperAssessmentProjection | SpacedRetestQuestionsProjection | ReinforcementPracticeQuestionsProjection | TaskBoundTargetedPracticeProjection | LearningRoundPreview | { view: 'learning_round'; round: LearningRoundResult | null } | LearningAnswerWorkspacePresentation | TutorConversationsProjection | TutorConversationMessagesProjection | TutorConversationModelsProjection> {
    if (query.view === 'tutor_conversations') {
      if (!this.options.tutorConversation) throw new LearningCoreError('dependency_unavailable', '会话服务暂不可用')
      return this.options.tutorConversation.list(query)
    }
    if (query.view === 'tutor_conversation_messages') {
      if (!this.options.tutorConversation) throw new LearningCoreError('dependency_unavailable', '会话服务暂不可用')
      return this.options.tutorConversation.listMessages(query)
    }
    if (query.view === 'tutor_conversation_models') {
      if (!this.options.tutorConversation) throw new LearningCoreError('dependency_unavailable', '会话服务暂不可用')
      return this.options.tutorConversation.listModels(query)
    }
    if (query.view === 'paper_assessment') {
      if (!this.options.paperAssessmentOcr) throw new LearningCoreError('dependency_unavailable', '试卷识别服务暂不可用')
      return new PaperAssessmentHandler(
        this.paperAssessmentAttempts,
        this.options.paperAssessmentOcr,
        new MicroAssessmentHandler(this.options.microAssessmentGrader || { grade: async () => ({ items: [] }) }, this.options.evidence, this.options.microAssessmentRecorder),
        this.options.paperAssessmentAccess || { authorize: async () => undefined, authorizeTeacher: async () => undefined, authorizeStudent: async () => 'self' },
        this.options.paperAssessmentUploads || new InMemoryPaperAssessmentUpload(),
        this.options.paperQuestionSuggestions,
        this.options.paperQuestionSelection,
        this.options.paperSelectionGrader,
      ).read(query)
    }
    if (query.view === 'learning_round_preview') {
      if (!this.options.learningRound) throw new LearningCoreError('feature_disabled', 'AI 学习教练轮次尚未启用')
      return this.options.learningRound.read(query)
    }
    if (query.view === 'learning_round') {
      if (!this.options.learningRound) throw new LearningCoreError('feature_disabled', 'AI 学习教练轮次尚未启用')
      return this.options.learningRound.read(query)
    }
    if (query.view === 'learning_answer_workspace') {
      if (!this.options.learningRound) throw new LearningCoreError('feature_disabled', 'AI 学习教练轮次尚未启用')
      return this.options.learningRound.read(query)
    }
    if (query.view === 'reinforcement_practice_questions') {
      throw new LearningCoreError('dependency_unavailable', '旧三题强化练习已退役，请使用五题强化周期')
    }
    if (query.view === 'task_bound_targeted_practice') {
      if (!this.options.reinforcementCycle?.read) throw new LearningCoreError('dependency_unavailable', '强化任务恢复服务暂不可用')
      return this.options.reinforcementCycle.read(query)
    }
    if (!this.options.spacedRetestQuestions) {
      throw new LearningCoreError('dependency_unavailable', '间隔复测题目服务暂不可用')
    }
    return this.options.spacedRetestQuestions.read(query)
  }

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
  execute(command: SubmitLearningRoundCorrectionCommand): Promise<CorrectionOutcome>
  execute(command: SubmitLearningRoundVariantPracticeCommand): Promise<VariantPracticeOutcome>
  execute(command: SubmitLearningRoundTeachbackCommand): Promise<TeachbackOutcome>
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
  async execute(
    command: AskLearningCommand | CoachLearningCommand | CreateTutorConversationCommand | SetTutorConversationModelCommand | RenameTutorConversationCommand | UpdateTutorConversationContextCommand | CloseTutorConversationCommand | CloseAllTutorConversationsCommand | PreparePaperAssessmentCommand | ConfirmPaperAssessmentCommand | SelectReviewedPaperAssessmentCommand | ConfirmReviewedPaperAssessmentCommand | ReviewPaperAssessmentCandidateCommand | SubmitMicroAssessmentCommand | SubmitLearningRoundMicroAssessmentCommand | SubmitLearningRoundCorrectionCommand | SubmitLearningRoundVariantPracticeCommand | SubmitLearningRoundTeachbackCommand | SubmitCorrectionCommand | SubmitVariantPracticeCommand | ExplainReasoningCommand | SubmitSpacedRetestCommand | SubmitReinforcementPracticeCommand | StartReinforcementCycleCommand | SubmitReinforcementCycleCommand | SubmitReinforcementRecheckCommand | SubmitTaskBoundTargetedPracticeCommand | StartLearningRoundCommand | PauseLearningRoundCommand | ResumeLearningRoundCommand | CompleteLearningRoundTeacherTaskCommand,
  ): Promise<LearningOutcome | CoachActionProposal | TutorConversationCreateOutcome | TutorConversationModelOutcome | TutorConversationRenameOutcome | TutorConversationCloseOutcome | TutorConversationCloseAllOutcome | PaperAssessmentPreparation | PaperAssessmentOutcome | PaperAssessmentCandidateReview | { attemptRef: string; selectionRef: string; selectedCount: 3 } | MicroAssessmentOutcome | CorrectionOutcome | VariantPracticeOutcome | TeachbackOutcome | SpacedRetestOutcome | ReinforcementPracticeOutcome | ReinforcementCycleProjection | ReinforcementCycleOutcome | ReinforcementRecheckOutcome | LearningRoundCommandResult> {
    if (command.type === 'create_tutor_conversation') {
      if (!this.options.tutorConversation) throw new LearningCoreError('dependency_unavailable', '会话服务暂不可用')
      return this.options.tutorConversation.create(command)
    }
    if (command.type === 'set_tutor_conversation_model') {
      if (!this.options.tutorConversation) throw new LearningCoreError('dependency_unavailable', '会话服务暂不可用')
      return this.options.tutorConversation.setModel(command)
    }
    if (command.type === 'rename_tutor_conversation') {
      if (!this.options.tutorConversation) throw new LearningCoreError('dependency_unavailable', '会话服务暂不可用')
      return this.options.tutorConversation.rename(command)
    }
    if (command.type === 'update_tutor_conversation_context') {
      if (!this.options.tutorConversation) throw new LearningCoreError('dependency_unavailable', '会话服务暂不可用')
      return this.options.tutorConversation.updateContext(command)
    }
    if (command.type === 'close_tutor_conversation') {
      if (!this.options.tutorConversation) throw new LearningCoreError('dependency_unavailable', '会话服务暂不可用')
      return this.options.tutorConversation.close(command)
    }
    if (command.type === 'close_all_tutor_conversations') {
      if (!this.options.tutorConversation) throw new LearningCoreError('dependency_unavailable', '会话服务暂不可用')
      return this.options.tutorConversation.closeAll(command)
    }
    if (command.type === 'start_learning_round') {
      if (!this.options.learningRound) throw new LearningCoreError('feature_disabled', 'AI 学习教练轮次尚未启用')
      return this.options.learningRound.execute(command)
    }
    if (command.type === 'pause_learning_round') {
      if (!this.options.learningRound) throw new LearningCoreError('feature_disabled', 'AI 学习教练轮次尚未启用')
      return this.options.learningRound.execute(command)
    }
    if (command.type === 'resume_learning_round') {
      if (!this.options.learningRound) throw new LearningCoreError('feature_disabled', 'AI 学习教练轮次尚未启用')
      return this.options.learningRound.execute(command)
    }
    if (command.type === 'complete_learning_round_teacher_task') {
      if (!this.options.learningRound) throw new LearningCoreError('feature_disabled', 'AI 学习教练轮次尚未启用')
      return this.options.learningRound.execute(command)
    }
    if (command.type === 'submit_learning_round_micro_assessment') {
      if (!this.options.learningRound) throw new LearningCoreError('feature_disabled', 'AI 学习教练轮次尚未启用')
      const completedReplay = await this.options.learningRound.replaySpacedRetestReceipt(command)
      if (completedReplay) return completedReplay
      const recovery = await this.options.learningRound.prepareSpacedRetestRecovery(command)
      if (recovery) {
        if (!this.options.microAssessmentGrader || !this.options.evidence || !this.options.spacedRetestRecorder || !this.options.intervention) {
          throw new LearningCoreError('dependency_unavailable', '间隔复测服务暂不可用')
        }
        const retest = new SpacedRetestHandler(this.options.microAssessmentGrader, this.options.evidence, this.options.spacedRetestRecorder, this.options.intervention)
        const outcome = await retest.readReplay(recovery.command)
        if (!outcome) throw new LearningCoreError('invalid_state', '复测提交未形成可恢复回执，请重新读取')
        await this.options.learningRound.completeSpacedRetest(command, outcome)
        return outcome
      }
      const execution = await this.options.learningRound.prepareMicroAssessment(command)
      if (execution.kind === 'spaced_retest') {
        if (!this.options.microAssessmentGrader || !this.options.evidence || !this.options.spacedRetestRecorder || !this.options.intervention) {
          throw new LearningCoreError('dependency_unavailable', '间隔复测服务暂不可用')
        }
        const outcome = await new SpacedRetestHandler(this.options.microAssessmentGrader, this.options.evidence, this.options.spacedRetestRecorder, this.options.intervention).execute(execution.command)
        await this.options.learningRound.completeSpacedRetest(command, outcome)
        return outcome
      }
      if (execution.replay) return execution.replay
      const outcome = await new MicroAssessmentHandler(
        { grade: async () => execution.grade },
        this.options.evidence,
        this.options.microAssessmentRecorder,
      ).executeWithGrader(execution.command, { grade: async () => execution.grade }, {
        trustedGradingSnapshot: () => execution.gradingSnapshot,
      })
      await this.options.learningRound.completeMicroAssessment(command, outcome)
      return outcome
    }
    if (command.type === 'submit_learning_round_teachback') {
      if (!this.options.learningRound || !this.options.teachbackEvaluator || !this.options.evidence) {
        throw new LearningCoreError('dependency_unavailable', '费曼阐述评估服务暂不可用')
      }
      const execution = await this.options.learningRound.prepareTeachback(command)
      if (execution.replay) return execution.replay
      const outcome = await new TeachbackHandler(this.options.teachbackEvaluator, this.options.evidence).execute(execution.command, {
        trustedQuestionSnapshot: execution.trustedQuestionSnapshot,
      })
      await this.options.learningRound.completeTeachback(command, outcome)
      return outcome
    }
    if (command.type === 'submit_learning_round_correction') {
      if (!this.options.learningRound || !this.options.correctionAttemptProcessor) throw new LearningCoreError('dependency_unavailable', '学习轮次订正服务暂不可用')
      const execution = await this.options.learningRound.prepareCorrection(command)
      if (execution.replay) return execution.replay
      const outcome = await new CorrectionHandler(this.options.correctionAttemptProcessor).execute(execution.command)
      await this.options.learningRound.completeCorrection(command, outcome)
      return outcome
    }
    if (command.type === 'submit_learning_round_variant_practice') {
      if (!this.options.learningRound || !this.options.variantPracticeAttemptProcessor) throw new LearningCoreError('dependency_unavailable', '学习轮次变式服务暂不可用')
      const execution = await this.options.learningRound.prepareVariantPractice(command)
      if (execution.replay) return execution.replay
      const outcome = await new VariantPracticeHandler(this.options.variantPracticeAttemptProcessor).execute(execution.command)
      await this.options.learningRound.completeVariantPractice(command, outcome)
      return outcome
    }
    if (command.type === 'prepare_paper_assessment' || command.type === 'confirm_paper_assessment' || command.type === 'select_reviewed_paper_assessment' || command.type === 'confirm_reviewed_paper_assessment' || command.type === 'review_paper_assessment_candidate') {
      if (!this.options.paperAssessmentOcr) {
        throw new LearningCoreError('dependency_unavailable', '试卷识别服务暂不可用')
      }
      const paperAssessment = new PaperAssessmentHandler(
        this.paperAssessmentAttempts,
        this.options.paperAssessmentOcr,
        new MicroAssessmentHandler(
          this.options.microAssessmentGrader || { grade: async () => ({ items: [] }) },
          this.options.evidence,
          this.options.microAssessmentRecorder,
        ),
        this.options.paperAssessmentAccess || { authorize: async () => undefined, authorizeTeacher: async () => undefined, authorizeStudent: async () => 'self' },
        this.options.paperAssessmentUploads || new InMemoryPaperAssessmentUpload(),
        this.options.paperQuestionSuggestions,
        this.options.paperQuestionSelection,
        this.options.paperSelectionGrader,
      )
      return command.type === 'prepare_paper_assessment'
        ? paperAssessment.prepare(command)
        : command.type === 'confirm_paper_assessment'
          ? paperAssessment.confirm(command)
          : command.type === 'select_reviewed_paper_assessment'
            ? paperAssessment.selectReviewed(command)
            : command.type === 'confirm_reviewed_paper_assessment'
              ? paperAssessment.confirmReviewed(command)
              : paperAssessment.reviewCandidate(command)
    }
    if (command.type === 'submit_micro_assessment') {
      return this.submitMicroAssessment(command)
    }
    if (command.type === 'explain_reasoning') {
      if (!this.options.teachbackEvaluator || !this.options.evidence) {
        throw new LearningCoreError('dependency_unavailable', '费曼阐述评估服务暂不可用')
      }
      return new TeachbackHandler(
        this.options.teachbackEvaluator,
        this.options.evidence,
      ).execute(command)
    }
    if (command.type === 'submit_correction') {
      if (!this.options.correctionAttemptProcessor) {
        throw new LearningCoreError('dependency_unavailable', '错题订正服务暂不可用')
      }
      return new CorrectionHandler(this.options.correctionAttemptProcessor).execute(command)
    }
    if (command.type === 'submit_variant_practice') {
      if (!this.options.variantPracticeAttemptProcessor) {
        throw new LearningCoreError('dependency_unavailable', '变式题服务暂不可用')
      }
      return new VariantPracticeHandler(this.options.variantPracticeAttemptProcessor).execute(command)
    }
    if (command.type === 'submit_spaced_retest') {
      if (!this.options.microAssessmentGrader
        || !this.options.evidence
        || !this.options.spacedRetestRecorder
        || !this.options.intervention) {
        throw new LearningCoreError('dependency_unavailable', '间隔复测服务暂不可用')
      }
      return new SpacedRetestHandler(
        this.options.microAssessmentGrader,
        this.options.evidence,
        this.options.spacedRetestRecorder,
        this.options.intervention,
      ).execute(command)
    }
    if (command.type === 'submit_reinforcement_practice') {
      throw new LearningCoreError('dependency_unavailable', '旧三题强化练习已退役，请使用五题强化周期')
    }
    if (command.type === 'submit_task_bound_targeted_practice') {
      if (!this.options.reinforcementCycle?.submitTaskBound) throw new LearningCoreError('dependency_unavailable', '强化任务恢复服务暂不可用')
      return this.options.reinforcementCycle.submitTaskBound(command)
    }
    if (command.type === 'start_reinforcement_cycle') {
      if (!this.options.reinforcementCycle) throw new LearningCoreError('dependency_unavailable', '五题强化服务暂不可用')
      return this.options.reinforcementCycle.start(command)
    }
    if (command.type === 'submit_reinforcement_cycle') {
      if (!this.options.reinforcementCycle) throw new LearningCoreError('dependency_unavailable', '五题强化服务暂不可用')
      return this.options.reinforcementCycle.submit(command)
    }
    if (isSubmitReinforcementRecheckCommand(command)) {
      if (!this.options.reinforcementCycle) throw new LearningCoreError('dependency_unavailable', '五题强化服务暂不可用')
      return this.options.reinforcementCycle.recheck(command)
    }
    return this.ask(command)
  }

  private async ask(command: AskLearningCommand): Promise<LearningOutcome | CoachActionProposal> {
    validateAskCommand(command)
    validateLearningSourceCitations(this.answer.sources || [])
    if (this.isCoachLearningCommand(command)) {
      const policy = this.options.learningRound?.proposeCoachingAction
      if (!policy) throw new LearningCoreError('feature_disabled', 'AI 学习教练轮次尚未启用')
      const decision = await policy(command)
      if (!decision.allowAsk) return decision.proposal
      return this.answerOutcome(command, decision.proposal)
    }
    return this.answerOutcome(command)
  }

  private answerOutcome(command: AskLearningCommand, coachAction?: CoachActionProposal): LearningOutcome {
    return {
      unitId: command.conversationRef,
      correlationId: command.context.correlationId,
      stateVersion: 1,
      state: 'learning',
      answer: {
        content: this.answer.content,
        sources: this.answer.sources || [],
      },
      evidenceRefs: [],
      nextAction: 'continue',
      ...(coachAction ? { coachAction } : {}),
    }
  }

  private isCoachLearningCommand(command: AskLearningCommand | CoachLearningCommand): command is CoachLearningCommand {
    return 'coaching' in command && typeof command.coaching === 'object' && command.coaching !== null
  }

  private async submitMicroAssessment(
    command: SubmitMicroAssessmentCommand,
  ): Promise<MicroAssessmentOutcome> {
    const grader = this.options.microAssessmentGrader
    if (!grader) {
      throw new LearningCoreError('dependency_unavailable', '微测判分服务暂不可用')
    }
    return new MicroAssessmentHandler(
      grader,
      this.options.evidence,
      this.options.microAssessmentRecorder,
    ).execute(command)
  }

  stream(command: AskLearningCommand): AsyncIterable<LearningStreamEvent>
  stream(command: CoachLearningCommand): AsyncIterable<LearningStreamEvent>
  async *stream(command: AskLearningCommand | CoachLearningCommand): AsyncIterable<LearningStreamEvent> {
    const outcome = await this.ask(command)
    if (!('answer' in outcome)) {
      throw new LearningCoreError('invalid_state', '当前学习轮次不能继续流式讲解')
    }
    yield { type: 'text_delta', text: outcome.answer.content }
    yield { type: 'completed', outcome }
  }
}

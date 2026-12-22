import type {
  AskLearningCommand,
  AskStreamOptions,
  CoachLearningCommand,
  CoachActionProposal,
  CorrectionOutcome,
  ConfirmPaperAssessmentCommand,
  ConfirmReviewedPaperAssessmentCommand,
  ReviewPaperAssessmentCandidateCommand,
  PaperAssessmentCandidateReview,
  ExplainReasoningCommand,
  LearningOutcome,
  LearningStreamEvent,
  LearningUnit,
  MicroAssessmentOutcome,
  PaperAssessmentOutcome,
  PaperAssessmentPreparation,
  PaperAssessmentProjection,
  PaperAssessmentQuery,
  PreparePaperAssessmentCommand,
  SelectReviewedPaperAssessmentCommand,
  SubmitMicroAssessmentCommand,
  SubmitLearningRoundMicroAssessmentCommand,
  SubmitLearningRoundCorrectionCommand,
  SubmitLearningRoundVariantPracticeCommand,
  SubmitLearningRoundTeachbackCommand,
  SubmitCorrectionCommand,
  SubmitVariantPracticeCommand,
  SubmitSpacedRetestCommand,
  SpacedRetestOutcome,
  SpacedRetestQuestionsProjection,
  SpacedRetestQuestionsQuery,
  ReinforcementPracticeOutcome,
  ReinforcementPracticeQuestionsProjection,
  ReinforcementPracticeQuestionsQuery,
  SubmitReinforcementPracticeCommand,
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
  ReinforcementCycleOutcome,
  ReinforcementCycleProjection,
  StartReinforcementCycleCommand,
  SubmitReinforcementCycleCommand,
  SubmitReinforcementRecheckCommand,
  ReinforcementRecheckOutcome,
  TeachbackOutcome,
  CloseTutorConversationCommand,
  CloseAllTutorConversationsCommand,
  CreateTutorConversationCommand,
  SetTutorConversationModelCommand,
  UpdateTutorConversationContextCommand,
  TutorConversationCloseOutcome,
  TutorConversationCloseAllOutcome,
  TutorConversationCreateOutcome,
  TutorConversationModelOutcome,
  TutorConversationModelsProjection,
  TutorConversationModelsQuery,
  TutorConversationMessagesProjection,
  TutorConversationMessagesQuery,
  TutorConversationsProjection,
  TutorConversationsQuery,
  RenameTutorConversationCommand,
  TutorConversationRenameOutcome,
  VariantPracticeOutcome,
  TaskBoundTargetedPracticeProjection,
  TaskBoundTargetedPracticeQuery,
  SubmitTaskBoundTargetedPracticeCommand,
} from '../public/v1'
import type { MicroAssessmentHandler } from './micro-assessment-handler'
import type { PaperAssessmentHandler } from './paper-assessment-handler'
import { LearningCoreError } from '../public/v1'
import type { TeachbackHandler } from './teachback-handler'
import type { CorrectionHandler } from './correction-handler'
import type { VariantPracticeHandler } from './variant-practice-handler'
import type { SpacedRetestHandler } from './spaced-retest-handler'
import type { SpacedRetestQuestionReader } from './ports'
import type { ReinforcementCycleHandler } from './reinforcement-cycle-handler'
import type { TaskLearningContextResolver } from './task-learning-context-resolver'
import type { LearningRoundStreamJournalEvent } from '../round/implementation/learning-round-stream-journal'
import { createHash } from 'crypto'
import type { GoalTopicMatcher } from '../round/implementation/goal-topic-matcher'

type RoutedReinforcementRecheckCommand = Omit<SubmitReinforcementCycleCommand, 'type'> & {
  type: 'submit_reinforcement_recheck'
  retestTaskRef: string
}

type AskUnit = {
  execute(command: AskLearningCommand): Promise<LearningOutcome>
  stream(command: AskLearningCommand, options?: AskStreamOptions): AsyncIterable<LearningStreamEvent>
}

type TeacherTaskAiGrader = {
  grade(input: {
    learnerRef: string
    unitRef: string
    assessmentRef: string
    knowledgePointRefs: string[]
    responses: Array<{ questionRef: string; answer: string }>
    questions: Array<{ questionRef: string; type: string; stem: string; options: Array<{ label: string; content: string }> }>
    gradingSnapshot: Array<{ questionRef: string; correctAnswer: string }>
  }): Promise<import('../public/v1').MicroAssessmentGrade>
}

export class RoutedLearningUnit implements LearningUnit {
  constructor(
    private readonly askUnit: AskUnit,
    private readonly microAssessment: MicroAssessmentHandler,
    private readonly teachback?: TeachbackHandler,
    private readonly correction?: CorrectionHandler,
    private readonly variantPractice?: VariantPracticeHandler,
    private readonly spacedRetest?: SpacedRetestHandler,
    private readonly taskContextResolver?: TaskLearningContextResolver,
    private readonly paperAssessment?: PaperAssessmentHandler,
    private readonly spacedRetestQuestions?: SpacedRetestQuestionReader,
    private readonly learningRound?: {
      read(query: LearningRoundPreviewQuery): Promise<LearningRoundPreview>
      read(query: LearningRoundQuery): Promise<{ view: 'learning_round'; round: LearningRoundResult | null }>
      read(query: ReadAnswerWorkspaceQuery): Promise<LearningAnswerWorkspacePresentation>
      execute(command: StartLearningRoundCommand): Promise<LearningRoundCommandResult>
      execute(command: PauseLearningRoundCommand): Promise<LearningRoundResult>
      execute(command: ResumeLearningRoundCommand): Promise<LearningRoundCommandResult>
      execute(command: CompleteLearningRoundTeacherTaskCommand): Promise<LearningRoundResult>
      replaySpacedRetestReceipt(command: SubmitLearningRoundMicroAssessmentCommand): Promise<SpacedRetestOutcome | undefined>
      prepareSpacedRetestRecovery(command: SubmitLearningRoundMicroAssessmentCommand): Promise<import('../round/implementation/learning-round-handler').LearningRoundSpacedRetestExecution | undefined>
      prepareMicroAssessment(command: SubmitLearningRoundMicroAssessmentCommand): Promise<import('../round/implementation/learning-round-handler').LearningRoundMicroAssessmentExecution | import('../round/implementation/learning-round-handler').LearningRoundSpacedRetestExecution>
      completeMicroAssessment(command: SubmitLearningRoundMicroAssessmentCommand, outcome: MicroAssessmentOutcome): Promise<void>
      completeSpacedRetest(command: SubmitLearningRoundMicroAssessmentCommand, outcome: SpacedRetestOutcome): Promise<void>
      prepareCorrection(command: SubmitLearningRoundCorrectionCommand): Promise<import('../round/implementation/learning-round-handler').LearningRoundCorrectionExecution>
      completeCorrection(command: SubmitLearningRoundCorrectionCommand, outcome: CorrectionOutcome): Promise<void>
      prepareVariantPractice(command: SubmitLearningRoundVariantPracticeCommand): Promise<import('../round/implementation/learning-round-handler').LearningRoundVariantPracticeExecution>
      completeVariantPractice(command: SubmitLearningRoundVariantPracticeCommand, outcome: VariantPracticeOutcome): Promise<void>
      prepareTeachback(command: SubmitLearningRoundTeachbackCommand): Promise<import('../round/implementation/learning-round-handler').LearningRoundTeachbackExecution>
      completeTeachback(command: SubmitLearningRoundTeachbackCommand, outcome: TeachbackOutcome): Promise<void>
      proposeCoachingAction(command: CoachLearningCommand): Promise<import('../round/implementation/learning-round-handler').LearningRoundCoachingDecision>
    },
    private readonly roundStreamJournal?: {
      replay(input: { roundRef: string; idempotencyKey: string; afterEventId?: number }): Promise<LearningRoundStreamJournalEvent[]>
      latestEventId(input: { roundRef: string }): Promise<number>
      append(input: LearningRoundStreamJournalEvent): Promise<void>
      claim(input: { roundRef: string; conversationRef: string; actorRef: string; idempotencyKey: string; requestFingerprint: string; roundVersion: number; correlationId: string; replayOnly?: boolean }): Promise<'new' | 'replay' | 'busy' | 'missing'>
      settle(input: { roundRef: string; idempotencyKey: string; state: 'completed' | 'failed' }): Promise<void>
    },
    private readonly reinforcementCycle?: ReinforcementCycleHandler,
    private readonly tutorConversation?: {
      create(command: CreateTutorConversationCommand): Promise<TutorConversationCreateOutcome>
      setModel(command: SetTutorConversationModelCommand): Promise<TutorConversationModelOutcome>
      updateContext(command: UpdateTutorConversationContextCommand): Promise<TutorConversationRenameOutcome>
      listModels(query: TutorConversationModelsQuery): Promise<TutorConversationModelsProjection>
      rename(command: RenameTutorConversationCommand): Promise<TutorConversationRenameOutcome>
      close(command: CloseTutorConversationCommand): Promise<TutorConversationCloseOutcome>
      closeAll(command: CloseAllTutorConversationsCommand): Promise<TutorConversationCloseAllOutcome>
      list(query: TutorConversationsQuery): Promise<TutorConversationsProjection>
      listMessages(query: TutorConversationMessagesQuery): Promise<TutorConversationMessagesProjection>
    },
    private readonly goalTopicMatcher?: GoalTopicMatcher,
    private readonly teacherTaskAiGrader?: TeacherTaskAiGrader,
  ) {}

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
    if (query.view === 'tutor_conversation_models') {
      if (!this.tutorConversation) throw new LearningCoreError('dependency_unavailable', '会话服务暂不可用')
      return this.tutorConversation.listModels(query)
    }
    if (query.view === 'tutor_conversations') {
      if (!this.tutorConversation) throw new LearningCoreError('dependency_unavailable', '会话服务暂不可用')
      return this.tutorConversation.list(query)
    }
    if (query.view === 'tutor_conversation_messages') {
      if (!this.tutorConversation) throw new LearningCoreError('dependency_unavailable', '会话服务暂不可用')
      return this.tutorConversation.listMessages(query)
    }
    if (query.view === 'paper_assessment') {
      if (!this.paperAssessment) throw new LearningCoreError('dependency_unavailable', '试卷识别服务暂不可用')
      return this.paperAssessment.read(query)
    }
    if (query.view === 'learning_round_preview') {
      if (!this.learningRound) throw new LearningCoreError('feature_disabled', 'AI 学习教练轮次尚未启用')
      return this.learningRound.read(query)
    }
    if (query.view === 'learning_round') {
      if (!this.learningRound) throw new LearningCoreError('feature_disabled', 'AI 学习教练轮次尚未启用')
      return this.learningRound.read(query)
    }
    if (query.view === 'learning_answer_workspace') {
      if (!this.learningRound) throw new LearningCoreError('feature_disabled', 'AI 学习教练轮次尚未启用')
      return this.learningRound.read(query)
    }
    if (query.view === 'spaced_retest_questions') {
      if (!this.spacedRetestQuestions) throw new LearningCoreError('dependency_unavailable', '间隔复测题目服务暂不可用')
      return this.spacedRetestQuestions.read(query)
    }
    if (query.view === 'task_bound_targeted_practice') {
      if (!this.reinforcementCycle) throw new LearningCoreError('dependency_unavailable', '强化任务恢复服务暂不可用')
      return this.reinforcementCycle.read(query)
    }
    throw new LearningCoreError('dependency_unavailable', '旧三题强化练习已退役，请使用五题强化周期')
  }

  execute(command: CoachLearningCommand): Promise<LearningOutcome | CoachActionProposal>
  execute(command: AskLearningCommand): Promise<LearningOutcome>
  execute(command: CreateTutorConversationCommand): Promise<TutorConversationCreateOutcome>
  execute(command: SetTutorConversationModelCommand): Promise<TutorConversationModelOutcome>
  execute(command: RenameTutorConversationCommand): Promise<TutorConversationRenameOutcome>
  execute(command: UpdateTutorConversationContextCommand): Promise<TutorConversationRenameOutcome>
  execute(command: CloseTutorConversationCommand): Promise<TutorConversationCloseOutcome>
  execute(command: CloseAllTutorConversationsCommand): Promise<TutorConversationCloseAllOutcome>
  execute(command: SubmitMicroAssessmentCommand): Promise<MicroAssessmentOutcome>
  execute(command: SubmitLearningRoundMicroAssessmentCommand): Promise<MicroAssessmentOutcome>
  execute(command: SubmitLearningRoundCorrectionCommand): Promise<CorrectionOutcome>
  execute(command: SubmitLearningRoundVariantPracticeCommand): Promise<VariantPracticeOutcome>
  execute(command: SubmitLearningRoundTeachbackCommand): Promise<TeachbackOutcome>
  execute(command: PreparePaperAssessmentCommand): Promise<PaperAssessmentPreparation>
  execute(command: ConfirmPaperAssessmentCommand): Promise<PaperAssessmentOutcome>
  execute(command: SelectReviewedPaperAssessmentCommand): Promise<{ attemptRef: string; selectionRef: string; selectedCount: 3 }>
  execute(command: ConfirmReviewedPaperAssessmentCommand): Promise<PaperAssessmentOutcome>
  execute(command: ReviewPaperAssessmentCandidateCommand): Promise<PaperAssessmentCandidateReview>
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
    command: AskLearningCommand | CoachLearningCommand | CreateTutorConversationCommand | SetTutorConversationModelCommand | RenameTutorConversationCommand | UpdateTutorConversationContextCommand | CloseTutorConversationCommand | CloseAllTutorConversationsCommand | PreparePaperAssessmentCommand | ConfirmPaperAssessmentCommand | SelectReviewedPaperAssessmentCommand | ConfirmReviewedPaperAssessmentCommand | ReviewPaperAssessmentCandidateCommand | SubmitMicroAssessmentCommand | SubmitLearningRoundMicroAssessmentCommand | SubmitLearningRoundCorrectionCommand | SubmitLearningRoundVariantPracticeCommand | SubmitLearningRoundTeachbackCommand | SubmitCorrectionCommand | SubmitVariantPracticeCommand | ExplainReasoningCommand | SubmitSpacedRetestCommand | SubmitReinforcementPracticeCommand | StartReinforcementCycleCommand | SubmitReinforcementCycleCommand | RoutedReinforcementRecheckCommand | SubmitTaskBoundTargetedPracticeCommand | StartLearningRoundCommand | PauseLearningRoundCommand | ResumeLearningRoundCommand | CompleteLearningRoundTeacherTaskCommand,
  ): Promise<LearningOutcome | CoachActionProposal | TutorConversationCreateOutcome | TutorConversationModelOutcome | TutorConversationRenameOutcome | TutorConversationCloseOutcome | TutorConversationCloseAllOutcome | PaperAssessmentPreparation | PaperAssessmentOutcome | PaperAssessmentCandidateReview | { attemptRef: string; selectionRef: string; selectedCount: 3 } | MicroAssessmentOutcome | CorrectionOutcome | VariantPracticeOutcome | TeachbackOutcome | SpacedRetestOutcome | ReinforcementPracticeOutcome | ReinforcementCycleProjection | ReinforcementCycleOutcome | ReinforcementRecheckOutcome | LearningRoundCommandResult> {
    if (command.type === 'create_tutor_conversation') {
      if (!this.tutorConversation) throw new LearningCoreError('dependency_unavailable', '会话服务暂不可用')
      return this.tutorConversation.create(command)
    }
    if (command.type === 'set_tutor_conversation_model') {
      if (!this.tutorConversation) throw new LearningCoreError('dependency_unavailable', '会话服务暂不可用')
      return this.tutorConversation.setModel(command)
    }
    if (command.type === 'rename_tutor_conversation') {
      if (!this.tutorConversation) throw new LearningCoreError('dependency_unavailable', '会话服务暂不可用')
      return this.tutorConversation.rename(command)
    }
    if (command.type === 'update_tutor_conversation_context') {
      if (!this.tutorConversation) throw new LearningCoreError('dependency_unavailable', '会话服务暂不可用')
      return this.tutorConversation.updateContext(command)
    }
    if (command.type === 'close_tutor_conversation') {
      if (!this.tutorConversation) throw new LearningCoreError('dependency_unavailable', '会话服务暂不可用')
      return this.tutorConversation.close(command)
    }
    if (command.type === 'close_all_tutor_conversations') {
      if (!this.tutorConversation) throw new LearningCoreError('dependency_unavailable', '会话服务暂不可用')
      return this.tutorConversation.closeAll(command)
    }
    if (command.type === 'start_learning_round') {
      if (!this.learningRound) throw new LearningCoreError('feature_disabled', 'AI 学习教练轮次尚未启用')
      return this.learningRound.execute(command)
    }
    if (command.type === 'pause_learning_round') {
      if (!this.learningRound) throw new LearningCoreError('feature_disabled', 'AI 学习教练轮次尚未启用')
      return this.learningRound.execute(command)
    }
    if (command.type === 'resume_learning_round') {
      if (!this.learningRound) throw new LearningCoreError('feature_disabled', 'AI 学习教练轮次尚未启用')
      return this.learningRound.execute(command)
    }
    if (command.type === 'complete_learning_round_teacher_task') {
      if (!this.learningRound) throw new LearningCoreError('feature_disabled', 'AI 学习教练轮次尚未启用')
      return this.learningRound.execute(command)
    }
    if (command.type === 'submit_learning_round_micro_assessment') {
      if (!this.learningRound) throw new LearningCoreError('feature_disabled', 'AI 学习教练轮次尚未启用')
      const completedReplay = await this.learningRound.replaySpacedRetestReceipt(command)
      if (completedReplay) return completedReplay
      const recovery = await this.learningRound.prepareSpacedRetestRecovery(command)
      if (recovery) {
        if (!this.spacedRetest) throw new LearningCoreError('dependency_unavailable', '间隔复测服务暂不可用')
        const outcome = await this.spacedRetest.readReplay(recovery.command)
        if (!outcome) throw new LearningCoreError('invalid_state', '复测提交未形成可恢复回执，请重新读取')
        await this.learningRound.completeSpacedRetest(command, outcome)
        return outcome
      }
      const execution = await this.learningRound.prepareMicroAssessment(command)
      if (execution.kind === 'spaced_retest') {
        if (!this.spacedRetest) throw new LearningCoreError('dependency_unavailable', '间隔复测服务暂不可用')
        const outcome = await this.spacedRetest.execute(execution.command)
        await this.learningRound.completeSpacedRetest(command, outcome)
        return outcome
      }
      if (execution.replay) return execution.replay
      const grade = execution.source === 'teacher_task' && this.teacherTaskAiGrader
        ? await this.teacherTaskAiGrader.grade({
            learnerRef: execution.command.actor.actorId,
            unitRef: execution.command.unitRef,
            assessmentRef: execution.command.assessmentRef,
            knowledgePointRefs: execution.command.knowledgePointRefs,
            responses: execution.command.responses,
            questions: execution.questions,
            gradingSnapshot: execution.gradingSnapshot,
          })
        : execution.grade
      const outcome = await this.microAssessment.executeWithGrader(
        execution.command,
        { grade: async () => grade },
        { trustedGradingSnapshot: () => execution.gradingSnapshot },
      )
      await this.learningRound.completeMicroAssessment(command, outcome)
      return outcome
    }
    if (command.type === 'submit_learning_round_teachback') {
      if (!this.learningRound || !this.teachback) throw new LearningCoreError('dependency_unavailable', '费曼阐述评估服务暂不可用')
      const execution = await this.learningRound.prepareTeachback(command)
      if (execution.replay) return execution.replay
      const outcome = await this.teachback.execute(execution.command, {
        trustedQuestionSnapshot: execution.trustedQuestionSnapshot,
      })
      await this.learningRound.completeTeachback(command, outcome)
      return outcome
    }
    if (command.type === 'submit_learning_round_correction') {
      if (!this.learningRound || !this.correction) throw new LearningCoreError('dependency_unavailable', '学习轮次订正服务暂不可用')
      const execution = await this.learningRound.prepareCorrection(command)
      if (execution.replay) return execution.replay
      const outcome = await this.correction.execute(execution.command)
      await this.learningRound.completeCorrection(command, outcome)
      return outcome
    }
    if (command.type === 'submit_learning_round_variant_practice') {
      if (!this.learningRound || !this.variantPractice) throw new LearningCoreError('dependency_unavailable', '学习轮次变式服务暂不可用')
      const execution = await this.learningRound.prepareVariantPractice(command)
      if (execution.replay) return execution.replay
      const outcome = await this.variantPractice.execute(execution.command)
      await this.learningRound.completeVariantPractice(command, outcome)
      return outcome
    }
    if (command.type === 'prepare_paper_assessment' || command.type === 'confirm_paper_assessment' || command.type === 'select_reviewed_paper_assessment' || command.type === 'confirm_reviewed_paper_assessment' || command.type === 'review_paper_assessment_candidate') {
      if (!this.paperAssessment) throw new LearningCoreError('dependency_unavailable', '试卷识别服务暂不可用')
      return command.type === 'prepare_paper_assessment'
        ? this.paperAssessment.prepare(command)
        : command.type === 'confirm_paper_assessment'
          ? this.paperAssessment.confirm(command)
          : command.type === 'select_reviewed_paper_assessment'
            ? this.paperAssessment.selectReviewed(command)
            : command.type === 'confirm_reviewed_paper_assessment'
              ? this.paperAssessment.confirmReviewed(command)
              : this.paperAssessment.reviewCandidate(command)
    }
    if (command.type === 'ask') {
      const bound = await this.bindTaskContext(command)
      if (this.isCoachLearningCommand(bound)) {
        if (!this.learningRound) throw new LearningCoreError('feature_disabled', 'AI 学习教练轮次尚未启用')
        const coaching = await this.learningRound.proposeCoachingAction(bound)
        if (!coaching.allowAsk) return coaching.proposal
        const outcome = await this.askUnit.execute(bound)
        outcome.coachAction = coaching.proposal
        return outcome
      }
      const outcome = await this.askUnit.execute(bound)
      await this.attachGoalSuggestion(bound, outcome)
      return outcome
    }
    if (command.type === 'submit_micro_assessment') return this.microAssessment.execute(command)
    if (command.type === 'submit_correction') {
      if (!this.correction) {
        throw new LearningCoreError('dependency_unavailable', '错题订正服务暂不可用')
      }
      return this.correction.execute(command)
    }
    if (command.type === 'submit_variant_practice') {
      if (!this.variantPractice) {
        throw new LearningCoreError('dependency_unavailable', '变式题服务暂不可用')
      }
      return this.variantPractice.execute(command)
    }
    if (command.type === 'submit_spaced_retest') {
      if (!this.spacedRetest) {
        throw new LearningCoreError('dependency_unavailable', '间隔复测服务暂不可用')
      }
      return this.spacedRetest.execute(command)
    }
    if (command.type === 'submit_reinforcement_practice') {
      throw new LearningCoreError('dependency_unavailable', '旧三题强化练习已退役，请使用五题强化周期')
    }
    if (command.type === 'submit_task_bound_targeted_practice') {
      if (!this.reinforcementCycle) throw new LearningCoreError('dependency_unavailable', '强化任务恢复服务暂不可用')
      return this.reinforcementCycle.submitTaskBound(command)
    }
    if (command.type === 'start_reinforcement_cycle' || command.type === 'submit_reinforcement_cycle' || command.type === 'submit_reinforcement_recheck') {
      if (!this.reinforcementCycle) throw new LearningCoreError('dependency_unavailable', '五题强化服务暂不可用')
      return command.type === 'start_reinforcement_cycle' ? this.reinforcementCycle.start(command) : command.type === 'submit_reinforcement_cycle' ? this.reinforcementCycle.submit(command) : this.reinforcementCycle.recheck(command)
    }
    if (!this.teachback) {
      throw new LearningCoreError('dependency_unavailable', '费曼阐述评估服务暂不可用')
    }
    return this.teachback.execute(command)
  }

  async *stream(command: AskLearningCommand, options?: AskStreamOptions): AsyncIterable<LearningStreamEvent> {
    const bound = await this.bindTaskContext(command)
    if (this.isCoachLearningCommand(bound)) {
      if (!this.learningRound || !this.roundStreamJournal) throw new LearningCoreError('feature_disabled', 'AI 学习教练轮次尚未启用')
      const policy = await this.learningRound.proposeCoachingAction(bound)
      if (!policy.allowAsk) throw new LearningCoreError('invalid_state', '当前学习轮次不能继续流式讲解')
      const current = await this.learningRound.read({
        view: 'learning_round', actor: bound.actor,
        context: { requestId: bound.context.requestId, correlationId: bound.context.correlationId, occurredAt: bound.context.occurredAt },
        roundRef: bound.coaching.roundRef,
      })
      if (!current.round || current.round.roundVersion !== bound.coaching.expectedRoundVersion) {
        throw new LearningCoreError('invalid_state', '学习轮次已变化，请重新读取')
      }
      const requestFingerprint = this.streamRequestFingerprint(bound)
      const claim = await this.roundStreamJournal.claim({
        roundRef: current.round.roundRef, conversationRef: bound.conversationRef, actorRef: bound.actor.actorId, idempotencyKey: bound.context.idempotencyKey,
        requestFingerprint, roundVersion: current.round.roundVersion, correlationId: bound.context.correlationId,
        ...(bound.streamAfterEventId === undefined ? {} : { replayOnly: true }),
      })
      if (claim === 'missing') throw new LearningCoreError('invalid_state', '未找到可续播的流式学习请求')
      if (claim !== 'new') {
        const replay = await this.roundStreamJournal.replay({
          roundRef: current.round.roundRef, idempotencyKey: bound.context.idempotencyKey, afterEventId: bound.streamAfterEventId,
        })
        for (const event of replay) yield this.toJournalStreamEvent(event)
        if (claim === 'busy') throw new LearningCoreError('dependency_unavailable', '同一学习轮次的流式讲解仍在生成中，请使用相同请求标识续播')
        return
      }
      let eventId = (await this.roundStreamJournal.latestEventId({ roundRef: current.round.roundRef })) + 1
      try {
        for await (const event of this.askUnit.stream(bound)) {
          if (event.type === 'text_delta') {
            await this.roundStreamJournal.append({ eventId, roundRef: current.round.roundRef, idempotencyKey: bound.context.idempotencyKey, roundVersion: current.round.roundVersion, correlationId: bound.context.correlationId, type: 'text_delta', text: event.text })
            yield { ...event, eventId: eventId++ }
            continue
          }
          if (event.type === 'agent_ui') throw new LearningCoreError('dependency_unavailable', '学习轮次不支持互动卡片协议')
          if (event.type === 'completed') {
            await this.roundStreamJournal.append({ eventId, roundRef: current.round.roundRef, idempotencyKey: bound.context.idempotencyKey, roundVersion: current.round.roundVersion, correlationId: bound.context.correlationId, type: 'completed' })
            await this.roundStreamJournal.settle({ roundRef: current.round.roundRef, idempotencyKey: bound.context.idempotencyKey, state: 'completed' })
            yield { ...event, eventId: eventId++ }
            return
          }
          await this.roundStreamJournal.append({ eventId, roundRef: current.round.roundRef, idempotencyKey: bound.context.idempotencyKey, roundVersion: current.round.roundVersion, correlationId: bound.context.correlationId, type: 'failed', text: '流式讲解未完成' })
          await this.roundStreamJournal.settle({ roundRef: current.round.roundRef, idempotencyKey: bound.context.idempotencyKey, state: 'failed' })
          yield { ...event, message: '流式讲解未完成', eventId: eventId++ }
          return
        }
        const failureId = await this.appendStreamFailure(current.round.roundRef, current.round.roundVersion, bound.context, eventId, '流式响应未完成')
        if (failureId !== null) yield { type: 'failed', code: 'dependency_unavailable', message: '流式响应未完成', eventId: failureId }
      } catch (error) {
        const failureId = await this.appendStreamFailure(current.round.roundRef, current.round.roundVersion, bound.context, eventId, '流式讲解暂不可用')
        if (failureId !== null) {
          yield { type: 'failed', code: 'dependency_unavailable', message: '流式讲解暂不可用', eventId: failureId }
          return
        }
        throw error
      }
      return
    }
    options?.signal?.throwIfAborted()
    for await (const event of this.askUnit.stream(bound, options)) {
      options?.signal?.throwIfAborted()
      if (event.type === 'completed' && event.outcome) {
        await this.attachGoalSuggestion(bound, event.outcome)
      }
      yield event
    }
  }

  private toJournalStreamEvent(event: LearningRoundStreamJournalEvent): LearningStreamEvent {
    if (event.type === 'text_delta') return { type: 'text_delta', text: event.text || '', eventId: event.eventId }
    if (event.type === 'failed') return { type: 'failed', code: 'dependency_unavailable', message: event.text || '流式请求失败', eventId: event.eventId }
    return { type: 'completed', eventId: event.eventId }
  }

  private async appendStreamFailure(roundRef: string, roundVersion: number, context: AskLearningCommand['context'], eventId: number, message: string): Promise<number | null> {
    if (!this.roundStreamJournal) return null
    try {
      await this.roundStreamJournal.append({ eventId, roundRef, idempotencyKey: context.idempotencyKey, roundVersion, correlationId: context.correlationId, type: 'failed', text: message })
      await this.roundStreamJournal.settle({ roundRef, idempotencyKey: context.idempotencyKey, state: 'failed' })
      return eventId
    } catch {
      // The claim remains fail-closed if the receipt cannot be durably settled.
      return null
    }
  }

  private streamRequestFingerprint(command: CoachLearningCommand): string {
    const scope = command.contentScope
    const attachments = (command.attachments || []).map(item => ({ type: item.type, fileName: item.fileName, mimeType: item.mimeType, url: item.url, size: item.size }))
    return createHash('sha256').update(JSON.stringify({
      actor: command.actor, conversationRef: command.conversationRef, content: command.content,
      modelRef: command.modelRef || null, knowledgeBaseRefs: [...(command.knowledgeBaseRefs || [])].sort(),
      contentScope: scope ? { documentRef: scope.documentRef, chapterRef: scope.chapterRef || null, sectionRef: scope.sectionRef || null } : null,
      taskRef: command.taskRef || null, attachments, coaching: command.coaching,
    })).digest('hex')
  }

  private async bindTaskContext<T extends AskLearningCommand>(command: T): Promise<T> {
    if (!command.taskRef) return command
    if (!this.taskContextResolver) {
      throw new LearningCoreError('dependency_unavailable', '任务学习上下文服务暂不可用')
    }
    const task = await this.taskContextResolver.resolve({
      actor: command.actor,
      taskRef: command.taskRef,
    })
    if (command.contentScope && task.contentScope && !this.sameContentScope(command.contentScope, task.contentScope)) {
      throw new LearningCoreError('invalid_command', '任务学习不允许覆盖教师指定的教材范围')
    }
    return {
      ...command,
      context: {
        ...command.context,
        correlationId: task.correlationId,
        causationId: task.causationId,
      },
      ...(task.contentScope ? { contentScope: task.contentScope } : {}),
      ...(task.knowledgeBaseRef ? { knowledgeBaseRefs: [task.knowledgeBaseRef] } : {}),
    } as T
  }

  private isCoachLearningCommand(command: AskLearningCommand): command is CoachLearningCommand {
    return 'coaching' in command
  }

  private hasGoalIntent(content: string): boolean {
    return /(?:\blearn\b|\breview\b|\bpractice\b|\bexplain\b|学习|复习|预习|练习|讲解|学会)/iu.test(content)
  }

  private async attachGoalSuggestion(command: AskLearningCommand, outcome: LearningOutcome): Promise<void> {
    if (!this.goalTopicMatcher || !command.conversationRef.startsWith('student-v1:') || !this.hasGoalIntent(command.content)) return
    try {
      const candidates = await this.goalTopicMatcher.suggest(command.actor.actorId, command.content)
      if (candidates.length) {
        outcome.goalSuggestion = {
          contract: 'goal-suggestion.v1',
          action: 'preview_goal',
          candidates,
        }
      }
    } catch {
      // Goal suggestions are optional; retain the completed tutor outcome on matcher failure.
    }
  }

  private sameContentScope(left: AskLearningCommand['contentScope'], right: AskLearningCommand['contentScope']): boolean {
    return left?.documentRef === right?.documentRef
      && left?.chapterRef === right?.chapterRef
      && left?.sectionRef === right?.sectionRef
  }
}

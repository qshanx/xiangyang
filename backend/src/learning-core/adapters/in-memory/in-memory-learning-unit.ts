import type {
  AskLearningCommand,
  CorrectionOutcome,
  ExplainReasoningCommand,
  LearningOutcome,
  Intervention,
  LearningSourceCitation,
  LearningStreamEvent,
  LearningUnit,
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
  LearningRoundPreview,
  LearningRoundPreviewQuery,
  LearningRoundQuery,
  LearningRoundCommandResult,
  LearningRoundResult,
  StartLearningRoundCommand,
  PauseLearningRoundCommand,
  ResumeLearningRoundCommand,
  SpacedRetestOutcome,
  SpacedRetestQuestionsProjection,
  SpacedRetestQuestionsQuery,
  TeachbackOutcome,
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
  ReinforcementPracticeReader,
} from '../../implementation/ports'
import { SpacedRetestHandler } from '../../implementation/spaced-retest-handler'
import { PaperAssessmentHandler } from '../../implementation/paper-assessment-handler'
import { InMemoryPaperAssessmentAttemptStore } from './in-memory-paper-assessment-attempt-store'
import { InMemoryPaperAssessmentUpload } from './in-memory-paper-assessment-upload'

type InMemoryAnswer = {
  content: string
  sources?: LearningSourceCitation[]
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
  reinforcementPractice?: ReinforcementPracticeReader & { execute(command: SubmitReinforcementPracticeCommand): Promise<ReinforcementPracticeOutcome> }
  reinforcementCycle?: { start(command: StartReinforcementCycleCommand): Promise<ReinforcementCycleProjection>; submit(command: SubmitReinforcementCycleCommand): Promise<ReinforcementCycleOutcome>; recheck(command: SubmitReinforcementRecheckCommand): Promise<ReinforcementRecheckOutcome> }
  learningRound?: {
    read(query: LearningRoundPreviewQuery): Promise<LearningRoundPreview>
    read(query: LearningRoundQuery): Promise<{ view: 'learning_round'; round: LearningRoundResult | null }>
    execute(command: StartLearningRoundCommand): Promise<LearningRoundCommandResult>
    execute(command: PauseLearningRoundCommand): Promise<LearningRoundResult>
    execute(command: ResumeLearningRoundCommand): Promise<LearningRoundCommandResult>
    prepareMicroAssessment(command: SubmitLearningRoundMicroAssessmentCommand): Promise<import('../../round/implementation/learning-round-handler').LearningRoundMicroAssessmentExecution>
    completeMicroAssessment(command: SubmitLearningRoundMicroAssessmentCommand, outcome: MicroAssessmentOutcome): Promise<void>
    prepareCorrection(command: SubmitLearningRoundCorrectionCommand): Promise<import('../../round/implementation/learning-round-handler').LearningRoundCorrectionExecution>
    completeCorrection(command: SubmitLearningRoundCorrectionCommand, outcome: CorrectionOutcome): Promise<void>
    prepareVariantPractice(command: SubmitLearningRoundVariantPracticeCommand): Promise<import('../../round/implementation/learning-round-handler').LearningRoundVariantPracticeExecution>
    completeVariantPractice(command: SubmitLearningRoundVariantPracticeCommand, outcome: VariantPracticeOutcome): Promise<void>
    prepareTeachback(command: SubmitLearningRoundTeachbackCommand): Promise<import('../../round/implementation/learning-round-handler').LearningRoundTeachbackExecution>
    completeTeachback(command: SubmitLearningRoundTeachbackCommand, outcome: TeachbackOutcome): Promise<void>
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
  async read(query: LearningRoundPreviewQuery): Promise<LearningRoundPreview>
  async read(query: LearningRoundQuery): Promise<{ view: 'learning_round'; round: LearningRoundResult | null }>
  async read(query: PaperAssessmentQuery | SpacedRetestQuestionsQuery | ReinforcementPracticeQuestionsQuery | LearningRoundPreviewQuery | LearningRoundQuery): Promise<PaperAssessmentProjection | SpacedRetestQuestionsProjection | ReinforcementPracticeQuestionsProjection | LearningRoundPreview | { view: 'learning_round'; round: LearningRoundResult | null }> {
    if (query.view === 'paper_assessment') {
      if (!this.options.paperAssessmentOcr) throw new LearningCoreError('dependency_unavailable', '试卷识别服务暂不可用')
      return new PaperAssessmentHandler(
        this.paperAssessmentAttempts,
        this.options.paperAssessmentOcr,
        new MicroAssessmentHandler(this.options.microAssessmentGrader || { grade: async () => ({ items: [] }) }, this.options.evidence, this.options.microAssessmentRecorder),
        this.options.paperAssessmentAccess || { authorize: async () => undefined, authorizeStudent: async () => 'self' },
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
    if (query.view === 'reinforcement_practice_questions') {
      if (!this.options.reinforcementPractice) throw new LearningCoreError('dependency_unavailable', '强化练习服务暂不可用')
      return this.options.reinforcementPractice.read(query)
    }
    if (!this.options.spacedRetestQuestions) {
      throw new LearningCoreError('dependency_unavailable', '间隔复测题目服务暂不可用')
    }
    return this.options.spacedRetestQuestions.read(query)
  }

  execute(command: AskLearningCommand): Promise<LearningOutcome>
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
  execute(command: StartLearningRoundCommand): Promise<LearningRoundCommandResult>
  execute(command: PauseLearningRoundCommand): Promise<LearningRoundResult>
  execute(command: ResumeLearningRoundCommand): Promise<LearningRoundCommandResult>
  async execute(
    command: AskLearningCommand | PreparePaperAssessmentCommand | ConfirmPaperAssessmentCommand | SelectReviewedPaperAssessmentCommand | ConfirmReviewedPaperAssessmentCommand | ReviewPaperAssessmentCandidateCommand | SubmitMicroAssessmentCommand | SubmitLearningRoundMicroAssessmentCommand | SubmitLearningRoundCorrectionCommand | SubmitLearningRoundVariantPracticeCommand | SubmitLearningRoundTeachbackCommand | SubmitCorrectionCommand | SubmitVariantPracticeCommand | ExplainReasoningCommand | SubmitSpacedRetestCommand | SubmitReinforcementPracticeCommand | StartReinforcementCycleCommand | SubmitReinforcementCycleCommand | SubmitReinforcementRecheckCommand | StartLearningRoundCommand | PauseLearningRoundCommand | ResumeLearningRoundCommand,
  ): Promise<LearningOutcome | PaperAssessmentPreparation | PaperAssessmentOutcome | PaperAssessmentCandidateReview | { attemptRef: string; selectionRef: string; selectedCount: 3 } | MicroAssessmentOutcome | CorrectionOutcome | VariantPracticeOutcome | TeachbackOutcome | SpacedRetestOutcome | ReinforcementPracticeOutcome | ReinforcementCycleProjection | ReinforcementCycleOutcome | LearningRoundCommandResult> {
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
    if (command.type === 'submit_learning_round_micro_assessment') {
      if (!this.options.learningRound) throw new LearningCoreError('feature_disabled', 'AI 学习教练轮次尚未启用')
      const execution = await this.options.learningRound.prepareMicroAssessment(command)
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
        this.options.paperAssessmentAccess || { authorize: async () => undefined, authorizeStudent: async () => 'self' },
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
      if (!this.options.reinforcementPractice) throw new LearningCoreError('dependency_unavailable', '强化练习服务暂不可用')
      return this.options.reinforcementPractice.execute(command)
    }
    if (command.type === 'start_reinforcement_cycle' || command.type === 'submit_reinforcement_cycle' || command.type === 'submit_reinforcement_recheck') {
      if (!this.options.reinforcementCycle) throw new LearningCoreError('dependency_unavailable', '五题强化服务暂不可用')
      return command.type === 'start_reinforcement_cycle' ? this.options.reinforcementCycle.start(command) : command.type === 'submit_reinforcement_cycle' ? this.options.reinforcementCycle.submit(command) : this.options.reinforcementCycle.recheck(command)
    }
    validateAskCommand(command)
    validateLearningSourceCitations(this.answer.sources || [])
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
    }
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

  async *stream(command: AskLearningCommand): AsyncIterable<LearningStreamEvent> {
    const outcome = await this.execute(command)
    yield { type: 'text_delta', text: outcome.answer.content }
    yield { type: 'completed', outcome }
  }
}

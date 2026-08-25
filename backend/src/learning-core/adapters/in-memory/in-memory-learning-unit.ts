import type {
  AskLearningCommand,
  CorrectionOutcome,
  ExplainReasoningCommand,
  LearningOutcome,
  Intervention,
  LearningSourceCitation,
  LearningStreamEvent,
  LearningUnit,
  MicroAssessmentOutcome,
  SubmitMicroAssessmentCommand,
  SubmitCorrectionCommand,
  SubmitVariantPracticeCommand,
  SubmitSpacedRetestCommand,
  SpacedRetestOutcome,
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
} from '../../implementation/ports'
import { SpacedRetestHandler } from '../../implementation/spaced-retest-handler'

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
}

export class InMemoryLearningUnit implements LearningUnit {
  constructor(
    private readonly answer: InMemoryAnswer,
    private readonly options: InMemoryLearningUnitOptions = {},
  ) {}

  execute(command: AskLearningCommand): Promise<LearningOutcome>
  execute(command: SubmitMicroAssessmentCommand): Promise<MicroAssessmentOutcome>
  execute(command: SubmitCorrectionCommand): Promise<CorrectionOutcome>
  execute(command: SubmitVariantPracticeCommand): Promise<VariantPracticeOutcome>
  execute(command: ExplainReasoningCommand): Promise<TeachbackOutcome>
  execute(command: SubmitSpacedRetestCommand): Promise<SpacedRetestOutcome>
  async execute(
    command: AskLearningCommand | SubmitMicroAssessmentCommand | SubmitCorrectionCommand | SubmitVariantPracticeCommand | ExplainReasoningCommand | SubmitSpacedRetestCommand,
  ): Promise<LearningOutcome | MicroAssessmentOutcome | CorrectionOutcome | VariantPracticeOutcome | TeachbackOutcome | SpacedRetestOutcome> {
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

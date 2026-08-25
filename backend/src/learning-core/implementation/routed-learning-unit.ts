import type {
  AskLearningCommand,
  CorrectionOutcome,
  ExplainReasoningCommand,
  LearningOutcome,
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
} from '../public/v1'
import type { MicroAssessmentHandler } from './micro-assessment-handler'
import { LearningCoreError } from '../public/v1'
import type { TeachbackHandler } from './teachback-handler'
import type { CorrectionHandler } from './correction-handler'
import type { VariantPracticeHandler } from './variant-practice-handler'
import type { SpacedRetestHandler } from './spaced-retest-handler'

type AskUnit = {
  execute(command: AskLearningCommand): Promise<LearningOutcome>
  stream(command: AskLearningCommand): AsyncIterable<LearningStreamEvent>
}

export class RoutedLearningUnit implements LearningUnit {
  constructor(
    private readonly askUnit: AskUnit,
    private readonly microAssessment: MicroAssessmentHandler,
    private readonly teachback?: TeachbackHandler,
    private readonly correction?: CorrectionHandler,
    private readonly variantPractice?: VariantPracticeHandler,
    private readonly spacedRetest?: SpacedRetestHandler,
  ) {}

  execute(command: AskLearningCommand): Promise<LearningOutcome>
  execute(command: SubmitMicroAssessmentCommand): Promise<MicroAssessmentOutcome>
  execute(command: SubmitCorrectionCommand): Promise<CorrectionOutcome>
  execute(command: SubmitVariantPracticeCommand): Promise<VariantPracticeOutcome>
  execute(command: ExplainReasoningCommand): Promise<TeachbackOutcome>
  execute(command: SubmitSpacedRetestCommand): Promise<SpacedRetestOutcome>
  execute(
    command: AskLearningCommand | SubmitMicroAssessmentCommand | SubmitCorrectionCommand | SubmitVariantPracticeCommand | ExplainReasoningCommand | SubmitSpacedRetestCommand,
  ): Promise<LearningOutcome | MicroAssessmentOutcome | CorrectionOutcome | VariantPracticeOutcome | TeachbackOutcome | SpacedRetestOutcome> {
    if (command.type === 'ask') return this.askUnit.execute(command)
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
    if (!this.teachback) {
      throw new LearningCoreError('dependency_unavailable', '费曼阐述评估服务暂不可用')
    }
    return this.teachback.execute(command)
  }

  stream(command: AskLearningCommand): AsyncIterable<LearningStreamEvent> {
    return this.askUnit.stream(command)
  }
}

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
import type { TaskLearningContextResolver } from './task-learning-context-resolver'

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
    private readonly taskContextResolver?: TaskLearningContextResolver,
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
    if (command.type === 'ask') return this.askUnit.execute(await this.bindTaskContext(command))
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

  async *stream(command: AskLearningCommand): AsyncIterable<LearningStreamEvent> {
    for await (const event of this.askUnit.stream(await this.bindTaskContext(command))) {
      yield event
    }
  }

  private async bindTaskContext(command: AskLearningCommand): Promise<AskLearningCommand> {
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
    }
  }

  private sameContentScope(left: AskLearningCommand['contentScope'], right: AskLearningCommand['contentScope']): boolean {
    return left?.documentRef === right?.documentRef
      && left?.chapterRef === right?.chapterRef
      && left?.sectionRef === right?.sectionRef
  }
}

import {
  LearningCoreError,
  type SubmitVariantPracticeCommand,
  type VariantPracticeOutcome,
} from '../public/v1'
import type { VariantPracticeAttemptProcessor } from './ports'
import { isCanonicalNumericLearningRef } from './canonical-learning-ref'
import { validateDependencyRefs } from './validate-learning-ref-result'

export class VariantPracticeHandler {
  constructor(private readonly processor: VariantPracticeAttemptProcessor) {}

  async execute(command: SubmitVariantPracticeCommand): Promise<VariantPracticeOutcome> {
    this.validate(command)
    const result = await this.processor.submit({
      learnerRef: command.actor.actorId,
      context: command.context,
      unitRef: command.unitRef,
      wrongQuestionRef: command.wrongQuestionRef,
      questionRef: command.questionRef,
      answer: command.answer.trim().toUpperCase(),
    })
    validateDependencyRefs(
      result.evidenceRefs,
      'learning-evidence',
      '变式练习模块返回了无效的证据引用',
    )
    return {
      unitId: command.unitRef,
      correlationId: command.context.correlationId,
      stateVersion: result.stateVersion,
      state: result.correct ? 'checking' : 'correcting',
      variantPractice: {
        wrongQuestionRef: command.wrongQuestionRef,
        questionRef: command.questionRef,
        correct: result.correct,
        correctAnswer: result.correctAnswer,
        analysis: result.analysis,
      },
      mastery: 'reinforcing',
      evidenceRefs: result.evidenceRefs,
      nextAction: result.correct ? 'repeat_micro_assessment' : 'retry_variant_practice',
    }
  }

  private validate(command: SubmitVariantPracticeCommand): void {
    if (command.actor.role !== 'student'
      || !isCanonicalNumericLearningRef(command.actor.actorId, 'student')) {
      throw new LearningCoreError('forbidden', '只有学生可以提交变式题')
    }
    if (!isCanonicalNumericLearningRef(command.unitRef, 'lesson')
      || !isCanonicalNumericLearningRef(command.wrongQuestionRef, 'wrong-question')
      || !isCanonicalNumericLearningRef(command.questionRef, 'question')) {
      throw new LearningCoreError('invalid_command', '变式题引用格式错误')
    }
    if (!command.answer.trim()) {
      throw new LearningCoreError('invalid_command', '请先提交变式题答案')
    }
  }
}

import {
  LearningCoreError,
  type CorrectionOutcome,
  type SubmitCorrectionCommand,
} from '../public/v1'
import type { CorrectionAttemptProcessor } from './ports'

export class CorrectionHandler {
  constructor(private readonly processor: CorrectionAttemptProcessor) {}

  async execute(command: SubmitCorrectionCommand): Promise<CorrectionOutcome> {
    this.validate(command)
    const result = await this.processor.submit({
      learnerRef: command.actor.actorId,
      context: command.context,
      wrongQuestionRef: command.wrongQuestionRef,
      answer: command.answer.trim().toUpperCase(),
      ...(command.durationSeconds === undefined
        ? {}
        : { durationSeconds: command.durationSeconds }),
    })

    return {
      unitId: command.wrongQuestionRef,
      correlationId: command.context.correlationId,
      stateVersion: result.stateVersion,
      state: result.resolved ? 'checking' : 'correcting',
      correction: {
        wrongQuestionRef: command.wrongQuestionRef,
        questionRef: result.questionRef,
        correct: result.correct,
        correctAnswer: result.correctAnswer,
        analysis: result.analysis,
        wrongCount: result.wrongCount,
        resolved: result.resolved,
      },
      ...(result.variantPractice ? { variantPractice: result.variantPractice } : {}),
      evidenceRefs: result.evidenceRefs,
      nextAction: !result.resolved
        ? 'retry_correction'
        : result.variantPractice
          ? 'variant_practice'
          : 'repeat_micro_assessment',
    }
  }

  private validate(command: SubmitCorrectionCommand): void {
    if (command.actor.role !== 'student') {
      throw new LearningCoreError('forbidden', '只有学生可以提交错题订正')
    }
    if (!/^wrong-question:\d+$/.test(command.wrongQuestionRef)) {
      throw new LearningCoreError('invalid_command', '错题引用格式错误')
    }
    if (!command.answer.trim()) {
      throw new LearningCoreError('invalid_command', '请先提交订正答案')
    }
    if (command.durationSeconds !== undefined
      && (!Number.isInteger(command.durationSeconds) || command.durationSeconds < 0)) {
      throw new LearningCoreError('invalid_command', '订正用时必须是非负整数')
    }
  }
}

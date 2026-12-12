import {
  LearningCoreError,
  type CorrectionOutcome,
  type SubmitCorrectionCommand,
} from '../public/v1'
import type { CorrectionAttemptProcessor } from './ports'
import { z } from 'zod'
import { isCanonicalNumericLearningRef } from './canonical-learning-ref'
import { validateDependencyRef, validateDependencyRefs } from './validate-learning-ref-result'

const testCenterIntent = z.object({ attemptId: z.string().uuid(), questionId: z.string().uuid() }).strict()

export class CorrectionHandler {
  constructor(private readonly processor: CorrectionAttemptProcessor) {}

  async execute(command: SubmitCorrectionCommand): Promise<CorrectionOutcome> {
    this.validate(command)
    const result = await this.processor.submit({
      learnerRef: command.actor.actorId,
      context: command.context,
      wrongQuestionRef: command.wrongQuestionRef,
      answer: command.testCenter ? command.answer : command.answer.trim().toUpperCase(),
      ...(command.durationSeconds === undefined
        ? {}
        : { durationSeconds: command.durationSeconds }),
      ...(command.review ? { review: {
        cycleId: command.review.cycleId,
        completedThrough: command.review.completedThrough,
      } } : {}),
      ...(command.reflection ? { reflection: { submittedAnswer: command.answer } } : {}),
      ...(command.testCenter === undefined ? {} : { testCenter: {
        attemptId: command.testCenter.attemptId.toLowerCase(),
        questionId: command.testCenter.questionId.toLowerCase(),
      } }),
    })
    validateDependencyRef(
      result.questionRef,
      'question',
      '错题订正模块返回了无效的题目引用',
    )
    validateDependencyRefs(
      result.evidenceRefs,
      'learning-evidence',
      '错题订正模块返回了无效的证据引用',
    )
    validateDependencyRef(result.effectRef, 'learning-evidence', '错题订正模块返回了无效的效果证据引用')
    if (result.variantPractice) {
      validateDependencyRef(
        result.variantPractice.questionRef,
        'question',
        '错题订正模块返回了无效的变式题引用',
      )
    }

    return {
      unitId: command.wrongQuestionRef,
      correlationId: command.context.correlationId,
      stateVersion: result.stateVersion,
      state: result.resolved ? 'checking' : 'correcting',
      effectRef: result.effectRef,
      ...(result.beforeSourceRevision ? { beforeSourceRevision: result.beforeSourceRevision } : {}),
      ...(result.afterSourceRevision ? { afterSourceRevision: result.afterSourceRevision } : {}),
      correction: {
        wrongQuestionRef: command.wrongQuestionRef,
        questionRef: result.questionRef,
        correct: result.correct,
        correctAnswer: result.correctAnswer,
        analysis: result.analysis,
        wrongCount: result.wrongCount,
        resolved: result.resolved,
        ...(result.mastered === undefined ? {} : { mastered: result.mastered }),
      },
      ...(result.variantPractice ? { variantPractice: result.variantPractice } : {}),
      ...(result.reflection ? { reflection: result.reflection } : {}),
      evidenceRefs: result.evidenceRefs,
      nextAction: !result.resolved
        ? 'retry_correction'
        : result.variantPractice
          ? 'variant_practice'
          : 'repeat_micro_assessment',
    }
  }

  private validate(command: SubmitCorrectionCommand): void {
    if (command.actor.role !== 'student'
      || !isCanonicalNumericLearningRef(command.actor.actorId, 'student')) {
      throw new LearningCoreError('forbidden', '只有学生可以提交错题订正')
    }
    if (!isCanonicalNumericLearningRef(command.wrongQuestionRef, 'wrong-question')) {
      throw new LearningCoreError('invalid_command', '错题引用格式错误')
    }
    if (typeof command.answer !== 'string' || !command.answer.trim()) {
      throw new LearningCoreError('invalid_command', '请先提交订正答案')
    }
    if (command.durationSeconds !== undefined
      && (!Number.isInteger(command.durationSeconds) || command.durationSeconds < 0)) {
      throw new LearningCoreError('invalid_command', '订正用时必须是非负整数')
    }
    if (command.reflection !== undefined && (command.reflection !== true || command.answer.length > 8000)) {
      throw new LearningCoreError('invalid_command', '复盘作答无效')
    }
    if (command.testCenter !== undefined && (
      !testCenterIntent.safeParse(command.testCenter).success
      || command.review !== undefined || command.reflection !== undefined || command.answer.length > 30000
    )) {
      throw new LearningCoreError('invalid_command', '测试订正参数无效')
    }
    const review = command.review
    if (review !== undefined && (!review || typeof review !== 'object' || Array.isArray(review)
      || !Number.isSafeInteger(review.cycleId) || review.cycleId < 1
      || (review.completedThrough !== 0 && review.completedThrough !== 3 && review.completedThrough !== 7))) {
      throw new LearningCoreError('invalid_command', '回顾安排参数无效')
    }
  }
}

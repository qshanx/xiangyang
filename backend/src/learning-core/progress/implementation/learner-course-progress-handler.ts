import {
  LearningCoreError,
  type CompleteLearnerLessonCommand,
  type LearnerCourseProgress,
  type LearnerCourseProgressOutcome,
} from '../../public/v1'
import type {
  LearnerCourseProgressProcessor,
  LearnerLessonCompletionResult,
} from './learner-course-progress-processor'

export class LearnerCourseProgressHandler implements LearnerCourseProgress {
  constructor(private readonly processor: LearnerCourseProgressProcessor) {}

  async complete(command: CompleteLearnerLessonCommand): Promise<LearnerCourseProgressOutcome> {
    this.validateCommand(command)
    try {
      const result = await this.processor.complete({
        learnerRef: command.actor.actorId,
        context: command.context,
        lessonRef: command.lessonRef,
        durationMinutes: command.durationMinutes,
      })
      this.validateResult(command, result)
      return {
        learnerRef: result.learnerRef,
        courseRef: result.courseRef,
        lessonRef: result.lessonRef,
        correlationId: result.correlationId,
        stateVersion: result.stateVersion,
        status: 'completed',
        completion: result.completion,
        completedAt: result.completedAt,
        durationMinutes: result.durationMinutes,
        progress: {
          completedLessons: result.completedLessons,
          totalLessons: result.totalLessons,
          percent: this.percent(result.completedLessons, result.totalLessons),
        },
        ...(result.nextLessonRef ? { nextLessonRef: result.nextLessonRef } : {}),
        evidenceRefs: result.evidenceRefs,
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '课时完成结果暂时无法保存')
    }
  }

  private validateCommand(command: CompleteLearnerLessonCommand): void {
    if (command.actor.role !== 'student'
      || !this.isNumericRef(command.actor.actorId, 'student')) {
      throw new LearningCoreError('forbidden', '只有学生可以完成自己的课时')
    }
    if (!this.isNumericRef(command.lessonRef, 'lesson')) {
      throw new LearningCoreError('invalid_command', '课时引用格式错误')
    }
    if (!Number.isInteger(command.durationMinutes) || command.durationMinutes <= 0) {
      throw new LearningCoreError('invalid_command', '学习时长必须是正整数分钟')
    }
    const context = command.context
    if (!context.requestId.trim()
      || !context.idempotencyKey.trim()
      || !context.correlationId.trim()
      || !this.isCanonicalIsoDate(context.occurredAt)) {
      throw new LearningCoreError('invalid_command', '课时完成追踪上下文无效')
    }
  }

  private validateResult(
    command: CompleteLearnerLessonCommand,
    result: LearnerLessonCompletionResult,
  ): void {
    if (result.learnerRef !== command.actor.actorId
      || result.lessonRef !== command.lessonRef
      || !result.correlationId.trim()
      || !this.isNumericRef(result.courseRef, 'course')
      || !Number.isInteger(result.stateVersion)
      || result.stateVersion <= 0
      || (result.completion !== 'created' && result.completion !== 'updated')
      || !this.isCanonicalIsoDate(result.completedAt)
      || result.durationMinutes !== command.durationMinutes
      || !this.isProgress(result.completedLessons, result.totalLessons)
      || (result.nextLessonRef !== undefined
        && !this.isNumericRef(result.nextLessonRef, 'lesson'))
      || result.evidenceRefs.length === 0
      || !result.evidenceRefs.every(ref => this.isNumericRef(ref, 'learning-evidence'))) {
      throw new Error('invalid_learner_course_progress_result')
    }
  }

  private isProgress(completed: number, total: number): boolean {
    return Number.isInteger(completed)
      && Number.isInteger(total)
      && completed > 0
      && total > 0
      && completed <= total
  }

  private percent(completed: number, total: number): number {
    return total > 0 ? Math.round(completed / total * 100) : 0
  }

  private isNumericRef(ref: string, prefix: string): boolean {
    const match = new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(ref)
    return Boolean(match && Number.isSafeInteger(Number(match[1])))
  }

  private isCanonicalIsoDate(value: string): boolean {
    const date = new Date(value)
    return !Number.isNaN(date.valueOf()) && date.toISOString() === value
  }
}

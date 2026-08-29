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
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'

export class LearnerCourseProgressHandler implements LearnerCourseProgress {
  constructor(private readonly processor: LearnerCourseProgressProcessor) {}

  async complete(command: CompleteLearnerLessonCommand): Promise<LearnerCourseProgressOutcome> {
    this.validateCommand(command)
    try {
      const result = await this.processor.complete({
        learnerRef: command.actor.actorId,
        context: command.context,
        lessonRef: command.lessonRef,
        ...(command.durationMinutes === undefined ? {} : { durationMinutes: command.durationMinutes }),
        ...(command.expectedLessonSourceVersion === undefined ? {} : { expectedLessonSourceVersion: command.expectedLessonSourceVersion }),
        ...(command.expectedProgressVersion === undefined ? {} : { expectedProgressVersion: command.expectedProgressVersion }),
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
        lessonSourceVersion: result.lessonSourceVersion,
        progressVersion: result.progressVersion,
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
      || !isCanonicalNumericLearningRef(command.actor.actorId, 'student')) {
      throw new LearningCoreError('forbidden', '只有学生可以完成自己的课时')
    }
    if (!isCanonicalNumericLearningRef(command.lessonRef, 'lesson')) {
      throw new LearningCoreError('invalid_command', '课时引用格式错误')
    }
    if (command.durationMinutes !== undefined && (!Number.isInteger(command.durationMinutes) || command.durationMinutes <= 0)) {
      throw new LearningCoreError('invalid_command', '学习时长必须是正整数分钟')
    }
    if ((command.expectedLessonSourceVersion === undefined) !== (command.expectedProgressVersion === undefined)
      || (command.expectedLessonSourceVersion !== undefined && !this.isVersion(command.expectedLessonSourceVersion))
      || (command.expectedProgressVersion !== undefined && !this.isVersion(command.expectedProgressVersion))) {
      throw new LearningCoreError('invalid_command', '课时版本无效')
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
      || !isCanonicalNumericLearningRef(result.courseRef, 'course')
      || !Number.isInteger(result.stateVersion)
      || result.stateVersion <= 0
      || !['created', 'updated', 'already_completed'].includes(result.completion)
      || !this.isCanonicalIsoDate(result.completedAt)
      || !Number.isInteger(result.durationMinutes) || result.durationMinutes <= 0
      || (command.durationMinutes !== undefined && result.completion !== 'already_completed' && result.durationMinutes !== command.durationMinutes)
      || !this.isVersion(result.lessonSourceVersion)
      || !this.isVersion(result.progressVersion)
      || !this.isProgress(result.completedLessons, result.totalLessons)
      || (result.nextLessonRef !== undefined
        && !isCanonicalNumericLearningRef(result.nextLessonRef, 'lesson'))
      || (result.completion !== 'already_completed' && result.evidenceRefs.length === 0)
      || !result.evidenceRefs.every(ref => (
        isCanonicalNumericLearningRef(ref, 'learning-evidence')
      ))) {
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

  private isCanonicalIsoDate(value: string): boolean {
    const date = new Date(value)
    return !Number.isNaN(date.valueOf()) && date.toISOString() === value
  }

  private isVersion(value: string): boolean {
    return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
  }
}

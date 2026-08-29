import type {
  LearnerCourseJourney,
  LearnerCourseContinuationQuery,
  LearnerCourseContinuationResult,
  LearnerCourseQuery,
  LearnerCourseJourneyQuery,
  LearnerCourseJourneyResult,
  LearnerCourseResult,
  LearnerCoursesQuery,
  LearnerCoursesResult,
  LearnerLessonQuery,
  LearnerLessonResult,
} from '../public/v1'
import {
  LearnerCourseJourneyNotFound,
  type LearnerCourseJourneyReader,
  type LearnerCourseGoalSourceSnapshot,
} from './learner-course-journey-reader'
import { LearningCoreError } from '../../public/v1/errors'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { LearnerCourseGoalSource } from './learner-course-goal-source'

export class LearnerCourseJourneyHandler implements LearnerCourseJourney, LearnerCourseGoalSource {
  constructor(private readonly reader: LearnerCourseJourneyReader) {}

  read(query: LearnerCoursesQuery): Promise<LearnerCoursesResult>
  read(query: LearnerCourseQuery): Promise<LearnerCourseResult>
  read(query: LearnerLessonQuery): Promise<LearnerLessonResult>
  read(query: LearnerCourseContinuationQuery): Promise<LearnerCourseContinuationResult>
  async read(query: LearnerCourseJourneyQuery): Promise<LearnerCourseJourneyResult> {
    if (!isCanonicalNumericLearningRef(query.actorRef, 'student')) {
      throw new LearningCoreError('forbidden', '仅学生可读取本人课程旅程')
    }
    if (query.view === 'course'
      && !isCanonicalNumericLearningRef(query.courseRef, 'course')) {
      throw new LearningCoreError('invalid_command', '无效的课程引用')
    }
    if (query.view === 'lesson'
      && !isCanonicalNumericLearningRef(query.lessonRef, 'lesson')) {
      throw new LearningCoreError('invalid_command', '无效的课时引用')
    }
    try {
      const result = await this.reader.read(query)
      if (!this.isValidResult(query, result)) throw new Error('invalid journey result')
      return result
    } catch (error) {
      if (error instanceof LearnerCourseJourneyNotFound) {
        throw new LearningCoreError(
          'not_found',
          error.resource === 'course' ? '课程不存在' : '课时不存在',
        )
      }
      throw new LearningCoreError('dependency_unavailable', '课程旅程暂时不可用')
    }
  }

  async readGoalSource(request: { actorRef: string; lessonRef: string }): Promise<LearnerCourseGoalSourceSnapshot> {
    if (!isCanonicalNumericLearningRef(request.actorRef, 'student')) {
      throw new LearningCoreError('forbidden', '仅学生可读取本人课程旅程')
    }
    if (!isCanonicalNumericLearningRef(request.lessonRef, 'lesson')) {
      throw new LearningCoreError('invalid_command', '无效的课时引用')
    }
    try {
      if (!this.reader.readGoalSource) throw new Error('missing_goal_source_reader')
      const source = await this.reader.readGoalSource(request)
      if (!this.isValidGoalSource(request.lessonRef, source)) throw new Error('invalid_goal_source')
      return { ...source, contentRefs: [...source.contentRefs] }
    } catch (error) {
      if (error instanceof LearnerCourseJourneyNotFound) {
        throw new LearningCoreError('not_found', '课时不存在')
      }
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '课程旅程暂时不可用')
    }
  }

  async checkBoundSource(request: { actorRef: string; binding: { lessonRef: string; courseRef: string } }) {
    if (!isCanonicalNumericLearningRef(request.actorRef, 'student')
      || !isCanonicalNumericLearningRef(request.binding.lessonRef, 'lesson')
      || !isCanonicalNumericLearningRef(request.binding.courseRef, 'course')) return 'missing' as const
    try {
      const reader = this.reader as typeof this.reader & {
        checkBoundSource?: LearnerCourseGoalSource['checkBoundSource']
      }
      if (!reader.checkBoundSource) throw new Error('missing_bound_source_reader')
      return await reader.checkBoundSource(request)
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '课程旅程暂时不可用')
    }
  }

  private isValidResult(
    query: LearnerCourseJourneyQuery,
    result: LearnerCourseJourneyResult,
  ): boolean {
    if (query.view !== result.view) return false
    if (result.view === 'courses') {
      return Array.isArray(result.courses)
        && result.courses.every(course => (
          isCanonicalNumericLearningRef(course.courseRef, 'course')
          && isCanonicalNumericLearningRef(course.projectRef, 'project')
          && this.isText(course.name)
          && this.isText(course.subject)
          && this.isText(course.grade)
          && this.isProgress(
            course.totalLessons,
            course.completedLessons,
            course.progress,
          )
          && (course.lastStudy === undefined || this.isDateOnly(course.lastStudy))
          && (course.receivedAt === undefined || this.isCanonicalIsoDate(course.receivedAt))
        ))
    }
    if (result.view === 'course') {
      if (query.view !== 'course') return false
      const course = result.course
      return isCanonicalNumericLearningRef(course.courseRef, 'course')
        && course.courseRef === query.courseRef
        && this.isText(course.name)
        && this.isString(course.subject)
        && this.isString(course.grade)
        && this.isProgress(course.totalLessons, course.completedLessons, course.progress)
        && Array.isArray(course.units)
        && course.units.every(unit => (
          isCanonicalNumericLearningRef(unit.unitRef, 'chapter')
          && this.isText(unit.title)
          && this.isText(unit.type)
          && Number.isInteger(unit.durationMinutes)
          && unit.durationMinutes >= 0
          && typeof unit.isFree === 'boolean'
          && Array.isArray(unit.lessons)
          && unit.lessons.every(lesson => (
            isCanonicalNumericLearningRef(lesson.lessonRef, 'lesson')
            && this.isText(lesson.title)
            && this.isText(lesson.type)
            && Number.isInteger(lesson.durationMinutes)
            && lesson.durationMinutes >= 0
            && typeof lesson.isFree === 'boolean'
            && typeof lesson.completed === 'boolean'
            && typeof lesson.hasContent === 'boolean'
          ))
        ))
    }
    if (result.view === 'continuation') {
      const continuation = result.continuation
      return continuation === null || (
        isCanonicalNumericLearningRef(continuation.courseRef, 'course')
        && isCanonicalNumericLearningRef(continuation.lessonRef, 'lesson')
        && this.isProgress(
          continuation.progress.totalLessons,
          continuation.progress.completedLessons,
          continuation.progress.percent,
        )
        && this.isVersion(continuation.lessonSourceVersion)
        && this.isVersion(continuation.continuationVersion)
      )
    }
    if (query.view !== 'lesson' || result.view !== 'lesson') return false
    const lesson = result.lesson
    return isCanonicalNumericLearningRef(lesson.lessonRef, 'lesson')
      && lesson.lessonRef === query.lessonRef
      && isCanonicalNumericLearningRef(lesson.courseRef, 'course')
      && this.isText(lesson.title)
      && typeof lesson.content === 'string'
      && Number.isInteger(lesson.durationMinutes)
      && lesson.durationMinutes > 0
      && this.isString(lesson.courseName)
      && this.isString(lesson.chapterTitle)
      && typeof lesson.completed === 'boolean'
      && (lesson.completedAt === undefined || this.isCanonicalIsoDate(lesson.completedAt))
      && this.isProgress(
        lesson.progress.totalLessons,
        lesson.progress.completedLessons,
        lesson.progress.percent,
      )
      && (lesson.previousLesson === undefined || this.isNavigation(lesson.previousLesson))
      && (lesson.nextLesson === undefined || this.isNavigation(lesson.nextLesson))
  }

  private isValidGoalSource(expectedLessonRef: string, source: LearnerCourseGoalSourceSnapshot): boolean {
    return source.lessonRef === expectedLessonRef
      && isCanonicalNumericLearningRef(source.courseRef, 'course')
      && this.isText(source.lessonTitle)
      && Array.isArray(source.contentRefs)
      && source.contentRefs.every(ref => isCanonicalNumericLearningRef(ref, 'knowledge-base'))
      && new Set(source.contentRefs).size === source.contentRefs.length
      && this.isText(source.lessonEligibilityRevision)
  }

  private isNavigation(value: {
    lessonRef: string
    title: string
    index: number
  }): boolean {
    return isCanonicalNumericLearningRef(value.lessonRef, 'lesson')
      && this.isText(value.title)
      && Number.isInteger(value.index)
      && value.index > 0
  }

  private isProgress(total: number, completed: number, progress: number): boolean {
    return Number.isInteger(total)
      && total >= 0
      && Number.isInteger(completed)
      && completed >= 0
      && completed <= total
      && Number.isInteger(progress)
      && progress === (total > 0 ? Math.round(completed / total * 100) : 0)
  }

  private isText(value: string): boolean {
    return typeof value === 'string' && value.length > 0
  }

  private isString(value: string): boolean {
    return typeof value === 'string'
  }

  private isDateOnly(value: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false

    const date = new Date(`${value}T00:00:00.000Z`)
    return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value
  }

  private isCanonicalIsoDate(value: string): boolean {
    const date = new Date(value)
    return !Number.isNaN(date.valueOf()) && date.toISOString() === value
  }

  private isVersion(value: string): boolean {
    return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
  }
}

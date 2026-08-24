import type {
  LearnerCourseJourney,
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
} from './learner-course-journey-reader'
import { LearningCoreError } from '../../public/v1/errors'

export class LearnerCourseJourneyHandler implements LearnerCourseJourney {
  constructor(private readonly reader: LearnerCourseJourneyReader) {}

  read(query: LearnerCoursesQuery): Promise<LearnerCoursesResult>
  read(query: LearnerCourseQuery): Promise<LearnerCourseResult>
  read(query: LearnerLessonQuery): Promise<LearnerLessonResult>
  async read(query: LearnerCourseJourneyQuery): Promise<LearnerCourseJourneyResult> {
    const match = /^student:([1-9]\d*)$/.exec(query.actorRef)
    if (!match || !Number.isSafeInteger(Number(match[1]))) {
      throw new LearningCoreError('forbidden', '仅学生可读取本人课程旅程')
    }
    if (query.view === 'course' && !this.isStableRef(query.courseRef, 'course')) {
      throw new LearningCoreError('invalid_command', '无效的课程引用')
    }
    if (query.view === 'lesson' && !this.isStableRef(query.lessonRef, 'lesson')) {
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

  private isStableRef(value: string, prefix: string): boolean {
    const match = new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(value)
    return Boolean(match && Number.isSafeInteger(Number(match[1])))
  }

  private isValidResult(
    query: LearnerCourseJourneyQuery,
    result: LearnerCourseJourneyResult,
  ): boolean {
    if (query.view !== result.view) return false
    if (result.view === 'courses') {
      return Array.isArray(result.courses)
        && result.courses.every(course => (
          this.isStableRef(course.courseRef, 'course')
          && this.isStableRef(course.projectRef, 'project')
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
      return this.isStableRef(course.courseRef, 'course')
        && course.courseRef === query.courseRef
        && this.isText(course.name)
        && this.isString(course.subject)
        && this.isString(course.grade)
        && this.isProgress(course.totalLessons, course.completedLessons, course.progress)
        && Array.isArray(course.units)
        && course.units.every(unit => (
          this.isStableRef(unit.unitRef, 'chapter')
          && this.isText(unit.title)
          && this.isText(unit.type)
          && Number.isInteger(unit.durationMinutes)
          && unit.durationMinutes >= 0
          && typeof unit.isFree === 'boolean'
          && Array.isArray(unit.lessons)
          && unit.lessons.every(lesson => (
            this.isStableRef(lesson.lessonRef, 'lesson')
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
    if (query.view !== 'lesson') return false
    const lesson = result.lesson
    return this.isStableRef(lesson.lessonRef, 'lesson')
      && lesson.lessonRef === query.lessonRef
      && this.isStableRef(lesson.courseRef, 'course')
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

  private isNavigation(value: {
    lessonRef: string
    title: string
    index: number
  }): boolean {
    return this.isStableRef(value.lessonRef, 'lesson')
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
}

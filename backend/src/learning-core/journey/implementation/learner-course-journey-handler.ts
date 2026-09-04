import type {
  LearnerCourseBrowseItem,
  LearnerCourseBrowseStatus,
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
import { createHash } from 'node:crypto'
import {
  LearnerCourseJourneyNotFound,
  type LearnerCourseJourneyReader,
  type LearnerCourseGoalSourceSnapshot,
} from './learner-course-journey-reader'
import { LearningCoreError } from '../../public/v1/errors'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { LearnerCourseGoalSource } from './learner-course-goal-source'
import { LearnerCourseBrowseCursor } from './learner-course-browse-cursor'

type NormalizedBrowse = {
  limit: number
  cursor?: string
  status: LearnerCourseBrowseStatus | null
  subjectRef: string | null
  keyword: string | null
}

export class LearnerCourseJourneyHandler implements LearnerCourseJourney, LearnerCourseGoalSource {
  constructor(
    private readonly reader: LearnerCourseJourneyReader,
    private readonly browseCursor = new LearnerCourseBrowseCursor(process.env.LEARNER_COURSE_BROWSE_CURSOR_SECRET),
    private readonly now: () => Date = () => new Date(),
  ) {}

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
    const browse = query.view === 'courses' ? this.normalizeBrowse(query) : null
    try {
      const result = await this.reader.read(browse ? { view: 'courses', actorRef: query.actorRef } : query)
      if (!this.isValidResult(query, result)) throw new Error('invalid journey result')
      if (browse && result.view === 'courses') {
        return { ...result, page: this.toBrowsePage(query.actorRef, result.courses, browse) }
      }
      return result
    } catch (error) {
      if (error instanceof LearnerCourseJourneyNotFound) {
        throw new LearningCoreError(
          'not_found',
          error.resource === 'course' ? '课程不存在' : '课时不存在',
        )
      }
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '课程旅程暂时不可用')
    }
  }

  private normalizeBrowse(query: LearnerCoursesQuery): NormalizedBrowse | null {
    const requested = query.limit !== undefined
      || query.cursor !== undefined
      || query.status !== undefined
      || query.subjectRef !== undefined
      || query.keyword !== undefined
    if (!requested) return null
    const limit = query.limit ?? 20
    const status = query.status ?? null
    const subjectRef = query.subjectRef ?? null
    const keyword = query.keyword === undefined ? null : query.keyword.trim()
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50
      || (status !== null && !['not_started', 'in_progress', 'completed'].includes(status))
      || (subjectRef !== null && !isCanonicalNumericLearningRef(subjectRef, 'subject'))
      || (keyword !== null && (keyword.length < 1 || keyword.length > 50))
      || (query.cursor !== undefined && (typeof query.cursor !== 'string' || query.cursor.length < 1 || query.cursor.length > 4096))) {
      throw new LearningCoreError('invalid_command', '课程浏览筛选条件无效', {
        errorCode: 'learning_course_filter_invalid',
      })
    }
    return { limit, ...(query.cursor ? { cursor: query.cursor } : {}), status, subjectRef, keyword }
  }

  private toBrowsePage(
    actorRef: string,
    courses: LearnerCoursesResult['courses'],
    browse: NormalizedBrowse,
  ) {
    const binding = {
      actorRef,
      limit: browse.limit,
      status: browse.status,
      subjectRef: browse.subjectRef,
      keyword: browse.keyword,
    }
    const cursor = browse.cursor ? this.browseCursor.open(browse.cursor, binding) : undefined
    const distinct = new Map<string, LearnerCourseBrowseItem>()
    for (const course of courses) {
      if (!course.subjectRef || !isCanonicalNumericLearningRef(course.subjectRef, 'subject')) {
        throw new Error('missing_course_subject_ref')
      }
      if (course.gradeRef !== undefined && !isCanonicalNumericLearningRef(course.gradeRef, 'grade')) {
        throw new Error('invalid_course_grade_ref')
      }
      if (course.nextLessonRef !== undefined && !isCanonicalNumericLearningRef(course.nextLessonRef, 'lesson')) {
        throw new Error('invalid_course_next_lesson_ref')
      }
      if ((course.nextLessonRef === undefined) !== (course.nextLessonTitle === undefined)) {
        throw new Error('invalid_course_next_lesson')
      }
      if (!distinct.has(course.courseRef)) {
        distinct.set(course.courseRef, {
          courseRef: course.courseRef,
          safeTitle: course.name,
          subjectRef: course.subjectRef,
          safeSubjectName: course.subject,
          gradeRef: course.gradeRef ?? null,
          safeGradeName: course.grade || null,
          completedLessons: course.completedLessons,
          totalLessons: course.totalLessons,
          progressPercent: course.progress,
          lastCompletedAt: course.lastCompletedAt ?? null,
          nextLessonRef: course.nextLessonRef ?? null,
          nextLessonTitle: course.nextLessonTitle ?? null,
        })
      }
    }
    const normalizedKeyword = browse.keyword?.normalize('NFKC').toLocaleLowerCase('zh-CN')
    const items = [...distinct.values()]
      .filter(item => browse.status === null || this.matchesStatus(item, browse.status))
      .filter(item => browse.subjectRef === null || item.subjectRef === browse.subjectRef)
      .filter(item => normalizedKeyword === undefined || this.matchesKeyword(item, normalizedKeyword))
      .sort((left, right) => {
        if (left.lastCompletedAt !== right.lastCompletedAt) {
          if (left.lastCompletedAt === null) return 1
          if (right.lastCompletedAt === null) return -1
          return right.lastCompletedAt.localeCompare(left.lastCompletedAt)
        }
        return left.courseRef.localeCompare(right.courseRef)
      })
    const browseVersion = this.createBrowseVersion(binding, items, courses)
    if (cursor && cursor.browseVersion !== browseVersion) {
      throw new LearningCoreError('invalid_state', '课程浏览版本已变化，请刷新列表', {
        errorCode: 'learning_course_cursor_stale',
      })
    }
    const position = cursor?.position ?? 0
    if (position > items.length) {
      throw new LearningCoreError('invalid_command', '课程浏览游标无效', {
        errorCode: 'learning_course_cursor_invalid',
      })
    }
    const pageItems = items.slice(position, position + browse.limit)
    const nextPosition = position + pageItems.length
    const asOf = cursor?.asOf ?? this.now().toISOString()
    return {
      schemaVersion: 1 as const,
      asOf,
      browseVersion,
      items: pageItems,
      nextCursor: nextPosition < items.length
        ? this.browseCursor.seal({ schemaVersion: 1, ...binding, asOf, browseVersion, position: nextPosition })
        : null,
    }
  }

  private matchesStatus(item: LearnerCourseBrowseItem, status: LearnerCourseBrowseStatus): boolean {
    if (status === 'not_started') return item.completedLessons === 0 && item.totalLessons > 0
    if (status === 'in_progress') return item.completedLessons > 0 && item.completedLessons < item.totalLessons
    return item.totalLessons > 0 && item.completedLessons === item.totalLessons
  }

  private matchesKeyword(item: LearnerCourseBrowseItem, keyword: string): boolean {
    return item.safeTitle.normalize('NFKC').toLocaleLowerCase('zh-CN').includes(keyword)
      || item.safeSubjectName.normalize('NFKC').toLocaleLowerCase('zh-CN').includes(keyword)
  }

  private createBrowseVersion(binding: {
    actorRef: string
    limit: number
    status: LearnerCourseBrowseStatus | null
    subjectRef: string | null
    keyword: string | null
  }, items: LearnerCourseBrowseItem[], courses: LearnerCoursesResult['courses']): string {
    const sources = courses
      .map(course => ({
        courseRef: course.courseRef,
        projectRef: course.projectRef ?? null,
        receivedAt: course.receivedAt ?? null,
        catalogVersion: course.catalogVersion ?? null,
      }))
      .sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)))
    return createHash('sha256').update(JSON.stringify({ schemaVersion: 1, binding, items, sources })).digest('hex')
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

  /**
   * The only enumerable goal-source capability. It derives its range from the
   * Journey owner's existing authorized course reads, then reuses the same
   * per-lesson authorization fence; it never scans the catalogue globally.
   */
  async listGoalSources(request: { actorRef: string }) {
    if (!isCanonicalNumericLearningRef(request.actorRef, 'student')) {
      throw new LearningCoreError('forbidden', '仅学生可读取本人课程旅程')
    }
    try {
      const courses = await this.reader.read({ view: 'courses', actorRef: request.actorRef })
      if (courses.view !== 'courses') throw new Error('invalid_goal_source_range')
      const result: Array<LearnerCourseGoalSourceSnapshot & { courseIndex: number; lessonIndex: number }> = []
      for (const [courseIndex, course] of courses.courses.entries()) {
        const detail = await this.reader.read({ view: 'course', actorRef: request.actorRef, courseRef: course.courseRef })
        if (detail.view !== 'course') throw new Error('invalid_goal_source_course')
        let lessonIndex = 0
        for (const unit of detail.course.units) {
          for (const lesson of unit.lessons) {
            const source = await this.readGoalSource({ actorRef: request.actorRef, lessonRef: lesson.lessonRef })
            result.push({ ...source, contentRefs: [...source.contentRefs], courseIndex, lessonIndex: lessonIndex++ })
          }
        }
      }
      return result
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      if (error instanceof LearnerCourseJourneyNotFound) throw new LearningCoreError('dependency_unavailable', '课程旅程暂时不可用')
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
          && (course.projectRef === undefined
            || isCanonicalNumericLearningRef(course.projectRef, 'project'))
          && this.isText(course.name)
          && this.isText(course.subject)
          && this.isText(course.grade)
          && this.isProgress(
            course.totalLessons,
            course.completedLessons,
            course.progress,
          )
          && (course.subjectRef === undefined
            || isCanonicalNumericLearningRef(course.subjectRef, 'subject'))
          && (course.gradeRef === undefined
            || isCanonicalNumericLearningRef(course.gradeRef, 'grade'))
          && (course.lastStudy === undefined || this.isDateOnly(course.lastStudy))
          && (course.lastCompletedAt === undefined || this.isCanonicalIsoDate(course.lastCompletedAt))
          && (course.nextLessonRef === undefined
            || isCanonicalNumericLearningRef(course.nextLessonRef, 'lesson'))
          && ((course.nextLessonRef === undefined) === (course.nextLessonTitle === undefined))
          && (course.nextLessonTitle === undefined || this.isText(course.nextLessonTitle))
          && (course.catalogVersion === undefined || this.isVersion(course.catalogVersion))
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
      && this.isVersion(lesson.lessonSourceVersion)
      && this.isVersion(lesson.progressVersion)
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

import { Controller, Get, Header, HttpException, HttpStatus, Inject, Param, ParseIntPipe, Query, Req } from '@nestjs/common'
import {
  LEARNER_COURSE_JOURNEY,
  LearningCoreError,
  type LearnerCourseDetail,
  type LearnerCourseJourney,
  type LearnerCourseSummary,
  type LearnerLessonDetail,
} from '../learning-core/public/v1'
import { throwLearningCoreHttpException } from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'

@ActiveRole('student')
@Controller('student')
export class StudentCourseJourneyController {
  constructor(
    @Inject(LEARNER_COURSE_JOURNEY) private readonly journey: LearnerCourseJourney,
  ) {}

  @Get('courses')
  async getCourses(@Req() req: any) {
    try {
      const actorRef = this.readStudentActor(req)
      const result = await this.journey.read({ view: 'courses', actorRef })
      return result.courses.map(course => this.toLegacyCourseSummary(course))
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  /** Canonical self-directed entry: a safe capability, not a second course owner. */
  @Get('learning-entry')
  @Header('Cache-Control', 'private, no-store')
  async getLearningEntry(@Req() req: any, @Query() query?: Record<string, unknown>) {
    try {
      this.assertCanonicalReadShape(query, req)
      const actorRef = this.readCanonicalStudentActor(req)
      const courses = await this.journey.read({ view: 'courses', actorRef })
      const continuation = await this.readContinuationOrNull(actorRef)
      return {
        schemaVersion: 1,
        courseBrowser: courses.courses.length > 0 ? 'enabled' : 'unavailable',
        destination: { kind: 'course_browser' },
        continuation,
      }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private async readContinuationOrNull(actorRef: string) {
    try {
      const result = await this.journey.read({ view: 'continuation', actorRef })
      return result.continuation
    } catch (error) {
      if (error instanceof LearningCoreError && error.code === 'dependency_unavailable') return null
      throw error
    }
  }

  @Get('learning-courses')
  @Header('Cache-Control', 'private, no-store')
  async getLearningCourses(@Req() req: any, @Query() query?: Record<string, unknown>) {
    try {
      const result = await this.journey.read({
        view: 'courses',
        actorRef: this.readCanonicalStudentActor(req),
        ...this.readCanonicalBrowseQuery(query, req),
      })
      if (!result.page) throw new LearningCoreError('dependency_unavailable', '课程浏览暂时不可用')
      return {
        schemaVersion: result.page.schemaVersion,
        asOf: result.page.asOf,
        browseVersion: result.page.browseVersion,
        items: result.page.items.map(item => ({ ...item })),
        nextCursor: result.page.nextCursor,
      }
    } catch (error) {
      this.throwCanonicalJourneyHttpException(error)
    }
  }

  @Get('learning-courses/:courseRef')
  @Header('Cache-Control', 'private, no-store')
  async getCanonicalCourseDetail(@Param('courseRef') courseRef: string, @Req() req: any, @Query() query?: Record<string, unknown>) {
    try {
      this.assertCanonicalReadShape(query, req)
      const canonicalCourseRef = this.requireCanonicalRef(courseRef, 'course')
      const result = await this.journey.read({ view: 'course', actorRef: this.readCanonicalStudentActor(req), courseRef: canonicalCourseRef })
      return { schemaVersion: 1, course: this.toCanonicalCourseDetail(result.course) }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('learning-lessons/:lessonRef')
  @Header('Cache-Control', 'private, no-store')
  async getCanonicalLessonDetail(@Param('lessonRef') lessonRef: string, @Req() req: any, @Query() query?: Record<string, unknown>) {
    try {
      this.assertCanonicalReadShape(query, req)
      const canonicalLessonRef = this.requireCanonicalRef(lessonRef, 'lesson')
      const result = await this.journey.read({ view: 'lesson', actorRef: this.readCanonicalStudentActor(req), lessonRef: canonicalLessonRef })
      return { schemaVersion: 1, lesson: this.toCanonicalLessonDetail(result.lesson) }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('courses/:id')
  async getCourseDetail(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    try {
      const actorRef = this.readStudentActor(req)
      const result = await this.journey.read({
        view: 'course',
        actorRef,
        courseRef: `course:${id}`,
      })
      return this.toLegacyCourseDetail(result.course)
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('lessons/:id')
  async getLessonDetail(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    try {
      const actorRef = this.readStudentActor(req)
      const result = await this.journey.read({
        view: 'lesson',
        actorRef,
        lessonRef: `lesson:${id}`,
      })
      return this.toLegacyLessonDetail(result.lesson)
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private readStudentActor(req: any): string {
    if (!req.user?.roles?.includes('student')) {
      throw new LearningCoreError('forbidden', '仅学生可读取本人课程旅程')
    }
    return `student:${req.user.id}`
  }

  private readCanonicalStudentActor(req: any): string {
    if (req?.user?.activeRole !== 'student' || !Number.isSafeInteger(req.user.id) || req.user.id < 1) {
      throw new LearningCoreError('forbidden', '仅学生可读取本人课程旅程')
    }
    return `student:${req.user.id}`
  }

  private assertCanonicalReadShape(query: unknown, req: any): void {
    if (query !== undefined && (!query || typeof query !== 'object' || Array.isArray(query) || Object.keys(query).length !== 0)) {
      throw new LearningCoreError('invalid_command', '课程导航查询格式错误')
    }
    const headers = req?.headers
    if (headers?.['transfer-encoding'] !== undefined || (headers?.['content-length'] !== undefined && headers['content-length'] !== '0')) {
      throw new LearningCoreError('invalid_command', '课程导航请求不能包含正文')
    }
  }

  private readCanonicalBrowseQuery(query: unknown, req: any): {
    limit: number
    cursor?: string
    status?: 'not_started' | 'in_progress' | 'completed'
    subjectRef?: string
    keyword?: string
  } {
    this.assertCanonicalRequestBody(req)
    if (query === undefined) return { limit: 20 }
    if (!query || typeof query !== 'object' || Array.isArray(query)) this.invalidCourseBrowseQuery()
    const value = query as Record<string, unknown>
    const allowed = new Set(['limit', 'cursor', 'status', 'subjectRef', 'keyword'])
    if (Object.keys(value).some(key => !allowed.has(key))) this.invalidCourseBrowseQuery()
    const limit = value.limit === undefined ? 20 : this.parseLimit(value.limit)
    if (value.cursor !== undefined && (typeof value.cursor !== 'string' || value.cursor.length < 1 || value.cursor.length > 4096)) {
      this.invalidCourseBrowseQuery()
    }
    if (value.status !== undefined && value.status !== 'not_started' && value.status !== 'in_progress' && value.status !== 'completed') {
      this.invalidCourseBrowseQuery()
    }
    if (value.subjectRef !== undefined && (!this.isCanonicalRef(value.subjectRef, 'subject'))) this.invalidCourseBrowseQuery()
    if (value.keyword !== undefined && (typeof value.keyword !== 'string' || value.keyword.trim().length < 1 || value.keyword.trim().length > 50)) {
      this.invalidCourseBrowseQuery()
    }
    const keyword = typeof value.keyword === 'string' ? value.keyword.trim() : undefined
    return {
      limit,
      ...(value.cursor !== undefined ? { cursor: value.cursor as string } : {}),
      ...(value.status !== undefined ? { status: value.status as 'not_started' | 'in_progress' | 'completed' } : {}),
      ...(value.subjectRef !== undefined ? { subjectRef: value.subjectRef as string } : {}),
      ...(keyword !== undefined ? { keyword } : {}),
    }
  }

  private parseLimit(value: unknown): number {
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) this.invalidCourseBrowseQuery()
    const limit = Number(value)
    if (!Number.isSafeInteger(limit) || limit > 50) this.invalidCourseBrowseQuery()
    return limit
  }

  private invalidCourseBrowseQuery(): never {
    throw new LearningCoreError('invalid_command', '课程浏览筛选条件无效', {
      errorCode: 'learning_course_filter_invalid',
    })
  }

  private assertCanonicalRequestBody(req: any): void {
    const headers = req?.headers
    if (headers?.['transfer-encoding'] !== undefined || (headers?.['content-length'] !== undefined && headers['content-length'] !== '0')) {
      throw new LearningCoreError('invalid_command', '课程导航请求不能包含正文')
    }
  }

  private throwCanonicalJourneyHttpException(error: unknown): never {
    if (error instanceof LearningCoreError && typeof error.details?.errorCode === 'string') {
      throw new HttpException({
        code: error.code,
        errorCode: error.details.errorCode,
        message: error.message,
      }, error.code === 'invalid_state' ? HttpStatus.CONFLICT : HttpStatus.BAD_REQUEST)
    }
    throwLearningCoreHttpException(error)
  }

  private requireCanonicalRef(value: string, prefix: 'course' | 'lesson' | 'subject'): string {
    const match = typeof value === 'string' ? new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(value) : null
    const id = Number(match?.[1])
    if (!match || !Number.isSafeInteger(id) || `${prefix}:${id}` !== value) {
      throw new LearningCoreError('invalid_command', '课程引用格式错误')
    }
    return value
  }

  private isCanonicalRef(value: unknown, prefix: 'course' | 'lesson' | 'subject'): value is string {
    if (typeof value !== 'string') return false
    const match = new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(value)
    const id = Number(match?.[1])
    return Boolean(match) && Number.isSafeInteger(id) && `${prefix}:${id}` === value
  }

  private toCanonicalCourseDetail(course: LearnerCourseDetail) {
    return {
      courseRef: course.courseRef,
      name: course.name,
      subject: course.subject,
      grade: course.grade,
      totalLessons: course.totalLessons,
      completedLessons: course.completedLessons,
      progress: course.progress,
      units: course.units.map(unit => ({
        unitRef: unit.unitRef,
        title: unit.title,
        type: unit.type,
        durationMinutes: unit.durationMinutes,
        isFree: unit.isFree,
        lessons: unit.lessons.map(lesson => ({
          lessonRef: lesson.lessonRef,
          title: lesson.title,
          type: lesson.type,
          durationMinutes: lesson.durationMinutes,
          isFree: lesson.isFree,
          completed: lesson.completed,
          hasContent: lesson.hasContent,
        })),
      })),
    }
  }

  private toCanonicalLessonDetail(lesson: LearnerLessonDetail) {
    return {
      lessonRef: lesson.lessonRef,
      courseRef: lesson.courseRef,
      title: lesson.title,
      content: lesson.content,
      durationMinutes: lesson.durationMinutes,
      lessonSourceVersion: lesson.lessonSourceVersion,
      progressVersion: lesson.progressVersion,
      courseName: lesson.courseName,
      chapterTitle: lesson.chapterTitle,
      completed: lesson.completed,
      progress: {
        totalLessons: lesson.progress.totalLessons,
        completedLessons: lesson.progress.completedLessons,
        percent: lesson.progress.percent,
      },
      ...(lesson.nextLesson
        ? { nextLesson: { lessonRef: lesson.nextLesson.lessonRef, title: lesson.nextLesson.title, index: lesson.nextLesson.index } }
        : {}),
    }
  }

  private toLegacyCourseSummary(course: LearnerCourseSummary) {
    return {
      id: this.readRefId(course.courseRef, 'course'),
      projectId: course.projectRef ? this.readRefId(course.projectRef, 'project') : null,
      name: course.name,
      subject: course.subject,
      grade: course.grade,
      totalLessons: course.totalLessons,
      completedLessons: course.completedLessons,
      progress: course.progress,
      lastStudy: course.lastStudy ?? null,
      receivedAt: course.receivedAt ?? null,
    }
  }

  private toLegacyCourseDetail(course: LearnerCourseDetail) {
    return {
      id: this.readRefId(course.courseRef, 'course'),
      name: course.name,
      subject: course.subject,
      grade: course.grade,
      totalLessons: course.totalLessons,
      completedLessons: course.completedLessons,
      progress: course.progress,
      chapters: course.units.map(unit => ({
        id: this.readRefId(unit.unitRef, 'chapter'),
        title: unit.title,
        type: unit.type,
        duration: `${unit.durationMinutes}min`,
        isFree: unit.isFree ? 1 : 0,
        children: unit.lessons.map(lesson => ({
          id: this.readRefId(lesson.lessonRef, 'lesson'),
          title: lesson.title,
          type: lesson.type,
          duration: `${lesson.durationMinutes}min`,
          isFree: lesson.isFree ? 1 : 0,
          completed: lesson.completed,
          hasContent: lesson.hasContent,
        })),
      })),
    }
  }

  private toLegacyLessonDetail(lesson: LearnerLessonDetail) {
    return {
      id: this.readRefId(lesson.lessonRef, 'lesson'),
      lessonRef: lesson.lessonRef,
      title: lesson.title,
      content: lesson.content,
      durationMinutes: lesson.durationMinutes,
      courseId: this.readRefId(lesson.courseRef, 'course'),
      courseName: lesson.courseName,
      chapterTitle: lesson.chapterTitle,
      completed: lesson.completed,
      completedAt: lesson.completedAt ?? null,
      progress: lesson.progress,
      prevLesson: lesson.previousLesson
        ? {
            id: this.readRefId(lesson.previousLesson.lessonRef, 'lesson'),
            title: lesson.previousLesson.title,
            index: lesson.previousLesson.index,
          }
        : null,
      nextLesson: lesson.nextLesson
        ? {
            id: this.readRefId(lesson.nextLesson.lessonRef, 'lesson'),
            title: lesson.nextLesson.title,
            index: lesson.nextLesson.index,
          }
        : null,
    }
  }

  private readRefId(ref: string, prefix: string): number {
    const match = new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(ref)
    if (!match || !Number.isSafeInteger(Number(match[1]))) {
      throw new LearningCoreError('dependency_unavailable', '课程旅程返回了无效引用')
    }
    return Number(match[1])
  }
}

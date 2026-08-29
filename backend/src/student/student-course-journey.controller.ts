import { Controller, Get, Header, Inject, Param, ParseIntPipe, Query, Req } from '@nestjs/common'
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
      const continuation = await this.journey.read({ view: 'continuation', actorRef })
      return {
        schemaVersion: 1,
        courseBrowser: courses.courses.length > 0 ? 'enabled' : 'unavailable',
        destination: { kind: 'course_browser' },
        continuation: continuation.continuation,
      }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('learning-courses')
  @Header('Cache-Control', 'private, no-store')
  async getLearningCourses(@Req() req: any, @Query() query?: Record<string, unknown>) {
    try {
      this.assertCanonicalReadShape(query, req)
      const result = await this.journey.read({ view: 'courses', actorRef: this.readCanonicalStudentActor(req) })
      return {
        schemaVersion: 1,
        courses: result.courses.map(course => ({
          courseRef: course.courseRef,
          name: course.name,
          subject: course.subject,
          grade: course.grade,
          totalLessons: course.totalLessons,
          completedLessons: course.completedLessons,
          progress: course.progress,
          ...(course.lastStudy ? { lastStudy: course.lastStudy } : {}),
        })),
      }
    } catch (error) {
      throwLearningCoreHttpException(error)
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

  private requireCanonicalRef(value: string, prefix: 'course' | 'lesson'): string {
    const match = typeof value === 'string' ? new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(value) : null
    const id = Number(match?.[1])
    if (!match || !Number.isSafeInteger(id) || `${prefix}:${id}` !== value) {
      throw new LearningCoreError('invalid_command', '课程引用格式错误')
    }
    return value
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
      projectId: this.readRefId(course.projectRef, 'project'),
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

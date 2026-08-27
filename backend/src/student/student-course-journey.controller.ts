import { Controller, Get, Inject, Param, ParseIntPipe, Req } from '@nestjs/common'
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

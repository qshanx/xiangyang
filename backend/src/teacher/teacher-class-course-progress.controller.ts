import { Controller, Get, Header, Inject, Param, ParseIntPipe, Query, Req } from '@nestjs/common'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import {
  LEARNING_PROJECTION,
  LearningCoreError,
  type LearningProjection,
} from '../learning-core/public/v1'
import {
  learningCoreHttpContext,
  throwLearningCoreHttpException,
} from '../common/learning-core-http'

@ActiveRole('teacher')
@Controller('teacher/classes/:classId/course-progress')
export class TeacherClassCourseProgressController {
  constructor(
    @Inject(LEARNING_PROJECTION) private readonly projection: LearningProjection,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async read(
    @Param('classId', ParseIntPipe) classId: number,
    @Query() query: unknown,
    @Req() req: any,
  ) {
    try {
      this.teacher(req)
      this.emptyQuery(query)
      const projection = await this.projection.read({
        view: 'teacher_class_course_progress',
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        classRef: `class:${classId}`,
        context: learningCoreHttpContext(req),
      })
      if (projection.view !== 'teacher_class_course_progress') {
        throw new LearningCoreError('invalid_state', '班级课程进度投影无效')
      }
      return {
        classRef: projection.classRef,
        className: projection.className,
        courses: projection.courses.map(course => ({
          courseRef: course.courseRef,
          courseTitle: course.courseTitle,
          learnerCount: course.learnerCount,
          totalLessons: course.totalLessons,
          totalLessonSlots: course.totalLessonSlots,
          completedLessonSlots: course.completedLessonSlots,
          completionRate: course.completionRate,
        })),
      }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private teacher(req: any) {
    if (!req.user?.roles?.includes('teacher') || req.user?.activeRole !== 'teacher') {
      throw new LearningCoreError('forbidden', '仅当前教师身份可读取班级课程进度')
    }
  }

  private emptyQuery(value: unknown) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 0) {
      throw new LearningCoreError('invalid_command', '班级课程进度查询无效')
    }
  }
}

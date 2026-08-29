import { Controller, Get, Header, Inject, Param, ParseIntPipe, Query, Req } from '@nestjs/common'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { LEARNING_PROJECTION, LearningCoreError, type LearningProjection } from '../learning-core/public/v1'
import { learningCoreHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'

@ActiveRole('teacher')
@Controller('teacher/classes/:classId/preparation-workspace')
export class TeacherPreparationWorkspaceController {
  constructor(@Inject(LEARNING_PROJECTION) private readonly projection: LearningProjection) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async read(@Param('classId', ParseIntPipe) classId: number, @Query() query: unknown, @Req() req: any) {
    try {
      if (!req.user?.roles?.includes('teacher') || req.user?.activeRole !== 'teacher') throw new LearningCoreError('forbidden', '仅当前教师身份可读取备课工作区')
      if (!query || typeof query !== 'object' || Array.isArray(query) || Object.keys(query).length !== 0) throw new LearningCoreError('invalid_command', '备课工作区查询无效')
      const workspace = await this.projection.read({ view: 'teacher_preparation_workspace', actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' }, classRef: `class:${classId}`, context: learningCoreHttpContext(req) })
      if (workspace.view !== 'teacher_preparation_workspace') throw new LearningCoreError('invalid_state', '备课工作区投影无效')
      return { classRef: workspace.classRef, className: workspace.className, courses: workspace.courses.map(course => ({ courseRef: course.courseRef, courseTitle: course.courseTitle, learnerCount: course.learnerCount, totalLessons: course.totalLessons, totalLessonSlots: course.totalLessonSlots, completedLessonSlots: course.completedLessonSlots, completionRate: course.completionRate, lessons: course.lessons.map(lesson => ({ lessonRef: lesson.lessonRef, lessonTitle: lesson.lessonTitle, totalLessonSlots: lesson.totalLessonSlots, completedLessonSlots: lesson.completedLessonSlots, completionRate: lesson.completionRate, availableQuestionCount: lesson.availableQuestionCount })) })) }
    } catch (error) { throwLearningCoreHttpException(error) }
  }
}

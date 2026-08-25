import { Controller, Get, Inject, Param, ParseIntPipe, Req } from '@nestjs/common'
import {
  LEARNING_ACCESS,
  LEARNING_PROJECTION,
  LearningCoreError,
  type LearningAccess,
  type LearningProjection,
} from '../learning-core/public/v1'
import {
  learningCoreHttpContext,
  throwLearningCoreHttpException,
} from '../common/learning-core-http'

@Controller('teacher')
export class TeacherLearningProjectionController {
  constructor(
    @Inject(LEARNING_PROJECTION) private readonly projection: LearningProjection,
    @Inject(LEARNING_ACCESS) private readonly access: LearningAccess,
  ) {}

  @Get('learning-students')
  async listAuthorizedLearners(@Req() req: any) {
    try {
      if (!req.user?.roles?.includes('teacher')) {
        throw new LearningCoreError('forbidden', '仅教师可读取学生学习清单')
      }
      return await this.access.listAuthorizedLearners({
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        capability: 'learner_insight.read',
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('students/:studentId/learning-insight')
  async getStudentLearningInsight(
    @Param('studentId', ParseIntPipe) studentId: number,
    @Req() req: any,
  ) {
    try {
      if (!req.user?.roles?.includes('teacher')) {
        throw new LearningCoreError('forbidden', '仅教师可读取学生学习画像')
      }
      return await this.projection.read({
        view: 'learner_insight',
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        learnerRef: `student:${studentId}`,
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('classes/:classId/learning-worklist')
  async getClassLearningWorklist(
    @Param('classId', ParseIntPipe) classId: number,
    @Req() req: any,
  ) {
    try {
      if (!req.user?.roles?.includes('teacher')) {
        throw new LearningCoreError('forbidden', '仅教师可读取班级学习工作清单')
      }
      return await this.projection.read({
        view: 'teacher_worklist',
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        classRef: `class:${classId}`,
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }
}

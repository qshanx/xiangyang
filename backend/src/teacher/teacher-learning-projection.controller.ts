import { Controller, Get, Inject, Param, ParseIntPipe, Req } from '@nestjs/common'
import {
  LEARNING_PROJECTION,
  LearningCoreError,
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
  ) {}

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
}

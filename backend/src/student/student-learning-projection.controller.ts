import { Controller, Get, Inject, Req } from '@nestjs/common'
import {
  LEARNING_PROJECTION,
  LearningCoreError,
  type LearningProjection,
} from '../learning-core/public/v1'
import { throwLearningCoreHttpException } from '../learning-core/adapters/http/learning-core-http-error'
import { learningCoreHttpContext } from '../learning-core/adapters/http/learning-core-http-context'

@Controller('student')
export class StudentLearningProjectionController {
  constructor(
    @Inject(LEARNING_PROJECTION) private readonly projection: LearningProjection,
  ) {}

  @Get('learning-insight')
  async getLearningInsight(@Req() req: any) {
    try {
      if (!req.user?.roles?.includes('student')) {
        throw new LearningCoreError('forbidden', '仅学生可读取本人学习画像')
      }
      return await this.projection.read({
        view: 'learner_insight',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        learnerRef: `student:${req.user.id}`,
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

}

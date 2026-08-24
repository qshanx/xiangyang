import { Controller, Get, Inject, Param, ParseIntPipe, Req } from '@nestjs/common'
import {
  LEARNING_PROJECTION,
  LearningCoreError,
  type LearningProjection,
} from '../learning-core/public/v1'
import { throwLearningCoreHttpException } from '../learning-core/adapters/http/learning-core-http-error'
import { learningCoreHttpContext } from '../learning-core/adapters/http/learning-core-http-context'

@Controller('parent')
export class ParentLearningProjectionController {
  constructor(
    @Inject(LEARNING_PROJECTION) private readonly projection: LearningProjection,
  ) {}

  @Get('children/:childId/learning-insight')
  async getChildLearningInsight(
    @Param('childId', ParseIntPipe) childId: number,
    @Req() req: any,
  ) {
    try {
      if (!req.user?.roles?.includes('parent')) {
        throw new LearningCoreError('forbidden', '仅家长可读取孩子学习画像')
      }
      return await this.projection.read({
        view: 'learner_insight',
        actor: { actorId: `parent:${req.user.id}`, role: 'parent' },
        learnerRef: `student:${childId}`,
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

}

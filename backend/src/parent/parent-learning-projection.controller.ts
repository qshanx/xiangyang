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
import { ActiveRole } from '../auth/decorators/active-role.decorator'

@ActiveRole('parent')
@Controller('parent')
export class ParentLearningProjectionController {
  constructor(
    @Inject(LEARNING_PROJECTION) private readonly projection: LearningProjection,
    @Inject(LEARNING_ACCESS) private readonly access: LearningAccess,
  ) {}

  @Get('learning-children')
  async getBoundLearningChildren(@Req() req: any) {
    try {
      if (!req.user?.roles?.includes('parent')) {
        throw new LearningCoreError('forbidden', '仅家长可读取绑定孩子列表')
      }
      return await this.access.listBoundLearners({
        actor: { actorId: `parent:${req.user.id}`, role: 'parent' },
        capability: 'learner_insight.read',
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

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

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

  @Get('children/:childId/wrong-question-summary')
  async getChildWrongQuestionSummary(
    @Param('childId', ParseIntPipe) childId: number,
    @Req() req: any,
  ) {
    try {
      if (req.user?.activeRole !== 'parent') {
        throw new LearningCoreError('forbidden', '仅家长可读取孩子错题概览')
      }
      const result = await this.projection.read({
        view: 'guardian_wrong_question_summary',
        actor: { actorId: `parent:${req.user.id}`, role: 'parent' },
        learnerRef: `student:${childId}`,
        context: learningCoreHttpContext(req),
      })
      if (result.view !== 'guardian_wrong_question_summary') throw new Error('wrong_question_summary_projection_mismatch')
      if (result.freshness === 'unavailable') return { freshness: 'unavailable' as const, subjects: [] as [] }
      return {
        child: { displayName: result.child.displayName },
        generatedAt: result.generatedAt,
        freshness: 'current' as const,
        subjects: result.subjects.map(subject => ({
          subject: subject.subject,
          totalWrong: subject.totalWrong,
          pendingCorrection: subject.pendingCorrection,
          corrected: subject.corrected,
          unclassifiedWrong: subject.unclassifiedWrong,
          updatedAt: subject.updatedAt,
          knowledgePoints: subject.knowledgePoints.map(point => ({
            name: point.name,
            totalWrong: point.totalWrong,
            pendingCorrection: point.pendingCorrection,
            corrected: point.corrected,
            updatedAt: point.updatedAt,
          })),
        })),
      }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

}

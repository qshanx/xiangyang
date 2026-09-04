import { Body, Controller, Header, Inject, Param, ParseIntPipe, Patch, Post, Req } from '@nestjs/common'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { learningCoreCommandHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { LearningCoreError } from '../learning-core/public/v1'
import { LEARNING_COACH_ACTION, type LearningCoachAction } from '../learning-core/coach-action/public/v1'

/** 学习轮次完成后的反思与行动只经过 LearningCoachAction 聚合。 */
@ActiveRole('student')
@Controller('student')
export class StudentLearningCoachActionController {
  constructor(@Inject(LEARNING_COACH_ACTION) private readonly coachAction: LearningCoachAction) {}

  @Post('learning-rounds/:roundId/reflection')
  @Header('Cache-Control', 'private, no-store')
  async submitReflection(
    @Param('roundId', ParseIntPipe) roundId: number,
    @Body() body: { learned?: string; uncertain?: string },
    @Req() req: any,
  ) {
    try {
      this.assertStudent(req)
      return await this.coachAction.submitReflection({
        actor: this.actor(req), context: learningCoreCommandHttpContext(req),
        roundRef: `learning-round:${roundId}`,
        answers: { learned: body?.learned || '', uncertain: body?.uncertain || '' },
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Patch('coach-actions/:actionId/complete')
  @Header('Cache-Control', 'private, no-store')
  async completeAction(@Param('actionId', ParseIntPipe) actionId: number, @Req() req: any) {
    try {
      this.assertStudent(req)
      return await this.coachAction.completeAction({
        actor: this.actor(req), context: learningCoreCommandHttpContext(req), actionRef: `action-card:${actionId}`,
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  private actor(req: any) { return { actorId: `student:${req.user.id}`, role: 'student' as const } }
  private assertStudent(req: any) {
    if (!req.user?.roles?.includes('student')) throw new LearningCoreError('forbidden', '仅学生可管理学习行动')
  }
}

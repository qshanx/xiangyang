import { Body, Controller, Get, Inject, Param, ParseIntPipe, Patch, Post, Req } from '@nestjs/common'
import {
  LEARNING_PLAN,
  LearningCoreError,
  type FamilyAgreementDecision,
  type LearningPlan,
} from '../learning-core/public/v1'
import {
  learningCoreCommandHttpContext,
  learningCoreHttpContext,
  throwLearningCoreHttpException,
} from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'

/**
 * 学生「今日学习」唯一读侧入口（ADR-0009）。
 * Adapter 只做认证用户/路径/DTO 到 LearningPlan 公共命令的转换，
 * 不包含任何排序或任务状态规则。
 */
@ActiveRole('student')
@Controller('student')
export class StudentTodayLearningController {
  constructor(@Inject(LEARNING_PLAN) private readonly plan: LearningPlan) {}

  @Get('today-learning')
  async getTodayLearning(@Req() req: any) {
    try {
      this.assertRole(req)
      const result = await this.plan.read({
        view: 'learner_today_plan',
        actor: this.actor(req),
        context: learningCoreHttpContext(req),
      })
      if (result.view !== 'learner_today_plan') {
        throw new LearningCoreError('dependency_unavailable', '今日学习计划返回无效')
      }
      return {
        planRef: result.planRef,
        localDate: result.localDate,
        timezone: result.timezone,
        version: result.version,
        changeReason: result.changeReason,
        mainItem: result.mainItem,
        optionalItems: result.optionalItems,
        coachAction: result.coachAction,
      }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Post('today-learning/items/:itemId/commit')
  async commitPlanItem(
    @Param('itemId', ParseIntPipe) itemId: number,
    @Body() body: { scheduledFor?: string },
    @Req() req: any,
  ) {
    try {
      this.assertRole(req)
      return await this.plan.dispatch({
        type: 'commit_plan_item',
        actor: this.actor(req),
        context: learningCoreCommandHttpContext(req),
        itemRef: `plan-item:${itemId}`,
        ...(body?.scheduledFor === undefined ? {} : { scheduledFor: body.scheduledFor }),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('today-learning/choice-candidates')
  async getChoiceCandidates(@Req() req: any) {
    try {
      this.assertRole(req)
      return await this.plan.read({ view: 'learner_choice_candidates', actor: this.actor(req), context: learningCoreHttpContext(req) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('today-learning/choices')
  async selectPlanCandidate(@Body() body: { candidateKey: string }, @Req() req: any) {
    try {
      this.assertRole(req)
      return await this.plan.dispatch({ type: 'select_plan_candidate', actor: this.actor(req),
        context: learningCoreCommandHttpContext(req), candidateKey: body?.candidateKey })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('family-agreements')
  async getFamilyAgreements(@Req() req: any) {
    try {
      this.assertRole(req)
      const result = await this.plan.read({
        view: 'learner_family_agreements',
        actor: this.actor(req),
        context: learningCoreHttpContext(req),
      })
      if (result.view !== 'learner_family_agreements') {
        throw new LearningCoreError('dependency_unavailable', '家庭约定列表返回无效')
      }
      return { agreements: result.agreements }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Patch('family-agreements/:agreementId')
  async respondFamilyAgreement(
    @Param('agreementId', ParseIntPipe) agreementId: number,
    @Body() body: { decision: FamilyAgreementDecision; scheduledFor?: string },
    @Req() req: any,
  ) {
    try {
      this.assertRole(req)
      return await this.plan.dispatch({
        type: 'respond_family_agreement',
        actor: this.actor(req),
        context: learningCoreCommandHttpContext(req),
        agreementRef: `family-agreement:${agreementId}`,
        decision: body?.decision,
        ...(body?.scheduledFor === undefined ? {} : { scheduledFor: body.scheduledFor }),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private actor(req: any) {
    return { actorId: `student:${req.user.id}`, role: 'student' as const }
  }

  private assertRole(req: any) {
    if (!req.user?.roles?.includes('student')) {
      throw new LearningCoreError('forbidden', '仅学生可访问今日学习计划')
    }
  }
}

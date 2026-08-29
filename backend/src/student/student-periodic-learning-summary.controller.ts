import { Body, Controller, Get, HttpStatus, Inject, Param, Post, Query, Req, Res } from '@nestjs/common'
import type { Response } from 'express'
import {
  LEARNING_PROJECTION,
  PERIODIC_LEARNING_SUMMARY,
  LearningCoreError,
  type LearningProjection,
  type PeriodicLearningSummary,
} from '../learning-core/public/v1'
import { learningCoreHttpContext, requiredLearningCoreCommandHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { RequestStagePeriodicLearningSummaryDto } from './dto/periodic-learning-summary.dto'

@ActiveRole('student')
@Controller('student')
export class StudentPeriodicLearningSummaryController {
  constructor(
    @Inject(PERIODIC_LEARNING_SUMMARY) private readonly summary: PeriodicLearningSummary,
    @Inject(LEARNING_PROJECTION) private readonly projection: LearningProjection,
  ) {}

  @Post('learning-summaries/stage')
  async stage(@Body() body: RequestStagePeriodicLearningSummaryDto, @Req() req: any, @Res({ passthrough: true }) response: Response) {
    try {
      const actor = this.actor(req)
      const receipt = await this.summary.dispatch({ type: 'request_stage_summary', actor, learnerRef: actor.actorId, startDate: body.startDate, endDate: body.endDate, context: requiredLearningCoreCommandHttpContext(req) })
      response.status(['completed', 'failed'].includes(receipt.status) ? HttpStatus.OK : HttpStatus.ACCEPTED)
      return receipt
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('learning-summaries/jobs/:jobId')
  async job(@Param('jobId') jobRef: string, @Req() req: any) {
    try {
      return await this.summary.readJob({ actor: this.actor(req), jobRef, context: learningCoreHttpContext(req) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('learning-summaries')
  async history(@Query('type') type: string | undefined, @Query('cursor') cursor: string | undefined, @Query('limit') rawLimit: string | undefined, @Req() req: any) {
    try {
      if (!['stage', 'week', 'month'].includes(type || '') || (rawLimit !== undefined && !/^[1-9]\d*$/.test(rawLimit))) throw new LearningCoreError('invalid_command', '阶段总结历史查询无效')
      const result = await this.projection.read({ view: 'periodic_learning_summary_history', actor: this.actor(req), learnerRef: this.actor(req).actorId, type: type as 'stage' | 'week' | 'month', ...(cursor ? { cursor } : {}), ...(rawLimit ? { limit: Number(rawLimit) } : {}), context: learningCoreHttpContext(req) })
      if (result.view !== 'periodic_learning_summary_history') throw new LearningCoreError('dependency_unavailable', '阶段总结历史返回无效')
      return { items: result.items, nextCursor: result.nextCursor }
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('learning-summaries/:summaryRef')
  async detail(@Req() req: any) {
    try {
      const summaryRef = req.params?.summaryRef as string
      const result = await this.projection.read({ view: 'periodic_learning_summary_detail', actor: this.actor(req), learnerRef: this.actor(req).actorId, summaryRef, context: learningCoreHttpContext(req) })
      if (result.view !== 'periodic_learning_summary_detail') throw new LearningCoreError('dependency_unavailable', '阶段总结详情返回无效')
      return result.summary
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('learning-summaries/:summaryRef/revisions')
  async revisions(@Req() req: any) {
    try {
      const summaryRef = req.params?.summaryRef as string
      const result = await this.projection.read({ view: 'periodic_learning_summary_revisions', actor: this.actor(req), learnerRef: this.actor(req).actorId, summaryRef, context: learningCoreHttpContext(req) })
      if (result.view !== 'periodic_learning_summary_revisions') throw new LearningCoreError('dependency_unavailable', '阶段总结修订返回无效')
      return { revisions: result.revisions }
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  private actor(req: any) {
    if (!req.user?.roles?.includes('student')) throw new LearningCoreError('forbidden', '仅学生可访问本人阶段总结')
    return { actorId: `student:${req.user.id}`, role: 'student' as const }
  }
}

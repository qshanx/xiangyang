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
      const input = this.stageInput(body)
      const receipt = await this.summary.dispatch({ type: 'request_stage_summary', actor, learnerRef: actor.actorId, ...input, context: requiredLearningCoreCommandHttpContext(req) })
      response.status(['completed', 'failed'].includes(receipt.status) ? HttpStatus.OK : HttpStatus.ACCEPTED)
      return receipt
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('learning-summaries/jobs/:jobId')
  async job(@Param('jobId') jobRef: string, @Req() req: any) {
    try {
      return await this.summary.readJob({ actor: this.actor(req), jobRef: this.jobRef(jobRef), context: learningCoreHttpContext(req) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('learning-summaries')
  async history(@Query() query: unknown, @Req() req: any) {
    try {
      const input = this.historyInput(query)
      const actor = this.actor(req)
      const result = await this.projection.read({ view: 'periodic_learning_summary_history', actor, learnerRef: actor.actorId, ...input, context: learningCoreHttpContext(req) })
      if (result.view !== 'periodic_learning_summary_history') throw new LearningCoreError('dependency_unavailable', '阶段总结历史返回无效')
      return { items: result.items, nextCursor: result.nextCursor }
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('learning-summaries/:summaryRef')
  async detail(@Param('summaryRef') summaryRef: string, @Req() req: any) {
    try {
      const actor = this.actor(req)
      const result = await this.projection.read({ view: 'periodic_learning_summary_detail', actor, learnerRef: actor.actorId, summaryRef: this.summaryRef(summaryRef), context: learningCoreHttpContext(req) })
      if (result.view !== 'periodic_learning_summary_detail') throw new LearningCoreError('dependency_unavailable', '阶段总结详情返回无效')
      return result.summary
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('learning-summaries/:summaryRef/revisions')
  async revisions(@Param('summaryRef') summaryRef: string, @Req() req: any) {
    try {
      const actor = this.actor(req)
      const result = await this.projection.read({ view: 'periodic_learning_summary_revisions', actor, learnerRef: actor.actorId, summaryRef: this.summaryRef(summaryRef), context: learningCoreHttpContext(req) })
      if (result.view !== 'periodic_learning_summary_revisions') throw new LearningCoreError('dependency_unavailable', '阶段总结修订返回无效')
      return { revisions: result.revisions }
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  private actor(req: any) {
    if (!req.user?.roles?.includes('student')) throw new LearningCoreError('forbidden', '仅学生可访问本人阶段总结')
    return { actorId: `student:${req.user.id}`, role: 'student' as const }
  }
  private stageInput(body: unknown) {
    if (!body || typeof body !== 'object' || Array.isArray(body) || !sameKeys(body, ['startDate', 'endDate'])) {
      throw new LearningCoreError('invalid_command', '阶段总结请求无效')
    }
    const { startDate, endDate } = body as Record<string, unknown>
    if (!isLocalDate(startDate) || !isLocalDate(endDate)) throw new LearningCoreError('invalid_command', '阶段总结请求无效')
    return { startDate, endDate }
  }

  private historyInput(query: unknown) {
    if (!query || typeof query !== 'object' || Array.isArray(query) || !sameKeys(query, ['type', 'cursor', 'limit'], true)) {
      throw new LearningCoreError('invalid_command', '阶段总结历史查询无效')
    }
    const { type, cursor, limit } = query as Record<string, unknown>
    if (!['stage', 'week', 'month'].includes(type as string) || (cursor !== undefined && (typeof cursor !== 'string' || !cursor)) || (limit !== undefined && (typeof limit !== 'string' || !/^[1-9]\d*$/.test(limit) || Number(limit) > 50))) {
      throw new LearningCoreError('invalid_command', '阶段总结历史查询无效')
    }
    return { type: type as 'stage' | 'week' | 'month', ...(typeof cursor === 'string' ? { cursor } : {}), ...(typeof limit === 'string' ? { limit: Number(limit) } : {}) }
  }

  private jobRef(value: unknown) {
    if (typeof value !== 'string' || !/^periodic-summary-job:[A-Za-z0-9-][A-Za-z0-9:_-]{0,158}$/.test(value)) throw new LearningCoreError('invalid_command', '阶段总结任务标识无效')
    return value
  }

  private summaryRef(value: unknown) {
    if (typeof value !== 'string' || !/^periodic-learning-summary:[A-Za-z0-9-][A-Za-z0-9:_-]{0,158}$/.test(value)) throw new LearningCoreError('invalid_command', '阶段总结标识无效')
    return value
  }
}

function sameKeys(value: object, allowed: string[], optional = false) {
  const keys = Object.keys(value)
  return keys.every(key => allowed.includes(key)) && (optional || allowed.every(key => keys.includes(key)))
}

function isLocalDate(value: unknown): value is string {
  return typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value
}

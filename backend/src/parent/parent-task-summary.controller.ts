import { Controller, Get, Inject, Param, Query, Req } from '@nestjs/common'
import {
  LearningCoreError,
  LEARNING_ACCESS,
  PARENT_TASK_SUMMARY,
  type LearningAccess,
  type ParentTaskSummary,
} from '../learning-core/public/v1'
import { learningCoreHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'

@ActiveRole('parent')
@Controller('parent')
export class ParentTaskSummaryController {
  constructor(
    @Inject(PARENT_TASK_SUMMARY) private readonly summaries: ParentTaskSummary,
    @Inject(LEARNING_ACCESS) private readonly access: LearningAccess,
  ) {}

  @Get('task-summary-children')
  async children(@Req() req: any) {
    try {
      const result = await this.access.listBoundLearners({
        actor: this.actor(req),
        capability: 'parent_task_summary.read',
        context: learningCoreHttpContext(req),
      })
      return result.learners.map(learner => ({
        id: this.learnerId(learner.learnerRef),
        name: learner.displayName,
        accessMode: learner.accessMode,
      }))
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('children/:childId/task-summaries')
  async list(@Param('childId') childId: string, @Query('cursor') cursor: unknown, @Req() req: any) {
    try {
      return await this.summaries.list({
        actor: this.actor(req),
        learnerRef: this.learnerRef(childId),
        ...(cursor === undefined ? {} : { cursor: this.cursor(cursor) }),
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('children/:childId/task-summaries/destinations/:destinationRef')
  async read(@Param('childId') childId: string, @Param('destinationRef') destinationRef: string, @Req() req: any) {
    try {
      return await this.summaries.read({
        actor: this.actor(req),
        learnerRef: this.learnerRef(childId),
        destination: { kind: 'parent_task_summary', ref: destinationRef },
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private actor(req: any): { actorId: `parent:${number}`; role: 'parent' } {
    if (req?.user?.activeRole !== 'parent' || !Number.isSafeInteger(req.user.id) || req.user.id <= 0) {
      throw new LearningCoreError('invalid_command', '家长任务摘要身份无效')
    }
    return { actorId: `parent:${req.user.id}`, role: 'parent' }
  }

  private learnerRef(value: string): `student:${number}` {
    if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) {
      throw new LearningCoreError('invalid_command', '孩子标识无效')
    }
    return `student:${Number(value)}`
  }

  private learnerId(value: string): number {
    if (!/^student:[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value.slice(8)))) {
      throw new LearningCoreError('dependency_unavailable', '孩子摘要授权结果无效')
    }
    return Number(value.slice(8))
  }

  private cursor(value: unknown): string {
    if (typeof value !== 'string' || !value.trim()) throw new LearningCoreError('invalid_command', '任务摘要游标无效')
    return value
  }
}

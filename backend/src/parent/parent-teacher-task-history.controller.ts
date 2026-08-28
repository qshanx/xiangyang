import { Controller, Get, Header, Inject, Param, Query, Req } from '@nestjs/common'
import {
  INTERVENTION,
  LEARNING_ACCESS,
  LearningCoreError,
  type Intervention,
  type LearningAccess,
} from '../learning-core/public/v1'
import { learningCoreHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'

/** Parent adapters authorize first and expose only safe, owner-produced projections. */
@ActiveRole('parent')
@Controller('parent')
export class ParentTeacherTaskHistoryController {
  constructor(
    @Inject(INTERVENTION) private readonly intervention: Intervention,
    @Inject(LEARNING_ACCESS) private readonly access: LearningAccess,
  ) {}

  @Get('children/:childId/teacher-task-feedback-deliveries')
  @Header('Cache-Control', 'private, no-store')
  async deliveries(@Param('childId') childId: string, @Query('cursor') cursor: unknown, @Query('limit') limit: unknown, @Req() req: any) {
    try {
      const actor = this.actor(req)
      const learnerRef = this.learnerRef(childId)
      const context = learningCoreHttpContext(req)
      await this.authorize(actor, learnerRef, context)
      return await this.intervention.progress({
        view: 'parent_shared_feedback_deliveries', actor, learnerRef,
        ...(cursor === undefined ? {} : { cursor: this.cursor(cursor) }),
        ...(limit === undefined ? {} : { limit: this.limit(limit) }),
        context,
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('children/:childId/learning-task-history')
  @Header('Cache-Control', 'private, no-store')
  async history(@Param('childId') childId: string, @Query('cursor') cursor: unknown, @Query('limit') limit: unknown, @Req() req: any, @Query('from') from?: unknown, @Query('until') until?: unknown) {
    try {
      const actor = this.actor(req)
      const learnerRef = this.learnerRef(childId)
      const context = learningCoreHttpContext(req)
      await this.authorize(actor, learnerRef, context)
      return await this.intervention.progress({
        view: 'authorized_teacher_task_history', actor, learnerRef,
        ...(cursor === undefined ? {} : { cursor: this.cursor(cursor) }),
        ...(limit === undefined ? {} : { limit: this.limit(limit) }),
        ...(from === undefined ? {} : { from: this.instant(from) }),
        ...(until === undefined ? {} : { until: this.instant(until) }),
        context,
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('children/:childId/learning-task-history/:taskId')
  @Header('Cache-Control', 'private, no-store')
  async detail(@Param('childId') childId: string, @Param('taskId') taskId: string, @Req() req: any) {
    try {
      const actor = this.actor(req)
      const learnerRef = this.learnerRef(childId)
      const context = learningCoreHttpContext(req)
      await this.authorize(actor, learnerRef, context)
      return await this.intervention.progress({
        view: 'authorized_teacher_task_history_detail', actor, learnerRef, taskRef: this.taskRef(taskId), context,
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  private actor(req: any): { actorId: `parent:${number}`; role: 'parent' } {
    if (req?.user?.activeRole !== 'parent' || !Number.isSafeInteger(req.user.id) || req.user.id <= 0) {
      throw new LearningCoreError('forbidden', '仅家长可读取教师任务历史')
    }
    return { actorId: `parent:${req.user.id}`, role: 'parent' }
  }

  private learnerRef(value: string): `student:${number}` {
    if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) throw new LearningCoreError('invalid_command', '孩子标识无效')
    return `student:${Number(value)}`
  }

  private taskRef(value: string): `daily-task:${number}` {
    if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) throw new LearningCoreError('invalid_command', '任务标识无效')
    return `daily-task:${Number(value)}`
  }

  private async authorize(actor: { actorId: `parent:${number}`; role: 'parent' }, learnerRef: string, context: ReturnType<typeof learningCoreHttpContext>) {
    const decision = await this.access.authorize({ actor, learnerRef, capability: 'teacher_task.history.guardian', context })
    if (decision.decision !== 'allow') throw new LearningCoreError('forbidden', '当前家长无权读取该孩子教师任务')
  }

  private cursor(value: unknown): string { if (typeof value !== 'string' || !value.trim()) throw new LearningCoreError('invalid_command', '教师任务历史游标无效'); return value }
  private limit(value: unknown): number { const parsed = typeof value === 'string' ? Number(value) : NaN; if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 100) throw new LearningCoreError('invalid_command', '教师任务历史分页无效'); return parsed }
  private instant(value: unknown): string { if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) throw new LearningCoreError('invalid_command', '教师任务历史时间无效'); return new Date(value).toISOString() }
}

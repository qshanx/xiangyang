import { Controller, Get, Header, Inject, Param, Query, Req } from '@nestjs/common'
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
  @Header('Cache-Control', 'private, no-store')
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
  @Header('Cache-Control', 'private, no-store')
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

  @Get('children/:childId/learning-calendar')
  @Header('Cache-Control', 'private, no-store')
  async calendarMonth(@Param('childId') childId: string, @Query() query: Record<string, unknown>, @Req() req: any) {
    try {
      return await this.summaries.calendarMonth({ actor: this.actor(req), learnerRef: this.learnerRef(childId), month: this.calendarMonthQuery(query), context: learningCoreHttpContext(req) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('children/:childId/learning-calendar/days/:localDate')
  @Header('Cache-Control', 'private, no-store')
  async calendarDay(@Param('childId') childId: string, @Param('localDate') localDate: string, @Query() query: Record<string, unknown>, @Req() req: any) {
    try {
      const { calendarScope, cursor } = this.calendarDayQuery(query)
      return await this.summaries.calendarDay({ actor: this.actor(req), learnerRef: this.learnerRef(childId), localDate: this.localDate(localDate), calendarScope: this.opaque(calendarScope, '学习日历范围无效'), ...(cursor === undefined ? {} : { cursor: this.opaque(cursor, '学习日历游标无效') }), context: learningCoreHttpContext(req) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('children/:childId/learning-calendar/future')
  @Header('Cache-Control', 'private, no-store')
  async calendarFuture(@Param('childId') childId: string, @Query() query: Record<string, unknown>, @Req() req: any) {
    try {
      if (!query || Object.keys(query).length) throw new LearningCoreError('invalid_command', '未来学习日历查询无效')
      return await this.summaries.calendarFuture({ actor: this.actor(req), learnerRef: this.learnerRef(childId), context: learningCoreHttpContext(req) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('children/:childId/learning-calendar/future/days/:localDate')
  @Header('Cache-Control', 'private, no-store')
  async calendarFutureDay(@Param('childId') childId: string, @Param('localDate') localDate: string, @Query() query: Record<string, unknown>, @Req() req: any) {
    try {
      const { futureScope, cursor } = this.futureQuery(query)
      return await this.summaries.calendarFutureDay({ actor: this.actor(req), learnerRef: this.learnerRef(childId), localDate: this.localDate(localDate), futureScope: this.opaque(futureScope, '未来学习日历范围无效'), ...(cursor === undefined ? {} : { cursor: this.opaque(cursor, '未来学习日历游标无效') }), context: learningCoreHttpContext(req) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('children/:childId/learning-calendar/future/overdue')
  @Header('Cache-Control', 'private, no-store')
  async calendarFutureOverdue(@Param('childId') childId: string, @Query() query: Record<string, unknown>, @Req() req: any) {
    try {
      const { futureScope, cursor } = this.futureQuery(query)
      return await this.summaries.calendarFutureOverdue({ actor: this.actor(req), learnerRef: this.learnerRef(childId), futureScope: this.opaque(futureScope, '未来学习日历范围无效'), ...(cursor === undefined ? {} : { cursor: this.opaque(cursor, '未来学习日历游标无效') }), context: learningCoreHttpContext(req) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('children/:childId/task-summaries/destinations/:destinationRef')
  @Header('Cache-Control', 'private, no-store')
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
  private calendarMonthQuery(query: Record<string, unknown>): string {
    if (!query || Object.keys(query).length !== 1 || !Object.prototype.hasOwnProperty.call(query, 'month')) throw new LearningCoreError('invalid_command', '学习日历查询无效')
    return this.month(query.month)
  }
  private calendarDayQuery(query: Record<string, unknown>): { calendarScope: unknown; cursor?: unknown } {
    if (!query || !Object.prototype.hasOwnProperty.call(query, 'calendarScope') || Object.keys(query).some(key => key !== 'calendarScope' && key !== 'cursor')) throw new LearningCoreError('invalid_command', '学习日历查询无效')
    return { calendarScope: query.calendarScope, ...(Object.prototype.hasOwnProperty.call(query, 'cursor') ? { cursor: query.cursor } : {}) }
  }
  private futureQuery(query: Record<string, unknown>): { futureScope: unknown; cursor?: unknown } {
    if (!query || !Object.prototype.hasOwnProperty.call(query, 'futureScope') || Object.keys(query).some(key => key !== 'futureScope' && key !== 'cursor')) throw new LearningCoreError('invalid_command', '未来学习日历查询无效')
    return { futureScope: query.futureScope, ...(Object.prototype.hasOwnProperty.call(query, 'cursor') ? { cursor: query.cursor } : {}) }
  }
  private month(value: unknown): string { if (typeof value !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw new LearningCoreError('invalid_command', '学习日历月份无效'); return value }
  private localDate(value: string): string { if (!/^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(value) || new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) !== value) throw new LearningCoreError('invalid_command', '学习日历日期无效'); return value }
  private opaque(value: unknown, message: string): string { if (typeof value !== 'string' || !value.trim()) throw new LearningCoreError('invalid_command', message); return value }
}

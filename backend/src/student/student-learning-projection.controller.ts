import { Controller, Get, Header, Inject, Param, Query, Req } from '@nestjs/common'
import {
  LEARNING_PROJECTION,
  LearningCoreError,
  type LearningProjection,
} from '../learning-core/public/v1'
import {
  learningCoreHttpContext,
  throwLearningCoreHttpException,
} from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'

type StudentProjectionRequest = {
  user?: { id?: number; roles?: string[]; activeRole?: string }
  headers?: Record<string, string | string[] | undefined>
}

@ActiveRole('student')
@Controller('student')
export class StudentLearningProjectionController {
  constructor(
    @Inject(LEARNING_PROJECTION) private readonly projection: LearningProjection,
  ) {}

  @Get('learning-insight')
  async getLearningInsight(@Req() req: StudentProjectionRequest) {
    try {
      if (!req.user?.roles?.includes('student')) {
        throw new LearningCoreError('forbidden', '仅学生可读取本人学习画像')
      }
      return await this.projection.read({
        view: 'learner_insight',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        learnerRef: `student:${req.user.id}`,
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('learning-activity')
  @Header('Cache-Control', 'private, no-store')
  async getLearningActivity(@Query() rawQuery: Record<string, unknown>, @Req() req: StudentProjectionRequest) {
    try {
      const studentId = req?.user?.id
      if (req?.user?.activeRole !== 'student' || typeof studentId !== 'number' || !Number.isSafeInteger(studentId) || studentId < 1) {
        throw new LearningCoreError('forbidden', '仅学生可读取本人学习足迹')
      }
      const query = parseLearningActivityQuery(rawQuery)
      const context = learningCoreHttpContext(req)
      const identity = {
        actor: { actorId: `student:${studentId}`, role: 'student' },
        learnerRef: `student:${studentId}`,
        context,
      } as const
      const result = query.view === 'timeline'
        ? await this.projection.read({ view: 'learner_activity_timeline', ...identity, filter: query.filter, ...(query.limit ? { limit: query.limit } : {}), ...(query.from ? { from: query.from } : {}), ...(query.until ? { until: query.until } : {}), ...(query.cursor ? { cursor: query.cursor } : {}) })
        : await this.projection.read({ view: 'learner_activity_calendar', ...identity, month: query.month })
      if (!('scope' in result) || result.scope !== 'learner_full') throw new LearningCoreError('dependency_unavailable', '学习足迹投影返回无效')
      if (query.view === 'timeline' && result.view === 'learner_activity_timeline') return { schemaVersion: 1, view: 'timeline', filter: query.filter, timezone: result.timezone, freshness: result.freshness, items: result.items.map(item => ({ ...item })), ...(result.nextCursor ? { nextCursor: result.nextCursor } : {}) }
      if (query.view === 'calendar' && result.view === 'learner_activity_calendar') return { schemaVersion: 1, view: 'calendar', month: result.month, timezone: result.timezone, freshness: result.freshness, monthActiveDays: result.monthActiveDays, currentStreakDays: result.currentStreakDays, days: result.days.map(day => ({ localDate: day.localDate, activities: day.activities.map(item => ({ ...item })) })) }
      throw new LearningCoreError('dependency_unavailable', '学习足迹投影返回无效')
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('learning-activity/:activityRef')
  @Header('Cache-Control', 'private, no-store')
  async getLearningActivityDetail(@Param('activityRef') activityRef: string, @Query() rawQuery: Record<string, unknown>, @Req() req: StudentProjectionRequest) {
    try {
      const studentId = req?.user?.id
      if (req?.user?.activeRole !== 'student' || typeof studentId !== 'number' || !Number.isSafeInteger(studentId) || studentId < 1) throw new LearningCoreError('forbidden', '仅学生可读取本人学习足迹')
      if (!rawQuery || typeof rawQuery !== 'object' || Array.isArray(rawQuery) || Object.keys(rawQuery).length !== 0) throw new LearningCoreError('invalid_command', '学习足迹详情查询无效')
      const result = await this.projection.read({ view: 'learner_activity_detail', actor: { actorId: `student:${studentId}`, role: 'student' }, learnerRef: `student:${studentId}`, activityRef, context: learningCoreHttpContext(req) })
      if (result.view !== 'learner_activity_detail' || result.scope !== 'learner_full') throw new LearningCoreError('dependency_unavailable', '学习足迹详情返回无效')
      return { schemaVersion: 1, view: 'detail', item: { ...result.item } }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

}

export function parseLearningActivityQuery(value: Record<string, unknown>): { view: 'timeline'; filter: 'all' | 'practice'; limit?: number; from?: string; until?: string; cursor?: string } | { view: 'calendar'; month: string } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new LearningCoreError('invalid_command', '学习足迹查询无效')
  const query: Record<string, string> = {}
  for (const [key, raw] of Object.entries(value)) {
    if (!['view', 'filter', 'limit', 'month', 'from', 'until', 'cursor'].includes(key) || Array.isArray(raw) || typeof raw !== 'string') throw new LearningCoreError('invalid_command', '学习足迹查询无效')
    query[key] = raw
  }
  if (query.view === 'calendar') {
    if (Object.keys(query).some(key => key !== 'view' && key !== 'month') || typeof query.month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(query.month)) throw new LearningCoreError('invalid_command', '学习足迹月份无效')
    return { view: 'calendar', month: query.month }
  }
  if (query.view !== 'timeline' || query.month !== undefined) throw new LearningCoreError('invalid_command', '学习足迹视图无效')
  const filter = query.filter === undefined ? 'all' : query.filter
  if (filter !== 'all' && filter !== 'practice') throw new LearningCoreError('invalid_command', '学习足迹筛选无效')
  if ((query.from !== undefined && Number.isNaN(Date.parse(query.from))) || (query.until !== undefined && Number.isNaN(Date.parse(query.until))) || (query.cursor !== undefined && !/^learning-activity:[0-9a-f-]{36}$/i.test(query.cursor))) throw new LearningCoreError('invalid_command', '学习足迹范围无效')
  if (query.limit === undefined) return { view: 'timeline', filter, ...(query.from ? { from: query.from } : {}), ...(query.until ? { until: query.until } : {}), ...(query.cursor ? { cursor: query.cursor } : {}) }
  if (!/^(?:[1-9]|1\d|20)$/.test(query.limit)) throw new LearningCoreError('invalid_command', '学习足迹分页无效')
  return { view: 'timeline', filter, limit: Number(query.limit), ...(query.from ? { from: query.from } : {}), ...(query.until ? { until: query.until } : {}), ...(query.cursor ? { cursor: query.cursor } : {}) }
}

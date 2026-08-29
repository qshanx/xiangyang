import { Controller, Get, Header, Inject, Query, Req } from '@nestjs/common'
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

@ActiveRole('student')
@Controller('student')
export class StudentLearningProjectionController {
  constructor(
    @Inject(LEARNING_PROJECTION) private readonly projection: LearningProjection,
  ) {}

  @Get('learning-insight')
  async getLearningInsight(@Req() req: any) {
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
  async getLearningActivity(@Query() rawQuery: Record<string, unknown>, @Req() req: any) {
    try {
      const studentId = req?.user?.id
      if (req?.user?.activeRole !== 'student' || !Number.isSafeInteger(studentId) || studentId < 1) {
        throw new LearningCoreError('forbidden', '仅学生可读取本人学习足迹')
      }
      const query = parseLearningActivityQuery(rawQuery)
      const result = await this.projection.read({
        view: 'learner_activity_timeline',
        actor: { actorId: `student:${studentId}`, role: 'student' },
        learnerRef: `student:${studentId}`,
        ...query,
        context: learningCoreHttpContext(req),
      })
      if (result.view !== 'learner_activity_timeline' || result.scope !== 'learner_full') throw new LearningCoreError('dependency_unavailable', '学习足迹投影返回无效')
      return {
        schemaVersion: 1,
        view: 'timeline',
        filter: query.filter,
        timezone: result.timezone,
        freshness: result.freshness,
        items: result.items.map(item => ({ ...item })),
      }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

}

export function parseLearningActivityQuery(value: Record<string, unknown>): { filter: 'all' | 'practice'; limit?: number } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new LearningCoreError('invalid_command', '学习足迹查询无效')
  for (const [key, raw] of Object.entries(value)) {
    if (!['view', 'filter', 'limit'].includes(key) || Array.isArray(raw) || typeof raw !== 'string') throw new LearningCoreError('invalid_command', '学习足迹查询无效')
  }
  if (value.view !== 'timeline') throw new LearningCoreError('invalid_command', '学习足迹视图无效')
  const filter = value.filter === undefined ? 'all' : value.filter
  if (filter !== 'all' && filter !== 'practice') throw new LearningCoreError('invalid_command', '学习足迹筛选无效')
  if (value.limit === undefined) return { filter }
  if (typeof value.limit !== 'string' || !/^(?:[1-9]|1\d|20)$/.test(value.limit)) throw new LearningCoreError('invalid_command', '学习足迹分页无效')
  return { filter, limit: Number(value.limit) }
}

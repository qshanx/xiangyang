import { Controller, Get, Inject, Query, Req, Res } from '@nestjs/common'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { learningCoreHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { LEARNING_PROJECTION, LearningCoreError, type LearnerAttentionSource, type LearnerAttentionTab, type LearningProjection } from '../learning-core/public/v1'

type AttentionQuery = { tab: LearnerAttentionTab; source?: LearnerAttentionSource; cursor?: string; limit?: number }
type NoStoreResponse = { setHeader(name: string, value: string): void }
const queryKeys = new Set(['tab', 'source', 'cursor', 'limit'])

@ActiveRole('student')
@Controller('student/attention-center')
export class StudentAttentionCenterController {
  constructor(@Inject(LEARNING_PROJECTION) private readonly projection: LearningProjection) {}

  @Get('summary')
  async summary(@Query() rawQuery: Record<string, unknown>, @Req() req: { user?: { id?: number; roles?: string[] } }, @Res({ passthrough: true }) response: NoStoreResponse) {
    try {
      const studentId = req.user?.id
      if (!req.user?.roles?.includes('student') || typeof studentId !== 'number' || !Number.isSafeInteger(studentId) || studentId < 1) throw new LearningCoreError('forbidden', '仅学生可读取待办摘要')
      parseAttentionSummaryQuery(rawQuery)
      const result = await this.projection.read({
        view: 'learner_attention_summary', actor: { actorId: `student:${studentId}`, role: 'student' }, learnerRef: `student:${studentId}`,
        context: learningCoreHttpContext(req),
      })
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get()
  async read(@Query() rawQuery: Record<string, unknown>, @Req() req: { user?: { id?: number; roles?: string[] } }, @Res({ passthrough: true }) response: NoStoreResponse) {
    try {
      const studentId = req.user?.id
      if (!req.user?.roles?.includes('student') || typeof studentId !== 'number' || !Number.isSafeInteger(studentId) || studentId < 1) throw new LearningCoreError('forbidden', '仅学生可读取待办中心')
      const query = parseAttentionQuery(rawQuery)
      const result = await this.projection.read({
        view: 'learner_attention_center', actor: { actorId: `student:${studentId}`, role: 'student' }, learnerRef: `student:${studentId}`,
        tab: query.tab, ...(query.source ? { source: query.source } : {}), ...(query.cursor ? { cursor: query.cursor } : {}), ...(query.limit ? { limit: query.limit } : {}), context: learningCoreHttpContext(req),
      })
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) { throwLearningCoreHttpException(error) }
  }
}

export function parseAttentionSummaryQuery(raw: Record<string, unknown>): void {
  if (Object.keys(raw).length !== 0) throw new LearningCoreError('invalid_command', '学生待办摘要查询参数无效')
}

export function parseAttentionQuery(raw: Record<string, unknown>): AttentionQuery {
  for (const [key, value] of Object.entries(raw)) {
    if (!queryKeys.has(key) || Array.isArray(value) || typeof value !== 'string') throw new LearningCoreError('invalid_command', '学生待办查询参数无效')
  }
  const tab = raw.tab === undefined ? 'requires_response' : raw.tab
  if (tab !== 'requires_response' && tab !== 'unread' && tab !== 'resolved') throw new LearningCoreError('invalid_command', '学生待办分类无效')
  const source = raw.source
  if (source !== undefined && source !== 'family_agreements' && source !== 'collaboration' && source !== 'periodic_reports' && source !== 'parent_support') throw new LearningCoreError('invalid_command', '学生待办来源无效')
  const cursor = typeof raw.cursor === 'string' ? raw.cursor : undefined
  if (source === undefined && cursor !== undefined) throw new LearningCoreError('invalid_command', '学生待办游标缺少来源')
  if (source !== undefined && (tab === 'unread' ? source !== 'periodic_reports' : source === 'periodic_reports')) throw new LearningCoreError('invalid_command', '学生待办来源与分类不匹配')
  if (cursor !== undefined && (typeof cursor !== 'string' || cursor.length === 0)) throw new LearningCoreError('invalid_command', '学生待办游标无效')
  let limit: number | undefined
  const rawLimit = raw.limit
  if (rawLimit !== undefined) {
    if (typeof rawLimit !== 'string' || !/^(?:[1-9]|1\d|20)$/.test(rawLimit)) throw new LearningCoreError('invalid_command', '学生待办分页参数无效')
    limit = Number(rawLimit)
  }
  return { tab, ...(source ? { source } : {}), ...(cursor ? { cursor } : {}), ...(limit ? { limit } : {}) }
}

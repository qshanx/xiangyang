import { Controller, Get, Header, Inject, Param, ParseIntPipe, Query, Req } from '@nestjs/common'
import {
  LEARNING_ACCESS,
  LEARNING_PROJECTION,
  LearningCoreError,
  type LearningAccess,
  type LearningProjection,
} from '../learning-core/public/v1'
import {
  learningCoreHttpContext,
  throwLearningCoreHttpException,
} from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { LessonFiveStepProgressHandler } from '../learning-core/five-step/implementation/lesson-five-step-progress-handler'
import { PrismaLessonFiveStepStore } from '../learning-core/five-step/adapters/prisma-lesson-five-step-store'
import type { PrismaClient } from '@prisma/client'

@ActiveRole('parent')
@Controller('parent')
export class ParentLearningProjectionController {
  private readonly fiveStep?: LessonFiveStepProgressHandler

  constructor(
    @Inject(LEARNING_PROJECTION) private readonly projection: LearningProjection,
    @Inject(LEARNING_ACCESS) private readonly access: LearningAccess,
    @Inject('PRISMA') prisma?: PrismaClient,
  ) {
    if (prisma) this.fiveStep = new LessonFiveStepProgressHandler(new PrismaLessonFiveStepStore(prisma))
  }

  /** Privacy-safe five-step progress summary (issue #530): no dialogs, raw answers, or AI internals. */
  @Get('children/:childId/learning-lessons/:lessonRef/five-step')
  @Header('Cache-Control', 'private, no-store')
  async getChildLessonFiveStep(
    @Param('childId', ParseIntPipe) childId: number,
    @Param('lessonRef') lessonRef: string,
    @Req() req: any,
  ) {
    this.noStore(req)
    try {
      const actor = this.parentActor(req)
      if (!this.fiveStep) throw new LearningCoreError('dependency_unavailable', '五步学习进度暂不可用')
      const decision = await this.access.authorize({
        actor,
        learnerRef: `student:${childId}`,
        capability: 'learner_insight.read',
        context: learningCoreHttpContext(req),
      })
      if (decision.decision !== 'allow') throw new LearningCoreError('forbidden', '当前家长无权读取该孩子五步学习进度')
      return await this.fiveStep.readSafeProjection({ learnerId: childId, lessonId: numericLessonId(lessonRef) })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('children/:childId/practice-report')
  @Header('Cache-Control', 'private, no-store')
  async getPracticeReport(@Param('childId') childId: string, @Query() query: Record<string, unknown>, @Req() req: any) {
    try {
      this.emptyQuery(query)
      const result = await this.projection.read({ view: 'guardian_practice_report', actor: this.parentActor(req), learnerRef: this.learnerRef(childId), context: learningCoreHttpContext(req) })
      if (result.view !== 'guardian_practice_report') throw new LearningCoreError('dependency_unavailable', '学习报告暂不可用')
      return result.report
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('children/:childId/progress-report')
  @Header('Cache-Control', 'private, no-store')
  async getProgressReport(@Param('childId') childId: string, @Query() query: Record<string, unknown>, @Req() req: any) {
    try {
      if (Object.keys(query).some(key => !['from', 'to'].includes(key))
        || (Object.keys(query).length > 0 && (typeof query.from !== 'string' || typeof query.to !== 'string'))) {
        throw new LearningCoreError('invalid_range', '请选择完整的起止日期')
      }
      const result = await this.projection.read({ view: 'guardian_progress_report', actor: this.parentActor(req), learnerRef: this.learnerRef(childId),
        dates: query.from === undefined ? undefined : { from: query.from as string, to: query.to as string }, context: learningCoreHttpContext(req) })
      if (result.view !== 'guardian_progress_report') throw new LearningCoreError('dependency_unavailable', '学习报告暂不可用')
      return result.report
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('learning-children')
  async getBoundLearningChildren(@Req() req: any) {
    try {
      if (!req.user?.roles?.includes('parent')) {
        throw new LearningCoreError('forbidden', '仅家长可读取绑定孩子列表')
      }
      return await this.access.listBoundLearners({
        actor: { actorId: `parent:${req.user.id}`, role: 'parent' },
        capability: 'learner_insight.read',
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('children/:childId/learning-insight')
  async getChildLearningInsight(
    @Param('childId', ParseIntPipe) childId: number,
    @Req() req: any,
  ) {
    try {
      if (!req.user?.roles?.includes('parent')) {
        throw new LearningCoreError('forbidden', '仅家长可读取孩子学习画像')
      }
      return await this.projection.read({
        view: 'learner_insight',
        actor: { actorId: `parent:${req.user.id}`, role: 'parent' },
        learnerRef: `student:${childId}`,
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('children/:childId/wrong-question-summary')
  async getChildWrongQuestionSummary(
    @Param('childId', ParseIntPipe) childId: number,
    @Req() req: any,
  ) {
    try {
      if (req.user?.activeRole !== 'parent') {
        throw new LearningCoreError('forbidden', '仅家长可读取孩子错题概览')
      }
      const result = await this.projection.read({
        view: 'guardian_wrong_question_summary',
        actor: { actorId: `parent:${req.user.id}`, role: 'parent' },
        learnerRef: `student:${childId}`,
        context: learningCoreHttpContext(req),
      })
      if (result.view !== 'guardian_wrong_question_summary') throw new Error('wrong_question_summary_projection_mismatch')
      if (result.freshness === 'unavailable') return { freshness: 'unavailable' as const, subjects: [] as [] }
      return {
        child: { displayName: result.child.displayName },
        generatedAt: result.generatedAt,
        freshness: 'current' as const,
        subjects: result.subjects.map(subject => ({
          subject: subject.subject,
          totalWrong: subject.totalWrong,
          pendingCorrection: subject.pendingCorrection,
          corrected: subject.corrected,
          unclassifiedWrong: subject.unclassifiedWrong,
          updatedAt: subject.updatedAt,
          knowledgePoints: subject.knowledgePoints.map(point => ({
            name: point.name,
            totalWrong: point.totalWrong,
            pendingCorrection: point.pendingCorrection,
            corrected: point.corrected,
            updatedAt: point.updatedAt,
          })),
        })),
      }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('children/:childId/learning-summaries')
  @Header('Cache-Control', 'private, no-store')
  async getChildPeriodicLearningSummaryHistory(
    @Param('childId') childId: string,
    @Query() query: Record<string, unknown>,
    @Req() req: any,
  ) {
    this.noStore(req)
    try {
      const { type, cursor, limit } = this.periodicHistoryQuery(query)
      const learnerRef = this.learnerRef(childId)
      const result = await this.projection.read({
        view: 'periodic_learning_summary_history',
        actor: this.parentActor(req),
        learnerRef,
        type,
        ...(cursor === undefined ? {} : { cursor }),
        ...(limit === undefined ? {} : { limit }),
        context: learningCoreHttpContext(req),
      })
      if (result.view !== 'periodic_learning_summary_history' || result.scope !== 'guardian_summary' || result.learnerRef !== learnerRef) {
        throw new LearningCoreError('dependency_unavailable', '阶段总结历史返回无效')
      }
      return { items: result.items, nextCursor: result.nextCursor }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('children/:childId/learning-summaries/:summaryRef')
  @Header('Cache-Control', 'private, no-store')
  async getChildPeriodicLearningSummaryDetail(
    @Param('childId') childId: string,
    @Param('summaryRef') summaryRef: string,
    @Query() query: Record<string, unknown>,
    @Req() req: any,
  ) {
    this.noStore(req)
    try {
      this.emptyQuery(query)
      const learnerRef = this.learnerRef(childId)
      const result = await this.projection.read({
        view: 'periodic_learning_summary_detail',
        actor: this.parentActor(req),
        learnerRef,
        summaryRef,
        context: learningCoreHttpContext(req),
      })
      if (result.view !== 'periodic_learning_summary_detail' || result.scope !== 'guardian_summary' || result.learnerRef !== learnerRef) {
        throw new LearningCoreError('dependency_unavailable', '阶段总结详情返回无效')
      }
      return result.summary
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('children/:childId/learning-summaries/:summaryRef/revisions')
  @Header('Cache-Control', 'private, no-store')
  async getChildPeriodicLearningSummaryRevisions(
    @Param('childId') childId: string,
    @Param('summaryRef') summaryRef: string,
    @Query() query: Record<string, unknown>,
    @Req() req: any,
  ) {
    this.noStore(req)
    try {
      this.emptyQuery(query)
      const learnerRef = this.learnerRef(childId)
      const result = await this.projection.read({
        view: 'periodic_learning_summary_revisions',
        actor: this.parentActor(req),
        learnerRef,
        summaryRef,
        context: learningCoreHttpContext(req),
      })
      if (result.view !== 'periodic_learning_summary_revisions' || result.scope !== 'guardian_summary' || result.learnerRef !== learnerRef) {
        throw new LearningCoreError('dependency_unavailable', '阶段总结修订返回无效')
      }
      return { revisions: result.revisions }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private parentActor(req: any): { actorId: `parent:${number}`; role: 'parent' } {
    if (req?.user?.activeRole !== 'parent') throw new LearningCoreError('forbidden', '仅家长可读取孩子阶段总结')
    if (!Number.isSafeInteger(req.user.id) || req.user.id <= 0) throw new LearningCoreError('invalid_command', '家长阶段总结身份无效')
    return { actorId: `parent:${req.user.id}`, role: 'parent' }
  }

  private learnerRef(childId: string): `student:${number}` {
    if (!/^[1-9]\d*$/.test(childId) || !Number.isSafeInteger(Number(childId))) throw new LearningCoreError('invalid_command', '孩子阶段总结标识无效')
    return `student:${Number(childId)}`
  }

  private periodicHistoryQuery(query: unknown): { type: 'stage'; cursor?: string; limit?: number } {
    if (!query || typeof query !== 'object' || Array.isArray(query)) throw new LearningCoreError('invalid_command', '阶段总结历史查询无效')
    const input = query as Record<string, unknown>
    const allowed = new Set(['type', 'cursor', 'limit'])
    if (Object.keys(input).some(key => !allowed.has(key) || Array.isArray(input[key]) || typeof input[key] !== 'string' || !(input[key] as string).trim()) || input.type !== 'stage') {
      throw new LearningCoreError('invalid_command', '阶段总结历史查询无效')
    }
    const cursor = input.cursor as string | undefined
    const rawLimit = input.limit as string | undefined
    if (rawLimit !== undefined && (!/^[1-9]\d*$/.test(rawLimit) || !Number.isSafeInteger(Number(rawLimit)))) {
      throw new LearningCoreError('invalid_command', '阶段总结历史查询无效')
    }
    return {
      type: 'stage',
      ...(cursor === undefined ? {} : { cursor }),
      ...(rawLimit === undefined ? {} : { limit: Number(rawLimit) }),
    }
  }

  private emptyQuery(query: unknown) {
    if (!query || typeof query !== 'object' || Array.isArray(query) || Object.keys(query).length) {
      throw new LearningCoreError('invalid_command', '阶段总结查询无效')
    }
  }

  private noStore(req: any) {
    req.res?.setHeader?.('Cache-Control', 'private, no-store')
  }

}

function numericLessonId(value: string): number {
  const match = /^lesson:([1-9]\d*)$/.exec(value ?? '')
  if (!match) throw new LearningCoreError('invalid_command', '课时引用不合法')
  return Number(match[1])
}

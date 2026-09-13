import { Body, Controller, Get, Header, Inject, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common'
import {
  INTERVENTION,
  LEARNING_ACCESS,
  LEARNING_PLAN,
  LEARNING_PROJECTION,
  LearningCoreError,
  type LearningAccess,
  type LearningPlan,
  type LearningProjection,
  type Intervention,
  type ParentSupportReply,
  type ParentSupportShortcut,
} from '../learning-core/public/v1'
import {
  learningCoreCommandHttpContext,
  learningCoreHttpContext,
  requiredLearningCoreCommandHttpContext,
  throwLearningCoreHttpException,
} from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { GUARDIAN_GUIDANCE, type GuardianGuidance } from '../guardian-guidance/public/v1'
import { ReplyLegacySupportReminderDto } from './dto/reply-legacy-support-reminder.dto'

type LegacySupportReminderPageQuery = {
  cursor?: string
  status?: 'requires_response' | 'resolved'
  limit?: number
}

const legacySupportReminderPageQueryKeys = new Set(['cursor', 'status', 'limit'])

@ActiveRole('parent')
@Controller('parent')
export class ParentLearningController {
  constructor(
    @Inject(INTERVENTION) private readonly intervention: Intervention,
    @Inject(LEARNING_ACCESS) private readonly access: LearningAccess,
    @Inject(LEARNING_PROJECTION) private readonly projection: LearningProjection,
    @Inject(LEARNING_PLAN) private readonly plan: LearningPlan,
    @Inject(GUARDIAN_GUIDANCE) private readonly guidance: GuardianGuidance,
  ) {}

  @Get('children')
  async getChildren(@Req() req: any) {
    try {
      this.assertRole(req, 'parent')
      const result = await this.access.listBoundLearners({
        actor: { actorId: `parent:${req.user.id}`, role: 'parent' },
        capability: 'learner_insight.read',
        context: learningCoreHttpContext(req),
      })
      return result.learners.map(learner => ({
        id: this.readId(learner.learnerRef, 'student'),
        name: learner.displayName,
        avatar: null,
        relation: '',
        gradeName: '',
        accessMode: learner.accessMode,
      }))
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('children/:childId/practice-report-guidance')
  @Header('Cache-Control', 'private, no-store')
  async getPracticeReportGuidance(@Param('childId', ParseIntPipe) childId: number, @Req() req: any) {
    try {
      this.assertRole(req, 'parent')
      const learnerRef = `student:${childId}`
      const result = await this.projection.read({ view: 'guardian_practice_report', actor: { actorId: `parent:${req.user.id}`, role: 'parent' }, learnerRef, context: learningCoreHttpContext(req) })
      if (result.view !== 'guardian_practice_report' || result.scope !== 'guardian_summary' || result.learnerRef !== learnerRef) throw new LearningCoreError('dependency_unavailable', '学习报告暂不可用')
      if (!result.report.summary.practiced || result.report.coverage !== 'complete') return { status: 'unavailable' }
      return await this.guidance.read({ guardianId: req.user.id, learnerId: childId, safeInput: { practiceReport: {
        ...result.report.summary,
        topics: [...new Set(result.report.items.map(item => item.knowledgePoint).filter((name): name is string => !!name))].slice(0, 3),
      } } })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('children/:childId/ai-guidance')
  @Header('Cache-Control', 'private, no-store')
  async getAiGuidance(@Param('childId', ParseIntPipe) childId: number, @Req() req: any) {
    try {
      this.assertRole(req, 'parent')
      const learnerRef = `student:${childId}`
      const overview = await this.projection.read({
        view: 'guardian_learning_overview',
        actor: { actorId: `parent:${req.user.id}`, role: 'parent' },
        learnerRef,
        context: learningCoreHttpContext(req),
      })
      if (
        overview.view !== 'guardian_learning_overview'
        || overview.scope !== 'guardian_summary'
        || overview.learnerRef !== learnerRef
      ) throw new LearningCoreError('dependency_unavailable', '家长学习概览返回无效')
      return await this.guidance.read({
        guardianId: req.user.id,
        learnerId: childId,
        safeInput: {
          pendingTasks: overview.summary.pendingTasks,
          completedTasks: overview.summary.completedTasks,
          initialMasteryCount: overview.summary.initialMasteryCount,
          weakKnowledgePointNames: overview.weakKnowledgePoints
            .slice(0, 3)
            .map(point => point.displayName),
        },
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('children/:childId/learning-overview')
  async getOverview(@Param('childId', ParseIntPipe) childId: number, @Req() req: any) {
    try {
      this.assertRole(req, 'parent')
      const result = await this.projection.read({
        view: 'guardian_learning_overview',
        actor: { actorId: `parent:${req.user.id}`, role: 'parent' },
        learnerRef: `student:${childId}`,
        context: learningCoreHttpContext(req),
      })
      if (result.view !== 'guardian_learning_overview') {
        throw new LearningCoreError('dependency_unavailable', '家长学习概览返回无效')
      }
      return {
        child: {
          id: childId,
          name: result.child.displayName,
          avatar: null,
          gradeName: result.child.gradeName,
        },
        summary: result.summary,
        tasks: result.tasks.map(task => ({
          id: this.readId(task.taskRef, 'daily-task'),
          title: task.title,
          description: task.description,
          status: task.status,
          taskDate: task.scheduledFor,
        })),
        weakKnowledgePoints: result.weakKnowledgePoints.map(point => ({
          id: this.readId(point.knowledgePointRef, 'knowledge-point'),
          name: point.displayName,
          chapterTitle: point.chapterTitle,
          attempts: point.attempts,
          latestScore: point.latestScore,
          initialMastery: point.initialMastery,
        })),
        privacyBoundary: '仅展示任务、测评结果和知识点状态，不展示学生与 AI 的私密问答内容。',
      }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Post('children/:childId/tasks/:taskId/reminders')
  async sendReminder(
    @Param('childId', ParseIntPipe) childId: number,
    @Param('taskId', ParseIntPipe) taskId: number,
    @Body() body: { shortcut: string; message?: string },
    @Req() req: any,
  ) {
    try {
      this.assertRole(req, 'parent')
      return await this.intervention.dispatch({
        type: 'send_parent_support',
        actor: { actorId: `parent:${req.user.id}`, role: 'parent' },
        learnerRef: `student:${childId}`,
        taskRef: `daily-task:${taskId}`,
        shortcut: body.shortcut as ParentSupportShortcut,
        ...(body.message === undefined ? {} : { message: body.message }),
        context: learningCoreCommandHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('children/:childId/action-candidates')
  async getActionCandidates(@Param('childId', ParseIntPipe) childId: number, @Req() req: any) {
    try {
      this.assertRole(req, 'parent')
      const result = await this.plan.read({
        view: 'guardian_action_candidates',
        actor: { actorId: `parent:${req.user.id}`, role: 'parent' },
        learnerRef: `student:${childId}`,
        context: learningCoreHttpContext(req),
      })
      if (result.view !== 'guardian_action_candidates') {
        throw new LearningCoreError('dependency_unavailable', '行动候选返回无效')
      }
      return { candidates: result.candidates }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Post('children/:childId/family-agreements')
  async proposeFamilyAgreement(
    @Param('childId', ParseIntPipe) childId: number,
    @Body() body: { itemRef: string; proposedFor: string },
    @Req() req: any,
  ) {
    try {
      this.assertRole(req, 'parent')
      return await this.plan.dispatch({
        type: 'propose_family_agreement',
        actor: { actorId: `parent:${req.user.id}`, role: 'parent' },
        learnerRef: `student:${childId}`,
        itemRef: body?.itemRef,
        proposedFor: body?.proposedFor,
        context: learningCoreCommandHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('children/:childId/family-agreements')
  async getGuardianFamilyAgreements(
    @Param('childId', ParseIntPipe) childId: number,
    @Query('cursor') cursor: string | undefined,
    @Req() req: any,
  ) {
    try {
      this.assertRole(req, 'parent')
      if (!this.guardianFamilyAgreementReadEnabled()) {
        throw new LearningCoreError('dependency_unavailable', '家庭约定状态读取暂未启用')
      }
      const result = await this.plan.read({
        view: 'guardian_family_agreements',
        actor: { actorId: `parent:${req.user.id}`, role: 'parent' },
        learnerRef: `student:${childId}`,
        ...(cursor === undefined ? {} : { cursor }),
        context: learningCoreHttpContext(req),
      })
      if (result.view !== 'guardian_family_agreements') {
        throw new LearningCoreError('dependency_unavailable', '家庭约定状态返回无效')
      }
      return { asOf: result.asOf, items: result.items, nextCursor: result.nextCursor }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('reminders')
  async getReminders(@Req() req: any) {
    try {
      this.assertRole(req, 'parent')
      return await this.intervention.progress({
        view: 'parent_support_outbox',
        actor: { actorId: `parent:${req.user.id}`, role: 'parent' },
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private assertRole(req: any, role: 'parent') {
    if (!req.user?.roles?.includes(role)) {
      throw new LearningCoreError('forbidden', '仅家长可操作家庭学习提醒')
    }
  }

  /** 仅为 #65 只读 surface 的紧急回滚；不影响 FamilyAgreement 写路径或 janitor。 */
  private guardianFamilyAgreementReadEnabled(): boolean {
    return process.env.GUARDIAN_FAMILY_AGREEMENT_READ_ENABLED !== 'false'
  }

  private readId(ref: string, prefix: string): number {
    const matched = new RegExp(`^${prefix}:(\\d+)$`).exec(ref)
    const id = Number(matched?.[1])
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new LearningCoreError('dependency_unavailable', '家长学习数据返回无效')
    }
    return id
  }
}

@ActiveRole('student')
@Controller('student')
export class StudentLearningReminderController {
  constructor(@Inject(INTERVENTION) private readonly intervention: Intervention) {}

  @Get('learning-reminders')
  async getReminders(@Req() req: any) {
    try {
      this.assertRole(req)
      return await this.intervention.progress({
        view: 'learner_support_inbox',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('legacy-support-reminders')
  @Header('Cache-Control', 'private, no-store')
  async getReminderPage(@Query() rawQuery: Record<string, unknown>, @Req() req: any) {
    try {
      this.assertRole(req)
      const query = parseLegacySupportReminderPageQuery(rawQuery)
      return await this.intervention.progress({
        view: 'learner_support_inbox_page',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        ...(query.cursor ? { cursor: query.cursor } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.limit ? { limit: query.limit } : {}),
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Patch('learning-reminders/:id/reply')
  async reply(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { reply: string },
    @Req() req: any,
  ) {
    try {
      this.assertRole(req)
      return await this.intervention.dispatch({
        type: 'reply_parent_support',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        supportRef: `learning-reminder:${id}`,
        reply: body.reply as ParentSupportReply,
        context: learningCoreCommandHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Patch('legacy-support-reminders/:supportRef/reply')
  async replyByRef(
    @Param('supportRef') supportRef: string,
    @Body() body: ReplyLegacySupportReminderDto,
    @Req() req: any,
  ) {
    try {
      this.assertRole(req)
      if (!/^learning-reminder:[1-9]\d*$/.test(supportRef)) throw new LearningCoreError('invalid_command', '家庭支持提醒引用无效')
      return await this.intervention.dispatch({
        type: 'reply_parent_support_by_ref',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        supportRef,
        reply: body.reply,
        expectedStateVersion: body.expectedStateVersion,
        context: requiredLearningCoreCommandHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private assertRole(req: any) {
    if (!req.user?.roles?.includes('student')) {
      throw new LearningCoreError('forbidden', '仅学生可回复家庭学习提醒')
    }
  }
}

export function parseLegacySupportReminderPageQuery(raw: Record<string, unknown>): LegacySupportReminderPageQuery {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new LearningCoreError('invalid_command', '家庭支持提醒查询参数无效')
  }
  for (const [key, value] of Object.entries(raw)) {
    if (!legacySupportReminderPageQueryKeys.has(key) || Array.isArray(value) || typeof value !== 'string' || !value.trim()) {
      throw new LearningCoreError('invalid_command', '家庭支持提醒查询参数无效')
    }
  }
  const status = typeof raw.status === 'string' ? raw.status : undefined
  if (status !== undefined && status !== 'requires_response' && status !== 'resolved') {
    throw new LearningCoreError('invalid_command', '家庭支持提醒状态无效')
  }
  const cursor = typeof raw.cursor === 'string' ? raw.cursor : undefined
  if (cursor !== undefined && cursor.length > 1024) {
    throw new LearningCoreError('invalid_command', '家庭支持提醒游标无效')
  }
  const rawLimit = raw.limit
  if (rawLimit !== undefined && (typeof rawLimit !== 'string' || !/^(?:[1-9]|1\d|20)$/.test(rawLimit))) {
    throw new LearningCoreError('invalid_command', '家庭支持提醒分页参数无效')
  }
  const limit = rawLimit === undefined ? undefined : Number(rawLimit)
  return {
    ...(cursor ? { cursor } : {}),
    ...(status ? { status } : {}),
    ...(limit ? { limit } : {}),
  }
}

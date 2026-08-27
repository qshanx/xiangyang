import type {
  AssignTaskCommand,
  CompleteTaskCommand,
  Intervention,
  InterventionCommand,
  InterventionOutcome,
  InterventionProgress,
  InterventionProgressQuery,
  LearnerTodayTasksProgress,
  LearnerTodayTasksQuery,
  LearnerSupportInboxProgress,
  LearnerSupportInboxQuery,
  MaterializePlanItemCommand,
  ParentSupportOutboxProgress,
  ParentSupportOutboxQuery,
  ParentSupportOutcome,
  PlanItemMaterializationOutcome,
  ReplyParentSupportCommand,
  SendParentSupportCommand,
  SendTeacherTaskFeedbackCommand,
  TaskCompletionOutcome,
  TeacherTaskPublication,
  TeacherTaskFeedbackOutcome,
  TeacherTaskWorklistProgress,
  TeacherTaskWorklistQuery,
} from '../public/v1'
import { LearningCoreError } from '../public/v1'
import type { LearningAccess } from '../access/public/v1'
import type {
  ParentSupportProcessor,
  LearnerTaskReader,
  PlanItemMaterializationProcessor,
  TaskCompletionProcessor,
  TeacherTaskProcessor,
} from './intervention-ports'
import { isCanonicalNumericLearningRef } from './canonical-learning-ref'
import { validateDependencyRefs } from './validate-learning-ref-result'

export class InterventionHandler implements Intervention {
  constructor(
    private readonly taskCompletion: TaskCompletionProcessor,
    private readonly access?: LearningAccess,
    private readonly parentSupport?: ParentSupportProcessor,
    private readonly taskReader?: LearnerTaskReader,
    private readonly teacherTasks?: TeacherTaskProcessor,
    private readonly planMaterialization?: PlanItemMaterializationProcessor,
  ) {}

  async dispatch(command: CompleteTaskCommand): Promise<TaskCompletionOutcome>
  async dispatch(command: SendParentSupportCommand): Promise<ParentSupportOutcome>
  async dispatch(command: ReplyParentSupportCommand): Promise<ParentSupportOutcome>
  async dispatch(command: AssignTaskCommand): Promise<TeacherTaskPublication>
  async dispatch(command: SendTeacherTaskFeedbackCommand): Promise<TeacherTaskFeedbackOutcome>
  async dispatch(command: MaterializePlanItemCommand): Promise<PlanItemMaterializationOutcome>
  async dispatch(command: InterventionCommand): Promise<InterventionOutcome>
  async dispatch(command: InterventionCommand): Promise<InterventionOutcome> {
    if (command.type === 'assign') return this.assignTask(command)
    if (command.type === 'send_teacher_task_feedback') return this.sendTeacherTaskFeedback(command)
    if (command.type === 'send_parent_support') return this.sendParentSupport(command)
    if (command.type === 'reply_parent_support') return this.replyParentSupport(command)
    if (command.type === 'materialize_plan_item') return this.materializePlanItem(command)
    return this.completeTask(command)
  }

  async progress(query: LearnerSupportInboxQuery): Promise<LearnerSupportInboxProgress>
  async progress(query: ParentSupportOutboxQuery): Promise<ParentSupportOutboxProgress>
  async progress(query: LearnerTodayTasksQuery): Promise<LearnerTodayTasksProgress>
  async progress(query: TeacherTaskWorklistQuery): Promise<TeacherTaskWorklistProgress>
  async progress(query: InterventionProgressQuery): Promise<InterventionProgress>
  async progress(query: InterventionProgressQuery): Promise<InterventionProgress> {
    this.validateProgressContext(query)
    if (query.view === 'teacher_task_worklist') {
      return this.requireTeacherTasks().worklist(query)
    }
    if (query.view === 'learner_today_tasks') {
      if (query.actor.role !== 'student'
        || !isCanonicalNumericLearningRef(query.actor.actorId, 'student')) {
        throw new LearningCoreError('forbidden', '只有学生可以读取自己的今日学习任务')
      }
      await this.authorize(query.actor, query.actor.actorId, 'learner_tasks.read', query.context)
      return {
        view: query.view,
        learnerRef: query.actor.actorId,
        tasks: await this.requireTaskReader().listToday({
          learnerRef: query.actor.actorId,
          scheduledFor: this.utcDayStart(query.context.occurredAt),
        }),
      }
    }
    const parentSupport = this.requireParentSupport()
    if (query.view === 'learner_support_inbox') {
      if (query.actor.role !== 'student'
        || !isCanonicalNumericLearningRef(query.actor.actorId, 'student')) {
        throw new LearningCoreError('forbidden', '只有学生可以读取自己的家庭支持提醒')
      }
      await this.authorize(query.actor, query.actor.actorId, 'parent_support.reply', query.context)
      return {
        view: query.view,
        learnerRef: query.actor.actorId,
        reminders: await parentSupport.listForLearner(query.actor.actorId),
      }
    }
    if (query.actor.role !== 'parent'
      || !isCanonicalNumericLearningRef(query.actor.actorId, 'parent')) {
      throw new LearningCoreError('forbidden', '只有家长可以读取家庭支持记录')
    }
    const access = this.requireAccess()
    const bindings = await access.listBoundLearners({
      actor: query.actor,
      capability: 'learner_insight.read',
      context: query.context,
    })
    return {
      view: query.view,
      parentRef: query.actor.actorId,
      reminders: await parentSupport.listForParent(
        query.actor.actorId,
        bindings.learners.map(learner => learner.learnerRef),
      ),
    }
  }

  private async assignTask(command: AssignTaskCommand): Promise<TeacherTaskPublication> {
    return this.requireTeacherTasks().assign(command)
  }

  private async materializePlanItem(
    command: MaterializePlanItemCommand,
  ): Promise<PlanItemMaterializationOutcome> {
    if (
      command.actor.role !== 'student'
      || !isCanonicalNumericLearningRef(command.actor.actorId, 'student')
      || command.actor.actorId !== command.learnerRef
    ) {
      throw new LearningCoreError('forbidden', '只有学生本人可以物化自己的计划项')
    }
    const planSourceValid = isCanonicalNumericLearningRef(command.planSourceRef, 'plan-item')
      || isCanonicalNumericLearningRef(command.planSourceRef, 'family-agreement')
    if (
      !planSourceValid
      || !['practice', 'review', 'lesson', 'daily'].includes(command.taskType)
      || !command.title.trim()
      || command.title.trim().length > 200
      || !Number.isFinite(Date.parse(command.scheduledFor))
    ) {
      throw new LearningCoreError('invalid_command', '计划项物化命令无效')
    }
    this.validateCommandContext(command.context)
    const result = await this.requirePlanMaterialization().materialize({
      learnerRef: command.learnerRef,
      planSourceRef: command.planSourceRef,
      taskType: command.taskType,
      title: command.title.trim(),
      description: command.description?.trim() || null,
      scheduledFor: command.scheduledFor,
      context: command.context,
    })
    return {
      kind: 'plan_item_materialization',
      taskRef: result.taskRef,
      learnerRef: command.learnerRef,
      correlationId: result.correlationId,
      stateVersion: result.stateVersion,
      created: result.created,
      replayed: !result.created,
    }
  }

  private async sendTeacherTaskFeedback(
    command: SendTeacherTaskFeedbackCommand,
  ): Promise<TeacherTaskFeedbackOutcome> {
    this.validateTeacherTaskFeedback(command)
    return this.requireTeacherTasks().sendFeedback(command)
  }

  private async completeTask(command: CompleteTaskCommand): Promise<TaskCompletionOutcome> {
    this.validate(command)
    const result = await this.taskCompletion.complete({
      learnerRef: command.actor.actorId,
      taskRef: command.taskRef,
      context: command.context,
    })
    validateDependencyRefs(
      result.evidenceRefs,
      'learning-evidence',
      '任务完成模块返回了无效的证据引用',
    )
    return {
      taskRef: command.taskRef,
      learnerRef: command.actor.actorId,
      correlationId: result.correlationId,
      stateVersion: result.stateVersion,
      status: 'completed',
      completedAt: result.completedAt,
      evidenceRefs: result.evidenceRefs,
    }
  }

  private async sendParentSupport(command: SendParentSupportCommand): Promise<ParentSupportOutcome> {
    this.validateSendParentSupport(command)
    await this.authorize(command.actor, command.learnerRef, 'parent_support.send', command.context)
    const result = await this.requireParentSupport().send({
      parentRef: command.actor.actorId,
      learnerRef: command.learnerRef,
      taskRef: command.taskRef,
      shortcut: command.shortcut,
      message: command.message?.trim() || null,
      context: command.context,
    })
    return { kind: 'parent_support', ...result }
  }

  private async replyParentSupport(command: ReplyParentSupportCommand): Promise<ParentSupportOutcome> {
    this.validateReplyParentSupport(command)
    await this.authorize(command.actor, command.actor.actorId, 'parent_support.reply', command.context)
    const result = await this.requireParentSupport().reply({
      learnerRef: command.actor.actorId,
      supportRef: command.supportRef,
      reply: command.reply,
      context: command.context,
    })
    return { kind: 'parent_support', ...result }
  }

  private validate(command: CompleteTaskCommand): void {
    if (command.type !== 'complete_task') {
      throw new LearningCoreError('invalid_command', '不支持的干预命令')
    }
    if (command.actor.role !== 'student'
      || !isCanonicalNumericLearningRef(command.actor.actorId, 'student')) {
      throw new LearningCoreError('forbidden', '只有学生可以完成自己的学习任务')
    }
    if (!isCanonicalNumericLearningRef(command.taskRef, 'daily-task')) {
      throw new LearningCoreError('invalid_command', '每日任务引用格式错误')
    }
    if (!command.context.requestId.trim()
      || !command.context.idempotencyKey.trim()
      || !command.context.correlationId.trim()
      || !Number.isFinite(Date.parse(command.context.occurredAt))) {
      throw new LearningCoreError('invalid_command', '任务完成追踪上下文无效')
    }
  }

  private validateSendParentSupport(command: SendParentSupportCommand): void {
    if (
      command.actor.role !== 'parent'
      || !isCanonicalNumericLearningRef(command.actor.actorId, 'parent')
      || !isCanonicalNumericLearningRef(command.learnerRef, 'student')
      || !isCanonicalNumericLearningRef(command.taskRef, 'daily-task')
      || !['start_now', 'need_help', 'talk_tonight'].includes(command.shortcut)
      || (command.message !== undefined && command.message.trim().length > 100)
    ) {
      throw new LearningCoreError('invalid_command', '家长支持提醒命令无效')
    }
    this.validateCommandContext(command.context)
  }

  private validateReplyParentSupport(command: ReplyParentSupportCommand): void {
    if (
      command.actor.role !== 'student'
      || !isCanonicalNumericLearningRef(command.actor.actorId, 'student')
      || !isCanonicalNumericLearningRef(command.supportRef, 'learning-reminder')
      || !['知道了', '马上开始', '需要帮助'].includes(command.reply)
    ) {
      throw new LearningCoreError('invalid_command', '家庭支持回复命令无效')
    }
    this.validateCommandContext(command.context)
  }

  private validateTeacherTaskFeedback(command: SendTeacherTaskFeedbackCommand): void {
    if (
      command.actor.role !== 'teacher'
      || !isCanonicalNumericLearningRef(command.actor.actorId, 'teacher')
      || !isCanonicalNumericLearningRef(command.taskRef, 'daily-task')
      || !command.message.trim()
      || command.message.trim().length > 1000
    ) {
      throw new LearningCoreError('invalid_command', '教师任务反馈命令无效')
    }
    this.validateCommandContext(command.context)
  }

  private validateProgressContext(query: InterventionProgressQuery): void {
    if (
      !query.context.requestId.trim()
      || !query.context.correlationId.trim()
      || !Number.isFinite(Date.parse(query.context.occurredAt))
    ) {
      throw new LearningCoreError('invalid_command', '家庭支持查询追踪上下文无效')
    }
  }

  private validateCommandContext(context: CompleteTaskCommand['context']): void {
    if (
      !context.requestId.trim()
      || !context.idempotencyKey.trim()
      || !context.correlationId.trim()
      || !Number.isFinite(Date.parse(context.occurredAt))
    ) {
      throw new LearningCoreError('invalid_command', '任务完成追踪上下文无效')
    }
  }

  private async authorize(
    actor: SendParentSupportCommand['actor'],
    learnerRef: string,
    capability: 'parent_support.send' | 'parent_support.reply' | 'learner_tasks.read',
    context: Omit<CompleteTaskCommand['context'], 'idempotencyKey'>,
  ): Promise<void> {
    const decision = await this.requireAccess().authorize({
      actor,
      capability,
      learnerRef,
      context,
    })
    if (decision.decision !== 'allow') {
      throw new LearningCoreError('forbidden', '当前关系无权执行家庭支持操作')
    }
  }

  private requireAccess(): LearningAccess {
    if (!this.access) {
      throw new LearningCoreError('dependency_unavailable', '家庭支持授权模块暂时不可用')
    }
    return this.access
  }

  private requireParentSupport(): ParentSupportProcessor {
    if (!this.parentSupport) {
      throw new LearningCoreError('dependency_unavailable', '家庭支持模块暂时不可用')
    }
    return this.parentSupport
  }

  private requireTaskReader(): LearnerTaskReader {
    if (!this.taskReader) {
      throw new LearningCoreError('dependency_unavailable', '今日学习任务模块暂时不可用')
    }
    return this.taskReader
  }

  private requireTeacherTasks(): TeacherTaskProcessor {
    if (!this.teacherTasks) {
      throw new LearningCoreError('dependency_unavailable', '教师任务模块暂时不可用')
    }
    return this.teacherTasks
  }

  private requirePlanMaterialization(): PlanItemMaterializationProcessor {
    if (!this.planMaterialization) {
      throw new LearningCoreError('dependency_unavailable', '计划项物化模块暂时不可用')
    }
    return this.planMaterialization
  }

  private utcDayStart(occurredAt: string): string {
    const date = new Date(occurredAt)
    date.setUTCHours(0, 0, 0, 0)
    return date.toISOString()
  }

}

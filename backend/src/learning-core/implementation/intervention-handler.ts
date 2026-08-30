import type {
  AssignTaskCommand,
  AddTeacherTaskPrivateNoteCommand,
  AdvanceTeacherTaskFollowUpCommand,
  AuthorizedTeacherTaskHistoryProgress,
  AuthorizedTeacherTaskHistoryQuery,
  AuthorizedTeacherTaskHistoryDetailProgress,
  AuthorizedTeacherTaskHistoryDetailQuery,
  CancelTeacherTaskPublicationCommand,
  CompleteTaskCommand,
  Intervention,
  InterventionCommand,
  InterventionOutcome,
  InterventionProgress,
  InterventionProgressQuery,
  LearnerTodayTasksProgress,
  LearnerTodayTasksQuery,
  LearnerSupportInboxProgress,
  LearnerSupportInboxCountProgress,
  LearnerSupportInboxCountQuery,
  LearnerSupportInboxQuery,
  MaterializePlanItemCommand,
  ScheduleSpacedRetestCommand,
  ScheduleReinforcementPracticeCommand,
  ScheduleReinforcementRetestCommand,
  ParentSupportOutboxProgress,
  ParentSupportOutboxQuery,
  ParentSharedFeedbackDeliveriesProgress,
  ParentSharedFeedbackDeliveriesQuery,
  ParentSupportOutcome,
  PlanItemMaterializationOutcome,
  ReplyParentSupportCommand,
  ReplyParentSupportByRefCommand,
  SendParentSupportCommand,
  SendTeacherTaskFeedbackCommand,
  TaskCompletionOutcome,
  TeacherTaskPublication,
  TeacherTaskFeedbackOutcome,
  TeacherTaskFollowUpProgress,
  TeacherTaskFollowUpQuery,
  TeacherTaskRecoveryProgress,
  TeacherTaskRecoveryQuery,
  TeacherTaskV2Outcome,
  TeacherTaskWorklistProgress,
  TeacherTaskWorklistQuery,
  SpacedRetestScheduleOutcome,
  ReinforcementCycleScheduleOutcome,
} from '../public/v1'
import { LearningCoreError } from '../public/v1'
import type { LearningAccess } from '../access/public/v1'
import type {
  ParentSupportProcessor,
  LearnerTaskReader,
  PlanItemMaterializationProcessor,
  SpacedRetestSchedulerProcessor,
  ReinforcementCycleSchedulerProcessor,
  TaskCompletionProcessor,
  TeacherTaskProcessor,
  TeacherTaskV2Processor,
} from './intervention-ports'
import { isCanonicalNumericLearningRef } from './canonical-learning-ref'
import { validateDependencyRefs } from './validate-learning-ref-result'
import { requireTeacherInterventionV2Mode } from '../teacher-task/implementation/teacher-intervention-v2-mode'

export class InterventionHandler implements Intervention {
  constructor(
    private readonly taskCompletion: TaskCompletionProcessor,
    private readonly access?: LearningAccess,
    private readonly parentSupport?: ParentSupportProcessor,
    private readonly taskReader?: LearnerTaskReader,
    private readonly teacherTasks?: TeacherTaskProcessor,
    private readonly planMaterialization?: PlanItemMaterializationProcessor,
    private readonly teacherTasksV2?: TeacherTaskV2Processor,
    private readonly spacedRetestScheduler?: SpacedRetestSchedulerProcessor,
    private readonly reinforcementCycleScheduler?: ReinforcementCycleSchedulerProcessor,
  ) {}

  async dispatch(command: CompleteTaskCommand): Promise<TaskCompletionOutcome>
  async dispatch(command: SendParentSupportCommand): Promise<ParentSupportOutcome>
  async dispatch(command: ReplyParentSupportCommand): Promise<ParentSupportOutcome>
  async dispatch(command: ReplyParentSupportByRefCommand): Promise<ParentSupportOutcome>
  async dispatch(command: AssignTaskCommand): Promise<TeacherTaskPublication>
  async dispatch(command: SendTeacherTaskFeedbackCommand): Promise<TeacherTaskFeedbackOutcome>
  async dispatch(command: CancelTeacherTaskPublicationCommand): Promise<Extract<TeacherTaskV2Outcome, { kind: 'teacher_task_publication_cancelled' }>>
  async dispatch(command: AddTeacherTaskPrivateNoteCommand): Promise<Extract<TeacherTaskV2Outcome, { kind: 'teacher_task_private_note_added' }>>
  async dispatch(command: AdvanceTeacherTaskFollowUpCommand): Promise<Extract<TeacherTaskV2Outcome, { kind: 'teacher_task_follow_up_advanced' }>>
  async dispatch(command: MaterializePlanItemCommand): Promise<PlanItemMaterializationOutcome>
  async dispatch(command: ScheduleSpacedRetestCommand): Promise<SpacedRetestScheduleOutcome>
  async dispatch(command: ScheduleReinforcementPracticeCommand): Promise<ReinforcementCycleScheduleOutcome>
  async dispatch(command: ScheduleReinforcementRetestCommand): Promise<ReinforcementCycleScheduleOutcome>
  async dispatch(command: InterventionCommand): Promise<InterventionOutcome>
  async dispatch(command: InterventionCommand): Promise<InterventionOutcome> {
    if (command.type === 'assign') return this.assignTask(command)
    if (command.type === 'send_teacher_task_feedback') return this.sendTeacherTaskFeedback(command)
    if (
      command.type === 'cancel_teacher_task_publication'
      || command.type === 'add_teacher_task_private_note'
      || command.type === 'submit_teacher_task_assessment'
      || command.type === 'submit_teacher_task_teachback'
      || command.type === 'submit_teacher_task_retest'
      || command.type === 'restart_teacher_task_follow_up'
    ) return this.dispatchTeacherTaskV2(command)
    if (command.type === 'send_parent_support') return this.sendParentSupport(command)
    if (command.type === 'reply_parent_support' || command.type === 'reply_parent_support_by_ref') return this.replyParentSupport(command)
    if (command.type === 'materialize_plan_item') return this.materializePlanItem(command)
    if (command.type === 'schedule_spaced_retest') return this.scheduleSpacedRetest(command)
    if (command.type === 'schedule_reinforcement_practice') return this.scheduleReinforcementPractice(command)
    if (command.type === 'schedule_reinforcement_retest') return this.scheduleReinforcementRetest(command)
    if (command.type === 'complete_task') return this.completeTask(command)
    throw new LearningCoreError('invalid_command', '不支持的干预命令')
  }

  async progress(query: LearnerSupportInboxQuery): Promise<LearnerSupportInboxProgress>
  async progress(query: LearnerSupportInboxCountQuery): Promise<LearnerSupportInboxCountProgress>
  async progress(query: ParentSupportOutboxQuery): Promise<ParentSupportOutboxProgress>
  async progress(query: LearnerTodayTasksQuery): Promise<LearnerTodayTasksProgress>
  async progress(query: import('../public/v1').TeacherTaskWorklistQueryV1): Promise<import('../public/v1').TeacherTaskWorklistProgressV1>
  async progress(query: import('../public/v1').TeacherTaskWorklistQueryV2): Promise<import('../public/v1').TeacherTaskWorklistProgressV2>
  async progress(query: TeacherTaskWorklistQuery): Promise<TeacherTaskWorklistProgress>
  async progress(query: TeacherTaskRecoveryQuery): Promise<TeacherTaskRecoveryProgress>
  async progress(query: AuthorizedTeacherTaskHistoryQuery): Promise<AuthorizedTeacherTaskHistoryProgress>
  async progress(query: TeacherTaskFollowUpQuery): Promise<TeacherTaskFollowUpProgress>
  async progress(query: ParentSharedFeedbackDeliveriesQuery): Promise<ParentSharedFeedbackDeliveriesProgress>
  async progress(query: AuthorizedTeacherTaskHistoryDetailQuery): Promise<AuthorizedTeacherTaskHistoryDetailProgress>
  async progress(query: InterventionProgressQuery): Promise<InterventionProgress>
  async progress(query: InterventionProgressQuery): Promise<InterventionProgress> {
    this.validateProgressContext(query)
    if (query.view === 'teacher_task_recovery') {
      requireTeacherInterventionV2Mode(query.actor.actorId)
      return this.requireTeacherTasksV2().recovery(query)
    }
    if (query.view === 'authorized_teacher_task_history') {
      requireTeacherInterventionV2Mode(query.actor.actorId)
      const capability = query.actor.role === 'parent' ? 'teacher_task.history.guardian' : 'teacher_task.history.self'
      await this.authorize(query.actor, query.learnerRef, capability, query.context)
      return this.requireTeacherTasksV2().history(query)
    }
    if (query.view === 'teacher_task_follow_up') {
      requireTeacherInterventionV2Mode(query.actor.actorId)
      await this.authorize(query.actor, query.actor.actorId, 'teacher_task.follow_up.self', query.context)
      return this.requireTeacherTasksV2().followUp(query)
    }
    if (query.view === 'parent_shared_feedback_deliveries') {
      requireTeacherInterventionV2Mode(query.actor.actorId)
      await this.authorize(query.actor, query.learnerRef, 'teacher_task.history.guardian', query.context)
      return this.requireTeacherTasksV2().parentSharedFeedbackDeliveries(query)
    }
    if (query.view === 'authorized_teacher_task_history_detail') {
      requireTeacherInterventionV2Mode(query.actor.actorId)
      const capability = query.actor.role === 'parent' ? 'teacher_task.history.guardian' : 'teacher_task.history.self'
      await this.authorize(query.actor, query.learnerRef, capability, query.context)
      return this.requireTeacherTasksV2().historyDetail(query)
    }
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
    if (query.view === 'learner_support_inbox' || query.view === 'learner_support_inbox_page' || query.view === 'learner_support_inbox_count') {
      if (query.actor.role !== 'student'
        || !isCanonicalNumericLearningRef(query.actor.actorId, 'student')) {
        throw new LearningCoreError('forbidden', '只有学生可以读取自己的家庭支持提醒')
      }
      await this.authorize(query.actor, query.actor.actorId, 'parent_support.reply', query.context)
      if (query.view === 'learner_support_inbox_count') return {
        view: query.view,
        learnerRef: query.actor.actorId,
        count: await parentSupport.countForLearner(query.actor.actorId),
      }
      if (query.view === 'learner_support_inbox') return {
        view: query.view,
        learnerRef: query.actor.actorId,
        reminders: await parentSupport.listForLearner(query.actor.actorId),
      }
      const after = query.cursor ? this.openSupportInboxCursor(query.cursor) : undefined
      const take = query.limit ?? 20
      if (!Number.isSafeInteger(take) || take < 1 || take > 20) throw new LearningCoreError('invalid_command', '家庭支持提醒分页参数无效')
      const reminders = await parentSupport.listForLearnerPage({ learnerRef: query.actor.actorId, after, take, status: query.status })
      return {
        view: query.view,
        learnerRef: query.actor.actorId,
        reminders,
        nextCursor: reminders.length === take ? this.supportInboxCursor(reminders.at(-1)!) : null,
        count: await parentSupport.countForLearner(query.actor.actorId),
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

  private async scheduleSpacedRetest(
    command: ScheduleSpacedRetestCommand,
  ): Promise<SpacedRetestScheduleOutcome> {
    if (
      command.actor.role !== 'student'
      || command.actor.actorId !== command.learnerRef
      || !isCanonicalNumericLearningRef(command.actor.actorId, 'student')
      || !isCanonicalNumericLearningRef(command.lessonRef, 'lesson')
      || !isCanonicalNumericLearningRef(command.microAssessmentRef, 'learning-evidence')
      || !isCanonicalNumericLearningRef(command.teachbackRef, 'learning-evidence')
      || command.microAssessmentRef === command.teachbackRef
      || command.knowledgePointRefs.length === 0
      || new Set(command.knowledgePointRefs).size !== command.knowledgePointRefs.length
      || !command.knowledgePointRefs.every(ref => isCanonicalNumericLearningRef(ref, 'knowledge-point'))
    ) {
      throw new LearningCoreError('invalid_command', '间隔复测调度命令无效')
    }
    this.validateCommandContext(command.context)
    return this.requireSpacedRetestScheduler().schedule(command)
  }

  private async scheduleReinforcementPractice(command: ScheduleReinforcementPracticeCommand): Promise<ReinforcementCycleScheduleOutcome> {
    this.validateReinforcement(command)
    return this.requireReinforcementCycleScheduler().schedulePractice(command)
  }

  private async scheduleReinforcementRetest(command: ScheduleReinforcementRetestCommand): Promise<ReinforcementCycleScheduleOutcome> {
    this.validateReinforcement(command)
    if (!isCanonicalNumericLearningRef(command.practiceTaskRef, 'daily-task') || !isCanonicalNumericLearningRef(command.practiceEvidenceRef, 'learning-evidence')) {
      throw new LearningCoreError('invalid_command', '强化复测调度命令无效')
    }
    return this.requireReinforcementCycleScheduler().scheduleRetest(command)
  }

  private validateReinforcement(command: ScheduleReinforcementPracticeCommand | ScheduleReinforcementRetestCommand): void {
    if (command.actor.role !== 'student' || command.actor.actorId !== command.learnerRef
      || !isCanonicalNumericLearningRef(command.learnerRef, 'student')
      || !isCanonicalNumericLearningRef(command.lessonRef, 'lesson')
      || !isCanonicalNumericLearningRef(command.knowledgePointRef, 'knowledge-point')
      || !/^question-selection:[a-f0-9]{40}$/.test(command.selectionRef)) {
      throw new LearningCoreError('invalid_command', '强化周期调度命令无效')
    }
    this.validateCommandContext(command.context)
  }

  private async sendTeacherTaskFeedback(
    command: SendTeacherTaskFeedbackCommand,
  ): Promise<TeacherTaskFeedbackOutcome> {
    this.validateTeacherTaskFeedback(command)
    return this.requireTeacherTasks().sendFeedback(command)
  }

  private async dispatchTeacherTaskV2(command: import('../public/v1').TeacherTaskV2Command): Promise<TeacherTaskV2Outcome> {
    requireTeacherInterventionV2Mode(command.actor.actorId)
    this.validateCommandContext(command.context)
    if (
      (command.type === 'submit_teacher_task_assessment'
        || command.type === 'submit_teacher_task_teachback'
        || command.type === 'submit_teacher_task_retest'
        || command.type === 'restart_teacher_task_follow_up')
      && (command.actor.role !== 'student'
        || !isCanonicalNumericLearningRef(command.actor.actorId, 'student')
        || !/^teacher-task-target:[A-Za-z0-9_-]{1,150}$/.test(command.targetRef)
        || !isCanonicalNumericLearningRef(command.knowledgePointRef, 'knowledge-point')
        || !Number.isSafeInteger(command.expectedStateVersion)
        || command.expectedStateVersion < 1)
    ) {
      throw new LearningCoreError('invalid_command', '教师任务跟进命令无效')
    }
    return this.requireTeacherTasksV2().dispatch(command)
  }

  private async completeTask(command: CompleteTaskCommand): Promise<TaskCompletionOutcome> {
    this.validate(command)
    const result = await this.taskCompletion.complete({
      learnerRef: command.actor.actorId,
      taskRef: command.taskRef,
      context: command.context,
      ...(command.managedCompletion ? { managedCompletion: command.managedCompletion } : {}),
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

  private async replyParentSupport(command: ReplyParentSupportCommand | ReplyParentSupportByRefCommand): Promise<ParentSupportOutcome> {
    this.validateReplyParentSupport(command)
    await this.authorize(command.actor, command.actor.actorId, 'parent_support.reply', command.context)
    const result = await this.requireParentSupport().reply({
      learnerRef: command.actor.actorId,
      supportRef: command.supportRef,
      reply: command.reply,
      ...(command.type === 'reply_parent_support_by_ref' ? { expectedStateVersion: command.expectedStateVersion } : {}),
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

  private validateReplyParentSupport(command: ReplyParentSupportCommand | ReplyParentSupportByRefCommand): void {
    if (
      command.actor.role !== 'student'
      || !isCanonicalNumericLearningRef(command.actor.actorId, 'student')
      || !isCanonicalNumericLearningRef(command.supportRef, 'learning-reminder')
      || !['知道了', '马上开始', '需要帮助'].includes(command.reply)
      || (command.type === 'reply_parent_support_by_ref' && (!Number.isSafeInteger(command.expectedStateVersion) || command.expectedStateVersion < 1))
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
    capability: 'parent_support.send' | 'parent_support.reply' | 'learner_tasks.read' | 'parent_task_summary.read' | 'teacher_task.follow_up.self' | 'teacher_task.history.self' | 'teacher_task.history.guardian',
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

  private supportInboxCursor(reminder: { supportRef: string; sentAt: string }): string {
    return Buffer.from(JSON.stringify({ v: 1, supportRef: reminder.supportRef, sentAt: reminder.sentAt })).toString('base64url')
  }

  private openSupportInboxCursor(value: string): { sentAt: string; supportId: number } {
    try {
      const decoded = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'))
      const matched = decoded?.v === 1 && typeof decoded.supportRef === 'string'
        ? /^learning-reminder:([1-9]\d*)$/.exec(decoded.supportRef)
        : null
      const supportId = Number(matched?.[1])
      if (!Number.isSafeInteger(supportId) || typeof decoded.sentAt !== 'string' || !Number.isFinite(Date.parse(decoded.sentAt))) throw new Error('invalid')
      return { supportId, sentAt: new Date(decoded.sentAt).toISOString() }
    } catch {
      throw new LearningCoreError('invalid_command', '家庭支持提醒游标无效')
    }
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

  private requireTeacherTasksV2(): TeacherTaskV2Processor {
    if (!this.teacherTasksV2) {
      throw new LearningCoreError('dependency_unavailable', '教师任务验证链模块暂时不可用')
    }
    return this.teacherTasksV2
  }

  private requirePlanMaterialization(): PlanItemMaterializationProcessor {
    if (!this.planMaterialization) {
      throw new LearningCoreError('dependency_unavailable', '计划项物化模块暂时不可用')
    }
    return this.planMaterialization
  }

  private requireSpacedRetestScheduler(): SpacedRetestSchedulerProcessor {
    if (!this.spacedRetestScheduler) {
      throw new LearningCoreError('dependency_unavailable', '间隔复测调度模块暂时不可用')
    }
    return this.spacedRetestScheduler
  }

  private requireReinforcementCycleScheduler(): ReinforcementCycleSchedulerProcessor {
    if (!this.reinforcementCycleScheduler) throw new LearningCoreError('dependency_unavailable', '强化周期任务服务暂不可用')
    return this.reinforcementCycleScheduler
  }

  private utcDayStart(occurredAt: string): string {
    const date = new Date(occurredAt)
    date.setUTCHours(0, 0, 0, 0)
    return date.toISOString()
  }

}

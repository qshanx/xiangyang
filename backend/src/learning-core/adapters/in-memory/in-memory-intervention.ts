import type {
  AssignTaskCommand,
  Intervention,
  InterventionCommand,
  InterventionOutcome,
  InterventionProgress,
  InterventionProgressQuery,
  LearnerSupportInboxProgress,
  LearnerSupportInboxCountProgress,
  LearnerSupportInboxCountQuery,
  LearnerSupportInboxQuery,
  LearnerTodayTask,
  LearnerTodayTasksProgress,
  LearnerTodayTasksQuery,
  ParentSupportOutboxProgress,
  ParentSupportOutboxQuery,
  ParentSupportOutcome,
  ParentSupportReminder,
  ParentSupportReply,
  ParentSupportShortcut,
  CompleteTaskCommand,
  MaterializePlanItemCommand,
  PlanItemMaterializationOutcome,
  TaskCompletionOutcome,
  ScheduleSpacedRetestCommand,
  SpacedRetestScheduleOutcome,
  ReinforcementCycleScheduleOutcome,
  ScheduleReinforcementPracticeCommand,
  ScheduleReinforcementRetestCommand,
  TeacherTaskPublication,
  SendTeacherTaskFeedbackCommand,
  TeacherTaskFeedbackOutcome,
  TeacherTaskWorklistProgress,
  TeacherTaskWorklistQuery,
} from '../../public/v1'
import type { LearningTaskType } from '../../evidence/public/v1'
import type { LearningAccess } from '../../access/public/v1'
import { LearningCoreError } from '../../public/v1'
import { InterventionHandler } from '../../implementation/intervention-handler'
import type {
  ParentSupportProcessor,
  ParentSupportReplyRequest,
  ParentSupportRequest,
  ParentSupportResult,
  PlanItemMaterializationProcessor,
  PlanItemMaterializationRequest,
  PlanItemMaterializationResult,
  TaskCompletionProcessor,
  TaskCompletionRequest,
  TaskCompletionResult,
  LearnerTaskReader,
  LearnerTodayTasksRequest,
  ReinforcementCycleSchedulerProcessor,
  SpacedRetestSchedulerProcessor,
} from '../../implementation/intervention-ports'

export type InMemoryLearningTask = {
  taskRef: string
  learnerRef: string
  taskType: LearningTaskType
  title?: string
  description?: string | null
  status?: 'pending' | 'completed' | 'skipped'
  completedAt?: string
  scheduledFor?: string
  sortOrder?: number
}

export type InMemoryGuardianBinding = {
  parentRef: string
  learnerRef: string
}

export type InMemoryInterventionOptions = {
  guardianBindings?: InMemoryGuardianBinding[]
  spacedRetestScheduler?: SpacedRetestSchedulerProcessor
  reinforcementCycleScheduler?: ReinforcementCycleSchedulerProcessor
}

type Completion = {
  taskRef: string
  result: TaskCompletionResult
}

class InMemoryTaskCompletionProcessor implements TaskCompletionProcessor {
  private readonly tasks: Map<string, InMemoryLearningTask>
  private readonly byIdempotencyKey = new Map<string, Completion>()
  private readonly byTaskRef = new Map<string, Completion>()
  private nextEvidenceId = 1

  constructor(tasks: Map<string, InMemoryLearningTask>) {
    this.tasks = tasks
  }

  async complete(request: TaskCompletionRequest): Promise<TaskCompletionResult> {
    const byKey = this.byIdempotencyKey.get(request.context.idempotencyKey)
    if (byKey) {
      if (byKey.taskRef !== request.taskRef) {
        throw new LearningCoreError('idempotency_conflict', '任务完成幂等键与已有记录冲突')
      }
      return byKey.result
    }
    const existing = this.byTaskRef.get(request.taskRef)
    if (existing) {
      this.byIdempotencyKey.set(request.context.idempotencyKey, existing)
      return existing.result
    }

    const task = this.tasks.get(request.taskRef)
    if (!task || task.learnerRef !== request.learnerRef) {
      throw new LearningCoreError('not_found', '学习任务不存在')
    }
    if (task.status === 'skipped') {
      throw new LearningCoreError('invalid_state', '当前任务状态不允许完成')
    }
    const completedAt = task.completedAt || request.context.occurredAt
    task.status = 'completed'
    task.completedAt = completedAt
    const completion: Completion = {
      taskRef: request.taskRef,
      result: {
        stateVersion: 1,
        completedAt,
        taskType: task.taskType,
        evidenceRefs: [`learning-evidence:${this.nextEvidenceId++}`],
        correlationId: request.context.correlationId,
      },
    }
    this.byTaskRef.set(request.taskRef, completion)
    this.byIdempotencyKey.set(request.context.idempotencyKey, completion)
    return completion.result
  }
}

class InMemoryLearnerTaskReader implements LearnerTaskReader {
  constructor(private readonly tasks: Map<string, InMemoryLearningTask>) {}

  async listToday(request: LearnerTodayTasksRequest): Promise<LearnerTodayTask[]> {
    return [...this.tasks.values()]
      .filter(task => task.learnerRef === request.learnerRef && task.scheduledFor === request.scheduledFor)
      .sort((left, right) => (
        (left.status || 'pending').localeCompare(right.status || 'pending')
        || (left.sortOrder || 0) - (right.sortOrder || 0)
        || left.taskRef.localeCompare(right.taskRef)
      ))
      .map(task => ({
        taskRef: task.taskRef,
        taskType: task.taskType,
        title: task.title || task.taskRef,
        description: task.description || null,
        status: task.status || 'pending',
        scheduledFor: task.scheduledFor!,
      }))
  }
}

class InMemoryPlanItemMaterializationProcessor implements PlanItemMaterializationProcessor {
  private readonly bySource = new Map<string, PlanItemMaterializationResult & { fingerprint: string }>()
  private nextTaskId = 900000

  constructor(private readonly tasks: Map<string, InMemoryLearningTask>) {}

  async materialize(
    request: PlanItemMaterializationRequest,
  ): Promise<PlanItemMaterializationResult> {
    const fingerprint = JSON.stringify({
      taskType: request.taskType,
      title: request.title,
      description: request.description ?? null,
      scheduledFor: request.scheduledFor,
    })
    const existing = this.bySource.get(request.planSourceRef)
    if (existing) {
      if (existing.fingerprint !== fingerprint) {
        throw new LearningCoreError('idempotency_conflict', '计划项物化来源与已有任务冲突')
      }
      return { ...existing, created: false }
    }
    const taskRef = `daily-task:${this.nextTaskId++}`
    this.tasks.set(taskRef, {
      taskRef,
      learnerRef: request.learnerRef,
      taskType: request.taskType,
      title: request.title,
      description: request.description,
      status: 'pending',
      scheduledFor: request.scheduledFor,
    })
    const result: PlanItemMaterializationResult & { fingerprint: string } = {
      taskRef,
      correlationId: request.context.correlationId,
      stateVersion: 1,
      created: true,
      fingerprint,
    }
    this.bySource.set(request.planSourceRef, result)
    const { fingerprint: _omit, ...publicResult } = result
    return publicResult
  }
}

type InMemorySupport = ParentSupportReminder & {
  idempotencyKey: string
  inputKey: string
  replyIdempotencyKey?: string
  replyInputKey?: string
  correlationId: string
  stateVersion: number
}

class InMemoryParentSupportProcessor implements ParentSupportProcessor {
  private readonly supports = new Map<string, InMemorySupport>()
  private readonly byTaskRef = new Map<string, string>()
  private readonly bySendIdempotencyKey = new Map<string, string>()
  private readonly byReplyIdempotencyKey = new Map<string, string>()
  private nextSupportId = 1

  constructor(private readonly tasks: Map<string, InMemoryLearningTask>) {}

  async send(request: ParentSupportRequest): Promise<ParentSupportResult> {
    const inputKey = JSON.stringify({
      parentRef: request.parentRef,
      learnerRef: request.learnerRef,
      taskRef: request.taskRef,
      shortcut: request.shortcut,
      message: request.message,
    })
    const replayRef = this.bySendIdempotencyKey.get(request.context.idempotencyKey)
    if (replayRef) return this.replaySend(replayRef, inputKey)
    if (this.byTaskRef.has(request.taskRef)) {
      throw new LearningCoreError('invalid_state', '该学习任务已经收到过家庭支持提醒')
    }
    const task = this.tasks.get(request.taskRef)
    if (!task || task.learnerRef !== request.learnerRef) {
      throw new LearningCoreError('not_found', '学习任务不存在')
    }
    if (task.status !== 'pending') {
      throw new LearningCoreError('invalid_state', '当前任务状态不允许发送家庭支持提醒')
    }
    const supportRef = `learning-reminder:${this.nextSupportId++}`
    const support: InMemorySupport = {
      supportRef,
      parentRef: request.parentRef,
      learnerRef: request.learnerRef,
      taskRef: request.taskRef,
      taskTitle: task.title || request.taskRef,
      shortcut: request.shortcut,
      message: request.message,
      status: 'sent',
      sentAt: request.context.occurredAt,
      repliedAt: null,
      reply: null,
      idempotencyKey: request.context.idempotencyKey,
      inputKey,
      correlationId: request.context.correlationId,
      stateVersion: 1,
    }
    this.supports.set(supportRef, support)
    this.byTaskRef.set(request.taskRef, supportRef)
    this.bySendIdempotencyKey.set(request.context.idempotencyKey, supportRef)
    return this.toResult(support)
  }

  async reply(request: ParentSupportReplyRequest): Promise<ParentSupportResult> {
    const inputKey = JSON.stringify({
      learnerRef: request.learnerRef,
      supportRef: request.supportRef,
      reply: request.reply,
      ...(request.expectedStateVersion === undefined ? {} : { expectedStateVersion: request.expectedStateVersion }),
    })
    const replayRef = this.byReplyIdempotencyKey.get(request.context.idempotencyKey)
    if (replayRef) return this.replayReply(replayRef, inputKey)
    const support = this.supports.get(request.supportRef)
    if (!support || support.learnerRef !== request.learnerRef) {
      throw new LearningCoreError('not_found', '家庭支持提醒不存在')
    }
    if (support.status !== 'sent') {
      throw new LearningCoreError('invalid_state', '该家庭支持提醒已经回复')
    }
    if (request.expectedStateVersion !== undefined && support.stateVersion !== request.expectedStateVersion) throw new LearningCoreError('invalid_state', '家庭支持提醒版本已变化')
    support.status = 'replied'
    support.reply = request.reply
    support.repliedAt = request.context.occurredAt
    support.replyIdempotencyKey = request.context.idempotencyKey
    support.replyInputKey = inputKey
    support.stateVersion += 1
    this.byReplyIdempotencyKey.set(request.context.idempotencyKey, support.supportRef)
    return this.toResult(support)
  }

  async listForLearner(learnerRef: string): Promise<ParentSupportReminder[]> {
    return this.list(item => item.learnerRef === learnerRef)
  }

  async listForLearnerPage(input: { learnerRef: string; after?: { sentAt: string; supportId: number }; take: number; status?: 'requires_response' | 'resolved' }): Promise<ParentSupportReminder[]> {
    return this.list(item => item.learnerRef === input.learnerRef)
      .filter(item => !input.after || item.sentAt < input.after.sentAt || (item.sentAt === input.after.sentAt && Number(item.supportRef.slice('learning-reminder:'.length)) > input.after.supportId))
      .filter(item => !input.status || (input.status === 'requires_response' ? item.status === 'sent' : item.status === 'replied'))
      .slice(0, input.take)
  }

  async countForLearner(learnerRef: string): Promise<{ requiresResponse: number; resolved: number }> {
    const items = await this.listForLearner(learnerRef)
    return { requiresResponse: items.filter(item => item.status === 'sent').length, resolved: items.filter(item => item.status === 'replied').length }
  }

  async listForParent(parentRef: string, learnerRefs: string[]): Promise<ParentSupportReminder[]> {
    const allowedLearners = new Set(learnerRefs)
    return this.list(item => item.parentRef === parentRef && allowedLearners.has(item.learnerRef))
  }

  private replaySend(supportRef: string, inputKey: string): ParentSupportResult {
    const support = this.supports.get(supportRef)
    if (!support || support.inputKey !== inputKey) {
      throw new LearningCoreError('idempotency_conflict', '家庭支持提醒幂等键与已有记录冲突')
    }
    return this.toResult(support)
  }

  private replayReply(supportRef: string, inputKey: string): ParentSupportResult {
    const support = this.supports.get(supportRef)
    if (!support || support.replyInputKey !== inputKey) {
      throw new LearningCoreError('idempotency_conflict', '家庭支持回复幂等键与已有记录冲突')
    }
    return this.toResult(support)
  }

  private list(filter: (support: InMemorySupport) => boolean): ParentSupportReminder[] {
    return [...this.supports.values()]
      .filter(filter)
      .sort((left, right) => right.sentAt.localeCompare(left.sentAt) || left.supportRef.localeCompare(right.supportRef))
      .map(({
        supportRef,
        parentRef,
        learnerRef,
        taskRef,
        taskTitle,
        correlationId,
        shortcut,
        message,
        status,
        sentAt,
        repliedAt,
        reply,
      }) => ({
        supportRef,
        parentRef,
        learnerRef,
        taskRef,
        taskTitle,
        correlationId,
        shortcut,
        message,
        status,
        sentAt,
        repliedAt,
        reply,
      }))
  }

  private toResult(support: InMemorySupport): ParentSupportResult {
    return {
      supportRef: support.supportRef,
      learnerRef: support.learnerRef,
      taskRef: support.taskRef,
      status: support.status,
      correlationId: support.correlationId,
      stateVersion: support.stateVersion,
      ...(support.status === 'sent'
        ? { sentAt: support.sentAt }
        : { repliedAt: support.repliedAt || undefined, reply: support.reply || undefined }),
    }
  }
}

function inMemoryAccess(bindings: InMemoryGuardianBinding[]): LearningAccess {
  const isBound = (parentRef: string, learnerRef: string) => (
    bindings.some(binding => binding.parentRef === parentRef && binding.learnerRef === learnerRef)
  )
  return {
    authorize: async query => {
      const allowed = (
        query.capability === 'parent_support.send'
        && query.actor.role === 'parent'
        && isBound(query.actor.actorId, query.learnerRef)
      ) || (
        query.capability === 'parent_support.reply'
        && query.actor.role === 'student'
        && query.actor.actorId === query.learnerRef
      ) || (
        query.capability === 'learner_tasks.read'
        && query.actor.role === 'student'
        && query.actor.actorId === query.learnerRef
      )
      if (!allowed) {
        return {
          decision: 'deny',
          reason: 'not_authorized',
          capability: query.capability,
          learnerRef: query.learnerRef,
          auditRef: 'learning-access-audit:deny',
        }
      }
      if (query.actor.role === 'parent') {
        return {
          decision: 'allow',
          reason: 'guardian_binding',
          accessMode: 'guardian_binding',
          capability: query.capability,
          parentRef: query.actor.actorId,
          learnerRef: query.learnerRef,
          projectionScope: 'guardian_summary',
          auditRef: 'learning-access-audit:allow',
        }
      }
      return {
        decision: 'allow',
        reason: 'self',
        capability: query.capability,
        learnerRef: query.learnerRef,
        projectionScope: 'learner_full',
        auditRef: 'learning-access-audit:allow',
      }
    },
    listBoundLearners: async query => ({
      learners: bindings
        .filter(binding => binding.parentRef === query.actor.actorId)
        .map(binding => ({
          learnerRef: binding.learnerRef,
          displayName: binding.learnerRef,
          accessMode: 'guardian_binding',
        })),
      auditRef: 'learning-access-audit:list',
    }),
    listAuthorizedLearners: async () => ({ learners: [], auditRef: 'learning-access-audit:list' }),
    listAuthorizedClasses: async () => ({ classes: [], auditRef: 'learning-access-audit:list' }),
    listGuardianRelationManagement: async () => { throw new LearningCoreError('dependency_unavailable', 'In-memory relation management is not configured') },
    unbindGuardianRelation: async () => { throw new LearningCoreError('dependency_unavailable', 'In-memory relation management is not configured') },
    changeRelation: async () => {
      throw new LearningCoreError('dependency_unavailable', 'In-memory relation changes are not configured')
    },
  }
}

export class InMemoryIntervention implements Intervention {
  private readonly handler: InterventionHandler

  constructor(
    tasks: InMemoryLearningTask[] = [],
    options: InMemoryInterventionOptions = {},
  ) {
    const taskMap = new Map(tasks.map(task => [task.taskRef, { status: 'pending' as const, ...task }]))
    this.handler = new InterventionHandler(
      new InMemoryTaskCompletionProcessor(taskMap),
      inMemoryAccess(options.guardianBindings || []),
      new InMemoryParentSupportProcessor(taskMap),
      new InMemoryLearnerTaskReader(taskMap),
      undefined,
      new InMemoryPlanItemMaterializationProcessor(taskMap),
      undefined,
      options.spacedRetestScheduler,
      options.reinforcementCycleScheduler,
    )
  }

  async dispatch(command: CompleteTaskCommand): Promise<TaskCompletionOutcome>
  async dispatch(command: import('../../public/v1').SendParentSupportCommand): Promise<ParentSupportOutcome>
  async dispatch(command: import('../../public/v1').ReplyParentSupportCommand): Promise<ParentSupportOutcome>
  async dispatch(command: import('../../public/v1').ReplyParentSupportByRefCommand): Promise<ParentSupportOutcome>
  async dispatch(command: AssignTaskCommand): Promise<TeacherTaskPublication>
  async dispatch(command: SendTeacherTaskFeedbackCommand): Promise<TeacherTaskFeedbackOutcome>
  async dispatch(command: import('../../public/v1').CancelTeacherTaskPublicationCommand): Promise<Extract<import('../../public/v1').TeacherTaskV2Outcome, { kind: 'teacher_task_publication_cancelled' }>>
  async dispatch(command: import('../../public/v1').AddTeacherTaskPrivateNoteCommand): Promise<Extract<import('../../public/v1').TeacherTaskV2Outcome, { kind: 'teacher_task_private_note_added' }>>
  async dispatch(command: import('../../public/v1').AdvanceTeacherTaskFollowUpCommand): Promise<Extract<import('../../public/v1').TeacherTaskV2Outcome, { kind: 'teacher_task_follow_up_advanced' }>>
  async dispatch(command: MaterializePlanItemCommand): Promise<PlanItemMaterializationOutcome>
  async dispatch(command: ScheduleSpacedRetestCommand): Promise<SpacedRetestScheduleOutcome>
  async dispatch(command: ScheduleReinforcementPracticeCommand): Promise<ReinforcementCycleScheduleOutcome>
  async dispatch(command: ScheduleReinforcementRetestCommand): Promise<ReinforcementCycleScheduleOutcome>
  async dispatch(command: InterventionCommand): Promise<InterventionOutcome>
  async dispatch(command: InterventionCommand): Promise<InterventionOutcome> {
    return this.handler.dispatch(command)
  }

  async progress(query: LearnerSupportInboxQuery): Promise<LearnerSupportInboxProgress>
  async progress(query: LearnerSupportInboxCountQuery): Promise<LearnerSupportInboxCountProgress>
  async progress(query: ParentSupportOutboxQuery): Promise<ParentSupportOutboxProgress>
  async progress(query: LearnerTodayTasksQuery): Promise<LearnerTodayTasksProgress>
  async progress(query: import('../../public/v1').TeacherTaskWorklistQueryV1): Promise<import('../../public/v1').TeacherTaskWorklistProgressV1>
  async progress(query: import('../../public/v1').TeacherTaskWorklistQueryV2): Promise<import('../../public/v1').TeacherTaskWorklistProgressV2>
  async progress(query: TeacherTaskWorklistQuery): Promise<TeacherTaskWorklistProgress>
  async progress(query: import('../../public/v1').TeacherTaskRecoveryQuery): Promise<import('../../public/v1').TeacherTaskRecoveryProgress>
  async progress(query: import('../../public/v1').AuthorizedTeacherTaskHistoryQuery): Promise<import('../../public/v1').AuthorizedTeacherTaskHistoryProgress>
  async progress(query: import('../../public/v1').TeacherTaskFollowUpQuery): Promise<import('../../public/v1').TeacherTaskFollowUpProgress>
  async progress(query: import('../../public/v1').ParentSharedFeedbackDeliveriesQuery): Promise<import('../../public/v1').ParentSharedFeedbackDeliveriesProgress>
  async progress(query: import('../../public/v1').AuthorizedTeacherTaskHistoryDetailQuery): Promise<import('../../public/v1').AuthorizedTeacherTaskHistoryDetailProgress>
  async progress(query: InterventionProgressQuery): Promise<InterventionProgress>
  async progress(query: InterventionProgressQuery): Promise<InterventionProgress> {
    return this.handler.progress(query)
  }
}

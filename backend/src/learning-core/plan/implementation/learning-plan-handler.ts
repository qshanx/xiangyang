import { createHash } from 'node:crypto'
import type {
  ActorContext,
  CommandContext,
  CommitPlanItemCommand,
  CommitPlanItemOutcome,
  FamilyAgreementOutcome,
  GuardianActionCandidatesProjection,
  GuardianActionCandidatesQuery,
  Intervention,
  LearnerFamilyAgreementsProjection,
  LearnerFamilyAgreementsQuery,
  LearnerTodayPlanProjection,
  LearnerTodayPlanQuery,
  LearningPlan,
  LearningPlanCommand,
  LearningPlanOutcome,
  LearningPlanProjection,
  LearningPlanQuery,
  ProposeFamilyAgreementCommand,
  RespondFamilyAgreementCommand,
  TodayPlanItem,
} from '../../public/v1'
import { LearningCoreError } from '../../public/v1'
import type { LearningAccess, LearningAccessContext } from '../../access/public/v1'
import type { LearningEvidenceRecordedEvent } from '../../events/public/v1'
import type { LearningTaskType } from '../../evidence/public/v1'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import {
  localDateInTimezone,
  localDayBoundsUtc,
  resolveLearningTimezone,
} from './local-learning-date'
import {
  prioritizeCandidates,
  samePlanItems,
  type PlanCandidate,
} from './plan-priority'
import type {
  LearningPlanStore,
  PlanCandidateSource,
  StoredFamilyAgreement,
  StoredPlanItem,
  StoredPlanVersion,
} from './learning-plan-ports'
import type { LearningPlanChangeReason } from '../public/v1'

type DayContext = {
  timezone: string
  localDate: string
  dayStartAt: string
  dayEndAt: string
  now: string
}

export class LearningPlanHandler implements LearningPlan {
  constructor(
    private readonly store: LearningPlanStore,
    private readonly candidateSources: PlanCandidateSource[],
    private readonly intervention?: Intervention,
    private readonly access?: LearningAccess,
  ) {}

  async read(query: LearnerTodayPlanQuery): Promise<LearnerTodayPlanProjection>
  async read(query: GuardianActionCandidatesQuery): Promise<GuardianActionCandidatesProjection>
  async read(query: LearnerFamilyAgreementsQuery): Promise<LearnerFamilyAgreementsProjection>
  async read(query: LearningPlanQuery): Promise<LearningPlanProjection>
  async read(query: LearningPlanQuery): Promise<LearningPlanProjection> {
    this.validateQueryContext(query.context)
    if (query.view === 'learner_today_plan') return this.readTodayPlan(query)
    if (query.view === 'guardian_action_candidates') return this.readGuardianCandidates(query)
    return this.readFamilyAgreements(query)
  }

  async dispatch(command: CommitPlanItemCommand): Promise<CommitPlanItemOutcome>
  async dispatch(command: ProposeFamilyAgreementCommand): Promise<FamilyAgreementOutcome>
  async dispatch(command: RespondFamilyAgreementCommand): Promise<FamilyAgreementOutcome>
  async dispatch(command: LearningPlanCommand): Promise<LearningPlanOutcome>
  async dispatch(command: LearningPlanCommand): Promise<LearningPlanOutcome> {
    if (command.type === 'commit_plan_item') return this.commitPlanItem(command)
    if (command.type === 'propose_family_agreement') return this.proposeFamilyAgreement(command)
    return this.respondFamilyAgreement(command)
  }

  /**
   * 事件驱动的幂等重排：主项完成或新教师任务到来时生成带原因的下一版本；
   * 计划内容无变化时不产生新版本（至少一次交付的重放安全）。
   */
  async handleEvidenceRecorded(event: LearningEvidenceRecordedEvent): Promise<void> {
    const { learnerRef, behaviorType, source } = event.payload
    if (!isCanonicalNumericLearningRef(learnerRef, 'student')) return
    const day = this.dayContext(event.occurredAt)
    if (behaviorType === 'task_completed') {
      const current = await this.store.readCurrentVersion({ learnerRef, localDate: day.localDate })
      const main = current?.items.find(item => item.role === 'main')
      if (main?.taskRef && main.taskRef === source.ref) {
        await this.replan(learnerRef, day, 'main_item_completed')
      }
      return
    }
    if (behaviorType === 'teacher_task_assigned') {
      await this.replan(learnerRef, day, 'urgent_teacher_task')
    }
  }

  private async readTodayPlan(query: LearnerTodayPlanQuery): Promise<LearnerTodayPlanProjection> {
    const learnerRef = this.requireStudentActor(query.actor)
    const day = this.dayContext(query.context.occurredAt)
    const current = await this.store.readCurrentVersion({ learnerRef, localDate: day.localDate })
    const version = current || await this.store.createNextVersion({
      learnerRef,
      localDate: day.localDate,
      timezone: day.timezone,
      changeReason: 'initial',
      items: await this.collectPrioritized(learnerRef, day),
    })
    return this.toTodayPlanProjection(version)
  }

  private async readGuardianCandidates(
    query: GuardianActionCandidatesQuery,
  ): Promise<GuardianActionCandidatesProjection> {
    if (query.actor.role !== 'parent'
      || !isCanonicalNumericLearningRef(query.actor.actorId, 'parent')
      || !isCanonicalNumericLearningRef(query.learnerRef, 'student')) {
      throw new LearningCoreError('forbidden', '只有已绑定家长可以读取行动候选')
    }
    await this.authorizeGuardian(query.actor, query.learnerRef, query.context)
    const day = this.dayContext(query.context.occurredAt)
    const candidates = await this.collectCandidates(query.learnerRef, day)
    return {
      view: 'guardian_action_candidates',
      learnerRef: query.learnerRef,
      candidates: candidates
        .filter(candidate => candidate.sourceType !== 'family_agreement'
          && candidate.sourceType !== 'student_choice')
        .map(candidate => ({
          itemRef: candidate.candidateKey,
          candidateKey: candidate.candidateKey,
          sourceType: candidate.sourceType,
          title: candidate.title,
          description: candidate.description,
          scheduledFor: candidate.scheduledFor,
        })),
    }
  }

  private async readFamilyAgreements(
    query: LearnerFamilyAgreementsQuery,
  ): Promise<LearnerFamilyAgreementsProjection> {
    const learnerRef = this.requireStudentActor(query.actor)
    await this.invalidateStaleProposals(learnerRef, query.context.occurredAt)
    const agreements = await this.store.listAgreements(learnerRef)
    return {
      view: 'learner_family_agreements',
      learnerRef,
      agreements: agreements.map(agreement => this.toAgreementView(agreement)),
    }
  }

  private async commitPlanItem(command: CommitPlanItemCommand): Promise<CommitPlanItemOutcome> {
    const learnerRef = this.requireStudentActor(command.actor)
    if (!isCanonicalNumericLearningRef(command.itemRef, 'plan-item')) {
      throw new LearningCoreError('invalid_command', '计划项引用格式错误')
    }
    this.validateCommandContext(command.context)
    if (command.scheduledFor !== undefined && !this.isValidIso(command.scheduledFor)) {
      throw new LearningCoreError('invalid_command', '计划时间无效')
    }
    const day = this.dayContext(command.context.occurredAt)
    const found = await this.store.readItem(command.itemRef)
    if (!found || found.version.learnerRef !== learnerRef) {
      throw new LearningCoreError('not_found', '计划项不存在')
    }
    const current = await this.store.readCurrentVersion({ learnerRef, localDate: day.localDate })
    if (!current
      || found.version.localDate !== day.localDate
      || found.version.planRef !== current.planRef) {
      throw new LearningCoreError('invalid_state', '计划项不属于今日当前计划')
    }
    const { item } = found
    if (item.taskRef) {
      return {
        kind: 'commit_plan_item',
        itemRef: command.itemRef,
        taskRef: item.taskRef,
        planRef: current.planRef,
        version: current.version,
        correlationId: command.context.correlationId,
        replayed: true,
      }
    }
    const intervention = this.requireIntervention()
    const outcome = await intervention.dispatch({
      type: 'materialize_plan_item',
      actor: command.actor,
      context: command.context,
      learnerRef,
      planSourceRef: command.itemRef,
      taskType: taskTypeForSource(item.sourceType),
      title: item.title,
      ...(item.description !== null ? { description: item.description } : {}),
      scheduledFor: command.scheduledFor || day.dayStartAt,
    })
    await this.store.markItemMaterialized(command.itemRef, outcome.taskRef)
    const next = await this.replan(learnerRef, day, 'student_commit')
    return {
      kind: 'commit_plan_item',
      itemRef: command.itemRef,
      taskRef: outcome.taskRef,
      planRef: (next || current).planRef,
      version: (next || current).version,
      correlationId: command.context.correlationId,
      replayed: !outcome.created,
    }
  }

  private async proposeFamilyAgreement(
    command: ProposeFamilyAgreementCommand,
  ): Promise<FamilyAgreementOutcome> {
    if (command.actor.role !== 'parent'
      || !isCanonicalNumericLearningRef(command.actor.actorId, 'parent')
      || !isCanonicalNumericLearningRef(command.learnerRef, 'student')) {
      throw new LearningCoreError('forbidden', '只有已绑定家长可以提议家庭约定')
    }
    if (!command.itemRef.trim() || !this.isValidIso(command.proposedFor)) {
      throw new LearningCoreError('invalid_command', '家庭约定提议命令无效')
    }
    this.validateCommandContext(command.context)
    await this.authorizeGuardian(command.actor, command.learnerRef, command.context)
    const day = this.dayContext(command.context.occurredAt)
    const candidates = await this.collectCandidates(command.learnerRef, day)
    const candidate = candidates.find(entry => entry.candidateKey === command.itemRef
      && entry.sourceType !== 'family_agreement'
      && entry.sourceType !== 'student_choice')
    if (!candidate) {
      throw new LearningCoreError('invalid_command', '家庭约定只能引用当前有效的行动候选')
    }
    const fingerprint = this.agreementFingerprint(command)
    const existing = await this.store.findAgreementByIdempotencyKey(
      command.learnerRef,
      command.context.idempotencyKey,
    )
    if (existing) {
      return this.replayAgreement(existing, fingerprint, command.context.correlationId)
    }
    const agreement = await this.store.createAgreement({
      parentRef: command.actor.actorId,
      learnerRef: command.learnerRef,
      candidateKey: candidate.candidateKey,
      snapshot: {
        sourceType: candidate.sourceType,
        title: candidate.title,
        description: candidate.description,
        action: candidate.action,
        ...(candidate.existingTaskRef ? { existingTaskRef: candidate.existingTaskRef } : {}),
      },
      proposedFor: command.proposedFor,
      proposedAt: command.context.occurredAt,
      idempotencyKey: command.context.idempotencyKey,
      commandFingerprint: fingerprint,
    })
    return this.toAgreementOutcome(agreement, command.context.correlationId, false)
  }

  private async respondFamilyAgreement(
    command: RespondFamilyAgreementCommand,
  ): Promise<FamilyAgreementOutcome> {
    const learnerRef = this.requireStudentActor(command.actor)
    if (!isCanonicalNumericLearningRef(command.agreementRef, 'family-agreement')
      || !['confirm', 'reschedule', 'reject'].includes(command.decision)
      || (command.decision === 'reschedule' && !this.isValidIso(command.scheduledFor || ''))) {
      throw new LearningCoreError('invalid_command', '家庭约定回应命令无效')
    }
    this.validateCommandContext(command.context)
    const agreement = await this.store.readAgreement(command.agreementRef)
    if (!agreement || agreement.learnerRef !== learnerRef) {
      throw new LearningCoreError('not_found', '家庭约定不存在')
    }
    if (agreement.status !== 'proposed') {
      return this.replayResponse(agreement, command)
    }

    const day = this.dayContext(command.context.occurredAt)
    const candidates = await this.collectCandidates(learnerRef, day)
    const candidateLive = candidates.some(entry => entry.candidateKey === agreement.candidateKey)
    if (!candidateLive) {
      // 候选在确认前已完成或失效：约定进入 invalidated，必须重选，不自动替换。
      const invalidated = await this.store.transitionAgreement({
        agreementRef: agreement.agreementRef,
        toStatus: 'invalidated',
        confirmedFor: null,
        statusChangedAt: command.context.occurredAt,
        confirmedAt: null,
      })
      return this.toAgreementOutcome(
        invalidated || { ...agreement, status: 'invalidated' as const },
        command.context.correlationId,
        false,
      )
    }

    if (command.decision === 'reject') {
      const rejected = await this.store.transitionAgreement({
        agreementRef: agreement.agreementRef,
        toStatus: 'rejected',
        confirmedFor: null,
        statusChangedAt: command.context.occurredAt,
        confirmedAt: null,
      })
      if (!rejected) return this.resolveRespondRace(agreement, command)
      return this.toAgreementOutcome(rejected, command.context.correlationId, false)
    }

    const confirmedFor = command.decision === 'confirm'
      ? agreement.proposedFor
      : command.scheduledFor!
    const confirmed = await this.store.transitionAgreement({
      agreementRef: agreement.agreementRef,
      toStatus: 'confirmed',
      confirmedFor,
      statusChangedAt: command.context.occurredAt,
      confirmedAt: command.context.occurredAt,
    })
    if (!confirmed) return this.resolveRespondRace(agreement, command)
    const taskRef = await this.ensureAgreementTask(confirmed, confirmedFor, command)
    await this.replan(learnerRef, day, 'family_agreement_confirmed')
    return this.toAgreementOutcome(confirmed, command.context.correlationId, false, taskRef)
  }

  /** 已确认约定的物化补偿：重放或先前依赖失败时按同一来源幂等补齐任务。 */
  private async ensureAgreementTask(
    agreement: StoredFamilyAgreement,
    confirmedFor: string,
    command: RespondFamilyAgreementCommand,
  ): Promise<string> {
    if (agreement.materializedTaskRef) return agreement.materializedTaskRef
    if (agreement.snapshot.existingTaskRef) {
      await this.store.markAgreementMaterialized(
        agreement.agreementRef,
        agreement.snapshot.existingTaskRef,
      )
      return agreement.snapshot.existingTaskRef
    }
    const intervention = this.requireIntervention()
    const timezone = resolveLearningTimezone()
    const confirmedLocalDate = localDateInTimezone(new Date(confirmedFor), timezone)
    const taskDate = localDayBoundsUtc(confirmedLocalDate, timezone).start.toISOString()
    const outcome = await intervention.dispatch({
      type: 'materialize_plan_item',
      actor: command.actor,
      context: command.context,
      learnerRef: agreement.learnerRef,
      planSourceRef: agreement.agreementRef,
      taskType: taskTypeForSource(agreement.snapshot.sourceType),
      title: agreement.snapshot.title,
      ...(agreement.snapshot.description !== null
        ? { description: agreement.snapshot.description }
        : {}),
      scheduledFor: taskDate,
    })
    await this.store.markAgreementMaterialized(agreement.agreementRef, outcome.taskRef)
    return outcome.taskRef
  }

  private async replayResponse(
    agreement: StoredFamilyAgreement,
    command: RespondFamilyAgreementCommand,
  ): Promise<FamilyAgreementOutcome> {
    if (agreement.status === 'confirmed') {
      const expectedFor = command.decision === 'confirm'
        ? agreement.proposedFor
        : command.scheduledFor
      if ((command.decision === 'confirm' || command.decision === 'reschedule')
        && agreement.confirmedFor === expectedFor) {
        const taskRef = await this.ensureAgreementTask(agreement, agreement.confirmedFor!, command)
        return this.toAgreementOutcome(agreement, command.context.correlationId, true, taskRef)
      }
    }
    if (agreement.status === 'rejected' && command.decision === 'reject') {
      return this.toAgreementOutcome(agreement, command.context.correlationId, true)
    }
    if (agreement.status === 'invalidated') {
      throw new LearningCoreError('invalid_state', '约定候选已失效，需要家长重新选择')
    }
    throw new LearningCoreError('invalid_state', '该家庭约定已经处理')
  }

  private async resolveRespondRace(
    agreement: StoredFamilyAgreement,
    command: RespondFamilyAgreementCommand,
  ): Promise<FamilyAgreementOutcome> {
    const current = await this.store.readAgreement(agreement.agreementRef)
    if (!current) throw new LearningCoreError('not_found', '家庭约定不存在')
    return this.replayResponse(current, command)
  }

  /** 读取约定列表前，把候选已失效的 proposed 约定惰性迁移为 invalidated。 */
  private async invalidateStaleProposals(learnerRef: string, occurredAt: string): Promise<void> {
    const agreements = await this.store.listAgreements(learnerRef)
    const proposed = agreements.filter(agreement => agreement.status === 'proposed')
    if (proposed.length === 0) return
    const day = this.dayContext(occurredAt)
    const candidates = await this.collectCandidates(learnerRef, day)
    const liveKeys = new Set(candidates.map(candidate => candidate.candidateKey))
    for (const agreement of proposed) {
      if (!liveKeys.has(agreement.candidateKey)) {
        await this.store.transitionAgreement({
          agreementRef: agreement.agreementRef,
          toStatus: 'invalidated',
          confirmedFor: null,
          statusChangedAt: occurredAt,
          confirmedAt: null,
        })
      }
    }
  }

  private async replan(
    learnerRef: string,
    day: DayContext,
    changeReason: LearningPlanChangeReason,
  ): Promise<StoredPlanVersion | null> {
    const current = await this.store.readCurrentVersion({ learnerRef, localDate: day.localDate })
    if (!current) return null
    const items = await this.collectPrioritized(learnerRef, day)
    if (samePlanItems(current.items, items)) return current
    return this.store.createNextVersion({
      learnerRef,
      localDate: day.localDate,
      timezone: day.timezone,
      changeReason,
      items,
    })
  }

  private async collectPrioritized(learnerRef: string, day: DayContext) {
    return prioritizeCandidates(await this.collectCandidates(learnerRef, day), {
      dayStartAt: day.dayStartAt,
      dayEndAt: day.dayEndAt,
      now: day.now,
    })
  }

  /** 汇总全部候选来源并按 candidateKey 去重；已物化/既有任务的候选优先。 */
  private async collectCandidates(learnerRef: string, day: DayContext): Promise<PlanCandidate[]> {
    const collected = await Promise.all(this.candidateSources.map(source => source.collect({
      learnerRef,
      localDate: day.localDate,
      timezone: day.timezone,
      dayStartAt: day.dayStartAt,
      dayEndAt: day.dayEndAt,
      now: day.now,
    })))
    const byKey = new Map<string, PlanCandidate>()
    for (const candidate of collected.flat()) {
      const existing = byKey.get(candidate.candidateKey)
      if (!existing || (!existing.existingTaskRef && candidate.existingTaskRef)) {
        byKey.set(candidate.candidateKey, candidate)
      }
    }
    return [...byKey.values()]
  }

  private dayContext(occurredAt: string): DayContext {
    if (!this.isValidIso(occurredAt)) {
      throw new LearningCoreError('invalid_command', '追踪时间无效')
    }
    const timezone = resolveLearningTimezone()
    const now = new Date(occurredAt)
    const localDate = localDateInTimezone(now, timezone)
    const bounds = localDayBoundsUtc(localDate, timezone)
    return {
      timezone,
      localDate,
      dayStartAt: bounds.start.toISOString(),
      dayEndAt: bounds.end.toISOString(),
      now: now.toISOString(),
    }
  }

  private toTodayPlanProjection(version: StoredPlanVersion): LearnerTodayPlanProjection {
    const ordered = [...version.items].sort((left, right) => left.rank - right.rank)
    const toItem = (item: StoredPlanItem): TodayPlanItem => ({
      itemRef: item.itemRef,
      candidateKey: item.candidateKey,
      sourceType: item.sourceType,
      title: item.title,
      description: item.description,
      scheduledFor: item.scheduledFor,
      priorityTier: item.priorityTier,
      priorityReason: item.priorityReason,
      role: item.role,
      ...(item.taskRef ? { taskRef: item.taskRef } : {}),
      action: item.action,
    })
    return {
      view: 'learner_today_plan',
      learnerRef: version.learnerRef,
      planRef: version.planRef,
      localDate: version.localDate,
      timezone: version.timezone,
      version: version.version,
      changeReason: version.changeReason,
      mainItem: ordered.find(item => item.role === 'main')
        ? toItem(ordered.find(item => item.role === 'main')!)
        : null,
      optionalItems: ordered.filter(item => item.role === 'optional').map(toItem),
    }
  }

  private toAgreementView(agreement: StoredFamilyAgreement) {
    return {
      agreementRef: agreement.agreementRef,
      itemRef: agreement.candidateKey,
      parentRef: agreement.parentRef,
      learnerRef: agreement.learnerRef,
      title: agreement.snapshot.title,
      description: agreement.snapshot.description,
      proposedFor: agreement.proposedFor,
      confirmedFor: agreement.confirmedFor,
      proposedAt: agreement.proposedAt,
      statusChangedAt: agreement.statusChangedAt,
      confirmedAt: agreement.confirmedAt,
      status: agreement.status,
      stateVersion: agreement.stateVersion,
    }
  }

  private toAgreementOutcome(
    agreement: StoredFamilyAgreement,
    correlationId: string,
    replayed: boolean,
    taskRef?: string,
  ): FamilyAgreementOutcome {
    return {
      kind: 'family_agreement',
      agreementRef: agreement.agreementRef,
      parentRef: agreement.parentRef,
      learnerRef: agreement.learnerRef,
      itemRef: agreement.candidateKey,
      status: agreement.status,
      proposedFor: agreement.proposedFor,
      confirmedFor: agreement.confirmedFor,
      proposedAt: agreement.proposedAt,
      statusChangedAt: agreement.statusChangedAt,
      confirmedAt: agreement.confirmedAt,
      ...(taskRef ? { taskRef } : {}),
      stateVersion: agreement.stateVersion,
      correlationId,
      replayed,
    }
  }

  private replayAgreement(
    agreement: StoredFamilyAgreement,
    fingerprint: string,
    correlationId: string,
  ): FamilyAgreementOutcome {
    if (this.agreementFingerprintOf(agreement) !== fingerprint) {
      throw new LearningCoreError('idempotency_conflict', '家庭约定幂等键与已有记录冲突')
    }
    return this.toAgreementOutcome(agreement, correlationId, true)
  }

  private agreementFingerprint(command: ProposeFamilyAgreementCommand): string {
    return createHash('sha256').update(JSON.stringify({
      parentRef: command.actor.actorId,
      learnerRef: command.learnerRef,
      itemRef: command.itemRef,
      proposedFor: command.proposedFor,
    })).digest('hex')
  }

  private agreementFingerprintOf(agreement: StoredFamilyAgreement): string {
    return createHash('sha256').update(JSON.stringify({
      parentRef: agreement.parentRef,
      learnerRef: agreement.learnerRef,
      itemRef: agreement.candidateKey,
      proposedFor: agreement.proposedFor,
    })).digest('hex')
  }

  private async authorizeGuardian(
    actor: ActorContext,
    learnerRef: string,
    context: LearningAccessContext,
  ): Promise<void> {
    if (!this.access) {
      throw new LearningCoreError('dependency_unavailable', '家庭约定授权模块暂时不可用')
    }
    const decision = await this.access.authorize({
      actor,
      capability: 'parent_support.send',
      learnerRef,
      context,
    })
    if (decision.decision !== 'allow') {
      throw new LearningCoreError('forbidden', '当前关系无权操作该学生的家庭约定')
    }
  }

  private requireStudentActor(actor: ActorContext): string {
    if (actor.role !== 'student' || !isCanonicalNumericLearningRef(actor.actorId, 'student')) {
      throw new LearningCoreError('forbidden', '只有学生本人可以执行该操作')
    }
    return actor.actorId
  }

  private requireIntervention(): Intervention {
    if (!this.intervention) {
      throw new LearningCoreError('dependency_unavailable', '任务物化模块暂时不可用')
    }
    return this.intervention
  }

  private validateQueryContext(context: LearningAccessContext): void {
    if (!context.requestId.trim()
      || !context.correlationId.trim()
      || !this.isValidIso(context.occurredAt)) {
      throw new LearningCoreError('invalid_command', '查询追踪上下文无效')
    }
  }

  private validateCommandContext(context: CommandContext): void {
    if (!context.requestId.trim()
      || !context.idempotencyKey.trim()
      || !context.correlationId.trim()
      || !this.isValidIso(context.occurredAt)) {
      throw new LearningCoreError('invalid_command', '命令追踪上下文无效')
    }
  }

  private isValidIso(value: string): boolean {
    const time = Date.parse(value)
    return Number.isFinite(time) && new Date(time).toISOString() === value
  }
}

/** 普通候选物化为正式任务时的任务类型映射；排序规则不进入 Intervention。 */
export function taskTypeForSource(sourceType: StoredPlanItem['sourceType']): LearningTaskType {
  if (sourceType === 'unmastered_reinforcement') return 'practice'
  if (sourceType === 'course_next_lesson') return 'lesson'
  return 'daily'
}

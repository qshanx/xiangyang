import { createHash } from 'node:crypto'
import type {
  ActorContext,
  CommandContext,
  CommitPlanItemCommand,
  CommitPlanItemOutcome,
  FamilyAgreementOutcome,
  GuardianActionCandidatesProjection,
  GuardianActionCandidatesQuery,
  GuardianFamilyAgreementItem,
  GuardianFamilyAgreementsProjection,
  GuardianFamilyAgreementsQuery,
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
  LearningUnit,
  ProposeFamilyAgreementCommand,
  RespondFamilyAgreementCommand,
  SelectPlanCandidateCommand,
  StudentChoiceOutcome,
  TodayPlanItem,
  PlanItemTarget,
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
import { LearningCalendarPolicyHandler } from './learning-calendar-policy-handler'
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
import { GuardianFamilyAgreementCursorCodec } from './guardian-family-agreement-cursor'
import { validateGuardianFamilyAgreementItem } from './guardian-family-agreement-item'
import {
  LearningAccessInvalidRequestError,
  LearningAccessUnavailableError,
} from '../../access/public/v1'
import type { LearningCoachAction } from '../../coach-action/public/v1'

const GUARDIAN_SNAPSHOT_PAGE_SIZE = 20
const GUARDIAN_SNAPSHOT_SCHEMA_VERSION = 1
const GUARDIAN_SNAPSHOT_TTL_MS = 15 * 60 * 1000

type DayContext = {
  timezone: string
  localDate: string
  dayStartAt: string
  dayEndAt: string
  now: string
}

export class LearningPlanHandler implements LearningPlan {
  private readonly calendarPolicy: LearningCalendarPolicyHandler
  constructor(
    private readonly store: LearningPlanStore,
    private readonly candidateSources: PlanCandidateSource[],
    private readonly intervention?: Intervention,
    private readonly access?: LearningAccess,
    private readonly guardianCursor = new GuardianFamilyAgreementCursorCodec(
      process.env.GUARDIAN_FAMILY_AGREEMENT_CURSOR_SECRET,
    ),
    private readonly learningUnit?: LearningUnit | (() => LearningUnit | undefined),
    private readonly coachAction?: LearningCoachAction,
  ) { this.calendarPolicy = new LearningCalendarPolicyHandler(store) }

  async read(query: LearnerTodayPlanQuery): Promise<LearnerTodayPlanProjection>
  async read(query: GuardianActionCandidatesQuery): Promise<GuardianActionCandidatesProjection>
  async read(query: LearnerFamilyAgreementsQuery): Promise<LearnerFamilyAgreementsProjection>
  async read(query: GuardianFamilyAgreementsQuery): Promise<GuardianFamilyAgreementsProjection>
  async read(query: import('../../public/v1').LearnerChoiceCandidatesQuery): Promise<import('../../public/v1').LearnerChoiceCandidatesProjection>
  async read(query: LearningPlanQuery): Promise<LearningPlanProjection>
  async read(query: LearningPlanQuery): Promise<LearningPlanProjection> {
    this.validateQueryContext(query.context)
    if (query.view === 'learner_today_plan') return this.readTodayPlan(query)
    if (query.view === 'guardian_action_candidates') return this.readGuardianCandidates(query)
    if (query.view === 'learner_choice_candidates') return this.readChoiceCandidates(query)
    if (query.view === 'guardian_family_agreements') return this.readGuardianFamilyAgreements(query)
    return this.readFamilyAgreements(query)
  }

  async countLearnerFamilyAgreements(input: { actor: ActorContext; context: LearningAccessContext }): Promise<import('../public/v1').LearnerFamilyAgreementCounts> {
    this.validateQueryContext(input.context)
    return this.store.countAgreements(this.requireStudentActor(input.actor))
  }

  async dispatch(command: CommitPlanItemCommand): Promise<CommitPlanItemOutcome>
  async dispatch(command: ProposeFamilyAgreementCommand): Promise<FamilyAgreementOutcome>
  async dispatch(command: RespondFamilyAgreementCommand): Promise<FamilyAgreementOutcome>
  async dispatch(command: SelectPlanCandidateCommand): Promise<StudentChoiceOutcome>
  async dispatch(command: LearningPlanCommand): Promise<LearningPlanOutcome>
  async dispatch(command: LearningPlanCommand): Promise<LearningPlanOutcome> {
    if (command.type === 'commit_plan_item') return this.commitPlanItem(command)
    if (command.type === 'propose_family_agreement') return this.proposeFamilyAgreement(command)
    if (command.type === 'select_plan_candidate') return this.selectPlanCandidate(command)
    return this.respondFamilyAgreement(command)
  }

  async scope(input: { learnerRef: `student:${number}`; occurredAt: string }) {
    return this.calendarPolicy.scope(input)
  }

  async localDate(input: { learnerRef: `student:${number}`; occurredAt: string }) {
    return this.calendarPolicy.localDate(input)
  }

  async range(input: { startDate: string; endDate: string }) {
    return this.calendarPolicy.range(input)
  }

  async month(input: Parameters<LearningCalendarPolicyHandler['month']>[0]) {
    return this.calendarPolicy.month(input)
  }

  async normalizeClosedPeriod(input: Parameters<LearningCalendarPolicyHandler['normalizeClosedPeriod']>[0]) {
    return this.calendarPolicy.normalizeClosedPeriod(input)
  }
  async nextClosedPeriod(input: Parameters<LearningCalendarPolicyHandler['nextClosedPeriod']>[0]) { return this.calendarPolicy.nextClosedPeriod(input) }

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
    if (!current) {
      const version = await this.store.createNextVersion({
        learnerRef,
        localDate: day.localDate,
        timezone: day.timezone,
        changeReason: 'initial',
        items: await this.collectPrioritized(learnerRef, day),
      })
      return this.toTodayPlanProjection(version, day.now)
    }

    // 已有版本默认是纯读取。唯一窄例外是复测任务在今天到期后首次读取：
    // 此时必须把已经存在的正式任务写入版本链，且等价判定由 Store 的事务锁完成。
    const candidates = await this.collectCandidates(learnerRef, day)
    const version = this.hasMissingDueRetest(current, candidates, day)
      ? (await this.replan(learnerRef, day, 'retest_due') || current)
      : current
    return this.toTodayPlanProjection(version, day.now)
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
    const afterId = query.cursor ? this.openLearnerAgreementCursor(query.cursor) : undefined
    const take = query.limit ?? 20
    if (!Number.isSafeInteger(take) || take < 1 || take > 20) throw new LearningCoreError('invalid_command', '家庭约定分页参数无效')
    const agreements = await this.store.listAgreementsPage({ learnerRef, afterId, take, status: query.status })
    const count = await this.store.countAgreements(learnerRef)
    return {
      view: 'learner_family_agreements',
      learnerRef,
      agreements: agreements.map(agreement => this.toAgreementView(agreement)),
      nextCursor: agreements.length === take ? this.learnerAgreementCursor(agreements.at(-1)!) : null,
      count,
    }
  }

  private async readGuardianFamilyAgreements(
    query: GuardianFamilyAgreementsQuery,
  ): Promise<GuardianFamilyAgreementsProjection> {
    this.assertGuardianAgreementQuery(query)
    const authorization = await this.authorizeGuardianRead(query)
    this.guardianCursor.assertReady()
    const cursor = query.cursor === undefined ? undefined : this.guardianCursor.open(query.cursor)
    const position = cursor?.position || 0
    const snapshotRef = cursor
      ? cursor.snapshotRef
      : (await this.createGuardianAgreementSnapshot(authorization.parentRef, authorization.learnerRef)).snapshotRef
    const page = await this.guardianSnapshotStore(() => this.store.readGuardianFamilyAgreementSnapshotPage({
      snapshotRef, position, take: GUARDIAN_SNAPSHOT_PAGE_SIZE,
    }))
    const snapshot = page?.snapshot
    if (!snapshot
      || snapshot.parentRef !== authorization.parentRef
      || snapshot.learnerRef !== authorization.learnerRef
      || snapshot.schemaVersion !== GUARDIAN_SNAPSHOT_SCHEMA_VERSION) {
      throw new LearningCoreError('not_found', '家庭约定不可用')
    }
    if (position >= snapshot.itemCount && !(position === 0 && snapshot.itemCount === 0)) {
      throw new LearningCoreError('invalid_command', '家庭约定分页游标无效')
    }
    const items = page.items
    const expected = Math.min(GUARDIAN_SNAPSHOT_PAGE_SIZE, snapshot.itemCount - position)
    if (items.length !== expected || (snapshot.itemCount > position && items.length === 0)) {
      throw new LearningCoreError('dependency_unavailable', '家庭约定分页暂时不可用')
    }
    const nextPosition = position + items.length
    return {
      view: 'guardian_family_agreements',
      asOf: snapshot.asOf,
      items,
      nextCursor: nextPosition < snapshot.itemCount
        ? this.guardianCursor.seal(snapshot.snapshotRef, nextPosition)
        : null,
    }
  }

  private async createGuardianAgreementSnapshot(parentRef: string, learnerRef: string) {
    const timezone = resolveLearningTimezone()
    const request = {
      parentRef,
      learnerRef,
      timezone,
      schemaVersion: GUARDIAN_SNAPSHOT_SCHEMA_VERSION,
      ttlMs: this.guardianSnapshotTtlMs(),
      project: (agreements: StoredFamilyAgreement[], asOf: string) => this.guardianAgreementItems(agreements, asOf, timezone),
    }
    return this.guardianSnapshotStore(() => this.store.createGuardianFamilyAgreementSnapshot(request))
  }

  private guardianAgreementItems(
    agreements: StoredFamilyAgreement[], asOf: string, timezone: string,
  ): GuardianFamilyAgreementItem[] {
    const asOfDate = localDateInTimezone(new Date(asOf), timezone)
    const earliest = this.daysBefore(asOfDate, 89)
    return agreements.map(agreement => {
      if (!['proposed', 'confirmed', 'rejected', 'invalidated'].includes(agreement.status)
        || !this.isValidIso(agreement.proposedAt) || !this.isValidIso(agreement.proposedFor)
        || !agreement.snapshot.title.trim()
        || !['teacher_assignment', 'spaced_retest', 'unmastered_reinforcement', 'course_next_lesson', 'family_agreement', 'student_choice'].includes(agreement.snapshot.sourceType)) {
        throw new LearningCoreError('dependency_unavailable', '家庭约定数据不完整')
      }
      const terminal = agreement.status !== 'proposed'
      if (terminal && !agreement.statusChangedAt) {
        throw new LearningCoreError('dependency_unavailable', '家庭约定缺少权威状态时间')
      }
      if (agreement.statusChangedAt !== null && !this.isValidIso(agreement.statusChangedAt)) {
        throw new LearningCoreError('dependency_unavailable', '家庭约定状态时间无效')
      }
      if (agreement.status === 'confirmed' && (!agreement.confirmedFor || !agreement.confirmedAt
        || !this.isValidIso(agreement.confirmedFor) || !this.isValidIso(agreement.confirmedAt))) {
        throw new LearningCoreError('dependency_unavailable', '家庭约定确认时间无效')
      }
      const effectiveStatusAt = agreement.status === 'proposed'
        ? agreement.proposedAt
        : agreement.statusChangedAt!
      const effectiveDate = localDateInTimezone(new Date(effectiveStatusAt), timezone)
      const retained = agreement.status === 'proposed' || agreement.status === 'confirmed'
        || (effectiveDate >= earliest && effectiveDate <= asOfDate)
      return retained ? validateGuardianFamilyAgreementItem({
        agreementRef: agreement.agreementRef,
        candidate: { safeTitle: agreement.snapshot.title, type: agreement.snapshot.sourceType },
        status: agreement.status,
        proposedAt: agreement.proposedAt,
        proposedFor: agreement.proposedFor,
        ...(agreement.confirmedAt ? { confirmedAt: agreement.confirmedAt } : {}),
        ...(agreement.confirmedFor ? { confirmedFor: agreement.confirmedFor } : {}),
        statusChangedAt: agreement.statusChangedAt,
        effectiveStatusAt,
        isRescheduled: agreement.status === 'confirmed' && agreement.confirmedFor !== agreement.proposedFor,
      }) : null
    }).filter((item): item is GuardianFamilyAgreementItem => item !== null)
      .sort((left, right) => Date.parse(right.effectiveStatusAt) - Date.parse(left.effectiveStatusAt)
        || this.agreementRefId(right.agreementRef) - this.agreementRefId(left.agreementRef))
  }

  private assertGuardianAgreementQuery(query: GuardianFamilyAgreementsQuery): void {
    if (query.actor.role !== 'parent'
      || !isCanonicalNumericLearningRef(query.actor.actorId, 'parent')
      || !isCanonicalNumericLearningRef(query.learnerRef, 'student')
      || !query.context.requestId.trim() || !query.context.correlationId.trim()
      || !this.isValidIso(query.context.occurredAt)
      || (query.cursor !== undefined && (typeof query.cursor !== 'string' || !query.cursor.trim()))) {
      throw new LearningCoreError('invalid_command', '家庭约定请求无效')
    }
  }

  private async authorizeGuardianRead(query: GuardianFamilyAgreementsQuery): Promise<{ parentRef: string; learnerRef: string }> {
    if (!this.access) throw new LearningCoreError('dependency_unavailable', '家庭约定授权模块暂时不可用')
    try {
      const result = await this.access.authorize({
        actor: query.actor, learnerRef: query.learnerRef, context: query.context,
        capability: 'family_agreement.read',
      })
      if (result.decision !== 'allow'
        || result.projectionScope !== 'guardian_summary'
        || !('parentRef' in result)
        || !isCanonicalNumericLearningRef(result.parentRef, 'parent')
        || !isCanonicalNumericLearningRef(result.learnerRef, 'student')
        || result.parentRef !== query.actor.actorId
        || result.learnerRef !== query.learnerRef) {
        throw new LearningCoreError('not_found', '家庭约定不可用')
      }
      return { parentRef: result.parentRef, learnerRef: result.learnerRef }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      if (error instanceof LearningAccessInvalidRequestError) {
        throw new LearningCoreError('invalid_command', '家庭约定请求无效')
      }
      if (error instanceof LearningAccessUnavailableError) {
        throw new LearningCoreError('dependency_unavailable', '家庭约定授权暂时不可用')
      }
      throw new LearningCoreError('dependency_unavailable', '家庭约定授权暂时不可用')
    }
  }

  private daysBefore(localDate: string, days: number): string {
    const date = new Date(`${localDate}T00:00:00.000Z`)
    date.setUTCDate(date.getUTCDate() - days)
    return date.toISOString().slice(0, 10)
  }

  private guardianSnapshotTtlMs(): number {
    const configured = process.env.GUARDIAN_FAMILY_AGREEMENT_SNAPSHOT_TTL_SECONDS
    if (configured === undefined || configured === '') return GUARDIAN_SNAPSHOT_TTL_MS
    const seconds = Number(configured)
    if (!Number.isSafeInteger(seconds) || seconds <= 0 || seconds > GUARDIAN_SNAPSHOT_TTL_MS / 1000) {
      throw new LearningCoreError('dependency_unavailable', '家庭约定分页配置无效')
    }
    return seconds * 1000
  }

  private agreementRefId(ref: string): number {
    const value = Number(ref.slice('family-agreement:'.length))
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new LearningCoreError('dependency_unavailable', '家庭约定引用无效')
    }
    return value
  }

  private async guardianSnapshotStore<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work()
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '家庭约定分页暂时不可用')
    }
  }

  private async readChoiceCandidates(query: import('../../public/v1').LearnerChoiceCandidatesQuery) {
    const learnerRef = this.requireStudentActor(query.actor)
    const day = this.dayContext(query.context.occurredAt)
    const candidates = await this.collectCandidates(learnerRef, day)
    return { view: 'learner_choice_candidates' as const, learnerRef, candidates: candidates
      .filter(candidate => candidate.sourceType !== 'student_choice' && candidate.sourceType !== 'family_agreement')
      .map(candidate => ({ itemRef: candidate.candidateKey, candidateKey: candidate.candidateKey,
        sourceType: candidate.sourceType, title: candidate.title, description: candidate.description,
        scheduledFor: candidate.scheduledFor })) }
  }

  private async selectPlanCandidate(command: SelectPlanCandidateCommand): Promise<StudentChoiceOutcome> {
    const learnerRef = this.requireStudentActor(command.actor)
    this.validateCommandContext(command.context)
    if (!command.candidateKey.trim()) throw new LearningCoreError('invalid_command', '自主选择候选无效')
    const day = this.dayContext(command.context.occurredAt)
    const candidates = await this.collectUnmaskedCandidates(learnerRef, day)
    const candidate = candidates.find(entry => entry.candidateKey === command.candidateKey
      && entry.sourceType !== 'student_choice' && entry.sourceType !== 'family_agreement')
    if (!candidate) throw new LearningCoreError('invalid_command', '自主选择只能引用当前已验证行动候选')
    const created = await this.store.createOrReplayStudentChoice({
      learnerRef, candidateKey: candidate.candidateKey,
      snapshot: { sourceType: candidate.sourceType, title: candidate.title, description: candidate.description,
        action: candidate.action, ...(candidate.existingTaskRef ? { existingTaskRef: candidate.existingTaskRef } : {}) },
      localDate: day.localDate,
      timezone: day.timezone,
      idempotencyKey: command.context.idempotencyKey,
      commandFingerprint: createHash('sha256').update(JSON.stringify({ learnerRef, candidateKey: candidate.candidateKey })).digest('hex'),
    })
    await this.replan(learnerRef, day, 'student_commit')
    return { kind: 'student_choice', choiceRef: created.choice.choiceRef, learnerRef,
      candidateKey: created.choice.candidateKey, correlationId: command.context.correlationId, replayed: created.replayed }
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
    const { item } = found
    // 物化任务已经提交后，replan 会使原 itemRef 退出 current version。
    // 先恢复该不可变来源项，不能在 current-version 门禁前把同键重试误判为 stale。
    if (item.materializedTaskRef) {
      if (found.version.localDate !== day.localDate) {
        throw new LearningCoreError('invalid_state', '计划项不属于今日当前计划')
      }
      const current = await this.store.readCurrentVersion({ learnerRef, localDate: day.localDate })
      await this.consumeStudentChoice(item, item.materializedTaskRef, command.context.occurredAt)
      const next = await this.replan(learnerRef, day, 'student_commit')
      return {
        kind: 'commit_plan_item',
        itemRef: command.itemRef,
        taskRef: item.materializedTaskRef,
        planRef: (next || current || found.version).planRef,
        version: (next || current || found.version).version,
        correlationId: command.context.correlationId,
        replayed: true,
      }
    }
    const current = await this.store.readCurrentVersion({ learnerRef, localDate: day.localDate })
    if (!current
      || found.version.localDate !== day.localDate
      || found.version.planRef !== current.planRef) {
      throw new LearningCoreError('invalid_state', '计划项不属于今日当前计划')
    }
    if (item.taskRef) {
      const next = item.materializedTaskRef
        ? await this.replan(learnerRef, day, 'student_commit')
        : null
      return {
        kind: 'commit_plan_item',
        itemRef: command.itemRef,
        taskRef: item.taskRef,
        planRef: (next || current).planRef,
        version: (next || current).version,
        correlationId: command.context.correlationId,
        replayed: true,
      }
    }
    const target = this.requirePlanTarget(item)
    if (target.kind === 'reinforcement_practice_retired') {
      throw new LearningCoreError('dependency_unavailable', '旧三题强化计划已退役，无法继续创建任务')
    }
    const materialized = target.kind === 'reinforcement_practice'
      ? await this.startReinforcementCycle(command, item, target)
      : await this.materializePlanItem(command, learnerRef, item, day)
    await this.store.markItemMaterialized(command.itemRef, materialized.taskRef)
    await this.consumeStudentChoice(item, materialized.taskRef, command.context.occurredAt)
    const next = await this.replan(learnerRef, day, 'student_commit')
    return {
      kind: 'commit_plan_item',
      itemRef: command.itemRef,
      taskRef: materialized.taskRef,
      planRef: (next || current).planRef,
      version: (next || current).version,
      correlationId: command.context.correlationId,
      replayed: !materialized.created,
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
    const created = await this.store.createOrReplayAgreement({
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
      commandFingerprint: this.agreementFingerprint(command),
    })
    return this.toAgreementOutcome(
      created.agreement,
      command.context.correlationId,
      created.replayed,
    )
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
      if (!invalidated) return this.resolveRespondRace(agreement, command)
      return this.toAgreementOutcome(invalidated, command.context.correlationId, false)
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
    if (agreement.snapshot.action.target.kind === 'reinforcement_practice_retired') {
      throw new LearningCoreError('dependency_unavailable', '旧三题强化计划已退役，无法确认约定')
    }
    if (agreement.snapshot.action.target.kind === 'reinforcement_practice') {
      throw new LearningCoreError('dependency_unavailable', '强化计划项暂不支持家庭约定排期，避免创建第二任务')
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
        await this.replan(
          agreement.learnerRef,
          this.dayContext(command.context.occurredAt),
          'family_agreement_confirmed',
        )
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

  private hasMissingDueRetest(
    current: StoredPlanVersion,
    candidates: PlanCandidate[],
    day: DayContext,
  ): boolean {
    return candidates.some(candidate => (
      candidate.sourceType === 'spaced_retest'
      && candidate.existingTaskRef !== undefined
      && candidate.scheduledFor !== null
      && candidate.scheduledFor < day.dayEndAt
      && !current.items.some(item => (
        item.candidateKey === candidate.candidateKey
        && item.taskRef === candidate.existingTaskRef
      ))
    ))
  }

  /** 汇总全部候选来源并按 candidateKey 去重；已物化/既有任务的候选优先。 */
  private async collectCandidates(learnerRef: string, day: DayContext): Promise<PlanCandidate[]> {
    const collected = await this.collectUnmaskedCandidates(learnerRef, day)
    const selectedKeys = new Set((await this.store.listStudentChoices({ learnerRef, localDate: day.localDate }))
      .map(choice => choice.candidateKey))
    const byKey = new Map<string, PlanCandidate>()
    for (const candidate of collected) {
      if (selectedKeys.has(candidate.candidateKey) && candidate.sourceType !== 'student_choice') continue
      const existing = byKey.get(candidate.candidateKey)
      if (!existing || (!existing.existingTaskRef && candidate.existingTaskRef)) {
        byKey.set(candidate.candidateKey, candidate)
      }
    }
    return [...byKey.values()]
  }

  private async collectUnmaskedCandidates(learnerRef: string, day: DayContext): Promise<PlanCandidate[]> {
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

  private async toTodayPlanProjection(version: StoredPlanVersion, occurredAt: string): Promise<LearnerTodayPlanProjection> {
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
      action: item.taskRef
        ? { kind: 'enter_task', target: this.requirePlanTarget(item) }
        : { ...item.action, target: this.requirePlanTarget(item) },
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
      coachAction: this.coachAction
        ? await this.coachAction.readTodayAction({ learnerRef: version.learnerRef, occurredAt })
        : null,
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

  private agreementFingerprint(command: ProposeFamilyAgreementCommand): string {
    return createHash('sha256').update(JSON.stringify({
      parentRef: command.actor.actorId,
      learnerRef: command.learnerRef,
      itemRef: command.itemRef,
      proposedFor: command.proposedFor,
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

  private learnerAgreementCursor(agreement: StoredFamilyAgreement): string {
    return Buffer.from(JSON.stringify({ v: 1, agreementRef: agreement.agreementRef })).toString('base64url')
  }

  private openLearnerAgreementCursor(value: string): number {
    try {
      const decoded = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'))
      const matched = decoded?.v === 1 && typeof decoded.agreementRef === 'string'
        ? /^family-agreement:([1-9]\d*)$/.exec(decoded.agreementRef)
        : null
      const id = Number(matched?.[1])
      if (!Number.isSafeInteger(id)) throw new Error('invalid')
      return id
    } catch {
      throw new LearningCoreError('invalid_command', '家庭约定游标无效')
    }
  }

  private requireIntervention(): Intervention {
    if (!this.intervention) {
      throw new LearningCoreError('dependency_unavailable', '任务物化模块暂时不可用')
    }
    return this.intervention
  }

  private requireLearningUnit(): LearningUnit {
    const learningUnit = typeof this.learningUnit === 'function'
      ? this.learningUnit()
      : this.learningUnit
    if (!learningUnit) {
      throw new LearningCoreError('dependency_unavailable', '强化周期学习服务暂时不可用')
    }
    return learningUnit
  }

  /**
   * 计划项 business key 是本次固定 5+3 selection 的唯一来源；LearningUnit 会
   * 通过 Intervention 创建或重放唯一初始任务，LearningPlan 不再二次物化。
   */
  private async startReinforcementCycle(
    command: CommitPlanItemCommand,
    item: StoredPlanItem,
    target: Extract<PlanItemTarget, { kind: 'reinforcement_practice' }>,
  ): Promise<{ taskRef: string; created: boolean }> {
    const cycle = await this.requireLearningUnit().execute({
      type: 'start_reinforcement_cycle',
      actor: command.actor,
      context: command.context,
      lessonRef: target.lessonRef,
      chapterRef: target.chapterRef,
      knowledgePointRef: target.knowledgePointRef,
      selectionBusinessKey: item.itemRef,
    })
    return { taskRef: cycle.taskRef, created: !cycle.replayed }
  }

  private async materializePlanItem(
    command: CommitPlanItemCommand,
    learnerRef: string,
    item: StoredPlanItem,
    day: DayContext,
  ) {
    return this.requireIntervention().dispatch({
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
  }

  private requirePlanTarget(item: StoredPlanItem): PlanItemTarget {
    if (item.action.target) return item.action.target
    if (item.sourceType === 'teacher_assignment' && item.taskRef) {
      return { kind: 'teacher_task', taskRef: item.taskRef }
    }
    if (item.sourceType === 'spaced_retest' && item.taskRef) {
      const snapshot = item.sourceSnapshot as { cycleRef?: unknown; lessonRef?: unknown } | null
      if (typeof snapshot?.cycleRef === 'string' && typeof snapshot?.lessonRef === 'string') {
        return {
          kind: 'spaced_retest', taskRef: item.taskRef,
          cycleRef: snapshot.cycleRef, lessonRef: snapshot.lessonRef,
        }
      }
    }
    if (item.sourceType === 'course_next_lesson') {
      const snapshot = item.sourceSnapshot as { lessonRef?: unknown } | null
      if (typeof snapshot?.lessonRef === 'string') {
        return { kind: 'course_lesson', lessonRef: snapshot.lessonRef }
      }
    }
    // 不从候选文案、前端路由或 taskType 猜目标。缺少来源事实时 CTA 必须关闭。
    throw new LearningCoreError('dependency_unavailable', '学习计划项缺少可执行领域目标')
  }

  private async consumeStudentChoice(item: StoredPlanItem, taskRef: string, occurredAt: string): Promise<void> {
    if (item.sourceType !== 'student_choice') return
    const snapshot = item.sourceSnapshot as { choiceRef?: unknown } | null
    // 旧测试/历史计划项可带 tier-6 占位候选；真实持久化 choice source 一律带 choiceRef。
    if (snapshot?.choiceRef === undefined) return
    if (typeof snapshot?.choiceRef !== 'string' || !/^student-choice:[1-9]\d*$/.test(snapshot.choiceRef)) {
      throw new LearningCoreError('invalid_state', '自主选择快照无效')
    }
    await this.store.markStudentChoiceMaterialized({ choiceRef: snapshot.choiceRef, taskRef, consumedAt: occurredAt })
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

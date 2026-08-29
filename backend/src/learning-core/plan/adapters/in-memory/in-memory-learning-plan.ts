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
  LearnerChoiceCandidatesProjection,
  LearnerChoiceCandidatesQuery,
  LearnerTodayPlanProjection,
  LearnerTodayPlanQuery,
  LearningPlan,
  LearningPlanCommand,
  LearningPlanOutcome,
  LearningPlanProjection,
  LearningPlanQuery,
  ProposeFamilyAgreementCommand,
  RespondFamilyAgreementCommand,
  SelectPlanCandidateCommand,
  StudentChoiceOutcome,
} from '../../../public/v1'
import { LearningCoreError } from '../../../public/v1'
import type { LearningAccess, LearningAccessContext } from '../../../access/public/v1'
import type {
  CreateGuardianFamilyAgreementSnapshotRequest,
  CreateFamilyAgreementRequest,
  CreateStudentChoiceRequest,
  LearningPlanStore,
  NewPlanItem,
  PlanCandidateRequest,
  PlanCandidateSource,
  RespondFamilyAgreementTransition,
  StoredFamilyAgreement,
  StoredPlanItem,
  StoredPlanVersion,
  StoredStudentChoice,
} from '../../implementation/learning-plan-ports'
import type { GuardianFamilyAgreementItem } from '../../public/v1'
import { LearningPlanHandler } from '../../implementation/learning-plan-handler'
import { samePlanItems, type PlanCandidate } from '../../implementation/plan-priority'

export class InMemoryLearningPlanStore implements LearningPlanStore {
  async readCalendarRevision(): Promise<number | null> { return 1 }
  private readonly versionsByDay = new Map<string, StoredPlanVersion[]>()
  private readonly agreements = new Map<string, StoredFamilyAgreement & {
    idempotencyKey: string
    commandFingerprint: string
  }>()
  private readonly agreementIdempotencies = new Map<string, {
    agreementRef: string
    commandFingerprint: string
  }>()
  private readonly choices = new Map<string, StoredStudentChoice & { idempotencyKey: string }>()
  private readonly choiceIdempotencies = new Map<string, string>()
  private readonly guardianSnapshots = new Map<string, {
    snapshot: import('../../implementation/learning-plan-ports').StoredGuardianFamilyAgreementSnapshot
    items: GuardianFamilyAgreementItem[]
  }>()
  private readonly queues = new Map<string, Promise<unknown>>()
  private materializedCandidateSink?: (candidateKey: string, taskRef: string) => void
  private nextVersionId = 1
  private nextItemId = 1
  private nextAgreementId = 1
  private nextChoiceId = 1
  private nextGuardianSnapshotId = 1

  async readCurrentVersion(request: {
    learnerRef: string
    localDate: string
  }): Promise<StoredPlanVersion | null> {
    const versions = this.versionsByDay.get(this.dayKey(request.learnerRef, request.localDate))
    return versions?.[versions.length - 1] || null
  }

  /** 通过每 learner+localDate 的串行队列模拟 PostgreSQL 事务锁；并发首版只创建一次。 */
  async createNextVersion(request: {
    learnerRef: string
    localDate: string
    timezone: string
    changeReason: StoredPlanVersion['changeReason']
    items: NewPlanItem[]
  }): Promise<StoredPlanVersion> {
    const key = this.dayKey(request.learnerRef, request.localDate)
    const run = (this.queues.get(key) || Promise.resolve()).then(() => {
      const versions = this.versionsByDay.get(key) || []
      const current = versions[versions.length - 1]
      if (current && samePlanItems(current.items, request.items)) {
        return current
      }
      const version: StoredPlanVersion = {
        planRef: `learning-plan:${this.nextVersionId++}`,
        learnerRef: request.learnerRef,
        localDate: request.localDate,
        timezone: request.timezone,
        version: versions.length + 1,
        changeReason: request.changeReason,
        items: request.items.map(item => this.toStoredItem(item)),
      }
      versions.push(version)
      this.versionsByDay.set(key, versions)
      return version
    })
    this.queues.set(key, run)
    return run
  }

  async readItem(
    itemRef: string,
  ): Promise<{ version: StoredPlanVersion; item: StoredPlanItem } | null> {
    for (const versions of this.versionsByDay.values()) {
      for (const version of versions) {
        const item = version.items.find(entry => entry.itemRef === itemRef)
        if (item) return { version, item }
      }
    }
    return null
  }

  async markItemMaterialized(itemRef: string, taskRef: string): Promise<void> {
    const found = await this.readItem(itemRef)
    if (found) {
      found.item.taskRef = taskRef
      found.item.materializedTaskRef = taskRef
      this.materializedCandidateSink?.(found.item.candidateKey, taskRef)
    }
  }

  setMaterializedCandidateSink(sink: (candidateKey: string, taskRef: string) => void): void {
    this.materializedCandidateSink = sink
  }

  async createOrReplayAgreement(request: CreateFamilyAgreementRequest): Promise<{
    agreement: StoredFamilyAgreement
    replayed: boolean
  }> {
    // 与生产库的 learner 级事务锁保持同一临界区：不同幂等键也不能
    // 为同一候选同时创建两条 proposed 约定。
    const key = `agreement:${request.learnerRef}`
    const run = (this.queues.get(key) || Promise.resolve()).then(() => {
      const idempotency = this.agreementIdempotencies.get(
        `${request.learnerRef}|${request.idempotencyKey}`,
      )
      if (idempotency) {
        if (idempotency.commandFingerprint !== request.commandFingerprint) {
          throw new LearningCoreError('idempotency_conflict', '家庭约定幂等键与已有记录冲突')
        }
        const existing = this.agreements.get(idempotency.agreementRef)
        if (!existing) throw new Error('family_agreement_idempotency_without_agreement')
        return { agreement: existing, replayed: true }
      }
      const activeForCandidate = [...this.agreements.values()].find(agreement => (
        agreement.learnerRef === request.learnerRef
        && agreement.candidateKey === request.candidateKey
        && agreement.status === 'proposed'
      ))
      if (activeForCandidate) {
        // 丢响应后客户端可能生成新的幂等键；进行中的同一候选只能复用
        // 既有约定，不能把第二次请求的时间覆盖进第一份事实快照。
        this.agreementIdempotencies.set(`${request.learnerRef}|${request.idempotencyKey}`, {
          agreementRef: activeForCandidate.agreementRef,
          commandFingerprint: request.commandFingerprint,
        })
        return { agreement: activeForCandidate, replayed: true }
      }
      const agreementRef = `family-agreement:${this.nextAgreementId++}`
      const agreement = {
        agreementRef,
        parentRef: request.parentRef,
        learnerRef: request.learnerRef,
        candidateKey: request.candidateKey,
        snapshot: request.snapshot,
        proposedFor: request.proposedFor,
        confirmedFor: null,
        status: 'proposed' as const,
        stateVersion: 1,
        proposedAt: request.proposedAt,
        statusChangedAt: null,
        confirmedAt: null,
        idempotencyKey: request.idempotencyKey,
        commandFingerprint: request.commandFingerprint,
      }
      this.agreements.set(agreementRef, agreement)
      this.agreementIdempotencies.set(`${request.learnerRef}|${request.idempotencyKey}`, {
        agreementRef,
        commandFingerprint: request.commandFingerprint,
      })
      return { agreement, replayed: false }
    })
    this.queues.set(key, run.catch(() => undefined))
    return run
  }

  async readAgreement(agreementRef: string): Promise<StoredFamilyAgreement | null> {
    return this.agreements.get(agreementRef) || null
  }

  async listAgreements(learnerRef: string): Promise<StoredFamilyAgreement[]> {
    return [...this.agreements.values()]
      .filter(agreement => agreement.learnerRef === learnerRef)
      .sort((left, right) => left.agreementRef.localeCompare(right.agreementRef))
  }

  async listAgreementsPage(request: { learnerRef: string; afterId?: number; take: number; status?: 'requires_response' | 'resolved' }): Promise<StoredFamilyAgreement[]> {
    return (await this.listAgreements(request.learnerRef))
      .filter(item => !request.afterId || Number(item.agreementRef.slice('family-agreement:'.length)) > request.afterId)
      .filter(item => !request.status || (request.status === 'requires_response' ? item.status === 'proposed' : item.status !== 'proposed'))
      .slice(0, request.take)
  }

  async countAgreements(learnerRef: string): Promise<{ requiresResponse: number; resolved: number }> {
    const agreements = await this.listAgreements(learnerRef)
    return { requiresResponse: agreements.filter(item => item.status === 'proposed').length, resolved: agreements.filter(item => item.status !== 'proposed').length }
  }

  async transitionAgreement(
    request: RespondFamilyAgreementTransition,
  ): Promise<StoredFamilyAgreement | null> {
    const agreement = this.agreements.get(request.agreementRef)
    if (!agreement || agreement.status !== 'proposed') return null
    agreement.status = request.toStatus
    agreement.confirmedFor = request.confirmedFor
    agreement.statusChangedAt = request.statusChangedAt
    agreement.confirmedAt = request.confirmedAt
    agreement.stateVersion += 1
    return agreement
  }

  async markAgreementMaterialized(agreementRef: string, taskRef: string): Promise<void> {
    const agreement = this.agreements.get(agreementRef)
    if (agreement) agreement.materializedTaskRef = taskRef
  }

  async listStudentChoices(request: { learnerRef: string; localDate: string }): Promise<StoredStudentChoice[]> {
    return [...this.choices.values()].filter(choice => choice.learnerRef === request.learnerRef
      && choice.localDate === request.localDate)
  }

  async createOrReplayStudentChoice(request: CreateStudentChoiceRequest): Promise<{
    choice: StoredStudentChoice
    replayed: boolean
  }> {
    const queueKey = `choice:${request.learnerRef}:${request.localDate}`
    const run = (this.queues.get(queueKey) || Promise.resolve()).then(() => {
      const key = `${request.learnerRef}|${request.idempotencyKey}`
      const recorded = this.choiceIdempotencies.get(key)
      if (recorded) {
        const choice = this.choices.get(recorded)!
        if (choice.commandFingerprint !== request.commandFingerprint) {
          throw new LearningCoreError('idempotency_conflict', '自主选择幂等键与已有记录冲突')
        }
        return { choice, replayed: true }
      }
      const active = [...this.choices.values()].find(choice => choice.learnerRef === request.learnerRef
        && choice.localDate === request.localDate && choice.candidateKey === request.candidateKey
        && choice.consumedAt === null)
      if (active) {
        this.choiceIdempotencies.set(key, active.choiceRef)
        return { choice: active, replayed: true }
      }
      const choiceRef = `student-choice:${this.nextChoiceId++}`
      const choice = { choiceRef, learnerRef: request.learnerRef, localDate: request.localDate,
        timezone: request.timezone, candidateKey: request.candidateKey, snapshot: request.snapshot,
        commandFingerprint: request.commandFingerprint, idempotencyKey: request.idempotencyKey, consumedAt: null }
      this.choices.set(choiceRef, choice)
      this.choiceIdempotencies.set(key, choiceRef)
      return { choice, replayed: false }
    })
    this.queues.set(queueKey, run.catch(() => undefined))
    return run
  }

  async markStudentChoiceMaterialized(request: { choiceRef: string; taskRef: string; consumedAt: string }): Promise<void> {
    const choice = this.choices.get(request.choiceRef)
    if (!choice) throw new LearningCoreError('invalid_state', '自主选择不存在')
    if (choice.materializedTaskRef && choice.materializedTaskRef !== request.taskRef) {
      throw new LearningCoreError('idempotency_conflict', '自主选择已关联其他任务')
    }
    choice.materializedTaskRef = request.taskRef
    choice.consumedAt = request.consumedAt
  }

  async createGuardianFamilyAgreementSnapshot(
    request: CreateGuardianFamilyAgreementSnapshotRequest,
  ) {
    const asOf = new Date().toISOString()
    const items = request.project((await this.listAgreements(request.learnerRef))
      .filter(agreement => agreement.parentRef === request.parentRef), asOf)
    const snapshot = {
      snapshotRef: this.snapshotRef(),
      parentRef: request.parentRef,
      learnerRef: request.learnerRef,
      asOf,
      timezone: request.timezone,
      schemaVersion: request.schemaVersion,
      expiresAt: new Date(Date.parse(asOf) + request.ttlMs).toISOString(),
      itemCount: items.length,
    }
    this.guardianSnapshots.set(snapshot.snapshotRef, { snapshot, items: items.map(item => ({ ...item, candidate: { ...item.candidate } })) })
    return snapshot
  }

  async readGuardianFamilyAgreementSnapshotPage(request: { snapshotRef: string; position: number; take: number }) {
    const entry = this.guardianSnapshots.get(request.snapshotRef)
    if (!entry || Date.parse(entry.snapshot.expiresAt) <= Date.now()) return null
    if (request.position > entry.snapshot.itemCount) return { snapshot: entry.snapshot, items: [] }
    const expected = Math.min(request.take, entry.snapshot.itemCount - request.position)
    const items = entry.items.slice(request.position, request.position + request.take)
    if (!Number.isSafeInteger(expected) || expected < 0 || items.length !== expected) {
      throw new Error('guardian_family_agreement_snapshot_page_incomplete')
    }
    return { snapshot: entry.snapshot, items: items.map(item => ({ ...item, candidate: { ...item.candidate } })) }
  }

  async deleteExpiredGuardianFamilyAgreementSnapshots(): Promise<number> {
    const now = Date.now()
    let deleted = 0
    for (const [ref, entry] of this.guardianSnapshots) {
      if (Date.parse(entry.snapshot.expiresAt) <= now) {
        this.guardianSnapshots.delete(ref)
        deleted += 1
      }
    }
    return deleted
  }

  private snapshotRef(): string {
    const id = (this.nextGuardianSnapshotId++).toString(16).padStart(12, '0')
    return `00000000-0000-4000-8000-${id}`
  }

  private toStoredItem(item: NewPlanItem): StoredPlanItem {
    return { ...item, itemRef: `plan-item:${this.nextItemId++}` }
  }

  private dayKey(learnerRef: string, localDate: string): string {
    return `${learnerRef}|${localDate}`
  }
}

/** 可脚本化的候选来源：测试按序或按固定集合提供候选。 */
export class InMemoryPlanCandidateSource implements PlanCandidateSource {
  private readonly materializedTasks = new Map<string, string>()
  constructor(private candidates: PlanCandidate[] = []) {}

  setCandidates(candidates: PlanCandidate[]): void {
    this.candidates = candidates
  }

  markMaterialized(candidateKey: string, taskRef: string): void {
    this.materializedTasks.set(candidateKey, taskRef)
  }

  async collect(_request: PlanCandidateRequest): Promise<PlanCandidate[]> {
    return this.candidates.map(candidate => {
      const taskRef = this.materializedTasks.get(candidate.candidateKey)
      return taskRef
        ? {
            ...candidate,
            existingTaskRef: taskRef,
            action: { kind: 'enter_task' as const, target: candidate.action.target },
          }
        : { ...candidate }
    })
  }
}

/**
 * 已确认家庭约定候选源：与生产中任务候选源同源——确认并物化后，
 * 约定以 family_agreement 候选携带既有 taskRef 回到计划。
 */
class ConfirmedAgreementCandidateSource implements PlanCandidateSource {
  constructor(private readonly store: InMemoryLearningPlanStore) {}

  async collect(request: PlanCandidateRequest): Promise<PlanCandidate[]> {
    const agreements = await this.store.listAgreements(request.learnerRef)
    return agreements
      .filter(agreement => agreement.status === 'confirmed')
      .map(agreement => ({
        candidateKey: agreement.candidateKey,
        sourceType: 'family_agreement' as const,
        sourceSnapshot: { agreementRef: agreement.agreementRef },
        title: agreement.snapshot.title,
        description: agreement.snapshot.description,
        scheduledFor: agreement.confirmedFor,
        dueAt: null,
        ...(agreement.materializedTaskRef
          ? { existingTaskRef: agreement.materializedTaskRef }
          : {}),
        action: agreement.materializedTaskRef
          ? { kind: 'enter_task' as const, target: agreement.snapshot.action.target }
          : agreement.snapshot.action,
      }))
  }
}

class StudentChoiceCandidateSource implements PlanCandidateSource {
  constructor(private readonly store: InMemoryLearningPlanStore) {}
  async collect(request: PlanCandidateRequest): Promise<PlanCandidate[]> {
    return (await this.store.listStudentChoices({ learnerRef: request.learnerRef, localDate: request.localDate }))
      .filter(choice => choice.consumedAt === null).map(choice => ({
      candidateKey: choice.choiceRef,
      sourceType: 'student_choice' as const,
      sourceSnapshot: { choiceRef: choice.choiceRef, selectedCandidateKey: choice.candidateKey },
      title: choice.snapshot.title,
      description: choice.snapshot.description,
      scheduledFor: null,
      dueAt: null,
      ...(choice.snapshot.existingTaskRef ? { existingTaskRef: choice.snapshot.existingTaskRef } : {}),
      action: choice.snapshot.action,
    }))
  }
}

function inMemoryPlanAccess(bindings: Array<{ parentRef: string; learnerRef: string }>): LearningAccess {
  return {
    authorize: async query => {
      const allowed = query.actor.role === 'parent'
        && bindings.some(binding => (
          binding.parentRef === query.actor.actorId && binding.learnerRef === query.learnerRef
        ))
      return allowed
        ? {
            decision: 'allow' as const,
            reason: 'guardian_binding' as const,
            accessMode: 'guardian_binding' as const,
          capability: query.capability,
          parentRef: query.actor.actorId,
          learnerRef: query.learnerRef,
          projectionScope: 'guardian_summary' as const,
          auditRef: 'learning-access-audit:allow',
        }
        : {
          decision: 'deny' as const,
          reason: 'not_authorized' as const,
          capability: query.capability,
          learnerRef: query.learnerRef,
          auditRef: 'learning-access-audit:deny',
        }
    },
    listBoundLearners: async query => ({
      learners: bindings
        .filter(binding => binding.parentRef === query.actor.actorId)
        .map(binding => ({
          learnerRef: binding.learnerRef,
          displayName: binding.learnerRef,
          accessMode: 'guardian_binding' as const,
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

export type InMemoryLearningPlanOptions = {
  guardianBindings?: Array<{ parentRef: string; learnerRef: string }>
  intervention?: Intervention
  access?: LearningAccess
  learningUnit?: import('../../../public/v1').LearningUnit
}

export class InMemoryLearningPlan implements LearningPlan {
  readonly store: InMemoryLearningPlanStore
  readonly candidateSource: InMemoryPlanCandidateSource
  private readonly handler: LearningPlanHandler

  constructor(
    candidates: PlanCandidate[] = [],
    options: InMemoryLearningPlanOptions = {},
  ) {
    this.store = new InMemoryLearningPlanStore()
    this.candidateSource = new InMemoryPlanCandidateSource(candidates)
    this.store.setMaterializedCandidateSink((candidateKey, taskRef) => {
      this.candidateSource.markMaterialized(candidateKey, taskRef)
    })
    this.handler = new LearningPlanHandler(
      this.store,
      [this.candidateSource, new ConfirmedAgreementCandidateSource(this.store), new StudentChoiceCandidateSource(this.store)],
      options.intervention,
      options.access || inMemoryPlanAccess(options.guardianBindings || []),
      undefined,
      options.learningUnit,
    )
  }

  async read(query: LearnerTodayPlanQuery): Promise<LearnerTodayPlanProjection>
  async read(query: GuardianActionCandidatesQuery): Promise<GuardianActionCandidatesProjection>
  async read(query: LearnerFamilyAgreementsQuery): Promise<LearnerFamilyAgreementsProjection>
  async read(query: LearnerChoiceCandidatesQuery): Promise<LearnerChoiceCandidatesProjection>
  async read(query: import('../../public/v1').GuardianFamilyAgreementsQuery): Promise<import('../../public/v1').GuardianFamilyAgreementsProjection>
  async read(query: LearningPlanQuery): Promise<LearningPlanProjection>
  async read(query: LearningPlanQuery): Promise<LearningPlanProjection> {
    return this.handler.read(query as LearnerTodayPlanQuery)
  }

  async countLearnerFamilyAgreements(input: { actor: ActorContext; context: LearningAccessContext }) {
    return this.handler.countLearnerFamilyAgreements(input)
  }

  async dispatch(command: CommitPlanItemCommand): Promise<CommitPlanItemOutcome>
  async dispatch(command: ProposeFamilyAgreementCommand): Promise<FamilyAgreementOutcome>
  async dispatch(command: RespondFamilyAgreementCommand): Promise<FamilyAgreementOutcome>
  async dispatch(command: SelectPlanCandidateCommand): Promise<StudentChoiceOutcome>
  async dispatch(command: LearningPlanCommand): Promise<LearningPlanOutcome>
  async dispatch(command: LearningPlanCommand): Promise<LearningPlanOutcome> {
    return this.handler.dispatch(command as CommitPlanItemCommand)
  }

  async scope(input: { learnerRef: `student:${number}`; occurredAt: string }) {
    return this.handler.scope(input)
  }
  async localDate(input: { learnerRef: `student:${number}`; occurredAt: string }) { return this.handler.localDate(input) }
  async range(input: { startDate: string; endDate: string }) { return this.handler.range(input) }
  async month(input: Parameters<LearningPlanHandler['month']>[0]) { return this.handler.month(input) }
  async normalizeClosedPeriod(input: Parameters<LearningPlanHandler['normalizeClosedPeriod']>[0]) { return this.handler.normalizeClosedPeriod(input) }
  async nextClosedPeriod(input: Parameters<LearningPlanHandler['nextClosedPeriod']>[0]) { return this.handler.nextClosedPeriod(input) }

  async handleEvidenceRecorded(event: unknown): Promise<void> {
    return this.handler.handleEvidenceRecorded(event as never)
  }
}

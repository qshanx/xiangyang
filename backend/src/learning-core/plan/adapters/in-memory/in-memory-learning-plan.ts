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
} from '../../../public/v1'
import { LearningCoreError } from '../../../public/v1'
import type { LearningAccess } from '../../../access/public/v1'
import type {
  CreateFamilyAgreementRequest,
  LearningPlanStore,
  NewPlanItem,
  PlanCandidateRequest,
  PlanCandidateSource,
  RespondFamilyAgreementTransition,
  StoredFamilyAgreement,
  StoredPlanItem,
  StoredPlanVersion,
} from '../../implementation/learning-plan-ports'
import { LearningPlanHandler } from '../../implementation/learning-plan-handler'
import { samePlanItems, type PlanCandidate } from '../../implementation/plan-priority'

export class InMemoryLearningPlanStore implements LearningPlanStore {
  private readonly versionsByDay = new Map<string, StoredPlanVersion[]>()
  private readonly agreements = new Map<string, StoredFamilyAgreement & {
    idempotencyKey: string
    commandFingerprint: string
  }>()
  private readonly queues = new Map<string, Promise<unknown>>()
  private nextVersionId = 1
  private nextItemId = 1
  private nextAgreementId = 1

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
    }
  }

  async createOrReplayAgreement(request: CreateFamilyAgreementRequest): Promise<{
    agreement: StoredFamilyAgreement
    replayed: boolean
  }> {
    const key = `agreement:${request.learnerRef}|${request.idempotencyKey}`
    const run = (this.queues.get(key) || Promise.resolve()).then(() => {
      const existing = [...this.agreements.values()].find(agreement => (
        agreement.learnerRef === request.learnerRef
        && agreement.idempotencyKey === request.idempotencyKey
      ))
      if (existing) {
        if (existing.commandFingerprint !== request.commandFingerprint) {
          throw new LearningCoreError('idempotency_conflict', '家庭约定幂等键与已有记录冲突')
        }
        return { agreement: existing, replayed: true }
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

  private toStoredItem(item: NewPlanItem): StoredPlanItem {
    return { ...item, itemRef: `plan-item:${this.nextItemId++}` }
  }

  private dayKey(learnerRef: string, localDate: string): string {
    return `${learnerRef}|${localDate}`
  }
}

/** 可脚本化的候选来源：测试按序或按固定集合提供候选。 */
export class InMemoryPlanCandidateSource implements PlanCandidateSource {
  constructor(private candidates: PlanCandidate[] = []) {}

  setCandidates(candidates: PlanCandidate[]): void {
    this.candidates = candidates
  }

  async collect(_request: PlanCandidateRequest): Promise<PlanCandidate[]> {
    return this.candidates.map(candidate => ({ ...candidate }))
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
        action: agreement.snapshot.action,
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
          capability: query.capability,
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
        .map(binding => ({ learnerRef: binding.learnerRef, displayName: binding.learnerRef })),
      auditRef: 'learning-access-audit:list',
    }),
    listAuthorizedLearners: async () => ({ learners: [], auditRef: 'learning-access-audit:list' }),
    changeRelation: async () => {
      throw new LearningCoreError('dependency_unavailable', 'In-memory relation changes are not configured')
    },
  }
}

export type InMemoryLearningPlanOptions = {
  guardianBindings?: Array<{ parentRef: string; learnerRef: string }>
  intervention?: Intervention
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
    this.handler = new LearningPlanHandler(
      this.store,
      [this.candidateSource, new ConfirmedAgreementCandidateSource(this.store)],
      options.intervention,
      inMemoryPlanAccess(options.guardianBindings || []),
    )
  }

  async read(query: LearnerTodayPlanQuery): Promise<LearnerTodayPlanProjection>
  async read(query: GuardianActionCandidatesQuery): Promise<GuardianActionCandidatesProjection>
  async read(query: LearnerFamilyAgreementsQuery): Promise<LearnerFamilyAgreementsProjection>
  async read(query: LearningPlanQuery): Promise<LearningPlanProjection>
  async read(query: LearningPlanQuery): Promise<LearningPlanProjection> {
    return this.handler.read(query as LearnerTodayPlanQuery)
  }

  async dispatch(command: CommitPlanItemCommand): Promise<CommitPlanItemOutcome>
  async dispatch(command: ProposeFamilyAgreementCommand): Promise<FamilyAgreementOutcome>
  async dispatch(command: RespondFamilyAgreementCommand): Promise<FamilyAgreementOutcome>
  async dispatch(command: LearningPlanCommand): Promise<LearningPlanOutcome>
  async dispatch(command: LearningPlanCommand): Promise<LearningPlanOutcome> {
    return this.handler.dispatch(command as CommitPlanItemCommand)
  }

  async handleEvidenceRecorded(event: unknown): Promise<void> {
    return this.handler.handleEvidenceRecorded(event as never)
  }
}

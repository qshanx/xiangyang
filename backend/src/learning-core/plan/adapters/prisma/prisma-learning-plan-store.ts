import { LearningCoreError } from '../../../public/v1'
import { requireCanonicalNumericLearningRef } from '../../../implementation/require-command-learning-ref'
import type {
  PlanItemAction,
  PlanItemSourceType,
} from '../../public/v1'
import type {
  CreateFamilyAgreementRequest,
  FamilyAgreementSnapshot,
  LearningPlanStore,
  NewPlanItem,
  RespondFamilyAgreementTransition,
  StoredFamilyAgreement,
  StoredPlanItem,
  StoredPlanVersion,
} from '../../implementation/learning-plan-ports'
import { samePlanItems } from '../../implementation/plan-priority'

/**
 * LearningPlan 的 Prisma 持久化适配。
 * 版本链并发保护：同一学生同一本地日期的版本创建在
 * pg_advisory_xact_lock 内串行化；已存版本不就地改写排序与项目，
 * 仅允许回写物化任务关联。
 */

type StoredVersionRow = {
  id: number
  learnerId: number
  localDate: string
  timezone: string
  version: number
  changeReason: string
  items?: StoredItemRow[]
}

type StoredItemRow = {
  id: number
  planVersionId: number
  candidateKey: string
  sourceType: string
  sourceSnapshot: unknown
  title: string
  description: string | null
  action: unknown
  priorityTier: number
  rank: number
  role: string
  priorityReason: string
  existingTaskId: number | null
  materializedTaskId: number | null
  scheduledFor: Date | null
}

type StoredAgreementRow = {
  id: number
  parentId: number
  learnerId: number
  candidateKey: string
  candidateSnapshot: unknown
  proposedFor: Date
  confirmedFor: Date | null
  status: string
  stateVersion: number
  commandFingerprint: string
  proposedAt: Date
  statusChangedAt: Date | null
  confirmedAt: Date | null
  materializedTaskId: number | null
}

type PlanStore = {
  $transaction?<T>(work: (transaction: PlanStore) => Promise<T>): Promise<T>
  $executeRawUnsafe?(query: string, ...values: unknown[]): Promise<unknown>
  learningPlanVersion: {
    findFirst(args: unknown): Promise<StoredVersionRow | null>
    create(args: unknown): Promise<StoredVersionRow>
  }
  learningPlanItem: {
    findUnique(args: unknown): Promise<StoredItemRow | null>
    update(args: unknown): Promise<StoredItemRow>
  }
  familyAgreement: {
    create(args: unknown): Promise<StoredAgreementRow>
    findFirst(args: unknown): Promise<StoredAgreementRow | null>
    findUnique(args: unknown): Promise<StoredAgreementRow | null>
    findMany(args: unknown): Promise<StoredAgreementRow[]>
    updateMany(args: unknown): Promise<{ count: number }>
    update(args: unknown): Promise<StoredAgreementRow>
  }
}

const ITEM_SELECT = {
  id: true,
  planVersionId: true,
  candidateKey: true,
  sourceType: true,
  sourceSnapshot: true,
  title: true,
  description: true,
  action: true,
  priorityTier: true,
  rank: true,
  role: true,
  priorityReason: true,
  existingTaskId: true,
  materializedTaskId: true,
  scheduledFor: true,
} as const

const ITEMS_BY_RANK_SELECT = {
  orderBy: { rank: 'asc' },
  select: ITEM_SELECT,
} as const

const VERSION_SELECT = {
  id: true,
  learnerId: true,
  localDate: true,
  timezone: true,
  version: true,
  changeReason: true,
} as const

const AGREEMENT_SELECT = {
  id: true,
  parentId: true,
  learnerId: true,
  candidateKey: true,
  candidateSnapshot: true,
  proposedFor: true,
  confirmedFor: true,
  status: true,
  stateVersion: true,
  commandFingerprint: true,
  proposedAt: true,
  statusChangedAt: true,
  confirmedAt: true,
  materializedTaskId: true,
} as const

export class PrismaLearningPlanStore implements LearningPlanStore {
  constructor(private readonly store: PlanStore) {}

  async readCurrentVersion(request: {
    learnerRef: string
    localDate: string
  }): Promise<StoredPlanVersion | null> {
    const row = await this.store.learningPlanVersion.findFirst({
      where: {
        learnerId: this.learnerId(request.learnerRef),
        localDate: request.localDate,
      },
      orderBy: { version: 'desc' },
      select: { ...VERSION_SELECT, items: ITEMS_BY_RANK_SELECT },
    })
    return row ? this.toStoredVersion(row) : null
  }

  async createNextVersion(request: {
    learnerRef: string
    localDate: string
    timezone: string
    changeReason: StoredPlanVersion['changeReason']
    items: NewPlanItem[]
  }): Promise<StoredPlanVersion> {
    if (!this.store.$transaction) throw new Error('learning_plan_requires_transaction')
    return this.store.$transaction(async transaction => {
      const learnerId = this.learnerId(request.learnerRef)
      // 同一学生同一业务日期的版本创建在事务咨询锁内串行；
      // 锁键含本地日期哈希，避免跨日期互相阻塞。
      if (!transaction.$executeRawUnsafe) {
        throw new Error('learning_plan_requires_learner_lock')
      }
      await transaction.$executeRawUnsafe(
        'SELECT pg_advisory_xact_lock($1, $2)',
        20260826,
        learnerId,
      )
      const current = await transaction.learningPlanVersion.findFirst({
        where: { learnerId, localDate: request.localDate },
        orderBy: { version: 'desc' },
        select: { ...VERSION_SELECT, items: ITEMS_BY_RANK_SELECT },
      })
      if (current && samePlanItems(this.toStoredVersion(current).items, request.items)) {
        // 在同一咨询锁临界区判定等价：首版和后续重排的并发重放都只返回既有版本。
        return this.toStoredVersion(current)
      }
      const created = await transaction.learningPlanVersion.create({
        data: {
          learnerId,
          localDate: request.localDate,
          timezone: request.timezone,
          version: (current?.version || 0) + 1,
          changeReason: request.changeReason,
          items: {
            create: request.items.map(item => ({
              candidateKey: item.candidateKey,
              sourceType: item.sourceType,
              sourceSnapshot: item.sourceSnapshot === undefined
                ? undefined
                : item.sourceSnapshot as object,
              title: item.title,
              description: item.description,
              action: item.action as object,
              priorityTier: item.priorityTier,
              rank: item.rank,
              role: item.role,
              priorityReason: item.priorityReason,
              existingTaskId: item.taskRef
                ? requireCanonicalNumericLearningRef(item.taskRef, 'daily-task')
                : null,
              scheduledFor: item.scheduledFor ? new Date(item.scheduledFor) : null,
            })),
          },
        },
        select: { ...VERSION_SELECT, items: ITEMS_BY_RANK_SELECT },
      })
      return this.toStoredVersion(created)
    })
  }

  async readItem(
    itemRef: string,
  ): Promise<{ version: StoredPlanVersion; item: StoredPlanItem } | null> {
    const itemId = requireCanonicalNumericLearningRef(itemRef, 'plan-item')
    const row = await this.store.learningPlanItem.findUnique({
      where: { id: itemId },
      select: ITEM_SELECT,
    })
    if (!row) return null
    const version = await this.store.learningPlanVersion.findFirst({
      where: { id: row.planVersionId },
      select: { ...VERSION_SELECT, items: ITEMS_BY_RANK_SELECT },
    })
    if (!version) throw new LearningCoreError('invalid_state', '计划项缺少所属版本')
    return { version: this.toStoredVersion(version), item: this.toStoredItem(row) }
  }

  async markItemMaterialized(itemRef: string, taskRef: string): Promise<void> {
    await this.store.learningPlanItem.update({
      where: { id: requireCanonicalNumericLearningRef(itemRef, 'plan-item') },
      data: {
        materializedTaskId: requireCanonicalNumericLearningRef(taskRef, 'daily-task'),
      },
      select: { id: true },
    })
  }

  async createOrReplayAgreement(request: CreateFamilyAgreementRequest): Promise<{
    agreement: StoredFamilyAgreement
    replayed: boolean
  }> {
    if (!this.store.$transaction) throw new Error('family_agreement_requires_transaction')
    return this.store.$transaction(async transaction => {
      const learnerId = this.learnerId(request.learnerRef)
      if (!transaction.$executeRawUnsafe) {
        throw new Error('family_agreement_requires_learner_lock')
      }
      await transaction.$executeRawUnsafe(
        'SELECT pg_advisory_xact_lock($1, $2)',
        20260827,
        learnerId,
      )
      const existing = await transaction.familyAgreement.findFirst({
        where: { learnerId, idempotencyKey: request.idempotencyKey },
        select: AGREEMENT_SELECT,
      })
      if (existing) {
        const agreement = this.toStoredAgreement(existing)
        if (agreement.commandFingerprint !== request.commandFingerprint) {
          throw new LearningCoreError('idempotency_conflict', '家庭约定幂等键与已有记录冲突')
        }
        return { agreement, replayed: true }
      }
      const row = await transaction.familyAgreement.create({
        data: {
          parentId: requireCanonicalNumericLearningRef(request.parentRef, 'parent'),
          learnerId,
          candidateKey: request.candidateKey,
          candidateSnapshot: request.snapshot as object,
          proposedFor: new Date(request.proposedFor),
          proposedAt: new Date(request.proposedAt),
          status: 'proposed',
          idempotencyKey: request.idempotencyKey,
          commandFingerprint: request.commandFingerprint,
        },
        select: AGREEMENT_SELECT,
      })
      return { agreement: this.toStoredAgreement(row), replayed: false }
    })
  }

  async readAgreement(agreementRef: string): Promise<StoredFamilyAgreement | null> {
    const row = await this.store.familyAgreement.findUnique({
      where: { id: requireCanonicalNumericLearningRef(agreementRef, 'family-agreement') },
      select: AGREEMENT_SELECT,
    })
    return row ? this.toStoredAgreement(row) : null
  }

  async listAgreements(learnerRef: string): Promise<StoredFamilyAgreement[]> {
    const rows = await this.store.familyAgreement.findMany({
      where: { learnerId: this.learnerId(learnerRef) },
      orderBy: { id: 'asc' },
      select: AGREEMENT_SELECT,
    })
    return rows.map(row => this.toStoredAgreement(row))
  }

  /**
   * 并发安全的约定状态迁移：条件更新仅当仍处于 proposed 时生效；
   * 竞争失败返回 null，由调用方重读后按重放处理。
   */
  async transitionAgreement(
    request: RespondFamilyAgreementTransition,
  ): Promise<StoredFamilyAgreement | null> {
    const id = requireCanonicalNumericLearningRef(request.agreementRef, 'family-agreement')
    const updated = await this.store.familyAgreement.updateMany({
      where: { id, status: 'proposed' },
      data: {
        status: request.toStatus,
        confirmedFor: request.confirmedFor ? new Date(request.confirmedFor) : null,
        statusChangedAt: new Date(request.statusChangedAt),
        confirmedAt: request.confirmedAt ? new Date(request.confirmedAt) : null,
        stateVersion: { increment: 1 },
      },
    })
    if (updated.count === 0) return null
    const row = await this.store.familyAgreement.findUnique({
      where: { id },
      select: AGREEMENT_SELECT,
    })
    if (!row) throw new LearningCoreError('not_found', '家庭约定不存在')
    return this.toStoredAgreement(row)
  }

  async markAgreementMaterialized(agreementRef: string, taskRef: string): Promise<void> {
    await this.store.familyAgreement.update({
      where: { id: requireCanonicalNumericLearningRef(agreementRef, 'family-agreement') },
      data: {
        materializedTaskId: requireCanonicalNumericLearningRef(taskRef, 'daily-task'),
      },
      select: { id: true },
    })
  }

  private toStoredVersion(row: StoredVersionRow): StoredPlanVersion {
    const items = (row.items || []).map(item => this.toStoredItem(item))
    return {
      planRef: `learning-plan:${row.id}`,
      learnerRef: `student:${row.learnerId}`,
      localDate: row.localDate,
      timezone: row.timezone,
      version: row.version,
      changeReason: row.changeReason as StoredPlanVersion['changeReason'],
      items,
    }
  }

  private toStoredItem(row: StoredItemRow): StoredPlanItem {
    const taskId = row.materializedTaskId ?? row.existingTaskId
    return {
      itemRef: `plan-item:${row.id}`,
      candidateKey: row.candidateKey,
      sourceType: row.sourceType as PlanItemSourceType,
      sourceSnapshot: row.sourceSnapshot,
      title: row.title,
      description: row.description,
      action: row.action as PlanItemAction,
      priorityTier: row.priorityTier,
      rank: row.rank,
      role: row.role === 'main' ? 'main' : 'optional',
      priorityReason: row.priorityReason,
      scheduledFor: row.scheduledFor ? row.scheduledFor.toISOString() : null,
      ...(taskId ? { taskRef: `daily-task:${taskId}` } : {}),
      ...(row.materializedTaskId
        ? { materializedTaskRef: `daily-task:${row.materializedTaskId}` }
        : {}),
    }
  }

  private toStoredAgreement(row: StoredAgreementRow): StoredFamilyAgreement {
    return {
      agreementRef: `family-agreement:${row.id}`,
      parentRef: `parent:${row.parentId}`,
      learnerRef: `student:${row.learnerId}`,
      candidateKey: row.candidateKey,
      snapshot: row.candidateSnapshot as FamilyAgreementSnapshot,
      proposedFor: row.proposedFor.toISOString(),
      confirmedFor: row.confirmedFor ? row.confirmedFor.toISOString() : null,
      proposedAt: row.proposedAt.toISOString(),
      statusChangedAt: row.statusChangedAt ? row.statusChangedAt.toISOString() : null,
      confirmedAt: row.confirmedAt ? row.confirmedAt.toISOString() : null,
      status: row.status as StoredFamilyAgreement['status'],
      stateVersion: row.stateVersion,
      commandFingerprint: row.commandFingerprint,
      ...(row.materializedTaskId
        ? { materializedTaskRef: `daily-task:${row.materializedTaskId}` }
        : {}),
    }
  }

  private learnerId(learnerRef: string): number {
    return requireCanonicalNumericLearningRef(learnerRef, 'student')
  }
}

export function createPrismaLearningPlanStore(store: unknown): PrismaLearningPlanStore {
  return new PrismaLearningPlanStore(store as PlanStore)
}

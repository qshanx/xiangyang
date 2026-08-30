import { randomUUID } from 'node:crypto'
import { LearningCoreError } from '../../../public/v1'
import { requireCanonicalNumericLearningRef } from '../../../implementation/require-command-learning-ref'
import { isCanonicalNumericLearningRef } from '../../../implementation/canonical-learning-ref'
import type {
  PlanItemAction,
  PlanItemSourceType,
} from '../../public/v1'
import { decodePlanItemAction } from '../../public/v1/plan-item-action'
import type {
  CreateFamilyAgreementRequest,
  CreateGuardianFamilyAgreementSnapshotRequest,
  CreateStudentChoiceRequest,
  FamilyAgreementSnapshot,
  LearningPlanStore,
  NewPlanItem,
  RespondFamilyAgreementTransition,
  StoredFamilyAgreement,
  StoredPlanItem,
  StoredPlanVersion,
  StoredStudentChoice,
  StoredGuardianFamilyAgreementSnapshot,
} from '../../implementation/learning-plan-ports'
import type { GuardianFamilyAgreementItem } from '../../public/v1'
import { samePlanItems } from '../../implementation/plan-priority'
import { validateGuardianFamilyAgreementItem } from '../../implementation/guardian-family-agreement-item'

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

type StoredAgreementIdempotencyRow = {
  commandFingerprint: string
  agreement: StoredAgreementRow
}

type StoredChoiceRow = { id: number; learnerId: number; localDate: string; timezone: string; candidateKey: string; candidateSnapshot: unknown; commandFingerprint: string; materializedTaskId: number | null; consumedAt: Date | null }

type StoredGuardianSnapshotRow = {
  snapshotRef: string
  parentId: number
  learnerId: number
  asOf: Date
  timezone: string
  schemaVersion: number
  expiresAt: Date
  itemCount: number
}

type StoredGuardianSnapshotItemRow = {
  agreementRef: string
  safeTitle: string
  candidateType: string
  status: string
  proposedAt: Date
  proposedFor: Date
  confirmedAt: Date | null
  confirmedFor: Date | null
  statusChangedAt: Date | null
  effectiveStatusAt: Date
  isRescheduled: boolean
}

type PlanStore = {
  $transaction?<T>(work: (transaction: PlanStore) => Promise<T>, options?: { isolationLevel: 'RepeatableRead' }): Promise<T>
  $executeRawUnsafe?(query: string, ...values: unknown[]): Promise<unknown>
  $queryRawUnsafe?<T>(query: string, ...values: unknown[]): Promise<T>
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
    count(args: unknown): Promise<number>
    updateMany(args: unknown): Promise<{ count: number }>
    update(args: unknown): Promise<StoredAgreementRow>
  }
  familyAgreementIdempotency?: {
    findFirst(args: unknown): Promise<StoredAgreementIdempotencyRow | null>
    create(args: unknown): Promise<unknown>
  }
  studentPlanChoice?: {
    findUnique(args: unknown): Promise<StoredChoiceRow | null>
    findMany(args: unknown): Promise<StoredChoiceRow[]>
    create(args: unknown): Promise<StoredChoiceRow>
    update(args: unknown): Promise<StoredChoiceRow>
  }
  guardianFamilyAgreementPageSnapshot?: {
    create(args: unknown): Promise<StoredGuardianSnapshotRow>
    findUnique(args: unknown): Promise<StoredGuardianSnapshotRow | null>
    deleteMany(args: unknown): Promise<{ count: number }>
  }
  guardianFamilyAgreementPageSnapshotItem?: {
    findMany(args: unknown): Promise<StoredGuardianSnapshotItemRow[]>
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

const GUARDIAN_SNAPSHOT_SELECT = {
  snapshotRef: true,
  parentId: true,
  learnerId: true,
  asOf: true,
  timezone: true,
  schemaVersion: true,
  expiresAt: true,
  itemCount: true,
} as const

const GUARDIAN_SNAPSHOT_ITEM_SELECT = {
  agreementRef: true,
  safeTitle: true,
  candidateType: true,
  status: true,
  proposedAt: true,
  proposedFor: true,
  confirmedAt: true,
  confirmedFor: true,
  statusChangedAt: true,
  effectiveStatusAt: true,
  isRescheduled: true,
} as const

export class PrismaLearningPlanStore implements LearningPlanStore {
  async readCalendarRevision(learnerRef: string): Promise<number | null> {
    const learnerId = this.learnerId(learnerRef)
    try {
      const row = await (this.store as any).learningCalendarRevision.findUnique({
        where: { learnerId }, select: { revision: true },
      }) as { revision: number } | null
      return row?.revision ?? null
    } catch {
      throw new LearningCoreError('dependency_unavailable', '学习日历版本暂时无法读取')
    }
  }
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
      // 两个确定的安全整数绑定 learner 和业务日；负 YYYYMMDD 是计划版本的
      // 专属锁域，既避免不同业务日互相阻塞，也不与自主选择的正 YYYYMMDD 碰撞。
      if (!transaction.$executeRawUnsafe) {
        throw new Error('learning_plan_requires_learner_lock')
      }
      await transaction.$executeRawUnsafe(
        'SELECT pg_advisory_xact_lock($1::integer, $2::integer)',
        learnerId,
        this.planVersionLocalDateLockKey(request.localDate),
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
        'SELECT pg_advisory_xact_lock($1::integer, $2::integer)',
        20260827,
        learnerId,
      )
      const recorded = transaction.familyAgreementIdempotency
        ? await transaction.familyAgreementIdempotency.findFirst({
            where: { learnerId, idempotencyKey: request.idempotencyKey },
            select: { commandFingerprint: true, agreement: { select: AGREEMENT_SELECT } },
          })
        : null
      if (recorded) {
        if (recorded.commandFingerprint !== request.commandFingerprint) {
          throw new LearningCoreError('idempotency_conflict', '家庭约定幂等键与已有记录冲突')
        }
        return { agreement: this.toStoredAgreement(recorded.agreement), replayed: true }
      }
      // 兼容迁移前的单键记录，正常生产路径一律走上方的幂等映射表。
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
      const proposed = await transaction.familyAgreement.findFirst({
        where: { learnerId, candidateKey: request.candidateKey, status: 'proposed' },
        select: AGREEMENT_SELECT,
      })
      if (proposed) {
        // 网络丢响应/客户端换 key 时复用进行中的业务事实；同 key 的
        // 不同载荷已在上方先按 idempotency key 拒绝。
        await this.recordAgreementIdempotency(transaction, learnerId, request, proposed.id)
        return { agreement: this.toStoredAgreement(proposed), replayed: true }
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
      await this.recordAgreementIdempotency(transaction, learnerId, request, row.id)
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

  async listAgreementsPage(request: { learnerRef: string; afterId?: number; take: number; status?: 'requires_response' | 'resolved' }): Promise<StoredFamilyAgreement[]> {
    const rows = await this.store.familyAgreement.findMany({
      where: { learnerId: this.learnerId(request.learnerRef), ...(request.afterId ? { id: { gt: request.afterId } } : {}), ...(request.status === 'requires_response' ? { status: 'proposed' } : request.status === 'resolved' ? { status: { in: ['confirmed', 'rejected', 'invalidated'] } } : {}) },
      orderBy: { id: 'asc' }, take: request.take, select: AGREEMENT_SELECT,
    })
    return rows.map(row => this.toStoredAgreement(row))
  }

  async countAgreements(learnerRef: string): Promise<{ requiresResponse: number; resolved: number }> {
    const learnerId = this.learnerId(learnerRef)
    const [requiresResponse, resolved] = await Promise.all([
      this.store.familyAgreement.count({ where: { learnerId, status: 'proposed' } }),
      this.store.familyAgreement.count({ where: { learnerId, status: { in: ['confirmed', 'rejected', 'invalidated'] } } }),
    ])
    return { requiresResponse, resolved }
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

  async listStudentChoices(request: { learnerRef: string; localDate: string }): Promise<StoredStudentChoice[]> {
    // 纯粹的旧 Store 测试夹具不含新增表时，读取保持无选择；生产 Prisma Client
    // 一定包含该 model。写命令仍失败关闭，避免把选择伪装成已持久化。
    if (!this.store.studentPlanChoice) return []
    const rows = await this.store.studentPlanChoice.findMany({ where: { learnerId: this.learnerId(request.learnerRef), localDate: request.localDate }, orderBy: { id: 'asc' } })
    return rows.map(row => this.toStoredChoice(row))
  }

  async createOrReplayStudentChoice(request: CreateStudentChoiceRequest): Promise<{ choice: StoredStudentChoice; replayed: boolean }> {
    if (!this.store.studentPlanChoice) throw new Error('student_plan_choice_store_unavailable')
    if (!this.store.$transaction) throw new Error('student_plan_choice_requires_transaction')
    const learnerId = this.learnerId(request.learnerRef)
    try {
      return await this.store.$transaction(async transaction => {
        const choices = transaction.studentPlanChoice
        if (!choices || !transaction.$executeRawUnsafe) {
          throw new Error('student_plan_choice_requires_learner_date_lock')
        }
        // 两个确定的安全整数分别绑定 learner 和 YYYYMMDD；不拼接 SQL，
        // 同一 learner/业务日的 idempotency、候选复用与 create 在一个临界区完成。
        await transaction.$executeRawUnsafe(
          'SELECT pg_advisory_xact_lock($1::integer, $2::integer)',
          learnerId,
          this.choiceLocalDateLockKey(request.localDate),
        )
        const existing = await choices.findUnique({ where: {
          learnerId_idempotencyKey: { learnerId, idempotencyKey: request.idempotencyKey },
        } })
        if (existing) return this.replayChoice(existing, request)
        const active = await choices.findUnique({ where: {
          learnerId_localDate_candidateKey: {
            learnerId, localDate: request.localDate, candidateKey: request.candidateKey,
          },
        } })
        if (active) return { choice: this.toStoredChoice(active), replayed: true }
        const choice = await choices.create({ data: {
          learnerId, localDate: request.localDate, timezone: request.timezone, candidateKey: request.candidateKey,
          candidateSnapshot: request.snapshot as object, idempotencyKey: request.idempotencyKey,
          commandFingerprint: request.commandFingerprint,
        } })
        return { choice: this.toStoredChoice(choice), replayed: false }
      })
    } catch (error: any) {
      // 锁覆盖正常并发；P2002 只是连接重试/跨进程异常竞争的最后防线。
      if (error?.code !== 'P2002') throw error
      const replay = await this.store.studentPlanChoice.findUnique({ where: { learnerId_idempotencyKey: { learnerId, idempotencyKey: request.idempotencyKey } } })
      if (replay) {
        return this.replayChoice(replay, request)
      }
      const concurrent = await this.store.studentPlanChoice.findUnique({ where: { learnerId_localDate_candidateKey: { learnerId, localDate: request.localDate, candidateKey: request.candidateKey } } })
      if (concurrent) return { choice: this.toStoredChoice(concurrent), replayed: true }
      throw new LearningCoreError('dependency_unavailable', '自主选择暂时无法保存')
    }
  }

  async markStudentChoiceMaterialized(request: { choiceRef: string; taskRef: string; consumedAt: string }): Promise<void> {
    if (!this.store.studentPlanChoice) throw new Error('student_plan_choice_store_unavailable')
    const choiceId = requireCanonicalNumericLearningRef(request.choiceRef, 'student-choice')
    await this.store.studentPlanChoice.update({ where: { id: choiceId }, data: {
      materializedTaskId: requireCanonicalNumericLearningRef(request.taskRef, 'daily-task'), consumedAt: new Date(request.consumedAt),
    } })
  }

  async createGuardianFamilyAgreementSnapshot(
    request: CreateGuardianFamilyAgreementSnapshotRequest,
  ): Promise<StoredGuardianFamilyAgreementSnapshot> {
    if (!this.store.$transaction || !this.store.guardianFamilyAgreementPageSnapshot) {
      throw new Error('guardian_family_agreement_snapshot_store_unavailable')
    }
    return this.store.$transaction(async transaction => {
      const snapshots = transaction.guardianFamilyAgreementPageSnapshot
      if (!snapshots) throw new Error('guardian_family_agreement_snapshot_store_unavailable')
      const asOf = await this.guardianTransactionTimestamp(transaction)
      const expiresAt = new Date(Date.parse(asOf) + request.ttlMs).toISOString()
      // 必须在同一 Repeatable Read 事务中取得 DB 时间、读取权威约定、固定顺序并写入全部脱敏 item。
      const rows = await transaction.familyAgreement.findMany({
        where: {
          parentId: requireCanonicalNumericLearningRef(request.parentRef, 'parent'),
          learnerId: this.learnerId(request.learnerRef),
        },
        select: AGREEMENT_SELECT,
      })
      const items = request.project(rows.map(row => this.toStoredAgreement(row)), asOf)
      const snapshot = await snapshots.create({
        data: {
          snapshotRef: randomUUID(),
          parentId: requireCanonicalNumericLearningRef(request.parentRef, 'parent'),
          learnerId: this.learnerId(request.learnerRef),
          asOf: new Date(asOf),
          timezone: request.timezone,
          schemaVersion: request.schemaVersion,
          expiresAt: new Date(expiresAt),
          itemCount: items.length,
          items: { create: items.map((item, ordinal) => ({
            ordinal,
            agreementRef: item.agreementRef,
            safeTitle: item.candidate.safeTitle,
            candidateType: item.candidate.type,
            status: item.status,
            proposedAt: new Date(item.proposedAt),
            proposedFor: new Date(item.proposedFor),
            confirmedAt: item.confirmedAt ? new Date(item.confirmedAt) : null,
            confirmedFor: item.confirmedFor ? new Date(item.confirmedFor) : null,
            statusChangedAt: item.statusChangedAt ? new Date(item.statusChangedAt) : null,
            effectiveStatusAt: new Date(item.effectiveStatusAt),
            isRescheduled: item.isRescheduled,
          })) },
        },
        select: GUARDIAN_SNAPSHOT_SELECT,
      })
      return this.toStoredGuardianSnapshot(snapshot)
    }, { isolationLevel: 'RepeatableRead' })
  }

  async readGuardianFamilyAgreementSnapshotPage(request: {
    snapshotRef: string
    position: number
    take: number
  }) {
    if (!this.store.$transaction || !this.store.guardianFamilyAgreementPageSnapshot || !this.store.guardianFamilyAgreementPageSnapshotItem) {
      throw new Error('guardian_family_agreement_snapshot_store_unavailable')
    }
    return this.store.$transaction(async transaction => {
      const snapshots = transaction.guardianFamilyAgreementPageSnapshot
      const snapshotItems = transaction.guardianFamilyAgreementPageSnapshotItem
      if (!snapshots || !snapshotItems) throw new Error('guardian_family_agreement_snapshot_store_unavailable')
      const now = await this.guardianTransactionTimestamp(transaction)
      const row = await snapshots.findUnique({ where: { snapshotRef: request.snapshotRef }, select: GUARDIAN_SNAPSHOT_SELECT })
      if (!row || row.expiresAt.getTime() <= Date.parse(now)) return null
      const snapshot = this.toStoredGuardianSnapshot(row)
      if (request.position > snapshot.itemCount) return { snapshot, items: [] }
      const expected = Math.min(request.take, snapshot.itemCount - request.position)
      if (!Number.isSafeInteger(expected) || expected < 0) throw new Error('guardian_family_agreement_snapshot_page_invalid')
      const rows = await snapshotItems.findMany({
        where: { snapshotRef: request.snapshotRef }, orderBy: { ordinal: 'asc' },
        skip: request.position, take: request.take, select: GUARDIAN_SNAPSHOT_ITEM_SELECT,
      })
      if (rows.length !== expected) throw new Error('guardian_family_agreement_snapshot_page_incomplete')
      return { snapshot, items: rows.map(item => this.toGuardianSnapshotItem(item)) }
    }, { isolationLevel: 'RepeatableRead' })
  }

  async deleteExpiredGuardianFamilyAgreementSnapshots(): Promise<number> {
    if (!this.store.$executeRawUnsafe || !this.store.guardianFamilyAgreementPageSnapshot) {
      throw new Error('guardian_family_agreement_snapshot_store_unavailable')
    }
    const deleted = await this.store.$executeRawUnsafe(
      // Prisma DateTime 将本表的 timestamp(3) 作为 UTC-naive 写入；用同口径 DB 时钟比较。
      'DELETE FROM "guardian_family_agreement_page_snapshots" WHERE "expires_at" <= transaction_timestamp() AT TIME ZONE \'UTC\'',
    )
    if (typeof deleted !== 'number') throw new Error('guardian_family_agreement_snapshot_delete_invalid')
    return deleted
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
    const action = decodePlanItemAction(row.action)
    if (!action) {
      throw new LearningCoreError('dependency_unavailable', '学习计划动作快照无效')
    }
    return {
      itemRef: `plan-item:${row.id}`,
      candidateKey: row.candidateKey,
      sourceType: row.sourceType as PlanItemSourceType,
      sourceSnapshot: row.sourceSnapshot,
      title: row.title,
      description: row.description,
      action,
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
    const snapshot = row.candidateSnapshot as FamilyAgreementSnapshot
    const action = decodePlanItemAction(snapshot?.action)
    if (!action) {
      throw new LearningCoreError('dependency_unavailable', '家庭约定动作快照无效')
    }
    return {
      agreementRef: `family-agreement:${row.id}`,
      parentRef: `parent:${row.parentId}`,
      learnerRef: `student:${row.learnerId}`,
      candidateKey: row.candidateKey,
      snapshot: { ...snapshot, action },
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

  private toStoredChoice(row: StoredChoiceRow): StoredStudentChoice {
    return { choiceRef: `student-choice:${row.id}`, learnerRef: `student:${row.learnerId}`, localDate: row.localDate, timezone: row.timezone,
      candidateKey: row.candidateKey, snapshot: row.candidateSnapshot as FamilyAgreementSnapshot,
      commandFingerprint: row.commandFingerprint, ...(row.materializedTaskId ? { materializedTaskRef: `daily-task:${row.materializedTaskId}` } : {}),
      consumedAt: row.consumedAt ? row.consumedAt.toISOString() : null }
  }

  private toStoredGuardianSnapshot(row: StoredGuardianSnapshotRow): StoredGuardianFamilyAgreementSnapshot {
    return {
      snapshotRef: row.snapshotRef,
      parentRef: `parent:${row.parentId}`,
      learnerRef: `student:${row.learnerId}`,
      asOf: row.asOf.toISOString(),
      timezone: row.timezone,
      schemaVersion: row.schemaVersion,
      expiresAt: row.expiresAt.toISOString(),
      itemCount: row.itemCount,
    }
  }

  private toGuardianSnapshotItem(row: StoredGuardianSnapshotItemRow): GuardianFamilyAgreementItem {
    return validateGuardianFamilyAgreementItem({
      agreementRef: row.agreementRef,
      candidate: { safeTitle: row.safeTitle, type: row.candidateType as GuardianFamilyAgreementItem['candidate']['type'] },
      status: row.status as GuardianFamilyAgreementItem['status'],
      proposedAt: row.proposedAt.toISOString(),
      proposedFor: row.proposedFor.toISOString(),
      ...(row.confirmedAt ? { confirmedAt: row.confirmedAt.toISOString() } : {}),
      ...(row.confirmedFor ? { confirmedFor: row.confirmedFor.toISOString() } : {}),
      statusChangedAt: row.statusChangedAt ? row.statusChangedAt.toISOString() : null,
      effectiveStatusAt: row.effectiveStatusAt.toISOString(),
      isRescheduled: row.isRescheduled,
    })
  }

  private async guardianTransactionTimestamp(transaction: PlanStore): Promise<string> {
    if (!transaction.$queryRawUnsafe) throw new Error('guardian_family_agreement_snapshot_clock_unavailable')
    const rows = await transaction.$queryRawUnsafe<Array<{ now: Date }>>(
      'SELECT transaction_timestamp() AS now',
    )
    if (!Array.isArray(rows) || rows.length !== 1 || !(rows[0]?.now instanceof Date)
      || !Number.isFinite(rows[0].now.getTime())) {
      throw new Error('guardian_family_agreement_snapshot_clock_invalid')
    }
    return rows[0].now.toISOString()
  }

  private learnerId(learnerRef: string): number {
    return requireCanonicalNumericLearningRef(learnerRef, 'student')
  }

  private planVersionLocalDateLockKey(localDate: string): number {
    return -this.localDateLockValue(localDate, '学习计划本地日期无效')
  }

  private choiceLocalDateLockKey(localDate: string): number {
    return this.localDateLockValue(localDate, '自主选择本地日期无效')
  }

  private localDateLockValue(localDate: string, errorMessage: string): number {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(localDate)
      || new Date(`${localDate}T00:00:00.000Z`).toISOString().slice(0, 10) !== localDate) {
      throw new LearningCoreError('invalid_command', errorMessage)
    }
    const value = Number(localDate.replaceAll('-', ''))
    if (!Number.isSafeInteger(value)) throw new LearningCoreError('invalid_command', errorMessage)
    return value
  }

  private replayChoice(
    row: StoredChoiceRow,
    request: CreateStudentChoiceRequest,
  ): { choice: StoredStudentChoice; replayed: true } {
    if (row.commandFingerprint !== request.commandFingerprint) {
      throw new LearningCoreError('idempotency_conflict', '自主选择幂等键与已有记录冲突')
    }
    return { choice: this.toStoredChoice(row), replayed: true }
  }

  private async recordAgreementIdempotency(
    transaction: PlanStore,
    learnerId: number,
    request: CreateFamilyAgreementRequest,
    agreementId: number,
  ): Promise<void> {
    if (!transaction.familyAgreementIdempotency) return
    await transaction.familyAgreementIdempotency.create({
      data: {
        learnerId,
        idempotencyKey: request.idempotencyKey,
        commandFingerprint: request.commandFingerprint,
        agreementId,
      },
    })
  }
}

export function createPrismaLearningPlanStore(store: unknown): PrismaLearningPlanStore {
  return new PrismaLearningPlanStore(store as PlanStore)
}

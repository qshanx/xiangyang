import type {
  FamilyAgreementStatus,
  LearningPlanChangeReason,
  PlanItemAction,
  PlanItemSourceType,
} from '../public/v1'
import type { PlanCandidate } from './plan-priority'
import type { GuardianFamilyAgreementItem } from '../public/v1'

/**
 * LearningPlan 内部端口。排序与家庭约定规则都在 Handler/纯函数内；
 * Store 只负责版本链、计划项快照与约定状态的持久化与并发保护。
 */

export type PlanCandidateRequest = {
  learnerRef: string
  localDate: string
  timezone: string
  dayStartAt: string
  dayEndAt: string
  now: string
}

export interface PlanCandidateSource {
  collect(request: PlanCandidateRequest): Promise<PlanCandidate[]>
}

export type NewPlanItem = {
  candidateKey: string
  sourceType: PlanItemSourceType
  sourceSnapshot: unknown
  title: string
  description: string | null
  action: PlanItemAction
  priorityTier: number
  rank: number
  role: 'main' | 'optional'
  priorityReason: string
  scheduledFor: string | null
  taskRef?: string
}

export type StoredPlanItem = NewPlanItem & {
  itemRef: string
  /** 只由计划项 commit 写入；已有教师/复测任务不会携带这个标记。 */
  materializedTaskRef?: string
}

export type StoredPlanVersion = {
  planRef: string
  learnerRef: string
  localDate: string
  timezone: string
  version: number
  changeReason: LearningPlanChangeReason
  items: StoredPlanItem[]
}

export type FamilyAgreementSnapshot = {
  sourceType: PlanItemSourceType
  title: string
  description: string | null
  action: PlanItemAction
  existingTaskRef?: string
}

export type StoredFamilyAgreement = {
  agreementRef: string
  parentRef: string
  learnerRef: string
  candidateKey: string
  snapshot: FamilyAgreementSnapshot
  proposedFor: string
  confirmedFor: string | null
  status: FamilyAgreementStatus
  stateVersion: number
  /** 内部幂等比对值；不得透出公共投影。 */
  commandFingerprint: string
  /** 服务端权威时间：提议写入时刻；重放/纯读取不得改变。 */
  proposedAt: string
  /** 状态实际离开 proposed 的服务端业务时间；初始 proposed 为 null。 */
  statusChangedAt: string | null
  /** 仅 confirmed 有值：确认（含改期确认）发生的服务端业务时间。 */
  confirmedAt: string | null
  materializedTaskRef?: string
}

/** 学生自主选择只保存已验证候选的不可变快照，不能保存自由文本或前端路由。 */
export type StoredStudentChoice = {
  choiceRef: string
  learnerRef: string
  localDate: string
  timezone: string
  candidateKey: string
  snapshot: FamilyAgreementSnapshot
  commandFingerprint: string
  materializedTaskRef?: string
  consumedAt: string | null
}

/**
 * 仅为家长约定分页一致性存在的短期脱敏快照。它不是约定事实、历史或通用缓存。
 * owner/learner 只存在服务端行，永不进入 DTO 或 cursor。
 */
export type StoredGuardianFamilyAgreementSnapshot = {
  snapshotRef: string
  parentRef: string
  learnerRef: string
  asOf: string
  timezone: string
  schemaVersion: number
  expiresAt: string
  itemCount: number
}

export type CreateGuardianFamilyAgreementSnapshotRequest = Omit<
  StoredGuardianFamilyAgreementSnapshot,
  'snapshotRef' | 'itemCount' | 'asOf' | 'expiresAt'
> & {
  /** 只能在 Store 的 REPEATABLE READ 事务取得 transaction_timestamp 后调用。 */
  ttlMs: number
  project(agreements: StoredFamilyAgreement[], asOf: string): GuardianFamilyAgreementItem[]
}

export type GuardianFamilyAgreementSnapshotPage = {
  snapshot: StoredGuardianFamilyAgreementSnapshot
  items: GuardianFamilyAgreementItem[]
}

export type CreateStudentChoiceRequest = {
  learnerRef: string
  localDate: string
  timezone: string
  candidateKey: string
  snapshot: FamilyAgreementSnapshot
  idempotencyKey: string
  commandFingerprint: string
}

export type CreateFamilyAgreementRequest = {
  parentRef: string
  learnerRef: string
  candidateKey: string
  snapshot: FamilyAgreementSnapshot
  proposedFor: string
  proposedAt: string
  idempotencyKey: string
  commandFingerprint: string
}

export type RespondFamilyAgreementTransition = {
  agreementRef: string
  toStatus: FamilyAgreementStatus
  confirmedFor: string | null
  /** 本次实际状态迁移的服务端业务时间（写入 statusChangedAt）。 */
  statusChangedAt: string
  /** 仅 confirmed 迁移携带；其他终态为 null。 */
  confirmedAt: string | null
}

export interface LearningPlanStore {
  readCalendarRevision(learnerRef: string): Promise<number | null>
  /** 读取某学生某本地日期的当前（最大版本号）计划版本。 */
  readCurrentVersion(request: {
    learnerRef: string
    localDate: string
  }): Promise<StoredPlanVersion | null>

  /**
   * 在 learner+localDate 事务锁内生成下一版本；并发首版创建返回既有版本，
   * 已存版本的排序与项目不就地改写。
   */
  createNextVersion(request: {
    learnerRef: string
    localDate: string
    timezone: string
    changeReason: LearningPlanChangeReason
    items: NewPlanItem[]
  }): Promise<StoredPlanVersion>

  /** 读取单个计划项及其所属版本（提交承诺时校验归属与当前性）。 */
  readItem(itemRef: string): Promise<{ version: StoredPlanVersion; item: StoredPlanItem } | null>

  /** 回写计划项的物化任务关联；不改变排序与版本。 */
  markItemMaterialized(itemRef: string, taskRef: string): Promise<void>

  /**
   * 同一 learner + idempotencyKey 的原子创建/重放。
   * 相同 fingerprint 返回原约定；不同 fingerprint 必须失败，不能交给调用方先查后写。
   */
  createOrReplayAgreement(request: CreateFamilyAgreementRequest): Promise<{
    agreement: StoredFamilyAgreement
    replayed: boolean
  }>

  readAgreement(agreementRef: string): Promise<StoredFamilyAgreement | null>

  listAgreements(learnerRef: string): Promise<StoredFamilyAgreement[]>
  listAgreementsPage(request: { learnerRef: string; afterId?: number; take: number; status?: 'requires_response' | 'resolved' }): Promise<StoredFamilyAgreement[]>
  countAgreements(learnerRef: string): Promise<{ requiresResponse: number; resolved: number }>

  /**
   * 并发安全的约定状态迁移：仅当当前状态仍为 proposed 时生效，
   * 返回迁移后的约定；竞争失败返回 null。
   */
  transitionAgreement(
    request: RespondFamilyAgreementTransition,
  ): Promise<StoredFamilyAgreement | null>

  markAgreementMaterialized(agreementRef: string, taskRef: string): Promise<void>

  listStudentChoices(request: { learnerRef: string; localDate: string }): Promise<StoredStudentChoice[]>
  createOrReplayStudentChoice(request: CreateStudentChoiceRequest): Promise<{
    choice: StoredStudentChoice
    replayed: boolean
  }>
  markStudentChoiceMaterialized(request: {
    choiceRef: string
    taskRef: string
    consumedAt: string
  }): Promise<void>

  /** 以 REPEATABLE READ 原子固定权威约定的脱敏展示页。 */
  createGuardianFamilyAgreementSnapshot(
    request: CreateGuardianFamilyAgreementSnapshotRequest,
  ): Promise<StoredGuardianFamilyAgreementSnapshot>
  /** 同一 REPEATABLE READ 事务读取行和 item，防止 janitor 造成半页。 */
  readGuardianFamilyAgreementSnapshotPage(request: {
    snapshotRef: string
    position: number
    take: number
  }): Promise<GuardianFamilyAgreementSnapshotPage | null>
  /** 清理时间必须由持久化边界的数据库时钟决定。 */
  deleteExpiredGuardianFamilyAgreementSnapshots(): Promise<number>
}

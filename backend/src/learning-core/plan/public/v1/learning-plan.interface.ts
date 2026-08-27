import type { ActorContext, CommandContext } from '../../../public/v1/learning-unit.interface'
import type { LearningAccessContext } from '../../../access/public/v1'

/**
 * LearningPlan 公共契约（ADR-0009）。
 *
 * LearningPlan 拥有行动候选归一化、固定优先级、学生本地日期、每日计划版本、
 * 排序/变更原因与家庭约定生命周期；它不拥有正式任务的 pending/completed/skipped
 * 状态，任务物化与完成仍由 Intervention 独占。
 */

export type LearningPlanChangeReason =
  | 'initial'
  | 'main_item_completed'
  | 'urgent_teacher_task'
  | 'retest_due'
  | 'family_agreement_confirmed'
  | 'student_commit'

export type PlanItemSourceType =
  | 'teacher_assignment'
  | 'spaced_retest'
  | 'unmastered_reinforcement'
  | 'course_next_lesson'
  | 'family_agreement'
  | 'student_choice'

export type PlanItemAction =
  | { kind: 'enter_task'; route: string }
  | { kind: 'commit_and_start'; route: string }

export type TodayPlanItem = {
  itemRef: string
  candidateKey: string
  sourceType: PlanItemSourceType
  title: string
  description: string | null
  scheduledFor: string | null
  priorityTier: number
  priorityReason: string
  role: 'main' | 'optional'
  taskRef?: string
  action: PlanItemAction
}

export type LearnerTodayPlanQuery = {
  view: 'learner_today_plan'
  actor: ActorContext
  context: LearningAccessContext
}

export type GuardianActionCandidatesQuery = {
  view: 'guardian_action_candidates'
  actor: ActorContext
  learnerRef: string
  context: LearningAccessContext
}

export type LearnerFamilyAgreementsQuery = {
  view: 'learner_family_agreements'
  actor: ActorContext
  context: LearningAccessContext
}

export type LearningPlanQuery =
  | LearnerTodayPlanQuery
  | GuardianActionCandidatesQuery
  | LearnerFamilyAgreementsQuery

export type LearnerTodayPlanProjection = {
  view: 'learner_today_plan'
  learnerRef: string
  planRef: string
  localDate: string
  timezone: string
  version: number
  changeReason: LearningPlanChangeReason
  mainItem: TodayPlanItem | null
  optionalItems: TodayPlanItem[]
}

export type GuardianActionCandidate = {
  itemRef: string
  candidateKey: string
  sourceType: PlanItemSourceType
  title: string
  description: string | null
  scheduledFor: string | null
}

export type GuardianActionCandidatesProjection = {
  view: 'guardian_action_candidates'
  learnerRef: string
  candidates: GuardianActionCandidate[]
}

export type FamilyAgreementStatus = 'proposed' | 'confirmed' | 'rejected' | 'invalidated'

export type FamilyAgreementView = {
  agreementRef: string
  itemRef: string
  parentRef: string
  learnerRef: string
  title: string
  description: string | null
  proposedFor: string
  confirmedFor: string | null
  /** 服务端权威时间：提议成功写入时刻；重放与纯读取不改变。 */
  proposedAt: string
  /** 状态实际离开 proposed 的服务端业务时间；proposed 状态为 null。 */
  statusChangedAt: string | null
  /** 仅 confirmed 有值；改期保留最初 proposedFor 与最终 confirmedFor。 */
  confirmedAt: string | null
  status: FamilyAgreementStatus
  stateVersion: number
}

export type LearnerFamilyAgreementsProjection = {
  view: 'learner_family_agreements'
  learnerRef: string
  agreements: FamilyAgreementView[]
}

export type LearningPlanProjection =
  | LearnerTodayPlanProjection
  | GuardianActionCandidatesProjection
  | LearnerFamilyAgreementsProjection

export type CommitPlanItemCommand = {
  type: 'commit_plan_item'
  actor: ActorContext
  context: CommandContext
  itemRef: string
  scheduledFor?: string
}

export type ProposeFamilyAgreementCommand = {
  type: 'propose_family_agreement'
  actor: ActorContext
  context: CommandContext
  learnerRef: string
  itemRef: string
  proposedFor: string
}

export type FamilyAgreementDecision = 'confirm' | 'reschedule' | 'reject'

export type RespondFamilyAgreementCommand = {
  type: 'respond_family_agreement'
  actor: ActorContext
  context: CommandContext
  agreementRef: string
  decision: FamilyAgreementDecision
  scheduledFor?: string
}

export type LearningPlanCommand =
  | CommitPlanItemCommand
  | ProposeFamilyAgreementCommand
  | RespondFamilyAgreementCommand

export type CommitPlanItemOutcome = {
  kind: 'commit_plan_item'
  itemRef: string
  taskRef: string
  planRef: string
  version: number
  correlationId: string
  replayed: boolean
}

export type FamilyAgreementOutcome = {
  kind: 'family_agreement'
  agreementRef: string
  parentRef: string
  learnerRef: string
  itemRef: string
  status: FamilyAgreementStatus
  proposedFor: string
  confirmedFor: string | null
  proposedAt: string
  statusChangedAt: string | null
  confirmedAt: string | null
  taskRef?: string
  stateVersion: number
  correlationId: string
  replayed: boolean
}

export type LearningPlanOutcome = CommitPlanItemOutcome | FamilyAgreementOutcome

export interface LearningPlan {
  read(query: LearnerTodayPlanQuery): Promise<LearnerTodayPlanProjection>
  read(query: GuardianActionCandidatesQuery): Promise<GuardianActionCandidatesProjection>
  read(query: LearnerFamilyAgreementsQuery): Promise<LearnerFamilyAgreementsProjection>
  read(query: LearningPlanQuery): Promise<LearningPlanProjection>
  dispatch(command: CommitPlanItemCommand): Promise<CommitPlanItemOutcome>
  dispatch(command: ProposeFamilyAgreementCommand): Promise<FamilyAgreementOutcome>
  dispatch(command: RespondFamilyAgreementCommand): Promise<FamilyAgreementOutcome>
  dispatch(command: LearningPlanCommand): Promise<LearningPlanOutcome>
}

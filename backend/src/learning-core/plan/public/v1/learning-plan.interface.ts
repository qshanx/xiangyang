import type { ActorContext, CommandContext } from '../../../public/v1/learning-unit.interface'
import type { LearningAccessContext } from '../../../access/public/v1'
import type { LearningCoachTodayAction } from '../../../coach-action/public/v1'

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

/**
 * 计划只传递来源拥有的稳定领域目标；路由与 HTTP 细节只在前端边缘映射。
 * student_choice 只能复制已验证行动候选的既有 target，不能接收自由文本或自造 target。
 */
export type PlanItemTarget =
  | { kind: 'teacher_task'; taskRef: string }
  | { kind: 'spaced_retest'; taskRef: string; cycleRef: string; lessonRef: string }
  | { kind: 'course_lesson'; lessonRef: string }
  | {
      kind: 'reinforcement_practice'
      lessonRef: string
      chapterRef: string
      knowledgePointRef: string
    }
  /** 存量三题 target 只可读为已退役，绝不能再物化旧练习任务。 */
  | { kind: 'reinforcement_practice_retired'; lessonRef: string; knowledgePointRef: string }

export type PlanItemAction =
  | { kind: 'enter_task'; target: PlanItemTarget }
  | { kind: 'commit_plan_item'; target: PlanItemTarget }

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
  cursor?: string
  status?: 'requires_response' | 'resolved'
  limit?: number
  context: LearningAccessContext
}

export type LearnerChoiceCandidatesQuery = {
  view: 'learner_choice_candidates'
  actor: ActorContext
  context: LearningAccessContext
}

/** 家长只读约定状态；分页快照、cursor 和候选脱敏均留在 LearningPlan 内部。 */
export type GuardianFamilyAgreementsQuery = {
  view: 'guardian_family_agreements'
  actor: ActorContext
  learnerRef: string
  cursor?: string
  context: LearningAccessContext
}

export type LearningPlanQuery =
  | LearnerTodayPlanQuery
  | GuardianActionCandidatesQuery
  | LearnerFamilyAgreementsQuery
  | LearnerChoiceCandidatesQuery
  | GuardianFamilyAgreementsQuery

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
  /** 学习教练独占的反思/行动事实；不属于 LearningPlan 项或 Intervention 任务。 */
  coachAction: LearningCoachTodayAction | null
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
  nextCursor: string | null
  count: { requiresResponse: number; resolved: number }
}

export type LearnerFamilyAgreementCounts = { requiresResponse: number; resolved: number }

export type LearnerChoiceCandidatesProjection = {
  view: 'learner_choice_candidates'
  learnerRef: string
  candidates: GuardianActionCandidate[]
}

export type GuardianFamilyAgreementItem = {
  agreementRef: string
  candidate: { safeTitle: string; type: PlanItemSourceType }
  status: FamilyAgreementStatus
  proposedAt: string
  proposedFor: string
  confirmedAt?: string
  confirmedFor?: string
  statusChangedAt: string | null
  effectiveStatusAt: string
  isRescheduled: boolean
}

export type GuardianFamilyAgreementsProjection = {
  view: 'guardian_family_agreements'
  asOf: string
  items: GuardianFamilyAgreementItem[]
  nextCursor: string | null
}

export type LearningPlanProjection =
  | LearnerTodayPlanProjection
  | GuardianActionCandidatesProjection
  | LearnerFamilyAgreementsProjection
  | LearnerChoiceCandidatesProjection
  | GuardianFamilyAgreementsProjection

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

/** 只能从当日、学生本人已验证的行动候选中选择；不接收标题、路由或 target。 */
export type SelectPlanCandidateCommand = {
  type: 'select_plan_candidate'
  actor: ActorContext
  context: CommandContext
  candidateKey: string
}

export type LearningPlanCommand =
  | CommitPlanItemCommand
  | ProposeFamilyAgreementCommand
  | RespondFamilyAgreementCommand
  | SelectPlanCandidateCommand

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

export type StudentChoiceOutcome = {
  kind: 'student_choice'
  choiceRef: string
  learnerRef: string
  candidateKey: string
  correlationId: string
  replayed: boolean
}

export type LearningPlanOutcome = CommitPlanItemOutcome | FamilyAgreementOutcome | StudentChoiceOutcome

/** LearningPlan 唯一的学习日期规则入口，角色端不得自行推导。 */
export type LearningCalendarPolicyScope = {
  timezone: string
  todayLocalDate: string
  /** The server-authoritative last calendar day. Clients must not infer this. */
  throughLocalDate: string
  /** Server-authoritative final day for the seven-day parent future calendar. */
  futureThroughLocalDate?: string
  earliestLocalDate: string
  policyVersion: number
  calendarRevision: number
}

export type LearningCalendarRange = {
  timezone: string
  localStart: string
  localEnd: string
  periodStart: string
  periodEnd: string
  localDayCount: number
  policyVersion: number
}

export type LearningCalendarMonth = LearningCalendarRange & {
  /** Ordered complete local dates, emitted by the calendar owner to prevent consumer date math. */
  localDates: string[]
}

export type LearningCalendarPeriodSelector =
  | { type: 'week'; anchorDate: string }
  | { type: 'month'; yearMonth: string }
  | { type: 'range'; startDate: string; endDate: string }

export type NormalizedClosedLearningPeriod = {
  type: LearningCalendarPeriodSelector['type']
  timezone: string
  timezoneSource: 'system_default'
  localStart: string
  localEnd: string
  periodStart: string
  periodEnd: string
  localDayCount: number
  policyVersion: number
}

export type NextClosedLearningPeriodInput = { type: 'week' | 'month'; after: string }

export interface LearningCalendarPolicy {
  scope(input: { learnerRef: `student:${number}`; occurredAt: string }): Promise<LearningCalendarPolicyScope>
  localDate(input: { learnerRef: `student:${number}`; occurredAt: string }): Promise<{ localDate: string; timezone: string; dayStartAt: string }>
  range(input: { startDate: string; endDate: string }): Promise<LearningCalendarRange>
  /** Calendar consumers use this instead of reimplementing Gregorian month boundaries. */
  month(input: { yearMonth: string }): Promise<LearningCalendarMonth>
  normalizeClosedPeriod(input: { selector: LearningCalendarPeriodSelector }): Promise<NormalizedClosedLearningPeriod>
  /** null means the next natural period exists but has not closed yet. */
  nextClosedPeriod(input: NextClosedLearningPeriodInput): Promise<NormalizedClosedLearningPeriod | null>
}

export interface LearningPlan extends LearningCalendarPolicy {
  read(query: LearnerTodayPlanQuery): Promise<LearnerTodayPlanProjection>
  read(query: GuardianActionCandidatesQuery): Promise<GuardianActionCandidatesProjection>
  read(query: LearnerFamilyAgreementsQuery): Promise<LearnerFamilyAgreementsProjection>
  read(query: LearnerChoiceCandidatesQuery): Promise<LearnerChoiceCandidatesProjection>
  read(query: GuardianFamilyAgreementsQuery): Promise<GuardianFamilyAgreementsProjection>
  read(query: LearningPlanQuery): Promise<LearningPlanProjection>
  countLearnerFamilyAgreements(input: { actor: ActorContext; context: LearningAccessContext }): Promise<LearnerFamilyAgreementCounts>
  dispatch(command: CommitPlanItemCommand): Promise<CommitPlanItemOutcome>
  dispatch(command: ProposeFamilyAgreementCommand): Promise<FamilyAgreementOutcome>
  dispatch(command: RespondFamilyAgreementCommand): Promise<FamilyAgreementOutcome>
  dispatch(command: SelectPlanCandidateCommand): Promise<StudentChoiceOutcome>
  dispatch(command: LearningPlanCommand): Promise<LearningPlanOutcome>
}

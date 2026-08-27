import type {
  LearningPlanChangeReason,
  PlanItemAction,
  PlanItemSourceType,
} from '../public/v1'

/**
 * 行动候选：各候选来源归一化后的纯输入，排序决策不接触任何存储。
 */
export type PlanCandidate = {
  candidateKey: string
  sourceType: PlanItemSourceType
  /** 来源快照：随计划项持久化，约定失效与审计回溯只看快照，不回查来源表。 */
  sourceSnapshot: unknown
  title: string
  description: string | null
  scheduledFor: string | null
  dueAt: string | null
  existingTaskRef?: string
  action: PlanItemAction
}

export type PrioritizedPlanItem = {
  candidateKey: string
  sourceType: PlanItemSourceType
  sourceSnapshot: unknown
  title: string
  description: string | null
  scheduledFor: string | null
  priorityTier: number
  priorityReason: string
  rank: number
  role: 'main' | 'optional'
  taskRef?: string
  action: PlanItemAction
}

const TIER_BY_SOURCE: Record<PlanItemSourceType, number> = {
  teacher_assignment: 3,
  spaced_retest: 2,
  unmastered_reinforcement: 2,
  course_next_lesson: 4,
  family_agreement: 5,
  student_choice: 6,
}

const REASON_BY_TIER: Record<number, string> = {
  1: '教师任务已逾期或今日截止',
  2: '复测到期或知识点仍需巩固',
  3: '教师安排的今日任务',
  4: '当前课程的下一课',
  5: '已确认的家庭约定',
  6: '学生自己选择的行动',
}

/**
 * 固定优先级（ADR-0009）：数字越小优先级越高。
 * 教师任务的截止时间已过/在今日，或计划日期已过（逾期）时进入第 1 层。
 */
export function priorityTierOf(
  candidate: PlanCandidate,
  context: { dayStartAt: string; dayEndAt: string },
): number {
  if (candidate.sourceType === 'teacher_assignment') {
    if ((candidate.dueAt !== null && candidate.dueAt < context.dayEndAt)
      || (candidate.scheduledFor !== null && candidate.scheduledFor < context.dayStartAt)) {
      return 1
    }
    return TIER_BY_SOURCE.teacher_assignment
  }
  return TIER_BY_SOURCE[candidate.sourceType]
}

export function priorityReasonOf(tier: number): string {
  return REASON_BY_TIER[tier] || REASON_BY_TIER[6]
}

/**
 * 确定性排序：层级 → 是否逾期 → 最近截止/到期时间 → 计划时间 → 稳定引用。
 * 第一项为 main，其余全为 optional；首期不做数量上限。
 */
export function prioritizeCandidates(
  candidates: PlanCandidate[],
  context: { dayStartAt: string; dayEndAt: string; now: string },
): PrioritizedPlanItem[] {
  const decorated = candidates.map(candidate => {
    const tier = priorityTierOf(candidate, context)
    const overdue = (candidate.dueAt !== null && candidate.dueAt < context.now)
      || (candidate.scheduledFor !== null && candidate.scheduledFor < context.dayStartAt)
    return { candidate, tier, overdue }
  })
  decorated.sort((left, right) => (
    left.tier - right.tier
    || Number(right.overdue) - Number(left.overdue)
    || compareNullable(left.candidate.dueAt, right.candidate.dueAt)
    || compareNullable(left.candidate.scheduledFor, right.candidate.scheduledFor)
    || left.candidate.candidateKey.localeCompare(right.candidate.candidateKey)
  ))
  return decorated.map(({ candidate, tier }, index) => ({
    candidateKey: candidate.candidateKey,
    sourceType: candidate.sourceType,
    sourceSnapshot: candidate.sourceSnapshot,
    title: candidate.title,
    description: candidate.description,
    scheduledFor: candidate.scheduledFor,
    priorityTier: tier,
    priorityReason: priorityReasonOf(tier),
    rank: index + 1,
    role: index === 0 ? 'main' : 'optional',
    ...(candidate.existingTaskRef ? { taskRef: candidate.existingTaskRef } : {}),
    action: candidate.action,
  }))
}

/** 比较两个已排序计划是否等价；等价时不产生新版本（事件重放幂等）。 */
export function samePlanItems(
  current: Array<Pick<PrioritizedPlanItem, 'candidateKey' | 'role' | 'priorityTier' | 'rank' | 'action'> & { taskRef?: string }>,
  next: Array<Pick<PrioritizedPlanItem, 'candidateKey' | 'role' | 'priorityTier' | 'rank' | 'action'> & { taskRef?: string }>,
): boolean {
  if (current.length !== next.length) return false
  return current.every((item, index) => {
    const other = next[index]
    return item.candidateKey === other.candidateKey
      && item.role === other.role
      && item.priorityTier === other.priorityTier
      && item.rank === other.rank
      && (item.taskRef || null) === (other.taskRef || null)
      && JSON.stringify(item.action) === JSON.stringify(other.action)
  })
}

export const PLAN_CHANGE_REASONS: LearningPlanChangeReason[] = [
  'initial',
  'main_item_completed',
  'urgent_teacher_task',
  'retest_due',
  'family_agreement_confirmed',
  'student_commit',
]

function compareNullable(left: string | null, right: string | null): number {
  if (left === null && right === null) return 0
  if (left === null) return 1
  if (right === null) return -1
  return left.localeCompare(right)
}

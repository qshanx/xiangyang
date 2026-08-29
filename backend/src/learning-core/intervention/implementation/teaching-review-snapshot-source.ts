import { createHash } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'
import type { TeacherTaskEffect } from '../../public/v1/intervention.interface'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'

export const TEACHING_REVIEW_SNAPSHOT_SOURCE = Symbol('TEACHING_REVIEW_SNAPSHOT_SOURCE')

export type TeachingReviewTaskSnapshotQuery = {
  classRef: string
  learnerRefs: Array<`student:${number}`>
  rosterRevision: string
  localStart: string
  localEnd: string
  timezone: string
  occurredFrom: string
  occurredBefore: string
}

/**
 * Module-private aggregate for PeriodicLearningSummary.  It intentionally
 * contains no learner, task, evidence, title or feedback reference.
 */
export type TeachingReviewTaskSnapshot = {
  completedTaskCount: number
  pendingTaskCount: number
  skippedTaskCount: number
  cohortAtClose: TeachingReviewTaskCohortAtClose
  effectAtClose: TeachingReviewEffectAtClose
  /**
   * Frozen target-level facts for a class review.  This is intentionally
   * aggregate-only: learner, task, attempt, Evidence and lifecycle refs never
   * leave Intervention.
   */
  effectAtCloseByKnowledgePoint?: TeachingReviewKnowledgePointEffectAtClose[]
  snapshotVersion: string
}

export type TeachingReviewTaskCohortAtClose = {
  denominator: number
  completedEarly: number
  completedOnTime: number
  completedLateInPeriod: number
  pendingAtClose: number
  skipped: number
}

export type TeachingReviewTaskCohortFact = {
  status: 'completed' | 'pending' | 'skipped'
  dueAt?: string | null
  scheduledFor: string
  completedAt?: string | null
}

export type TeachingReviewEffectAtClose = {
  denominator: number
  notMeasurable: number
  pending: number
  inProgress: number
  needsReinforcement: number
  verifiedEffective: number
  incompleteFollowUp: number
  notApplicable: number
  temporarilyUnavailable: number
}

export type TeachingReviewKnowledgePointEffectAtClose = {
  knowledgePointRef: `knowledge-point:${number}`
  displayNameSnapshot: string
  effectAtClose: TeachingReviewEffectAtClose
}

export type TeachingReviewEffectAtCloseFact = {
  knowledgePointRef?: `knowledge-point:${number}`
  displayNameSnapshot?: string
  createdAt: string
  lifecycle?: Array<{ attemptNumber: number; stateVersion: number; occurredAt: string; effect: TeacherTaskEffect }>
  baselineEffect?: TeacherTaskEffect
  baselineUpdatedAt?: string
}

export interface TeachingReviewSnapshotSource {
  read(query: TeachingReviewTaskSnapshotQuery): Promise<TeachingReviewTaskSnapshot>
}

export function assertTeachingReviewTaskSnapshotQuery(query: TeachingReviewTaskSnapshotQuery): void {
  const learnerRefs = query?.learnerRefs
  if (
    !isCanonicalNumericLearningRef(query?.classRef, 'class')
    || !Array.isArray(learnerRefs)
    || learnerRefs.some(ref => !isCanonicalNumericLearningRef(ref, 'student'))
    || new Set(learnerRefs).size !== learnerRefs.length
    || !/^[a-f0-9]{64}$/.test(query?.rosterRevision ?? '')
    || !isLocalDate(query?.localStart)
    || !isLocalDate(query?.localEnd)
    || query.localStart > query.localEnd
    || typeof query?.timezone !== 'string'
    || !query.timezone.trim()
    || !isUtc(query?.occurredFrom)
    || !isUtc(query?.occurredBefore)
    || query.occurredFrom >= query.occurredBefore
  ) {
    throw new LearningCoreError('invalid_command', '班级复盘任务快照请求无效')
  }
}

/** Intervention owns the task cohort; callers only receive its aggregate. */
export function classifyTeachingReviewTaskCohort(
  query: TeachingReviewTaskSnapshotQuery,
  facts: TeachingReviewTaskCohortFact[],
): TeachingReviewTaskCohortAtClose {
  const counts: TeachingReviewTaskCohortAtClose = { denominator: 0, completedEarly: 0, completedOnTime: 0, completedLateInPeriod: 0, pendingAtClose: 0, skipped: 0 }
  for (const fact of facts) {
    const expectedAt = fact.dueAt ?? fact.scheduledFor
    if (!isUtc(expectedAt) || !isUtc(fact.scheduledFor) || (fact.dueAt !== undefined && fact.dueAt !== null && !isUtc(fact.dueAt)) || (fact.completedAt !== undefined && fact.completedAt !== null && !isUtc(fact.completedAt))) {
      throw new LearningCoreError('dependency_unavailable', '班级复盘任务时间事实不完整')
    }
    if (expectedAt < query.occurredFrom || expectedAt >= query.occurredBefore) continue
    counts.denominator += 1
    if (fact.status === 'skipped') { counts.skipped += 1; continue }
    if (fact.status === 'pending' || !fact.completedAt || fact.completedAt >= query.occurredBefore) { counts.pendingAtClose += 1; continue }
    if (fact.status !== 'completed') throw new LearningCoreError('dependency_unavailable', '班级复盘任务状态无效')
    if (fact.completedAt < query.occurredFrom) counts.completedEarly += 1
    else if (fact.completedAt <= expectedAt) counts.completedOnTime += 1
    else counts.completedLateInPeriod += 1
  }
  if (counts.denominator !== counts.completedEarly + counts.completedOnTime + counts.completedLateInPeriod + counts.pendingAtClose + counts.skipped) {
    throw new LearningCoreError('dependency_unavailable', '班级复盘任务分母不守恒')
  }
  return counts
}

/** #23 lifecycle facts are selected as of the close, never inferred from scores or titles. */
export function classifyTeachingReviewEffectAtClose(
  query: TeachingReviewTaskSnapshotQuery,
  facts: TeachingReviewEffectAtCloseFact[],
): TeachingReviewEffectAtClose {
  const counts: TeachingReviewEffectAtClose = { denominator: 0, notMeasurable: 0, pending: 0, inProgress: 0, needsReinforcement: 0, verifiedEffective: 0, incompleteFollowUp: 0, notApplicable: 0, temporarilyUnavailable: 0 }
  for (const fact of facts) {
    if (!isUtc(fact.createdAt)) throw new LearningCoreError('dependency_unavailable', '班级复盘效果事实时间无效')
    if ((fact.baselineEffect !== undefined || fact.baselineUpdatedAt !== undefined) && (!isCanonicalEffect(fact.baselineEffect) || !isUtc(fact.baselineUpdatedAt))) {
      throw new LearningCoreError('dependency_unavailable', '班级复盘效果基线不完整')
    }
    if (fact.createdAt >= query.occurredBefore) continue
    const attempts = new Map<number, Map<number, TeacherTaskEffect>>()
    for (const event of fact.lifecycle ?? []) {
      if (!Number.isSafeInteger(event?.attemptNumber) || event.attemptNumber < 1 || !Number.isSafeInteger(event?.stateVersion) || event.stateVersion < 1 || !isUtc(event?.occurredAt) || !isCanonicalEffect(event.effect)) {
        throw new LearningCoreError('dependency_unavailable', '班级复盘效果事实不完整')
      }
      if (event.occurredAt >= query.occurredBefore) continue
      const states = attempts.get(event.attemptNumber) ?? new Map<number, TeacherTaskEffect>()
      const prior = states.get(event.stateVersion)
      if (prior && prior !== event.effect) throw new LearningCoreError('dependency_unavailable', '班级复盘效果状态冲突')
      states.set(event.stateVersion, event.effect)
      attempts.set(event.attemptNumber, states)
    }
    const latestAttempt = [...attempts.keys()].sort((left, right) => right - left)[0]
    const states = latestAttempt === undefined ? undefined : attempts.get(latestAttempt)
    const latestState = states ? [...states.keys()].sort((left, right) => right - left)[0] : undefined
    let effect: TeacherTaskEffect
    if (latestState !== undefined) effect = states!.get(latestState)!
    else if (fact.baselineEffect && fact.baselineUpdatedAt) {
      if (fact.baselineUpdatedAt >= query.occurredBefore) throw new LearningCoreError('dependency_unavailable', '班级复盘效果历史不完整')
      effect = fact.baselineEffect
    } else effect = 'not_measurable'
    counts.denominator += 1
    counts[effectKey(effect)] += 1
  }
  if (counts.denominator !== counts.notMeasurable + counts.pending + counts.inProgress + counts.needsReinforcement + counts.verifiedEffective + counts.incompleteFollowUp + counts.notApplicable + counts.temporarilyUnavailable) {
    throw new LearningCoreError('dependency_unavailable', '班级复盘效果分母不守恒')
  }
  return counts
}

/**
 * Target names are read only from Intervention's publication-time snapshot.
 * Missing legacy snapshots remain absent from this additive detail breakdown;
 * the class-wide effect aggregate remains available without fabricating a
 * current KnowledgePoint name.
 */
export function classifyTeachingReviewEffectAtCloseByKnowledgePoint(
  query: TeachingReviewTaskSnapshotQuery,
  facts: TeachingReviewEffectAtCloseFact[],
): TeachingReviewKnowledgePointEffectAtClose[] {
  const grouped = new Map<string, { knowledgePointRef: `knowledge-point:${number}`; displayNameSnapshot: string; facts: TeachingReviewEffectAtCloseFact[] }>()
  for (const fact of facts) {
    if (fact.knowledgePointRef === undefined && fact.displayNameSnapshot === undefined) continue
    if (!isCanonicalNumericLearningRef(fact.knowledgePointRef, 'knowledge-point') || !safeDisplayName(fact.displayNameSnapshot)) {
      throw new LearningCoreError('dependency_unavailable', '班级复盘知识点快照不完整')
    }
    const current = grouped.get(fact.knowledgePointRef)
    if (current && current.displayNameSnapshot !== fact.displayNameSnapshot) {
      throw new LearningCoreError('dependency_unavailable', '班级复盘知识点展示快照冲突')
    }
    if (current) current.facts.push(fact)
    else grouped.set(fact.knowledgePointRef, { knowledgePointRef: fact.knowledgePointRef, displayNameSnapshot: fact.displayNameSnapshot, facts: [fact] })
  }
  return [...grouped.values()]
    .sort((left, right) => left.knowledgePointRef.localeCompare(right.knowledgePointRef))
    .map(group => ({
      knowledgePointRef: group.knowledgePointRef,
      displayNameSnapshot: group.displayNameSnapshot,
      effectAtClose: classifyTeachingReviewEffectAtClose(query, group.facts),
    }))
}

export function teachingReviewTaskSnapshotVersion(
  query: TeachingReviewTaskSnapshotQuery,
  counts: Omit<TeachingReviewTaskSnapshot, 'snapshotVersion'>,
): string {
  return createHash('sha256').update(JSON.stringify({
    classRef: query.classRef,
    rosterRevision: query.rosterRevision,
    localStart: query.localStart,
    localEnd: query.localEnd,
    timezone: query.timezone,
    counts,
  })).digest('hex')
}

function isLocalDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function isUtc(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value
}

function isCanonicalEffect(value: unknown): value is TeacherTaskEffect {
  return value === 'not_measurable' || value === 'pending' || value === 'in_progress' || value === 'needs_reinforcement' || value === 'verified_effective' || value === 'incomplete_follow_up' || value === 'not_applicable' || value === 'temporarily_unavailable'
}

function safeDisplayName(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 200
}

function effectKey(effect: TeacherTaskEffect): Exclude<keyof TeachingReviewEffectAtClose, 'denominator'> {
  const keys = { not_measurable: 'notMeasurable', pending: 'pending', in_progress: 'inProgress', needs_reinforcement: 'needsReinforcement', verified_effective: 'verifiedEffective', incomplete_follow_up: 'incompleteFollowUp', not_applicable: 'notApplicable', temporarily_unavailable: 'temporarilyUnavailable' } as const
  return keys[effect]
}

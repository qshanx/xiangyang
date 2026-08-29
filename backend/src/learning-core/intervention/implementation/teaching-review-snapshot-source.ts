import { createHash } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'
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

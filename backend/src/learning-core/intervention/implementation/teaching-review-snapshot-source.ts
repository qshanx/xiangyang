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
}

/**
 * Module-private aggregate for PeriodicLearningSummary.  It intentionally
 * contains no learner, task, evidence, title or feedback reference.
 */
export type TeachingReviewTaskSnapshot = {
  completedTaskCount: number
  pendingTaskCount: number
  skippedTaskCount: number
  snapshotVersion: string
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
  ) {
    throw new LearningCoreError('invalid_command', '班级复盘任务快照请求无效')
  }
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

import { createHash } from 'node:crypto'
import type { LearningEvidenceRecord } from '../../public/v1'
import type { PeriodicSummarySnapshot } from './periodic-summary-ports'

export function evidenceSetHash(records: readonly LearningEvidenceRecord[]): string {
  const identities = records.map(record => record.evidenceRef).sort()
  return createHash('sha256').update(identities.join('\n')).digest('hex')
}

/** Only records facts directly evidenced during the frozen interval. */
export function reducePeriodicSummary(records: readonly LearningEvidenceRecord[]): PeriodicSummarySnapshot[] {
  const behaviorCounts: Record<string, number> = {}
  const contentRefs = new Set<string>()
  const knowledgePointRefs = new Set<string>()
  const activeDates = new Set<string>()
  const activityByLocalDate: Record<string, number> = {}
  for (const record of records) {
    behaviorCounts[record.behaviorType] = (behaviorCounts[record.behaviorType] ?? 0) + 1
    record.contentRefs.forEach(ref => contentRefs.add(ref))
    record.knowledgePointRefs.forEach(ref => knowledgePointRefs.add(ref))
    activeDates.add(record.occurredAt.slice(0, 10))
    const day = record.occurredAt.slice(0, 10)
    activityByLocalDate[day] = (activityByLocalDate[day] ?? 0) + 1
  }
  const status = records.length ? 'completed' as const : 'insufficient_data' as const
  const base = {
    status,
    activityCount: records.length,
    activeDateCount: activeDates.size,
    behaviorCounts,
    activityByLocalDate,
    contentRefs: [...contentRefs].sort(),
    knowledgePointRefs: [...knowledgePointRefs].sort(),
  }
  return [
    { audience: 'student', status, payload: base },
    { audience: 'guardian', status, payload: { status, activityCount: records.length, activeDateCount: activeDates.size, behaviorCounts, activityByLocalDate } },
    { audience: 'teacher', status, payload: { status, activityCount: records.length, behaviorCounts, activityByLocalDate, contentRefs: [...contentRefs].sort(), knowledgePointRefs: [...knowledgePointRefs].sort() } },
  ]
}

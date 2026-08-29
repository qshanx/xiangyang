import {
  assertTeachingReviewTaskSnapshotQuery,
  teachingReviewTaskSnapshotVersion,
  type TeachingReviewSnapshotSource,
  type TeachingReviewTaskSnapshot,
  type TeachingReviewTaskSnapshotQuery,
} from '../../implementation/teaching-review-snapshot-source'

type TaskFact = {
  learnerRef: `student:${number}`
  teacherPublicationClassRef?: string
  localDate: string
  timezone: string
  status: 'completed' | 'pending' | 'skipped'
}

export class InMemoryTeachingReviewSnapshotSource implements TeachingReviewSnapshotSource {
  constructor(private readonly facts: TaskFact[] = []) {}

  async read(query: TeachingReviewTaskSnapshotQuery): Promise<TeachingReviewTaskSnapshot> {
    assertTeachingReviewTaskSnapshotQuery(query)
    const learnerRefs = new Set(query.learnerRefs)
    const counts = { completedTaskCount: 0, pendingTaskCount: 0, skippedTaskCount: 0 }
    for (const fact of this.facts) {
      if (!learnerRefs.has(fact.learnerRef) || fact.teacherPublicationClassRef !== query.classRef || fact.timezone !== query.timezone || fact.localDate < query.localStart || fact.localDate > query.localEnd) continue
      if (fact.status === 'completed') counts.completedTaskCount += 1
      if (fact.status === 'pending') counts.pendingTaskCount += 1
      if (fact.status === 'skipped') counts.skippedTaskCount += 1
    }
    return { ...counts, snapshotVersion: teachingReviewTaskSnapshotVersion(query, counts) }
  }
}

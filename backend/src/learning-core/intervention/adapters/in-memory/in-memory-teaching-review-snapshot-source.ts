import {
  assertTeachingReviewTaskSnapshotQuery,
  classifyTeachingReviewEffectAtClose,
  classifyTeachingReviewEffectAtCloseByKnowledgePoint,
  classifyTeachingReviewTaskCohort,
  teachingReviewTaskSnapshotVersion,
  type TeachingReviewSnapshotSource,
  type TeachingReviewTaskSnapshot,
  type TeachingReviewTaskCohortFact,
  type TeachingReviewTaskSnapshotQuery,
  type TeachingReviewEffectAtCloseFact,
} from '../../implementation/teaching-review-snapshot-source'

type TaskFact = {
  learnerRef: `student:${number}`
  teacherPublicationClassRef?: string
  localDate: string
  timezone: string
  status: 'completed' | 'pending' | 'skipped'
  dueAt?: string
  scheduledFor?: string
  completedAt?: string
}

type EffectFact = TeachingReviewEffectAtCloseFact & {
  learnerRef: `student:${number}`
  teacherPublicationClassRef?: string
  knowledgePointRef: string
}

export class InMemoryTeachingReviewSnapshotSource implements TeachingReviewSnapshotSource {
  constructor(private readonly facts: TaskFact[] = [], private readonly effectFacts: EffectFact[] = []) {}

  async read(query: TeachingReviewTaskSnapshotQuery): Promise<TeachingReviewTaskSnapshot> {
    assertTeachingReviewTaskSnapshotQuery(query)
    const learnerRefs = new Set(query.learnerRefs)
    const counts = { completedTaskCount: 0, pendingTaskCount: 0, skippedTaskCount: 0 }
    const cohortFacts: TeachingReviewTaskCohortFact[] = []
    for (const fact of this.facts) {
      if (!learnerRefs.has(fact.learnerRef) || fact.teacherPublicationClassRef !== query.classRef || fact.timezone !== query.timezone) continue
      if (fact.localDate >= query.localStart && fact.localDate <= query.localEnd) {
        if (fact.status === 'completed') counts.completedTaskCount += 1
        if (fact.status === 'pending') counts.pendingTaskCount += 1
        if (fact.status === 'skipped') counts.skippedTaskCount += 1
      }
      if (fact.scheduledFor) cohortFacts.push({ status: fact.status, dueAt: fact.dueAt, scheduledFor: fact.scheduledFor, completedAt: fact.completedAt })
    }
    const cohortAtClose = classifyTeachingReviewTaskCohort(query, cohortFacts)
    const effectFacts = this.effectFacts
      .filter(fact => learnerRefs.has(fact.learnerRef) && fact.teacherPublicationClassRef === query.classRef)
      .map(({ learnerRef: _learnerRef, teacherPublicationClassRef: _classRef, ...fact }) => fact)
    const effectAtClose = classifyTeachingReviewEffectAtClose(query, effectFacts)
    const effectAtCloseByKnowledgePoint = classifyTeachingReviewEffectAtCloseByKnowledgePoint(query, effectFacts)
    const snapshot = { ...counts, cohortAtClose, effectAtClose, effectAtCloseByKnowledgePoint }
    return { ...snapshot, snapshotVersion: teachingReviewTaskSnapshotVersion(query, snapshot) }
  }
}

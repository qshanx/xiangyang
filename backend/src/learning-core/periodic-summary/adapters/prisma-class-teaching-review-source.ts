import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { ClassTeachingReviewSource } from '../implementation/class-teaching-review-source'

type Store = {
  classStudent: { findMany(args: unknown): Promise<Array<{ studentId: number }>> }
  periodicLearningSummary: { findMany(args: unknown): Promise<any[]> }
}

/** Reads only the fixed teacher snapshot counters needed by the class Demo. */
export class PrismaClassTeachingReviewSource implements ClassTeachingReviewSource {
  constructor(private readonly store: Store) {}

  async read(input: { classRef: string; localStart: string; localEnd: string; timezone: string }) {
    const classId = readCanonicalNumericLearningRef(input.classRef, 'class')
    if (!classId) throw new Error('invalid_class_ref')
    const roster = await this.store.classStudent.findMany({
      where: { classId, status: 1, student: { status: 1, roles: { some: { role: { name: 'student' } } } } },
      select: { studentId: true },
      orderBy: { studentId: 'asc' },
    })
    const learnerIds = [...new Set(roster.map(item => item.studentId))]
    if (learnerIds.length === 0) return { rosterCount: 0, coveredLearnerCount: 0, activityCount: 0 }
    const summaries = await this.store.periodicLearningSummary.findMany({
      where: {
        learnerId: { in: learnerIds }, type: 'stage', localStart: input.localStart, localEnd: input.localEnd,
        timezone: input.timezone, latestForRanges: { some: {} },
      },
      select: { learnerId: true, snapshots: { where: { audience: 'teacher' }, select: { status: true, payload: true } } },
    })
    const covered = new Set<number>()
    let activityCount = 0
    for (const summary of summaries) {
      const snapshot = summary.snapshots?.[0]
      const activity = snapshot?.payload?.activityCount
      if (snapshot?.status !== 'completed' || !Number.isSafeInteger(activity) || activity < 0 || !learnerIds.includes(summary.learnerId)) continue
      covered.add(summary.learnerId)
      activityCount += activity
    }
    return { rosterCount: learnerIds.length, coveredLearnerCount: covered.size, activityCount }
  }
}

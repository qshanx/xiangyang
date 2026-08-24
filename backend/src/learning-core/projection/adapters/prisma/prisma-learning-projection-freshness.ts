import type { LearningProjectionFreshness } from '../../implementation/learning-projection-freshness'

type ProjectionFreshnessStore = {
  learningEvidenceRecord: {
    count(args: { where: { learnerId: number } }): Promise<number>
  }
}

export class PrismaLearningProjectionFreshness implements LearningProjectionFreshness {
  constructor(private readonly store: ProjectionFreshnessStore) {}

  async latestVersion(learnerRef: string): Promise<number> {
    const learnerId = Number(learnerRef.slice('student:'.length))
    if (
      !learnerRef.startsWith('student:')
      || !Number.isInteger(learnerId)
      || learnerId <= 0
    ) {
      throw new Error('invalid_projection_learner_ref')
    }
    return this.store.learningEvidenceRecord.count({ where: { learnerId } })
  }
}

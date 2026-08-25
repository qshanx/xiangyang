import type { LearningProjectionFreshness } from '../../implementation/learning-projection-freshness'
import { readCanonicalNumericLearningRef } from '../../../implementation/canonical-learning-ref'

type ProjectionFreshnessStore = {
  learningEvidenceRecord: {
    count(args: { where: { learnerId: number } }): Promise<number>
  }
}

export class PrismaLearningProjectionFreshness implements LearningProjectionFreshness {
  constructor(private readonly store: ProjectionFreshnessStore) {}

  async latestVersion(learnerRef: string): Promise<number> {
    const learnerId = readCanonicalNumericLearningRef(learnerRef, 'student')
    if (learnerId === null) throw new Error('invalid_projection_learner_ref')
    return this.store.learningEvidenceRecord.count({ where: { learnerId } })
  }
}

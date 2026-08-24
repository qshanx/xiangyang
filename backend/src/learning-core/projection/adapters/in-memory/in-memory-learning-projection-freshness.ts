import type { LearningProjectionFreshness } from '../../implementation/learning-projection-freshness'

export class InMemoryLearningProjectionFreshness implements LearningProjectionFreshness {
  constructor(private readonly versions: Record<string, number> = {}) {}

  async latestVersion(learnerRef: string): Promise<number> {
    return this.versions[learnerRef] ?? 0
  }
}

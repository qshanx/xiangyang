export interface LearningProjectionFreshness {
  latestVersion(learnerRef: string): Promise<number>
}

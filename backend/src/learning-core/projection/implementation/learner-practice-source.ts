import type { LearnerPracticeItem, LearnerPracticeKind } from '../public/v1/learner-practice-projection'

export type { LearnerPracticeItem, LearnerPracticeKind } from '../public/v1/learner-practice-projection'

export interface LearnerPracticeSource {
  read(query: { learnerRef: string; kind: LearnerPracticeKind }): Promise<LearnerPracticeItem[]>
}

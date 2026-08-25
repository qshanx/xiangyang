import type { LearnerSyncPracticeCourse } from '../public/v1/learner-sync-practice-projection'

export type { LearnerSyncPracticeCourse } from '../public/v1/learner-sync-practice-projection'

export interface LearnerSyncPracticeSource {
  read(query: { learnerRef: string }): Promise<LearnerSyncPracticeCourse[]>
}

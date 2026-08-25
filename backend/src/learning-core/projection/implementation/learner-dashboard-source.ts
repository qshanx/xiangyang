import type { LearnerDashboardData } from '../public/v1/learner-dashboard-projection'

export type { LearnerDashboardData } from '../public/v1/learner-dashboard-projection'

export interface LearnerDashboardSource {
  read(query: { learnerRef: string; occurredAt: string }): Promise<LearnerDashboardData>
}

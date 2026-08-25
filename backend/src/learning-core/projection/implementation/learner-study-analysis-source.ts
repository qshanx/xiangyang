import type { LearnerStudyAnalysisData } from '../public/v1/learner-study-analysis-projection'

export type { LearnerStudyAnalysisData } from '../public/v1/learner-study-analysis-projection'

export interface LearnerStudyAnalysisSource {
  read(query: { learnerRef: string; occurredAt: string }): Promise<LearnerStudyAnalysisData>
}

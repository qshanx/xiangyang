export type LearnerInsightStage =
  | 'insufficient_data'
  | 'needs_reinforcement'
  | 'awaiting_teachback'
  | 'initial_mastery'
  | 'stable_mastery'

export type KnowledgePointInsight = {
  knowledgePointRef: string
  stage: LearnerInsightStage
  evidenceCount: number
  assessmentSubmissions: number
  perfectAssessments: number
  corrections: number
  resolvedCorrections: number
  teachbacks: number
  passedTeachbacks: number
  lastObservedAt: string
}

export type LearnerInsightSnapshot = {
  insightRef: string
  learnerRef: string
  status: 'insufficient_data' | 'observed'
  sourceVersion: number
  evidenceCount: number
  asOf?: string
  correlationId?: string
  recentEvidenceRefs: string[]
  activity: {
    tutorAnswers: number
    assessmentSubmissions: number
    corrections: number
    teachbacks: number
    completedTasks: number
  }
  knowledgePoints: KnowledgePointInsight[]
}

export interface LearnerInsightReader {
  snapshot(query: { learnerRef: string }): Promise<LearnerInsightSnapshot>
}

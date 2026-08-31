export type LearnerInsightStage =
  | 'insufficient_data'
  | 'needs_reinforcement'
  | 'awaiting_teachback'
  | 'initial_mastery'
  | 'stable_mastery'

export type KnowledgePointInsight = {
  knowledgePointRef: string
  stage: LearnerInsightStage
  /** Deterministic evidence-ladder score. Null means no qualifying 3-question micro-assessment yet. */
  masteryIndex?: number | null
  masteryBand?: 'insufficient_data' | 'needs_foundation' | 'needs_consolidation' | 'initial_mastery' | 'stable_mastery'
  evidenceSummary?: {
    hasCurrentAssessment: boolean
    hasPassedTeachback: boolean
    hasStableRetest: boolean
  }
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
  /** Opaque Evidence fence; missing only on a legacy snapshot that must be rebuilt. */
  masteryThroughSourceVersion?: string
  masteryAlgorithmVersion?: 1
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

export type LearnerInsightState = {
  learnerRef: string
  sourceVersion: number
  asOf?: string
  correlationId?: string
  lastEventKey?: string
  recentEvidence: Array<{ evidenceRef: string; eventKey: string }>
  activity: {
    tutorAnswers: number
    assessmentSubmissions: number
    corrections: number
    teachbacks: number
    completedTasks: number
  }
  knowledgePoints: Array<{
    knowledgePointRef: string
    stage: 'insufficient_data' | 'needs_reinforcement' | 'awaiting_teachback' | 'initial_mastery' | 'stable_mastery'
    stageEventKey?: string
    evidenceCount: number
    assessmentSubmissions: number
    perfectAssessments: number
    corrections: number
    resolvedCorrections: number
    teachbacks: number
    passedTeachbacks: number
    lastObservedAt: string
  }>
}

export type ApplyLearnerInsightResult = {
  status: 'applied' | 'duplicate'
  state: LearnerInsightState
}

export type ReplaceLearnerInsightResult = {
  status: 'replaced' | 'conflict'
  state: LearnerInsightState
}

export interface LearnerInsightStore {
  read(learnerRef: string): Promise<LearnerInsightState | undefined>
  apply(
    eventId: string,
    learnerRef: string,
    update: (current: LearnerInsightState | undefined) => LearnerInsightState,
  ): Promise<ApplyLearnerInsightResult>
  replace(
    learnerRef: string,
    state: LearnerInsightState,
    processedEventIds: string[],
    expectedSourceVersion: number,
  ): Promise<ReplaceLearnerInsightResult>
}

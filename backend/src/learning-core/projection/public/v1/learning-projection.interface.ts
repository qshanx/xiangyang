import type { ActorContext } from '../../../public/v1/learning-unit.interface'
import type { InstructorTeachingScope, LearningAccessContext } from '../../../access/public/v1'

export type LearningProjectionStage =
  | 'insufficient_data'
  | 'needs_reinforcement'
  | 'awaiting_teachback'
  | 'initial_mastery'
  | 'stable_mastery'

export type LearningProjectionQuery = {
  view: 'learner_insight'
  actor: ActorContext
  learnerRef: string
  context: LearningAccessContext
}

export type LearningProjectionActivity = {
  tutorAnswers: number
  assessmentSubmissions: number
  corrections: number
  teachbacks: number
  completedTasks: number
}

export type LearnerKnowledgePointProjection = {
  knowledgePointRef: string
  stage: LearningProjectionStage
  evidenceCount: number
  assessmentSubmissions: number
  perfectAssessments: number
  corrections: number
  resolvedCorrections: number
  teachbacks: number
  passedTeachbacks: number
  lastObservedAt: string
}

type LearningProjectionBase = {
  view: 'learner_insight'
  learnerRef: string
  status: 'insufficient_data' | 'observed'
  sourceVersion: number
  asOf: string | null
  correlationId: string | null
  freshness: 'current' | 'updating'
  accessAuditRef: string
  activity: LearningProjectionActivity
}

export type LearnerFullProjection = LearningProjectionBase & {
  scope: 'learner_full'
  knowledgePoints: LearnerKnowledgePointProjection[]
  evidenceRefs: string[]
}

export type GuardianKnowledgePointProjection = Pick<
  LearnerKnowledgePointProjection,
  'knowledgePointRef' | 'stage' | 'lastObservedAt'
>

export type GuardianSummaryProjection = LearningProjectionBase & {
  scope: 'guardian_summary'
  knowledgePoints: GuardianKnowledgePointProjection[]
}

export type InstructorSummaryProjection = LearningProjectionBase & {
  scope: 'instructor_summary'
  knowledgePoints: LearnerKnowledgePointProjection[]
  evidenceRefs: string[]
  teachingScope: InstructorTeachingScope
}

export type LearningProjectionResult =
  | LearnerFullProjection
  | GuardianSummaryProjection
  | InstructorSummaryProjection

export interface LearningProjection {
  read(query: LearningProjectionQuery): Promise<LearningProjectionResult>
}

import type { ActorContext } from '../../../public/v1/learning-unit.interface'
import type { InstructorTeachingScope, LearningAccessContext } from '../../../access/public/v1'

export type LearningProjectionStage =
  | 'insufficient_data'
  | 'needs_reinforcement'
  | 'awaiting_teachback'
  | 'initial_mastery'
  | 'stable_mastery'

export type IndividualProjectionQuery = {
  view: 'learner_insight'
  actor: ActorContext
  learnerRef: string
  context: LearningAccessContext
}

export type TeacherWorklistProjectionQuery = {
  view: 'teacher_worklist'
  actor: ActorContext
  classRef: string
  context: LearningAccessContext
}

export type LearningProjectionQuery =
  | IndividualProjectionQuery
  | TeacherWorklistProjectionQuery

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

export type TeacherWorklistAttention =
  | 'needs_reinforcement'
  | 'awaiting_teachback'
  | 'insufficient_data'
  | 'none'

export type TeacherWorklistLearnerProjection = {
  learnerRef: string
  displayName: string
  attention: TeacherWorklistAttention
  freshness: 'current' | 'updating'
  asOf: string | null
  stages: {
    needsReinforcement: number
    awaitingTeachback: number
    initialMastery: number
    stableMastery: number
  }
}

export type TeacherWorklistProjection = {
  view: 'teacher_worklist'
  scope: 'instructor_summary'
  classRef: string
  className: string
  accessAuditRef: string
  learners: TeacherWorklistLearnerProjection[]
}

export type LearningProjectionResult =
  | LearnerFullProjection
  | GuardianSummaryProjection
  | InstructorSummaryProjection
  | TeacherWorklistProjection

export interface LearningProjection {
  read(query: LearningProjectionQuery): Promise<LearningProjectionResult>
}

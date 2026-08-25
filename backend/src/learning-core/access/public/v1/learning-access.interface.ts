import type { ActorContext } from '../../../public/v1/learning-unit.interface'

export type LearningAccessCapability =
  | 'learner_insight.read'
  | 'learner_tasks.read'
  | 'parent_support.send'
  | 'parent_support.reply'

export type LearningAccessContext = {
  requestId: string
  correlationId: string
  occurredAt: string
}

export type AuthorizationQuery = {
  actor: ActorContext
  capability: LearningAccessCapability
  learnerRef: string
  context: LearningAccessContext
}

export type AuthorizedLearnerListQuery = {
  actor: ActorContext
  capability: LearningAccessCapability
  context: LearningAccessContext
}

export type AuthorizedLearnerListResult = {
  learners: Array<{
    learnerRef: string
    displayName: string
    assignments: Array<{
      classRef: string
      className: string
    }>
  }>
  auditRef: string
}

export type BoundLearnerListQuery = {
  actor: ActorContext
  capability: LearningAccessCapability
  context: LearningAccessContext
}

export type BoundLearnerListResult = {
  learners: Array<{
    learnerRef: string
    displayName: string
  }>
  auditRef: string
}

export type LearningProjectionScope =
  | 'learner_full'
  | 'guardian_summary'
  | 'instructor_summary'

export type InstructorTeachingScope = {
  assignments: Array<
    | {
        classRef: string
        coverage: 'class_summary'
      }
    | {
        classRef: string
        coverage: 'subject_summary'
        subjectRefs: string[]
      }
  >
  fieldPolicy: 'learning_summary_without_private_content'
}

export type AuthorizationDecision =
  | {
      decision: 'allow'
      reason: 'self' | 'guardian_binding'
      capability: LearningAccessCapability
      learnerRef: string
      projectionScope: 'learner_full' | 'guardian_summary'
      auditRef: string
    }
  | {
      decision: 'allow'
      reason: 'teaching_assignment'
      capability: LearningAccessCapability
      learnerRef: string
      projectionScope: 'instructor_summary'
      teachingScope: InstructorTeachingScope
      auditRef: string
    }
  | {
      decision: 'deny'
      reason: 'not_authorized'
      capability: LearningAccessCapability
      learnerRef: string
      auditRef: string
    }

export type GuardianRelationshipLabel = 'father' | 'mother' | 'guardian' | 'other'

export type GuardianRelationChangeCommand = {
  action:
    | 'request_guardian_binding'
    | 'confirm_guardian_binding'
    | 'reject_guardian_binding'
    | 'unbind_guardian_binding'
  actor: ActorContext
  guardianRef: string
  learnerRef: string
  relationshipLabel?: GuardianRelationshipLabel
  context: LearningAccessContext & { idempotencyKey: string }
}

export type GuardianRelationChange = {
  relationRef: string
  guardianRef: string
  learnerRef: string
  relationshipLabel?: GuardianRelationshipLabel
  status: 'pending' | 'active' | 'rejected' | 'unbound'
  stateVersion: number
  correlationId: string
  changedAt: string
  auditRef: string
  replayed: boolean
}

export interface LearningAccess {
  authorize(query: AuthorizationQuery): Promise<AuthorizationDecision>
  listAuthorizedLearners(query: AuthorizedLearnerListQuery): Promise<AuthorizedLearnerListResult>
  listBoundLearners(query: BoundLearnerListQuery): Promise<BoundLearnerListResult>
  changeRelation(command: GuardianRelationChangeCommand): Promise<GuardianRelationChange>
}

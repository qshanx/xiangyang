import type { ActorContext } from '../../../public/v1/learning-unit.interface'

export type LearningAccessCapability = 'learner_insight.read'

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

export interface LearningAccess {
  authorize(query: AuthorizationQuery): Promise<AuthorizationDecision>
}

import type {
  AuthorizedLearnerListQuery,
  BoundLearnerListQuery,
  AuthorizationDecision,
  AuthorizationQuery,
  LearningAccessContext,
} from '../public/v1'

export type UnauditedAuthorizationDecision = AuthorizationDecision extends infer Decision
  ? Decision extends unknown
    ? Omit<Decision, 'auditRef'>
    : never
  : never

export type LearningAccessAuditRecord =
  | {
      query: AuthorizationQuery
      decision: UnauditedAuthorizationDecision
    }
  | {
      query: AuthorizedLearnerListQuery | BoundLearnerListQuery
      decision: 'allow' | 'deny'
      learnerRefs: string[]
    }
  | {
      actorRef: string
      actorRole: 'teacher'
      capability: 'teacher_class_context.read'
      context: LearningAccessContext
      decision: 'allow' | 'deny'
      outcome: 'allowed' | 'forbidden' | 'invalid_input' | 'invalid_state' | 'dependency_failure'
      reasonCode: 'authorized' | 'not_head_teacher' | 'invalid_input' | 'invalid_relation' | 'dependency_failure'
      classRefs: string[]
    }

export interface LearningAccessAudit {
  record(entry: LearningAccessAuditRecord): Promise<string>
}

import type {
  AuthorizedLearnerListQuery,
  BoundLearnerListQuery,
  AuthorizationDecision,
  AuthorizationQuery,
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

export interface LearningAccessAudit {
  record(entry: LearningAccessAuditRecord): Promise<string>
}

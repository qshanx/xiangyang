import type {
  AuthorizedLearnerListQuery,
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
      query: AuthorizedLearnerListQuery
      decision: 'allow' | 'deny'
      learnerRefs: string[]
    }

export interface LearningAccessAudit {
  record(entry: LearningAccessAuditRecord): Promise<string>
}

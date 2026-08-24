import type {
  AuthorizationDecision,
  AuthorizationQuery,
} from '../public/v1'

export type UnauditedAuthorizationDecision = AuthorizationDecision extends infer Decision
  ? Decision extends unknown
    ? Omit<Decision, 'auditRef'>
    : never
  : never

export type LearningAccessAuditRecord = {
  query: AuthorizationQuery
  decision: UnauditedAuthorizationDecision
}

export interface LearningAccessAudit {
  record(entry: LearningAccessAuditRecord): Promise<string>
}

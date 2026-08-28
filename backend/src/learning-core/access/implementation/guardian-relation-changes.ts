import type {
  GuardianRelationChange,
  GuardianRelationChangeCommand,
  UnbindGuardianRelationCommand,
} from '../public/v1'
export type ManagedGuardianRelationUnbind = { outcome: 'unbound'; relationRef: string; auditRef: string; replayed: boolean } | { outcome: 'access_revoked' }

export interface GuardianRelationChanges {
  change(command: GuardianRelationChangeCommand): Promise<GuardianRelationChange>
  unbindManaged(command: UnbindGuardianRelationCommand): Promise<ManagedGuardianRelationUnbind>
}

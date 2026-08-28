import { createHash } from 'node:crypto'
import type { GuardianRelationChangeCommand, UnbindGuardianRelationCommand } from '../public/v1'

export function guardianRelationFingerprint(command: GuardianRelationChangeCommand): string {
  return createHash('sha256').update(JSON.stringify({
    action: command.action,
    actorId: command.actor.actorId,
    actorRole: command.actor.role,
    guardianRef: command.guardianRef,
    learnerRef: command.learnerRef,
    relationshipLabel: command.relationshipLabel ?? null,
  })).digest('hex')
}
export function managedGuardianRelationUnbindFingerprint(command: UnbindGuardianRelationCommand): string {
  return createHash('sha256').update(JSON.stringify({ action: 'unbind_guardian_binding', actorId: command.actor.actorId, actorRole: command.actor.role, relationRef: command.relationRef })).digest('hex')
}

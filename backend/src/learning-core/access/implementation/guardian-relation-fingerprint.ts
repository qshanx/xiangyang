import { createHash } from 'node:crypto'
import type { GuardianRelationChangeCommand } from '../public/v1'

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

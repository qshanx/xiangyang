import type {
  GuardianRelationChange,
  GuardianRelationChangeCommand,
} from '../public/v1'

export interface GuardianRelationChanges {
  change(command: GuardianRelationChangeCommand): Promise<GuardianRelationChange>
}

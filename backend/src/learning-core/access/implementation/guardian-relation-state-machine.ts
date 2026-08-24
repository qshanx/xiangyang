import type {
  GuardianRelationChange,
  GuardianRelationChangeCommand,
} from '../public/v1'
import { LearningRelationChangeError } from '../public/v1'

export function nextGuardianRelationStatus(
  action: GuardianRelationChangeCommand['action'],
  current: GuardianRelationChange['status'] | null,
): GuardianRelationChange['status'] {
  if (action === 'request_guardian_binding') {
    if (current === null || current === 'rejected' || current === 'unbound') return 'pending'
  } else if (action === 'confirm_guardian_binding' && current === 'pending') {
    return 'active'
  } else if (action === 'reject_guardian_binding' && current === 'pending') {
    return 'rejected'
  } else if (action === 'unbind_guardian_binding' && current === 'active') {
    return 'unbound'
  }
  throw new LearningRelationChangeError('invalid_state')
}

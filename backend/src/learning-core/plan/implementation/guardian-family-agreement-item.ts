import { LearningCoreError } from '../../public/v1'
import type { GuardianFamilyAgreementItem } from '../public/v1'

const sourceTypes = new Set(['teacher_assignment', 'spaced_retest', 'unmastered_reinforcement', 'course_next_lesson', 'family_agreement', 'student_choice'])
const statuses = new Set(['proposed', 'confirmed', 'rejected', 'invalidated'])

/** Snapshot 行重新进入公共投影前的唯一严格校验点。 */
export function validateGuardianFamilyAgreementItem(item: GuardianFamilyAgreementItem): GuardianFamilyAgreementItem {
  const validIso = (value: unknown): value is string => typeof value === 'string'
    && Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString() === value
  const agreementId = typeof item.agreementRef === 'string' ? Number(item.agreementRef.slice('family-agreement:'.length)) : NaN
  if (!/^family-agreement:[1-9]\d*$/.test(item.agreementRef)
    || !Number.isSafeInteger(agreementId)
    || !item.candidate.safeTitle.trim()
    || !sourceTypes.has(item.candidate.type)
    || !statuses.has(item.status)
    || !validIso(item.proposedAt) || !validIso(item.proposedFor) || !validIso(item.effectiveStatusAt)
    || !(item.statusChangedAt === null || validIso(item.statusChangedAt))) {
    throw new LearningCoreError('dependency_unavailable', '家庭约定快照无效')
  }
  const hasConfirmed = item.confirmedAt !== undefined || item.confirmedFor !== undefined
  if (item.status === 'proposed') {
    if (hasConfirmed || item.statusChangedAt !== null || item.isRescheduled || item.effectiveStatusAt !== item.proposedAt) {
      throw new LearningCoreError('dependency_unavailable', '家庭约定快照无效')
    }
  } else if (item.status === 'confirmed') {
    if (!validIso(item.confirmedAt) || !validIso(item.confirmedFor) || !validIso(item.statusChangedAt)
      || item.effectiveStatusAt !== item.statusChangedAt
      || item.isRescheduled !== (item.confirmedFor !== item.proposedFor)) {
      throw new LearningCoreError('dependency_unavailable', '家庭约定快照无效')
    }
  } else if (hasConfirmed || !validIso(item.statusChangedAt) || item.isRescheduled || item.effectiveStatusAt !== item.statusChangedAt) {
    throw new LearningCoreError('dependency_unavailable', '家庭约定快照无效')
  }
  return item
}

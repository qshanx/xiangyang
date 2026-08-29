import type { SelfAccountAuditContext, StudentSelfAccountActor } from './identity-self-account'

/**
 * @deprecated Legacy `/student/profile` adapter only. New role adapters must
 * use `IdentitySelfAccount` canonical student-self operations instead.
 */
export interface LegacyStudentProfileCompatibility {
  read(actor: StudentSelfAccountActor, audit: SelfAccountAuditContext): Promise<LegacyStudentProfileRead>
  updateName(actor: StudentSelfAccountActor, input: { name: unknown; expectedAccountStateVersion: string }, idempotencyKey: string, audit: SelfAccountAuditContext): Promise<void>
}

export type LegacyStudentProfileView = Readonly<{
  id: number
  username: string
  name: string
  phone: string | null
  grade: number | null
  school: string
  learningGoal: string
  createdAt: Date
  roles: string[]
}>

export type LegacyStudentProfileRead = Readonly<{
  accountStateVersion: string
  profile: LegacyStudentProfileView
}>

export const LEGACY_STUDENT_PROFILE_COMPATIBILITY = Symbol('LEGACY_STUDENT_PROFILE_COMPATIBILITY')

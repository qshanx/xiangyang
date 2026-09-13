export type SelfAccountActor = Readonly<{ userId: number; activeRole: 'parent' }>
export type SelfAccountAuditContext = Readonly<{ ipAddress: string | null }>
export type SelfAccountView = Readonly<{
  username: string
  name: string
  phone: string | null
  createdAt: string
  accountStateVersion: string
}>
export type StudentSelfAccountActor = Readonly<{ userId: number; activeRole: 'student' }>
export type StudentAvatarPreset = 'sun' | 'book' | 'rocket' | 'pencil' | 'leaf' | 'star' | 'planet' | 'music' | 'ball'
export type StudentSelfAccountView = Readonly<{
  username: string
  name: string
  maskedPhone: string | null
  createdAt: string
  accountStateVersion: string
  avatarPreset: StudentAvatarPreset
  capabilities: Readonly<{
    canEditDisplayName: true
    canChangePassword: true
    canEditPhone: false
    canEditEnrollment: false
  }>
  enrollment: Readonly<
    | { status: 'available'; gradeRef: string | null; gradeName: string | null; schoolName: string | null; enrollmentDate: string | null; viewVersion: string }
    | { status: 'missing'; messageCode: 'student_profile_not_created'; viewVersion: string }
    | { status: 'unavailable'; reasonCode: 'grade_reference_invalid'; messageCode: 'student_enrollment_temporarily_unavailable'; viewVersion: string | null }
  >
}>
export type PasswordChanged = Readonly<{ changed: true }>
export type StudentDisplayNameChanged = Readonly<{ accountStateVersion: string }>
export type StudentAvatarChanged = Readonly<{ accountStateVersion: string }>
export type SelfProfileChanged = Readonly<{ accountStateVersion: string }>

export interface IdentitySelfAccount {
  readSelfAccount(actor: SelfAccountActor, audit: SelfAccountAuditContext): Promise<SelfAccountView>
  readStudentSelfAccount(actor: StudentSelfAccountActor, audit: SelfAccountAuditContext): Promise<StudentSelfAccountView>
  updateSelfProfile(actor: SelfAccountActor, payload: unknown, idempotencyKey: string, audit: SelfAccountAuditContext): Promise<SelfProfileChanged>
  changeSelfPassword(actor: SelfAccountActor, payload: unknown, audit: SelfAccountAuditContext): Promise<PasswordChanged>
  changeStudentPassword(actor: StudentSelfAccountActor, payload: unknown, audit: SelfAccountAuditContext): Promise<PasswordChanged>
  updateStudentDisplayName(actor: StudentSelfAccountActor, payload: unknown, idempotencyKey: string, audit: SelfAccountAuditContext): Promise<StudentDisplayNameChanged>
  updateStudentAvatar(actor: StudentSelfAccountActor, payload: unknown, idempotencyKey: string, audit: SelfAccountAuditContext): Promise<StudentAvatarChanged>
}

export const IDENTITY_SELF_ACCOUNT = Symbol('IDENTITY_SELF_ACCOUNT')

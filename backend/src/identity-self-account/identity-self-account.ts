export type SelfAccountActor = Readonly<{ userId: number; activeRole: 'parent' }>
export type SelfAccountAuditContext = Readonly<{ ipAddress: string | null }>
export type SelfAccountView = Readonly<{
  username: string
  name: string
  phone: string | null
  createdAt: string
}>
export type StudentSelfAccountActor = Readonly<{ userId: number; activeRole: 'student' }>
export type StudentSelfAccountView = Readonly<{
  username: string
  name: string
  maskedPhone: string | null
  enrollment: Readonly<
    | { status: 'available'; gradeName: string | null; schoolName: string | null }
    | { status: 'missing' }
  >
}>
export type PasswordChanged = Readonly<{ changed: true }>

export interface IdentitySelfAccount {
  readSelfAccount(actor: SelfAccountActor, audit: SelfAccountAuditContext): Promise<SelfAccountView>
  readStudentSelfAccount(actor: StudentSelfAccountActor, audit: SelfAccountAuditContext): Promise<StudentSelfAccountView>
  updateSelfProfile(actor: SelfAccountActor, payload: unknown, audit: SelfAccountAuditContext): Promise<SelfAccountView>
  changeSelfPassword(actor: SelfAccountActor, payload: unknown, audit: SelfAccountAuditContext): Promise<PasswordChanged>
}

export const IDENTITY_SELF_ACCOUNT = Symbol('IDENTITY_SELF_ACCOUNT')

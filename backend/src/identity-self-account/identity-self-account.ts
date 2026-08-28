export type SelfAccountActor = Readonly<{ userId: number; activeRole: 'parent' }>
export type SelfAccountAuditContext = Readonly<{ ipAddress: string | null }>
export type SelfAccountView = Readonly<{
  username: string
  name: string
  phone: string | null
  createdAt: string
}>
export type PasswordChanged = Readonly<{ changed: true }>

export interface IdentitySelfAccount {
  readSelfAccount(actor: SelfAccountActor, audit: SelfAccountAuditContext): Promise<SelfAccountView>
  updateSelfProfile(actor: SelfAccountActor, payload: unknown, audit: SelfAccountAuditContext): Promise<SelfAccountView>
  changeSelfPassword(actor: SelfAccountActor, payload: unknown, audit: SelfAccountAuditContext): Promise<PasswordChanged>
}

export const IDENTITY_SELF_ACCOUNT = Symbol('IDENTITY_SELF_ACCOUNT')

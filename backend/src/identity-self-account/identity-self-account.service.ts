import { Injectable, Inject } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import * as bcrypt from 'bcryptjs'
import { isIP } from 'node:net'
import { createHash } from 'node:crypto'
import type {
  IdentitySelfAccount,
  PasswordChanged,
  SelfAccountActor,
  SelfAccountAuditContext,
  SelfProfileChanged,
  SelfAccountView,
  StudentSelfAccountActor,
  StudentDisplayNameChanged,
  StudentAvatarChanged,
  StudentAvatarPreset,
  StudentSelfAccountView,
} from './identity-self-account'
import type { LegacyStudentProfileCompatibility, LegacyStudentProfileRead, LegacyStudentProfileView } from './legacy-student-profile-compatibility'

type RejectionReason =
  | 'invalid_payload' | 'unknown_field' | 'empty_patch' | 'invalid_name'
  | 'invalid_phone' | 'invalid_password' | 'invalid_credentials' | 'account_forbidden'
type ProfileCommand = { name?: string; phone?: string; expectedAccountStateVersion: string }
type PasswordCommand = { oldPassword: string; newPassword: string }
type StudentDisplayNameCommand = { displayName: string; expectedAccountStateVersion: string }
type StudentAvatarCommand = { avatarPreset: StudentAvatarPreset; expectedAccountStateVersion: string }
const studentAvatarPresets: readonly StudentAvatarPreset[] = ['sun', 'book', 'rocket', 'pencil', 'leaf', 'star', 'planet', 'music', 'ball']

export class SelfAccountError extends Error {
  constructor(
    readonly code: 'account_invalid_request' | 'account_invalid_credentials' | 'account_forbidden' | 'account_unavailable' | 'account_version_conflict' | 'idempotency_conflict' | 'legacy_student_profile_unavailable',
    readonly reason?: RejectionReason,
  ) {
    super(code)
  }
}

@Injectable()
export class IdentitySelfAccountService implements IdentitySelfAccount, LegacyStudentProfileCompatibility {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  async readSelfAccount(actor: SelfAccountActor, audit: SelfAccountAuditContext): Promise<SelfAccountView> {
    this.requireActor(actor)
    try {
      const result = await this.prisma.$transaction(async (tx: any) => {
        const user = await this.lockAuthorizedUser(tx, actor)
        if (!user) {
          await this.writeAudit(tx, actor.userId, audit, 'self_account_request_rejected', { reasonCode: 'account_forbidden' })
          return { kind: 'forbidden' as const }
        }
        return { kind: 'ok' as const, value: this.toView(user) }
      })
      if (result.kind === 'forbidden') throw new SelfAccountError('account_forbidden', 'account_forbidden')
      return result.value
    } catch (error) {
      this.rethrowKnown(error)
      throw new SelfAccountError('account_unavailable')
    }
  }

  async readStudentSelfAccount(actor: StudentSelfAccountActor, audit: SelfAccountAuditContext): Promise<StudentSelfAccountView> {
    this.requireStudentActor(actor)
    try {
      const result = await this.prisma.$transaction(async (tx: any) => {
        const user = await this.lockAuthorizedStudent(tx, actor)
        if (!user) {
          await this.writeAudit(tx, actor.userId, audit, 'self_account_request_rejected', { reasonCode: 'account_forbidden' })
          return { kind: 'forbidden' as const }
        }
        return { kind: 'ok' as const, value: this.toStudentView(user) }
      })
      if (result.kind === 'forbidden') throw new SelfAccountError('account_forbidden', 'account_forbidden')
      return result.value
    } catch (error) {
      this.rethrowKnown(error)
      throw new SelfAccountError('account_unavailable')
    }
  }

  /** @deprecated Legacy `/student/profile` compatibility read. */
  async read(actor: StudentSelfAccountActor, audit: SelfAccountAuditContext): Promise<LegacyStudentProfileRead> {
    this.requireStudentActor(actor)
    try {
      const result = await this.prisma.$transaction(async (tx: any) => {
        const user = await this.lockAuthorizedStudent(tx, actor)
        if (!user) {
          await this.writeAudit(tx, actor.userId, audit, 'self_account_request_rejected', { reasonCode: 'account_forbidden' })
          return { kind: 'forbidden' as const }
        }
        if (!user.studentProfile || (user.studentProfile.gradeId !== null && (!user.studentProfile.grade || user.studentProfile.grade.isActive !== 1))) {
          return { kind: 'profile_unavailable' as const }
        }
        return {
          kind: 'ok' as const,
          value: {
            accountStateVersion: this.accountStateVersion(user.id, user.updatedAt),
            profile: this.toLegacyStudentProfile(user),
          },
        }
      })
      if (result.kind === 'forbidden') throw new SelfAccountError('account_forbidden', 'account_forbidden')
      if (result.kind === 'profile_unavailable') throw new SelfAccountError('legacy_student_profile_unavailable')
      return result.value
    } catch (error) {
      this.rethrowKnown(error)
      throw new SelfAccountError('account_unavailable')
    }
  }

  /** @deprecated Legacy `/student/profile` compatibility write. */
  async updateName(actor: StudentSelfAccountActor, input: { name: unknown; expectedAccountStateVersion: string }, idempotencyKey: string, audit: SelfAccountAuditContext): Promise<void> {
    await this.updateStudentDisplayName(actor, {
      schemaVersion: 1,
      displayName: input.name,
      expectedAccountStateVersion: input.expectedAccountStateVersion,
    }, idempotencyKey, audit)
  }

  async updateSelfProfile(actor: SelfAccountActor, payload: unknown, idempotencyKey: string, audit: SelfAccountAuditContext): Promise<SelfProfileChanged> {
    this.requireActor(actor)
    this.requireIdempotencyKey(idempotencyKey)
    const command = await this.decodeWithRejectionAudit<ProfileCommand>(actor, payload, audit, this.decodeProfile.bind(this), tx => this.lockAuthorizedUser(tx, actor))
    const fingerprint = this.parentProfileFingerprint(command)
    const now = new Date()
    try {
      const result = await this.prisma.$transaction(async (tx: any) => {
        const user = await this.lockAuthorizedUser(tx, actor)
        if (!user) {
          await this.writeAudit(tx, actor.userId, audit, 'self_account_request_rejected', { reasonCode: 'account_forbidden' })
          return { kind: 'forbidden' as const }
        }
        const existing = await tx.identityAccountMutationReceipt.findUnique({
          where: { userId_idempotencyKey: { userId: actor.userId, idempotencyKey } },
        })
        if (existing && existing.expiresAt > now) {
          if (existing.commandType !== 'parent_profile_v1' || existing.fingerprint !== fingerprint) return { kind: 'idempotency_conflict' as const }
          return { kind: 'ok' as const, accountStateVersion: existing.resultStateVersion }
        }
        if (existing) await tx.identityAccountMutationReceipt.delete({ where: { userId_idempotencyKey: { userId: actor.userId, idempotencyKey } } })
        const currentStateVersion = this.accountStateVersion(user.id, user.updatedAt)
        if (command.expectedAccountStateVersion !== currentStateVersion) return { kind: 'account_version_conflict' as const }
        const data: Pick<ProfileCommand, 'name' | 'phone'> = {}
        if (command.name !== undefined && command.name !== user.name) data.name = command.name
        if (command.phone !== undefined && command.phone !== user.phone) data.phone = command.phone
        const updated = Object.keys(data).length
          ? await tx.user.update({
              where: { id: actor.userId },
              data,
              select: { id: true, updatedAt: true },
            })
          : { id: user.id, updatedAt: user.updatedAt }
        const accountStateVersion = this.accountStateVersion(updated.id, updated.updatedAt)
        if (Object.keys(data).length) await this.writeAudit(tx, actor.userId, audit, 'self_account_profile_updated', { changedFields: ['name', 'phone'].filter(field => field in data) })
        await tx.identityAccountMutationReceipt.create({
          data: {
            userId: actor.userId,
            idempotencyKey,
            commandType: 'parent_profile_v1',
            fingerprint,
            disposition: Object.keys(data).length ? 'updated' : 'noop',
            resultStateVersion: accountStateVersion,
            expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
          },
        })
        return { kind: 'ok' as const, accountStateVersion }
      })
      if (result.kind === 'forbidden') throw new SelfAccountError('account_forbidden', 'account_forbidden')
      if (result.kind === 'account_version_conflict') throw new SelfAccountError('account_version_conflict')
      if (result.kind === 'idempotency_conflict') throw new SelfAccountError('idempotency_conflict')
      return { accountStateVersion: result.accountStateVersion }
    } catch (error) {
      this.rethrowKnown(error)
      throw new SelfAccountError('account_unavailable')
    }
  }

  async changeSelfPassword(actor: SelfAccountActor, payload: unknown, audit: SelfAccountAuditContext): Promise<PasswordChanged> {
    this.requireActor(actor)
    const command = await this.decodeWithRejectionAudit<PasswordCommand>(actor, payload, audit, this.decodePassword.bind(this), tx => this.lockAuthorizedUser(tx, actor))
    try {
      const result = await this.prisma.$transaction(async (tx: any) => {
        const user = await this.lockAuthorizedUser(tx, actor)
        if (!user) {
          await this.writeAudit(tx, actor.userId, audit, 'self_account_request_rejected', { reasonCode: 'account_forbidden' })
          return { kind: 'forbidden' as const }
        }
        if (!this.isStoredPasswordHash(user.password)) throw new Error('invalid stored password hash')
        if (!bcrypt.compareSync(command.oldPassword, user.password)) {
          await this.writeAudit(tx, actor.userId, audit, 'self_account_request_rejected', { reasonCode: 'invalid_credentials' })
          return { kind: 'invalid_credentials' as const }
        }
        const password = bcrypt.hashSync(command.newPassword, 10)
        await tx.user.update({
          where: { id: actor.userId },
          data: { password, tokenVersion: { increment: 1 } },
        })
        await this.writeAudit(tx, actor.userId, audit, 'self_account_password_changed', { passwordChanged: true })
        return { kind: 'ok' as const }
      })
      if (result.kind === 'forbidden') throw new SelfAccountError('account_forbidden', 'account_forbidden')
      if (result.kind === 'invalid_credentials') throw new SelfAccountError('account_invalid_credentials', 'invalid_credentials')
      return { changed: true }
    } catch (error) {
      this.rethrowKnown(error)
      throw new SelfAccountError('account_unavailable')
    }
  }

  async changeStudentPassword(actor: StudentSelfAccountActor, payload: unknown, audit: SelfAccountAuditContext): Promise<PasswordChanged> {
    this.requireStudentActor(actor)
    const command = await this.decodeWithRejectionAudit<PasswordCommand>(actor, payload, audit, this.decodeStudentPassword.bind(this), tx => this.lockAuthorizedStudent(tx, actor))
    try {
      const result = await this.prisma.$transaction(async (tx: any) => {
        const user = await this.lockAuthorizedStudent(tx, actor)
        if (!user) {
          await this.writeAudit(tx, actor.userId, audit, 'self_account_request_rejected', { reasonCode: 'account_forbidden' })
          return { kind: 'forbidden' as const }
        }
        if (!this.isStoredPasswordHash(user.password)) throw new Error('invalid stored password hash')
        if (!bcrypt.compareSync(command.oldPassword, user.password)) {
          await this.writeAudit(tx, actor.userId, audit, 'self_account_request_rejected', { reasonCode: 'invalid_credentials' })
          return { kind: 'invalid_credentials' as const }
        }
        const password = bcrypt.hashSync(command.newPassword, 10)
        await tx.user.update({
          where: { id: actor.userId },
          data: { password, tokenVersion: { increment: 1 } },
        })
        await this.writeAudit(tx, actor.userId, audit, 'self_account_password_changed', { passwordChanged: true })
        return { kind: 'ok' as const }
      })
      if (result.kind === 'forbidden') throw new SelfAccountError('account_forbidden', 'account_forbidden')
      if (result.kind === 'invalid_credentials') throw new SelfAccountError('account_invalid_credentials', 'invalid_credentials')
      return { changed: true }
    } catch (error) {
      this.rethrowKnown(error)
      throw new SelfAccountError('account_unavailable')
    }
  }

  async updateStudentDisplayName(actor: StudentSelfAccountActor, payload: unknown, idempotencyKey: string, audit: SelfAccountAuditContext): Promise<StudentDisplayNameChanged> {
    this.requireStudentActor(actor)
    this.requireIdempotencyKey(idempotencyKey)
    const command = await this.decodeWithRejectionAudit<StudentDisplayNameCommand>(actor, payload, audit, this.decodeStudentDisplayName.bind(this), tx => this.lockAuthorizedStudent(tx, actor))
    const fingerprint = this.studentDisplayNameFingerprint(command)
    const now = new Date()
    try {
      const result = await this.prisma.$transaction(async (tx: any) => {
        const user = await this.lockAuthorizedStudent(tx, actor)
        if (!user) {
          await this.writeAudit(tx, actor.userId, audit, 'self_account_request_rejected', { reasonCode: 'account_forbidden' })
          return { kind: 'forbidden' as const }
        }
        const existing = await tx.identityAccountMutationReceipt.findUnique({
          where: { userId_idempotencyKey: { userId: actor.userId, idempotencyKey } },
        })
        if (existing && existing.expiresAt > now) {
          if (existing.commandType !== 'student_display_name_v1' || existing.fingerprint !== fingerprint) return { kind: 'idempotency_conflict' as const }
          return { kind: 'ok' as const, accountStateVersion: existing.resultStateVersion }
        }
        if (existing) await tx.identityAccountMutationReceipt.delete({ where: { userId_idempotencyKey: { userId: actor.userId, idempotencyKey } } })
        const currentStateVersion = this.accountStateVersion(user.id, user.updatedAt)
        if (command.expectedAccountStateVersion !== currentStateVersion) return { kind: 'account_version_conflict' as const }
        const changed = command.displayName !== user.name
        const updated = changed
          ? await tx.user.update({ where: { id: actor.userId }, data: { name: command.displayName }, select: { id: true, updatedAt: true } })
          : { id: user.id, updatedAt: user.updatedAt }
        const accountStateVersion = this.accountStateVersion(updated.id, updated.updatedAt)
        if (changed) await this.writeAudit(tx, actor.userId, audit, 'self_account_profile_updated', { changedFields: ['name'] })
        await tx.identityAccountMutationReceipt.create({
          data: {
            userId: actor.userId,
            idempotencyKey,
            commandType: 'student_display_name_v1',
            fingerprint,
            disposition: changed ? 'updated' : 'noop',
            resultStateVersion: accountStateVersion,
            expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
          },
        })
        return { kind: 'ok' as const, accountStateVersion }
      })
      if (result.kind === 'forbidden') throw new SelfAccountError('account_forbidden', 'account_forbidden')
      if (result.kind === 'account_version_conflict') throw new SelfAccountError('account_version_conflict')
      if (result.kind === 'idempotency_conflict') throw new SelfAccountError('idempotency_conflict')
      return { accountStateVersion: result.accountStateVersion }
    } catch (error) {
      this.rethrowKnown(error)
      throw new SelfAccountError('account_unavailable')
    }
  }

  async updateStudentAvatar(actor: StudentSelfAccountActor, payload: unknown, idempotencyKey: string, audit: SelfAccountAuditContext): Promise<StudentAvatarChanged> {
    this.requireStudentActor(actor)
    this.requireIdempotencyKey(idempotencyKey)
    const command = await this.decodeWithRejectionAudit<StudentAvatarCommand>(actor, payload, audit, this.decodeStudentAvatar.bind(this), tx => this.lockAuthorizedStudent(tx, actor))
    const fingerprint = this.studentAvatarFingerprint(command)
    const now = new Date()
    try {
      const result = await this.prisma.$transaction(async (tx: any) => {
        const user = await this.lockAuthorizedStudent(tx, actor)
        if (!user) {
          await this.writeAudit(tx, actor.userId, audit, 'self_account_request_rejected', { reasonCode: 'account_forbidden' })
          return { kind: 'forbidden' as const }
        }
        const existing = await tx.identityAccountMutationReceipt.findUnique({ where: { userId_idempotencyKey: { userId: actor.userId, idempotencyKey } } })
        if (existing && existing.expiresAt > now) {
          if (existing.commandType !== 'student_avatar_v1' || existing.fingerprint.replace(/ +$/, '') !== fingerprint) return { kind: 'idempotency_conflict' as const }
          return { kind: 'ok' as const, accountStateVersion: existing.resultStateVersion }
        }
        if (existing) await tx.identityAccountMutationReceipt.delete({ where: { userId_idempotencyKey: { userId: actor.userId, idempotencyKey } } })
        if (command.expectedAccountStateVersion !== this.accountStateVersion(user.id, user.updatedAt)) return { kind: 'account_version_conflict' as const }
        const avatar = `student-preset:${command.avatarPreset}`
        const changed = user.avatar !== avatar
        const updated = changed
          ? await tx.user.update({ where: { id: actor.userId }, data: { avatar }, select: { id: true, updatedAt: true } })
          : { id: user.id, updatedAt: user.updatedAt }
        const accountStateVersion = this.accountStateVersion(updated.id, updated.updatedAt)
        if (changed) await this.writeAudit(tx, actor.userId, audit, 'self_account_profile_updated', { changedFields: ['avatar'] })
        await tx.identityAccountMutationReceipt.create({ data: { userId: actor.userId, idempotencyKey, commandType: 'student_avatar_v1', fingerprint, disposition: changed ? 'updated' : 'noop', resultStateVersion: accountStateVersion, expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000) } })
        return { kind: 'ok' as const, accountStateVersion }
      })
      if (result.kind === 'forbidden') throw new SelfAccountError('account_forbidden', 'account_forbidden')
      if (result.kind === 'account_version_conflict') throw new SelfAccountError('account_version_conflict')
      if (result.kind === 'idempotency_conflict') throw new SelfAccountError('idempotency_conflict')
      return { accountStateVersion: result.accountStateVersion }
    } catch (error) {
      this.rethrowKnown(error)
      throw new SelfAccountError('account_unavailable')
    }
  }

  private async decodeWithRejectionAudit<T>(
    actor: SelfAccountActor | StudentSelfAccountActor,
    payload: unknown,
    audit: SelfAccountAuditContext,
    decode: (value: unknown) => T,
    lockAuthorized: (tx: any) => Promise<any | null>,
  ): Promise<T> {
    try {
      return decode(payload)
    } catch (error) {
      if (!(error instanceof SelfAccountError) || !error.reason) throw error
      let reason: RejectionReason
      try {
        reason = await this.prisma.$transaction(async (tx: any) => {
          const user = await lockAuthorized(tx)
          const reasonCode = user ? error.reason! : 'account_forbidden'
          await this.writeAudit(tx, actor.userId, audit, 'self_account_request_rejected', { reasonCode })
          return reasonCode
        })
      } catch {
        throw new SelfAccountError('account_unavailable')
      }
      if (reason === 'account_forbidden') throw new SelfAccountError('account_forbidden', 'account_forbidden')
      throw error
    }
  }

  private decodeProfile(payload: unknown): ProfileCommand {
    const record = this.exactRecord(payload)
    const keys = Object.keys(record)
    if (keys.some(key => key !== 'name' && key !== 'phone' && key !== 'expectedAccountStateVersion')) this.reject('unknown_field')
    if (!('expectedAccountStateVersion' in record) || typeof record.expectedAccountStateVersion !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(record.expectedAccountStateVersion)) this.reject('invalid_payload')
    if (keys.length === 1) this.reject('empty_patch')
    const command: ProfileCommand = { expectedAccountStateVersion: record.expectedAccountStateVersion }
    if ('name' in record) {
      if (typeof record.name !== 'string') this.reject('invalid_name')
      const name = record.name.trim()
      if (!name || name.length > 100) this.reject('invalid_name')
      command.name = name
    }
    if ('phone' in record) {
      if (typeof record.phone !== 'string' || !/^1[3-9]\d{9}$/.test(record.phone)) this.reject('invalid_phone')
      command.phone = record.phone
    }
    return command
  }

  private decodePassword(payload: unknown): PasswordCommand {
    const record = this.exactRecord(payload)
    const keys = Object.keys(record)
    if (keys.some(key => key !== 'oldPassword' && key !== 'newPassword')) this.reject('unknown_field')
    if (keys.length !== 2 || !('oldPassword' in record) || !('newPassword' in record)) this.reject('invalid_payload')
    if (typeof record.oldPassword !== 'string' || typeof record.newPassword !== 'string') this.reject('invalid_password')
    if (!this.isValidPassword(record.newPassword)) this.reject('invalid_password')
    return { oldPassword: record.oldPassword, newPassword: record.newPassword }
  }

  private decodeStudentPassword(payload: unknown): PasswordCommand {
    const record = this.exactRecord(payload)
    const keys = Object.keys(record)
    if (keys.some(key => key !== 'schemaVersion' && key !== 'oldPassword' && key !== 'newPassword')) this.reject('unknown_field')
    if (keys.length !== 3 || record.schemaVersion !== 1 || !('oldPassword' in record) || !('newPassword' in record)) this.reject('invalid_payload')
    if (typeof record.oldPassword !== 'string' || typeof record.newPassword !== 'string') this.reject('invalid_password')
    if (!this.isValidPassword(record.newPassword)) this.reject('invalid_password')
    return { oldPassword: record.oldPassword, newPassword: record.newPassword }
  }

  private decodeStudentDisplayName(payload: unknown): StudentDisplayNameCommand {
    const record = this.exactRecord(payload)
    const keys = Object.keys(record)
    if (keys.some(key => key !== 'schemaVersion' && key !== 'displayName' && key !== 'expectedAccountStateVersion')) this.reject('unknown_field')
    if (keys.length !== 3 || record.schemaVersion !== 1 || typeof record.displayName !== 'string' || typeof record.expectedAccountStateVersion !== 'string') this.reject('invalid_payload')
    const displayName = record.displayName.normalize('NFC').trim()
    if (!displayName || Array.from(displayName).length > 100 || /[\p{Cc}]/u.test(displayName)) this.reject('invalid_name')
    if (!/^[A-Za-z0-9_-]{43}$/.test(record.expectedAccountStateVersion)) this.reject('invalid_payload')
    return { displayName, expectedAccountStateVersion: record.expectedAccountStateVersion }
  }

  private decodeStudentAvatar(payload: unknown): StudentAvatarCommand {
    const record = this.exactRecord(payload)
    const keys = Object.keys(record)
    if (keys.length !== 3 || keys.some(key => key !== 'schemaVersion' && key !== 'avatarPreset' && key !== 'expectedAccountStateVersion') || record.schemaVersion !== 1 || typeof record.avatarPreset !== 'string' || typeof record.expectedAccountStateVersion !== 'string' || !studentAvatarPresets.includes(record.avatarPreset as StudentAvatarPreset) || !/^[A-Za-z0-9_-]{43}$/.test(record.expectedAccountStateVersion)) this.reject('invalid_payload')
    return { avatarPreset: record.avatarPreset as StudentAvatarPreset, expectedAccountStateVersion: record.expectedAccountStateVersion }
  }

  private exactRecord(payload: unknown): Record<string, unknown> {
    if (!payload || Array.isArray(payload) || Object.getPrototypeOf(payload) !== Object.prototype) this.reject('invalid_payload')
    return payload as Record<string, unknown>
  }

  private async lockAuthorizedUser(tx: any, actor: SelfAccountActor): Promise<any | null> {
    await tx.$executeRawUnsafe("SET LOCAL lock_timeout = '1500ms'")
    const users = await tx.$queryRawUnsafe('SELECT id FROM users WHERE id = $1 FOR UPDATE', actor.userId)
    if (!Array.isArray(users) || users.length !== 1) return null
    const roleRows = await tx.$queryRawUnsafe("SELECT ur.id FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = $1 AND r.name = 'parent' FOR UPDATE OF ur", actor.userId)
    const user = await tx.user.findUnique({ where: { id: actor.userId } })
    if (!user || user.status !== 1 || !Array.isArray(roleRows) || roleRows.length !== 1) return null
    return user
  }

  private async lockAuthorizedStudent(tx: any, actor: StudentSelfAccountActor): Promise<any | null> {
    await tx.$executeRawUnsafe("SET LOCAL lock_timeout = '1500ms'")
    const users = await tx.$queryRawUnsafe('SELECT id FROM users WHERE id = $1 FOR UPDATE', actor.userId)
    if (!Array.isArray(users) || users.length !== 1) return null
    const roleRows = await tx.$queryRawUnsafe("SELECT ur.id FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = $1 AND r.name = 'student' FOR UPDATE OF ur", actor.userId)
    const user = await tx.user.findUnique({
      where: { id: actor.userId },
      select: {
        id: true,
        username: true,
        name: true,
        avatar: true,
        phone: true,
        password: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        studentProfile: {
          select: {
            id: true,
            gradeId: true,
            schoolName: true,
            learningGoal: true,
            enrollmentDate: true,
            updatedAt: true,
            grade: { select: { id: true, code: true, name: true, sortOrder: true, isActive: true, createdAt: true } },
          },
        },
        roles: { select: { role: { select: { name: true } } } },
      },
    })
    if (!user || user.status !== 1 || !Array.isArray(roleRows) || roleRows.length !== 1) return null
    return user
  }

  private async writeAudit(tx: any, actorId: number, audit: SelfAccountAuditContext, action: string, afterValue: object) {
    await tx.auditLog.create({
      data: {
        userId: actorId,
        auditType: 'identity_self_account',
        targetType: 'user_account',
        targetId: actorId,
        action,
        beforeValue: null,
        afterValue,
        ipAddress: this.safeIp(audit.ipAddress),
        isSuspicious: 0,
      },
    })
  }

  private toView(user: { id: number; username: string; name: string; phone: string | null; createdAt: Date; updatedAt: Date }): SelfAccountView {
    return { username: user.username, name: user.name, phone: user.phone, createdAt: user.createdAt.toISOString(), accountStateVersion: this.accountStateVersion(user.id, user.updatedAt) }
  }

  private toStudentView(user: {
    id: number
    username: string
    name: string
    avatar: string | null
    phone: string | null
    createdAt: Date
    updatedAt: Date
    studentProfile: {
      id: number
      gradeId: number | null
      schoolName: string | null
      enrollmentDate: Date | null
      updatedAt: Date
      grade: { id: number; code: string; name: string; sortOrder: number; isActive: number; createdAt: Date } | null
    } | null
  }): StudentSelfAccountView {
    const profile = user.studentProfile
    const enrollment = !profile
      ? { status: 'missing' as const, messageCode: 'student_profile_not_created' as const, viewVersion: this.version('student-enrollment:missing', user.id) }
      : profile.gradeId !== null && (!profile.grade || profile.grade.isActive !== 1)
        ? { status: 'unavailable' as const, reasonCode: 'grade_reference_invalid' as const, messageCode: 'student_enrollment_temporarily_unavailable' as const, viewVersion: null }
        : {
            status: 'available' as const,
            gradeRef: profile.grade ? `grade:${profile.grade.id}` : null,
            gradeName: profile.grade?.name ?? null,
            schoolName: profile.schoolName,
            enrollmentDate: profile.enrollmentDate?.toISOString() ?? null,
            viewVersion: this.version(
              'student-enrollment:available',
              profile.id,
              profile.updatedAt.toISOString(),
              profile.gradeId,
              profile.schoolName,
              profile.enrollmentDate?.toISOString() ?? null,
              profile.grade?.id ?? null,
              profile.grade?.code ?? null,
              profile.grade?.name ?? null,
              profile.grade?.sortOrder ?? null,
              profile.grade?.isActive ?? null,
              profile.grade?.createdAt.toISOString() ?? null,
            ),
          }
    return {
      username: user.username,
      name: user.name,
      maskedPhone: this.maskPhone(user.phone),
      createdAt: user.createdAt.toISOString(),
      accountStateVersion: this.accountStateVersion(user.id, user.updatedAt),
      avatarPreset: this.studentAvatarPreset(user.avatar),
      capabilities: { canEditDisplayName: true, canChangePassword: true, canEditPhone: false, canEditEnrollment: false },
      enrollment,
    }
  }

  private toLegacyStudentProfile(user: {
    id: number
    username: string
    name: string
    phone: string | null
    createdAt: Date
    roles: Array<{ role: { name: string } }>
    studentProfile: { gradeId: number | null; schoolName: string | null; learningGoal: string | null }
  }): LegacyStudentProfileView {
    return {
      id: user.id,
      username: user.username,
      name: user.name,
      phone: user.phone,
      grade: user.studentProfile.gradeId,
      school: user.studentProfile.schoolName || '',
      learningGoal: user.studentProfile.learningGoal || '',
      createdAt: user.createdAt,
      roles: user.roles.map(item => item.role.name),
    }
  }

  private version(scope: string, ...parts: Array<string | number | null>): string {
    const payload = [scope, ...parts.map(value => value === null ? '<null>' : String(value))]
      .map(value => `${Buffer.byteLength(value, 'utf8')}:${value}`)
      .join('')
    return createHash('sha256').update(payload, 'utf8').digest('base64url')
  }
  private accountStateVersion(userId: number, updatedAt: Date): string {
    return createHash('sha256')
      .update(`student-account:v1\0${userId}\0${updatedAt.toISOString()}`, 'utf8')
      .digest('base64url')
  }
  private studentDisplayNameFingerprint(command: StudentDisplayNameCommand): string {
    return createHash('sha256')
      .update(`student-display-name:v1\0${command.displayName}\0${command.expectedAccountStateVersion}`, 'utf8')
      .digest('hex')
  }

  private studentAvatarFingerprint(command: StudentAvatarCommand): string {
    return createHash('sha256').update(`student-avatar:v1\0${command.avatarPreset}\0${command.expectedAccountStateVersion}`, 'utf8').digest('base64url')
  }

  private studentAvatarPreset(value: string | null): StudentAvatarPreset {
    const preset = typeof value === 'string' && value.startsWith('student-preset:') ? value.slice('student-preset:'.length) : ''
    return studentAvatarPresets.includes(preset as StudentAvatarPreset) ? preset as StudentAvatarPreset : 'sun'
  }
  private parentProfileFingerprint(command: ProfileCommand): string {
    const parts = [
      'parent-profile:v1',
      'active-role', 'parent',
      'expected-account-state-version', command.expectedAccountStateVersion,
      'has-name', command.name === undefined ? '0' : '1',
      'name', command.name ?? '',
      'has-phone', command.phone === undefined ? '0' : '1',
      'phone', command.phone ?? '',
    ]
    return createHash('sha256')
      .update(parts.map(part => `${Buffer.byteLength(part, 'utf8')}:${part}`).join(''), 'utf8')
      .digest('hex')
  }

  private requireActor(actor: SelfAccountActor) {
    if (!actor || actor.activeRole !== 'parent' || !Number.isSafeInteger(actor.userId) || actor.userId <= 0) throw new SelfAccountError('account_forbidden', 'account_forbidden')
  }
  private requireStudentActor(actor: StudentSelfAccountActor) {
    if (!actor || actor.activeRole !== 'student' || !Number.isSafeInteger(actor.userId) || actor.userId <= 0) throw new SelfAccountError('account_forbidden', 'account_forbidden')
  }
  private requireIdempotencyKey(value: string) {
    if (typeof value !== 'string' || !value.trim() || value.length > 100) throw new SelfAccountError('account_invalid_request', 'invalid_payload')
  }
  private maskPhone(phone: string | null): string | null {
    return typeof phone === 'string' && /^1[3-9]\d{9}$/.test(phone) ? `${phone.slice(0, 3)}****${phone.slice(-4)}` : null
  }
  private safeIp(ipAddress: string | null): string | null { return typeof ipAddress === 'string' && ipAddress.length <= 45 && isIP(ipAddress) !== 0 ? ipAddress : null }
  private isValidPassword(value: string) { return value.length >= 8 && value.length <= 100 && /[A-Za-z]/.test(value) && /\d/.test(value) }
  private isStoredPasswordHash(value: unknown) { return typeof value === 'string' && /^\$2[aby]\$(?:0[4-9]|[12]\d|3[01])\$[./A-Za-z0-9]{53}$/.test(value) }
  private reject(reason: RejectionReason): never { throw new SelfAccountError(reason === 'invalid_credentials' ? 'account_invalid_credentials' : reason === 'account_forbidden' ? 'account_forbidden' : 'account_invalid_request', reason) }
  private rethrowKnown(error: unknown): never | void { if (error instanceof SelfAccountError) throw error }
}

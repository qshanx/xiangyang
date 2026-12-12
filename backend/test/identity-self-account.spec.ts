import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import * as bcrypt from 'bcryptjs'

import {
  IdentitySelfAccountService,
  SelfAccountError,
} from '../src/identity-self-account/identity-self-account.service'
import { ParentSelfAccountController } from '../src/parent/parent-self-account.controller'
import { StudentSelfAccountController } from '../src/student/student-self-account.controller'
import { StudentController } from '../src/student/student.controller'

const actor = { userId: 7, activeRole: 'parent' as const }
const audit = { ipAddress: '127.0.0.1' }
const user = {
  id: 7,
  username: 'shared-user',
  name: '原姓名',
  avatar: null,
  phone: null,
  password: bcrypt.hashSync('Current123', 4),
  tokenVersion: 3,
  status: 1,
  createdAt: new Date('2026-08-01T00:00:00.000Z'),
  updatedAt: new Date('2026-08-01T00:00:00.000Z'),
}

function createPrisma(options: { authorized?: boolean; password?: string; status?: number; auditFailure?: boolean } = {}) {
  const audits: any[] = []
  const writes: any[] = []
  const receipts: any[] = []
  const operations: string[] = []
  const currentUser = { ...user, password: options.password ?? user.password, status: options.status ?? user.status }
  const tx = {
    $executeRawUnsafe: async (query: string) => { operations.push(query); return 0 },
    $queryRawUnsafe: async (query: string) => {
      operations.push(query)
      return query.includes('user_roles') ? options.authorized === false ? [] : [{ id: 4 }] : [{ id: user.id }]
    },
    user: {
      findUnique: async () => ({ ...currentUser }),
      update: async (args: any) => {
        writes.push(args.data)
        if (typeof args.data.name === 'string') {
          currentUser.name = args.data.name
          currentUser.updatedAt = new Date('2026-08-03T00:00:00.000Z')
        }
        if (typeof args.data.avatar === 'string') {
          currentUser.avatar = args.data.avatar
          currentUser.updatedAt = new Date('2026-08-03T00:00:00.000Z')
        }
        return { ...currentUser, ...args.data }
      },
    },
    identityAccountMutationReceipt: {
      findUnique: async ({ where }: any) => receipts.find(receipt => receipt.userId === where.userId_idempotencyKey.userId && receipt.idempotencyKey === where.userId_idempotencyKey.idempotencyKey) ?? null,
      create: async ({ data }: any) => { receipts.push({ id: receipts.length + 1, createdAt: new Date('2026-08-02T00:00:00.000Z'), ...data }); return receipts[receipts.length - 1] },
      delete: async ({ where }: any) => { const index = receipts.findIndex(receipt => receipt.userId === where.userId_idempotencyKey.userId && receipt.idempotencyKey === where.userId_idempotencyKey.idempotencyKey); if (index >= 0) receipts.splice(index, 1) },
    },
    auditLog: { create: async (args: any) => {
      if (options.auditFailure) throw new Error('audit unavailable')
      audits.push(args.data)
      return { id: audits.length }
    } },
  }
  return {
    audits,
    writes,
    receipts,
    operations,
    $transaction: async (callback: (inner: typeof tx) => unknown) => {
      const writeCount = writes.length
      const auditCount = audits.length
      const receiptCount = receipts.length
      const name = currentUser.name
      const updatedAt = currentUser.updatedAt
      try { return await callback(tx) } catch (error) {
        writes.length = writeCount
        audits.length = auditCount
        receipts.length = receiptCount
        currentUser.name = name
        currentUser.updatedAt = updatedAt
        throw error
      }
    },
    user: { findUnique: async () => ({ ...currentUser }) },
  }
}

async function parentProfilePayload(service: IdentitySelfAccountService, fields: Record<string, unknown>) {
  const account = await service.readSelfAccount(actor, audit)
  return { ...fields, expectedAccountStateVersion: account.accountStateVersion }
}

test('IdentitySelfAccount exposes unknown write boundaries and audits a rejected exact-record payload without values', async () => {
  const prisma = createPrisma()
  const service = new IdentitySelfAccountService(prisma as any)

  await assert.rejects(
    service.updateSelfProfile(actor, { name: '新姓名', unexpected: 'secret' }, 'parent-invalid-unknown', audit),
    (error: unknown) => error instanceof SelfAccountError && error.code === 'account_invalid_request',
  )

  assert.deepEqual(prisma.audits, [{
    userId: actor.userId,
    auditType: 'identity_self_account',
    targetType: 'user_account',
    targetId: actor.userId,
    action: 'self_account_request_rejected',
    beforeValue: null,
    afterValue: { reasonCode: 'unknown_field' },
    ipAddress: '127.0.0.1',
    isSuspicious: 0,
  }])
  assert.match(prisma.operations[0], /SET LOCAL lock_timeout/)
  assert.match(prisma.operations[1], /FROM users .*FOR UPDATE/)
  assert.match(prisma.operations[2], /FROM user_roles .*FOR UPDATE OF ur/)
})

test('revoked parent payload rejection is audited as account_forbidden after the same lock and role recheck', async () => {
  const prisma = createPrisma({ authorized: false })
  const service = new IdentitySelfAccountService(prisma as any)

  await assert.rejects(
    service.updateSelfProfile(actor, { unexpected: 'secret' }, 'parent-revoked-invalid', audit),
    (error: unknown) => error instanceof SelfAccountError && error.code === 'account_forbidden',
  )

  assert.deepEqual(prisma.audits.map(item => item.afterValue), [{ reasonCode: 'account_forbidden' }])
  assert.match(prisma.operations[0], /SET LOCAL lock_timeout/)
  assert.match(prisma.operations[2], /FROM user_roles .*FOR UPDATE OF ur/)
})

test('profile update writes only changed safe fields and emits the exact redacted success audit schema', async () => {
  const prisma = createPrisma()
  const service = new IdentitySelfAccountService(prisma as any)

  const result = await service.updateSelfProfile(actor, await parentProfilePayload(service, { name: '  新姓名  ', phone: '13800138000' }), 'parent-profile-update', audit)

  assert.deepEqual(prisma.writes, [{ name: '新姓名', phone: '13800138000' }])
  assert.deepEqual(prisma.audits, [{
    userId: actor.userId,
    auditType: 'identity_self_account',
    targetType: 'user_account',
    targetId: actor.userId,
    action: 'self_account_profile_updated',
    beforeValue: null,
    afterValue: { changedFields: ['name', 'phone'] },
    ipAddress: '127.0.0.1',
    isSuspicious: 0,
  }])
  assert.match(result.accountStateVersion, /^[A-Za-z0-9_-]{43}$/)
  assert.equal(prisma.receipts.length, 1)
  assert.equal(prisma.receipts[0].commandType, 'parent_profile_v1')
  assert.equal(prisma.receipts[0].fingerprint.includes('新姓名'), false)
})

test('valid profile no-op does not write User or fabricate a successful audit', async () => {
  const prisma = createPrisma()
  const service = new IdentitySelfAccountService(prisma as any)

  const payload = await parentProfilePayload(service, { name: '原姓名' })
  const result = await service.updateSelfProfile(actor, payload, 'parent-profile-noop', audit)
  const replay = await service.updateSelfProfile(actor, payload, 'parent-profile-noop', audit)

  assert.deepEqual(prisma.writes, [])
  assert.deepEqual(prisma.audits, [])
  assert.equal(prisma.receipts.length, 1)
  assert.deepEqual(replay, result)
})

test('parent profile writes share the student account version and receipt conflict boundary', async () => {
  const prisma = createPrisma()
  const service = new IdentitySelfAccountService(prisma as any)
  const initial = await service.readSelfAccount(actor, audit)
  const parentPayload = { name: '家长已更新', expectedAccountStateVersion: initial.accountStateVersion }

  const outcome = await service.updateSelfProfile(actor, parentPayload, 'shared-account-parent-update', audit)

  await assert.rejects(
    service.updateSelfProfile(actor, { phone: '13900139000', expectedAccountStateVersion: initial.accountStateVersion }, 'shared-account-parent-update', audit),
    (error: unknown) => error instanceof SelfAccountError && error.code === 'idempotency_conflict',
  )
  await assert.rejects(
    service.updateStudentDisplayName(
      { userId: actor.userId, activeRole: 'student' },
      { schemaVersion: 1, displayName: '学生陈旧提交', expectedAccountStateVersion: initial.accountStateVersion },
      'shared-account-student-update',
      audit,
    ),
    (error: unknown) => error instanceof SelfAccountError && error.code === 'account_version_conflict',
  )

  assert.notEqual(outcome.accountStateVersion, initial.accountStateVersion)
  assert.equal(prisma.receipts.length, 1)
  assert.equal(prisma.receipts[0].commandType, 'parent_profile_v1')
})

test('password change increments only password/tokenVersion and emits the exact redacted audit schema', async () => {
  const prisma = createPrisma()
  const service = new IdentitySelfAccountService(prisma as any)

  assert.deepEqual(await service.changeSelfPassword(actor, { oldPassword: 'Current123', newPassword: 'NewPassword123' }, audit), { changed: true })
  assert.equal(typeof prisma.writes[0].password, 'string')
  assert.deepEqual(prisma.writes[0].tokenVersion, { increment: 1 })
  assert.deepEqual(prisma.audits, [{
    userId: actor.userId,
    auditType: 'identity_self_account',
    targetType: 'user_account',
    targetId: actor.userId,
    action: 'self_account_password_changed',
    beforeValue: null,
    afterValue: { passwordChanged: true },
    ipAddress: '127.0.0.1',
    isSuspicious: 0,
  }])
})

test('student password change uses the same secure write semantics and rejects non-student actors', async () => {
  const prisma = createPrisma()
  const service = new IdentitySelfAccountService(prisma as any)
  const studentActor = { userId: 7, activeRole: 'student' as const }

  assert.deepEqual(await service.changeStudentPassword(studentActor, { schemaVersion: 1, oldPassword: 'Current123', newPassword: 'NewPassword123' }, audit), { changed: true })
  assert.equal(typeof prisma.writes[0].password, 'string')
  assert.deepEqual(prisma.writes[0].tokenVersion, { increment: 1 })
  assert.deepEqual(prisma.audits[0].afterValue, { passwordChanged: true })
  await assert.rejects(
    service.changeStudentPassword({ userId: 7, activeRole: 'parent' } as any, { schemaVersion: 1, oldPassword: 'Current123', newPassword: 'NewPassword123' }, audit),
    (error: unknown) => error instanceof SelfAccountError && error.code === 'account_forbidden',
  )
})

test('student password change rejects an invalid old password without updating tokenVersion', async () => {
  const prisma = createPrisma()
  const service = new IdentitySelfAccountService(prisma as any)

  await assert.rejects(
    service.changeStudentPassword({ userId: 7, activeRole: 'student' }, { schemaVersion: 1, oldPassword: 'Wrong1234', newPassword: 'NewPassword123' }, audit),
    (error: unknown) => error instanceof SelfAccountError && error.code === 'account_invalid_credentials',
  )
  assert.deepEqual(prisma.writes, [])
  assert.deepEqual(prisma.audits.map(item => item.afterValue), [{ reasonCode: 'invalid_credentials' }])
})

test('student display-name canonical write normalizes, CASes, and replays its non-PII receipt', async () => {
  const prisma = createPrisma()
  const service = new IdentitySelfAccountService(prisma as any)
  const studentActor = { userId: 7, activeRole: 'student' as const }
  const initial = await service.readStudentSelfAccount(studentActor, audit)
  const payload = { schemaVersion: 1, displayName: '  e\u0301  ', expectedAccountStateVersion: initial.accountStateVersion }

  const first = await service.updateStudentDisplayName(studentActor, payload, 'display-name-1', audit)
  const replay = await service.updateStudentDisplayName(studentActor, payload, 'display-name-1', audit)

  assert.equal(prisma.writes.length, 1)
  assert.deepEqual(prisma.writes[0], { name: 'é' })
  assert.equal(prisma.receipts.length, 1)
  assert.equal(prisma.receipts[0].disposition, 'updated')
  assert.equal(prisma.receipts[0].resultStateVersion, first.accountStateVersion)
  assert.deepEqual(replay, first)
  assert.equal(prisma.receipts[0].fingerprint.includes('é'), false)
  await assert.rejects(
    service.updateStudentDisplayName(studentActor, { ...payload, displayName: '另一个名字' }, 'display-name-1', audit),
    (error: unknown) => error instanceof SelfAccountError && error.code === 'idempotency_conflict',
  )
  await assert.rejects(
    service.updateStudentDisplayName(studentActor, { ...payload, displayName: '陈旧版本' }, 'display-name-2', audit),
    (error: unknown) => error instanceof SelfAccountError && error.code === 'account_version_conflict',
  )
})

test('student display-name no-op persists a replay result without writing User or audit data', async () => {
  const prisma = createPrisma()
  const service = new IdentitySelfAccountService(prisma as any)
  const studentActor = { userId: 7, activeRole: 'student' as const }
  const initial = await service.readStudentSelfAccount(studentActor, audit)

  const result = await service.updateStudentDisplayName(studentActor, { schemaVersion: 1, displayName: '  原姓名 ', expectedAccountStateVersion: initial.accountStateVersion }, 'display-name-noop', audit)

  assert.deepEqual(prisma.writes, [])
  assert.deepEqual(prisma.audits, [])
  assert.equal(prisma.receipts.length, 1)
  assert.equal(prisma.receipts[0].disposition, 'noop')
  assert.equal(result.accountStateVersion, initial.accountStateVersion)
})

test('student avatar write accepts only a preset, participates in CAS, and replays safely', async () => {
  const prisma = createPrisma()
  const service = new IdentitySelfAccountService(prisma as any)
  const studentActor = { userId: 7, activeRole: 'student' as const }
  const initial = await service.readStudentSelfAccount(studentActor, audit)
  const payload = { schemaVersion: 1 as const, avatarPreset: 'rocket', expectedAccountStateVersion: initial.accountStateVersion }

  const first = await service.updateStudentAvatar(studentActor, payload, 'student-avatar-1', audit)
  const replay = await service.updateStudentAvatar(studentActor, payload, 'student-avatar-1', audit)
  // PostgreSQL returns the base64url digest padded to the width of CHAR(64).
  prisma.receipts[0].fingerprint = prisma.receipts[0].fingerprint.padEnd(64, ' ')
  assert.deepEqual(await service.updateStudentAvatar(studentActor, payload, 'student-avatar-1', audit), first)
  await assert.rejects(
    service.updateStudentAvatar(studentActor, { ...payload, avatarPreset: 'sun' }, 'student-avatar-1', audit),
    (error: unknown) => error instanceof SelfAccountError && error.code === 'idempotency_conflict',
  )
  assert.equal(prisma.receipts.length, 1)

  assert.deepEqual(prisma.writes, [{ avatar: 'student-preset:rocket' }])
  assert.deepEqual(prisma.audits.map(item => item.afterValue), [{ changedFields: ['avatar'] }])
  assert.deepEqual(replay, first)
  assert.equal(prisma.receipts[0].commandType, 'student_avatar_v1')
  assert.equal((await service.readStudentSelfAccount(studentActor, audit)).avatarPreset, 'rocket')
})

test('student display-name controller requires idempotency and maps canonical conflicts', async () => {
  const request = { user: { id: 7 }, ip: '127.0.0.1', headers: {} }
  const controller = new StudentSelfAccountController({
    updateStudentDisplayName: async () => { throw new SelfAccountError('account_version_conflict') },
  } as any)

  await assert.rejects(controller.updateDisplayName(request, {}, undefined, { schemaVersion: 1 }, { setHeader: () => undefined }))
  await assert.rejects(
    controller.updateDisplayName(request, {}, 'display-name-3', { schemaVersion: 1, displayName: '新姓名', expectedAccountStateVersion: 'A'.repeat(43) }, { setHeader: () => undefined }),
    (error: unknown) => error instanceof Error && (error as any).getStatus() === 409 && (error as any).getResponse().code === 'account_version_conflict',
  )
})

test('parent profile controller requires idempotency and maps shared CAS conflicts', async () => {
  const request = { user: { id: actor.userId }, ip: '127.0.0.1' }
  const controller = new ParentSelfAccountController({
    updateSelfProfile: async () => { throw new SelfAccountError('account_version_conflict') },
  } as any)

  assert.throws(() => controller.update(request, {}, undefined, { name: '新姓名', expectedAccountStateVersion: 'A'.repeat(43) }))
  await assert.rejects(
    controller.update(request, {}, 'parent-controller-cas', { name: '新姓名', expectedAccountStateVersion: 'A'.repeat(43) }),
    (error: unknown) => error instanceof Error && (error as any).getStatus() === 409 && (error as any).getResponse().code === 'account_version_conflict',
  )
})

test('canonical and legacy student password routes delegate to the same Identity writer', async () => {
  const calls: Array<{ actor: unknown; payload: unknown; audit: unknown }> = []
  const accounts = {
    changeStudentPassword: async (actor: unknown, payload: unknown, audit: unknown) => {
      calls.push({ actor, payload, audit })
      return { changed: true }
    },
  }
  const req = { user: { id: 7 }, ip: '127.0.0.1', headers: {} }
  const headers: Array<[string, string]> = []
  const canonical = new StudentSelfAccountController(accounts as any)
  const legacy = new StudentController({} as any, {} as any, {} as any, {} as any, {} as any, {} as any, undefined, undefined, undefined, accounts as any)

  assert.equal(await canonical.password(req, {}, { schemaVersion: 1, oldPassword: 'Current123', newPassword: 'NewPassword123' }, { setHeader: (name, value) => headers.push([name, value]) }), undefined)
  assert.deepEqual(await legacy.changePassword({ oldPassword: 'Current123', newPassword: 'NewPassword123' }, req), { message: '密码修改成功' })
  assert.deepEqual(calls, [
    { actor: { userId: 7, activeRole: 'student' }, payload: { schemaVersion: 1, oldPassword: 'Current123', newPassword: 'NewPassword123' }, audit: { ipAddress: '127.0.0.1' } },
    { actor: { userId: 7, activeRole: 'student' }, payload: { schemaVersion: 1, oldPassword: 'Current123', newPassword: 'NewPassword123' }, audit: { ipAddress: '127.0.0.1' } },
  ])
  assert.deepEqual(headers, [['Cache-Control', 'private, no-store']])
})

test('student password routes map an invalid old password to the legacy-stable 400 error', async () => {
  const accounts = {
    changeStudentPassword: async () => { throw new SelfAccountError('account_invalid_credentials', 'invalid_credentials') },
  }
  const req = { user: { id: 7 }, ip: '127.0.0.1', headers: {} }
  const canonical = new StudentSelfAccountController(accounts as any)
  const legacy = new StudentController({} as any, {} as any, {} as any, {} as any, {} as any, {} as any, undefined, undefined, undefined, accounts as any)
  const assertCurrentPasswordInvalid = (error: unknown) => {
    assert.equal((error as any).getStatus(), 400)
    assert.deepEqual((error as any).getResponse(), { code: 'current_password_invalid', message: '原密码错误' })
    return true
  }

  await assert.rejects(canonical.password(req, {}, { schemaVersion: 1, oldPassword: 'Wrong1234', newPassword: 'NewPassword123' }, { setHeader: () => undefined }), assertCurrentPasswordInvalid)
  await assert.rejects(legacy.changePassword({ oldPassword: 'Wrong1234', newPassword: 'NewPassword123' }, req), assertCurrentPasswordInvalid)
})

test('invalid old password commits exactly one redacted rejection audit without writing User', async () => {
  const prisma = createPrisma()
  const service = new IdentitySelfAccountService(prisma as any)

  await assert.rejects(
    service.changeSelfPassword(actor, { oldPassword: 'Wrong1234', newPassword: 'NewPassword123' }, audit),
    (error: unknown) => error instanceof SelfAccountError && error.code === 'account_invalid_credentials',
  )
  assert.deepEqual(prisma.writes, [])
  assert.equal(prisma.audits.length, 1)
  assert.equal(prisma.audits[0].action, 'self_account_request_rejected')
  assert.deepEqual(prisma.audits[0].afterValue, { reasonCode: 'invalid_credentials' })
})

test('malformed stored password hash fails closed as account_unavailable without a credential audit', async () => {
  const prisma = createPrisma({ password: 'damaged-hash' })
  const service = new IdentitySelfAccountService(prisma as any)

  await assert.rejects(
    service.changeSelfPassword(actor, { oldPassword: 'Current123', newPassword: 'NewPassword123' }, audit),
    (error: unknown) => error instanceof SelfAccountError && error.code === 'account_unavailable',
  )
  assert.deepEqual(prisma.writes, [])
  assert.deepEqual(prisma.audits, [])
})

test('successful profile data rolls back when its audit cannot commit', async () => {
  const prisma = createPrisma({ auditFailure: true })
  const service = new IdentitySelfAccountService(prisma as any)

  await assert.rejects(
    service.updateSelfProfile(actor, await parentProfilePayload(service, { name: '不得部分提交' }), 'parent-audit-failure', audit),
    (error: unknown) => error instanceof SelfAccountError && error.code === 'account_unavailable',
  )
  assert.deepEqual(prisma.writes, [])
  assert.deepEqual(prisma.audits, [])
})

test('rejection audit failure maps to account_unavailable instead of returning an unaudited validation error', async () => {
  const prisma = createPrisma({ auditFailure: true })
  const service = new IdentitySelfAccountService(prisma as any)

  await assert.rejects(
    service.updateSelfProfile(actor, { unexpected: 'secret' }, 'parent-rejection-audit-failure', audit),
    (error: unknown) => error instanceof SelfAccountError && error.code === 'account_unavailable',
  )
  assert.deepEqual(prisma.writes, [])
  assert.deepEqual(prisma.audits, [])
})

test('disabled parent read commits one redacted account_forbidden audit', async () => {
  const prisma = createPrisma({ status: 0 })
  const service = new IdentitySelfAccountService(prisma as any)

  await assert.rejects(
    service.readSelfAccount(actor, audit),
    (error: unknown) => error instanceof SelfAccountError && error.code === 'account_forbidden',
  )
  assert.deepEqual(prisma.audits.map(item => item.afterValue), [{ reasonCode: 'account_forbidden' }])
})

test('student account projection exposes only canonical enrollment refs, versions, and fixed capabilities', async () => {
  const profile = {
    id: 11,
    gradeId: 8,
    schoolName: '向阳中学',
    enrollmentDate: new Date('2025-09-01T00:00:00.000Z'),
    updatedAt: new Date('2026-08-02T00:00:00.000Z'),
    grade: { id: 8, code: 'grade_8', name: '初二', sortOrder: 8, isActive: 1, createdAt: new Date('2025-01-01T00:00:00.000Z') },
  }
  const tx = {
    $executeRawUnsafe: async () => 0,
    $queryRawUnsafe: async (query: string) => query.includes('user_roles') ? [{ id: 4 }] : [{ id: user.id }],
    user: { findUnique: async () => ({ ...user, studentProfile: profile }) },
    auditLog: { create: async () => ({ id: 1 }) },
  }
  const service = new IdentitySelfAccountService({ $transaction: async (callback: (inner: typeof tx) => unknown) => callback(tx) } as any)

  const result = await service.readStudentSelfAccount({ userId: 7, activeRole: 'student' }, audit)

  assert.equal(result.enrollment.status, 'available')
  if (result.enrollment.status !== 'available') assert.fail('expected available enrollment')
  assert.deepEqual(result.enrollment, {
    status: 'available', gradeRef: 'grade:8', gradeName: '初二', schoolName: '向阳中学', enrollmentDate: '2025-09-01T00:00:00.000Z', viewVersion: result.enrollment.viewVersion,
  })
  assert.equal(result.createdAt, '2026-08-01T00:00:00.000Z')
  assert.equal(result.accountStateVersion, 'H748L8H7xuSYbZg8ixqDBQAtcFStJjbJOt4Q_7ciHlE')
  assert.match(result.enrollment.viewVersion, /^[A-Za-z0-9_-]{43}$/)
  assert.deepEqual(result.capabilities, { canEditDisplayName: true, canChangePassword: true, canEditPhone: false, canEditEnrollment: false })
})

test('student account projection fails closed for an inactive grade reference', async () => {
  const tx = {
    $executeRawUnsafe: async () => 0,
    $queryRawUnsafe: async (query: string) => query.includes('user_roles') ? [{ id: 4 }] : [{ id: user.id }],
    user: { findUnique: async () => ({ ...user, studentProfile: { id: 11, gradeId: 8, schoolName: '向阳中学', enrollmentDate: null, updatedAt: user.updatedAt, grade: { id: 8, code: 'grade_8', name: '初二', sortOrder: 8, isActive: 0, createdAt: user.createdAt } } }) },
    auditLog: { create: async () => ({ id: 1 }) },
  }
  const service = new IdentitySelfAccountService({ $transaction: async (callback: (inner: typeof tx) => unknown) => callback(tx) } as any)

  const result = await service.readStudentSelfAccount({ userId: 7, activeRole: 'student' }, audit)

  assert.deepEqual(result.enrollment, {
    status: 'unavailable', reasonCode: 'grade_reference_invalid', messageCode: 'student_enrollment_temporarily_unavailable', viewVersion: null,
  })
})

test('student account projection does not invent a grade when the profile has none', async () => {
  const tx = {
    $executeRawUnsafe: async () => 0,
    $queryRawUnsafe: async (query: string) => query.includes('user_roles') ? [{ id: 4 }] : [{ id: user.id }],
    user: { findUnique: async () => ({ ...user, studentProfile: { id: 11, gradeId: null, schoolName: null, enrollmentDate: null, updatedAt: user.updatedAt, grade: null } }) },
    auditLog: { create: async () => ({ id: 1 }) },
  }
  const service = new IdentitySelfAccountService({ $transaction: async (callback: (inner: typeof tx) => unknown) => callback(tx) } as any)

  const result = await service.readStudentSelfAccount({ userId: 7, activeRole: 'student' }, audit)

  assert.equal(result.enrollment.status, 'available')
  if (result.enrollment.status !== 'available') assert.fail('expected available enrollment')
  assert.equal(result.enrollment.gradeRef, null)
  assert.equal(result.enrollment.gradeName, null)
})

test('student account projection rejects a forged non-student active role before reading data', async () => {
  const service = new IdentitySelfAccountService({ $transaction: async () => assert.fail('must not query') } as any)
  await assert.rejects(
    service.readStudentSelfAccount({ userId: 7, activeRole: 'parent' } as any, audit),
    (error: unknown) => error instanceof SelfAccountError && error.code === 'account_forbidden',
  )
})

test('HTTP boundary refuses target-account references before the self-account module is called', () => {
  let calls = 0
  const controller = new ParentSelfAccountController({
    readSelfAccount: async () => { calls++; return {} },
    updateSelfProfile: async () => { calls++; return {} },
    changeSelfPassword: async () => { calls++; return { changed: true } },
  } as any)
  const req = { user: { id: actor.userId }, ip: '127.0.0.1' }

  assert.throws(() => controller.update(req, {}, 'target-reject', { userId: 8 }))
  assert.throws(() => controller.password(req, { id: '8' }, { oldPassword: 'Test1234', newPassword: 'Test12345' }))
  assert.equal(calls, 0)
})

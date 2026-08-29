import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import * as bcrypt from 'bcryptjs'
import { PrismaClient } from '@prisma/client'
import { ServiceUnavailableException } from '@nestjs/common'
import {
  IdentitySelfAccountService,
  SelfAccountError,
} from '../src/identity-self-account/identity-self-account.service'
import { UsersService } from '../src/users/users.service'

const testDatabaseUrl = validatedTestDatabaseUrl()

function validatedTestDatabaseUrl(): string | undefined {
  const value = process.env.TEST_DATABASE_URL
  if (!value) return undefined
  const parsed = new URL(value)
  if (parsed.protocol !== 'postgresql:' || parsed.hostname !== '127.0.0.1' || parsed.pathname !== '/issue59') {
    throw new Error('TEST_DATABASE_URL must name the dedicated local issue59 PostgreSQL database')
  }
  return value
}

type TestAccount = { userId: number; operatorId: number; parentRoleId: number; username: string }
type LockTarget = 'users' | 'user_roles'

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>(done => { resolve = done })
  return { promise, resolve }
}

async function settleWithin<T>(work: Promise<T>, milliseconds = 6000): Promise<T> {
  let timeout: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      work,
      new Promise<T>((_resolve, reject) => {
        timeout = setTimeout(() => reject(new Error(`command exceeded ${milliseconds}ms`)), milliseconds)
      }),
    ])
  } finally {
    if (timeout) clearTimeout(timeout)
  }
}

async function createParentAccount(prisma: PrismaClient, suffix: string): Promise<TestAccount> {
  const parentRole = await prisma.role.upsert({
    where: { name: 'parent' },
    update: {},
    create: { name: 'parent', displayName: '家长', isSystem: 1 },
  })
  const user = await prisma.user.create({
    data: {
      username: `issue59-parent-${suffix}`,
      password: bcrypt.hashSync('Current123', 4),
      name: '原姓名',
      phone: '13800138000',
    },
  })
  const operator = await prisma.user.create({
    data: { username: `issue59-operator-${suffix}`, password: 'operator', name: '操作员' },
  })
  await prisma.parentProfile.create({ data: { userId: user.id } })
  await prisma.userRole.create({ data: { userId: user.id, roleId: parentRole.id } })
  return { userId: user.id, operatorId: operator.id, parentRoleId: parentRole.id, username: user.username }
}

async function deleteParentAccount(prisma: PrismaClient, account: TestAccount) {
  await prisma.auditLog.deleteMany({ where: { OR: [{ userId: account.userId }, { userId: account.operatorId }] } })
  await prisma.identityAccountMutationReceipt.deleteMany({ where: { userId: account.userId } })
  await prisma.userRole.deleteMany({ where: { userId: account.userId } })
  await prisma.parentProfile.deleteMany({ where: { userId: account.userId } })
  await prisma.user.deleteMany({ where: { id: { in: [account.userId, account.operatorId] } } })
}

async function holdRowLock(prisma: PrismaClient, target: LockTarget, userId: number) {
  const locked = deferred()
  const release = deferred()
  const transaction = prisma.$transaction(async tx => {
    if (target === 'users') {
      await tx.$queryRawUnsafe('SELECT id FROM users WHERE id = $1 FOR UPDATE', userId)
    } else {
      await tx.$queryRawUnsafe('SELECT id FROM user_roles WHERE user_id = $1 FOR UPDATE', userId)
    }
    locked.resolve()
    await release.promise
  })
  await locked.promise
  return { release: async () => { release.resolve(); await transaction } }
}

function prismaWithAuditGate(prisma: PrismaClient, started: ReturnType<typeof deferred>, permit: ReturnType<typeof deferred>) {
  return {
    user: prisma.user,
    $transaction: <T>(callback: (tx: any) => Promise<T>) => prisma.$transaction(async tx => callback({
      $executeRawUnsafe: tx.$executeRawUnsafe.bind(tx),
      $queryRawUnsafe: tx.$queryRawUnsafe.bind(tx),
      user: tx.user,
      identityAccountMutationReceipt: tx.identityAccountMutationReceipt,
      auditLog: {
        create: async (args: any) => {
          started.resolve()
          await permit.promise
          return tx.auditLog.create(args)
        },
      },
    })),
  }
}

function prismaWithFailingAudit(prisma: PrismaClient) {
  return {
    user: prisma.user,
    $transaction: <T>(callback: (tx: any) => Promise<T>) => prisma.$transaction(async tx => callback({
      $executeRawUnsafe: tx.$executeRawUnsafe.bind(tx),
      $queryRawUnsafe: tx.$queryRawUnsafe.bind(tx),
      user: tx.user,
      identityAccountMutationReceipt: tx.identityAccountMutationReceipt,
      auditLog: { create: async () => { throw new Error('audit unavailable') } },
    })),
  }
}

async function updateParentProfile(
  service: IdentitySelfAccountService,
  actor: { userId: number; activeRole: 'parent' },
  fields: Record<string, unknown>,
  idempotencyKey: string,
) {
  const account = await service.readSelfAccount(actor, { ipAddress: '127.0.0.1' })
  return service.updateSelfProfile(actor, { ...fields, expectedAccountStateVersion: account.accountStateVersion }, idempotencyKey, { ipAddress: '127.0.0.1' })
}

function assertUnavailable(error: unknown, source: 'self' | 'roles') {
  if (source === 'self') {
    assert.ok(error instanceof SelfAccountError)
    assert.equal(error.code, 'account_unavailable')
    return
  }
  assert.ok(error instanceof ServiceUnavailableException)
  assert.deepEqual(error.getResponse(), { code: 'account_unavailable', message: '账户服务暂不可用' })
}

async function assertLockTimeout(
  prisma: PrismaClient,
  lockPrisma: PrismaClient,
  account: TestAccount,
  target: LockTarget,
  source: 'profile' | 'password' | 'roles',
) {
  const service = new IdentitySelfAccountService(prisma)
  const actor = { userId: account.userId, activeRole: 'parent' as const }
  const accountView = await service.readSelfAccount(actor, { ipAddress: '127.0.0.1' })
  const locker = await holdRowLock(lockPrisma, target, account.userId)
  const before = await prisma.user.findUniqueOrThrow({ where: { id: account.userId } })
  const auditCount = await prisma.auditLog.count({ where: { OR: [{ userId: account.userId }, { userId: account.operatorId }] } })
  const startedAt = Date.now()
  try {
    let result: unknown
    try {
      if (source === 'profile') {
        result = await settleWithin(service.updateSelfProfile(
          actor,
          { name: '不应写入', expectedAccountStateVersion: accountView.accountStateVersion },
          `profile-lock-${target}`,
          { ipAddress: '127.0.0.1' },
        ))
      } else if (source === 'password') {
        result = await settleWithin(new IdentitySelfAccountService(prisma).changeSelfPassword(
          { userId: account.userId, activeRole: 'parent' },
          { oldPassword: 'Current123', newPassword: 'Changed123' },
          { ipAddress: '127.0.0.1' },
        ))
      } else {
        result = await settleWithin(new UsersService(prisma).assignRoles(
          account.userId, [account.parentRoleId], account.operatorId, '127.0.0.1',
        ))
      }
      assert.fail(`expected ${source} to time out, got ${JSON.stringify(result)}`)
    } catch (error) {
      assertUnavailable(error, source === 'roles' ? 'roles' : 'self')
    }
    const elapsed = Date.now() - startedAt
    assert.ok(elapsed >= 1200 && elapsed < 2700, `lock timeout must be a single finite 1500ms attempt; was ${elapsed}ms`)
    const after = await prisma.user.findUniqueOrThrow({ where: { id: account.userId } })
    assert.equal(after.name, before.name)
    assert.equal(after.password, before.password)
    assert.equal(after.tokenVersion, before.tokenVersion)
    assert.equal(await prisma.userRole.count({ where: { userId: account.userId, roleId: account.parentRoleId } }), 1)
    assert.equal(await prisma.auditLog.count({ where: { OR: [{ userId: account.userId }, { userId: account.operatorId }] } }), auditCount)
  } finally {
    await locker.release()
  }
}

test('opt-in dedicated PostgreSQL locks User then UserRole with a 1500ms failure boundary and no partial account writes', { skip: !testDatabaseUrl }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: testDatabaseUrl } } })
  const lockPrisma = new PrismaClient({ datasources: { db: { url: testDatabaseUrl } } })
  const suffix = `${process.pid}-${Date.now()}`
  const account = await createParentAccount(prisma, suffix)
  try {
    for (const source of ['profile', 'password', 'roles'] as const) {
      for (const target of ['users', 'user_roles'] as const) {
        await assertLockTimeout(prisma, lockPrisma, account, target, source)
      }
    }
  } finally {
    await deleteParentAccount(prisma, account)
    await lockPrisma.$disconnect()
    await prisma.$disconnect()
  }
})

test('opt-in dedicated PostgreSQL accepts at most one concurrent same-old-password change', { skip: !testDatabaseUrl }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: testDatabaseUrl } } })
  const account = await createParentAccount(prisma, `${process.pid}-${Date.now()}`)
  try {
    const service = new IdentitySelfAccountService(prisma)
    const actor = { userId: account.userId, activeRole: 'parent' as const }
    const command = () => service.changeSelfPassword(actor, { oldPassword: 'Current123', newPassword: 'Changed123' }, { ipAddress: '127.0.0.1' })
    const results = await Promise.allSettled([command(), command()])
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1)
    const rejection = results.find(result => result.status === 'rejected') as PromiseRejectedResult
    assert.ok(rejection.reason instanceof SelfAccountError)
    assert.equal(rejection.reason.code, 'account_invalid_credentials')
    const user = await prisma.user.findUniqueOrThrow({ where: { id: account.userId } })
    assert.equal(user.tokenVersion, 2)
    assert.equal(bcrypt.compareSync('Changed123', user.password), true)
    assert.equal(await prisma.auditLog.count({ where: { userId: account.userId, action: 'self_account_password_changed' } }), 1)
  } finally {
    await deleteParentAccount(prisma, account)
    await prisma.$disconnect()
  }
})

test('opt-in dedicated PostgreSQL rejects an account command after committed parent-role revocation', { skip: !testDatabaseUrl }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: testDatabaseUrl } } })
  const account = await createParentAccount(prisma, `${process.pid}-${Date.now()}`)
  try {
    await prisma.userRole.deleteMany({ where: { userId: account.userId } })
    await assert.rejects(
      new IdentitySelfAccountService(prisma).updateSelfProfile(
        { userId: account.userId, activeRole: 'parent' }, { name: '不应写入', expectedAccountStateVersion: 'A'.repeat(43) }, 'revoked-parent-profile', { ipAddress: '127.0.0.1' },
      ),
      (error: unknown) => error instanceof SelfAccountError && error.code === 'account_forbidden',
    )
    const user = await prisma.user.findUniqueOrThrow({ where: { id: account.userId } })
    assert.equal(user.name, '原姓名')
    const audits = await prisma.auditLog.findMany({ where: { userId: account.userId } })
    assert.equal(audits.length, 1)
    assert.equal(audits[0].action, 'self_account_request_rejected')
    assert.deepEqual(audits[0].afterValue, { reasonCode: 'account_forbidden' })
  } finally {
    await deleteParentAccount(prisma, account)
    await prisma.$disconnect()
  }
})

test('opt-in dedicated PostgreSQL lets an account command holding User and UserRole finish before revocation commits', { skip: !testDatabaseUrl }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: testDatabaseUrl } } })
  const account = await createParentAccount(prisma, `${process.pid}-${Date.now()}`)
  const auditStarted = deferred()
  const permitAudit = deferred()
  const instrumentedPrisma = {
    user: prisma.user,
    $transaction: <T>(callback: (tx: any) => Promise<T>) => prisma.$transaction(async tx => callback({
      $executeRawUnsafe: tx.$executeRawUnsafe.bind(tx),
      $queryRawUnsafe: tx.$queryRawUnsafe.bind(tx),
      user: tx.user,
      identityAccountMutationReceipt: tx.identityAccountMutationReceipt,
      auditLog: {
        create: async (args: any) => {
          auditStarted.resolve()
          await permitAudit.promise
          return tx.auditLog.create(args)
        },
      },
    })),
  }
  try {
    const actor = { userId: account.userId, activeRole: 'parent' as const }
    const expected = await new IdentitySelfAccountService(prisma).readSelfAccount(actor, { ipAddress: '127.0.0.1' })
    const command = new IdentitySelfAccountService(instrumentedPrisma as any).updateSelfProfile(
      actor, { name: '先完成', expectedAccountStateVersion: expected.accountStateVersion }, 'role-revocation-profile', { ipAddress: '127.0.0.1' },
    )
    await auditStarted.promise
    let revocationSettled = false
    const revocation = prisma.$transaction(tx => tx.userRole.deleteMany({ where: { userId: account.userId } })).finally(() => { revocationSettled = true })
    await new Promise(resolve => setTimeout(resolve, 100))
    assert.equal(revocationSettled, false, 'revocation must wait for the account transaction locks')
    permitAudit.resolve()
    await command
    await revocation
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: account.userId } })).name, '先完成')
    assert.equal(await prisma.userRole.count({ where: { userId: account.userId } }), 0)
    assert.equal(await prisma.auditLog.count({ where: { userId: account.userId, action: 'self_account_profile_updated' } }), 1)
  } finally {
    permitAudit.resolve()
    await deleteParentAccount(prisma, account)
    await prisma.$disconnect()
  }
})

test('opt-in dedicated PostgreSQL serializes same-field, cross-field and profile-password account commands without lost writes', { skip: !testDatabaseUrl }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: testDatabaseUrl } } })
  const account = await createParentAccount(prisma, `${process.pid}-${Date.now()}`)
  const actor = { userId: account.userId, activeRole: 'parent' as const }
  const audit = { ipAddress: '127.0.0.1' }
  const service = new IdentitySelfAccountService(prisma)

  async function runWithFirstAuditHeld(first: (held: IdentitySelfAccountService) => Promise<unknown>, second: () => Promise<unknown>) {
    const started = deferred()
    const permit = deferred()
    const firstResult = first(new IdentitySelfAccountService(prismaWithAuditGate(prisma, started, permit) as any))
    await started.promise
    let secondSettled = false
    const secondResult = second().finally(() => { secondSettled = true })
    await new Promise(resolve => setTimeout(resolve, 100))
    assert.equal(secondSettled, false, 'second command must wait for the first User/UserRole transaction')
    permit.resolve()
    await Promise.all([firstResult, secondResult])
  }

  try {
    await runWithFirstAuditHeld(
      held => updateParentProfile(held, actor, { name: '同字段先写' }, 'same-field-first'),
      () => updateParentProfile(service, actor, { name: '同字段后写' }, 'same-field-second'),
    )
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: account.userId } })).name, '同字段后写')

    await runWithFirstAuditHeld(
      held => updateParentProfile(held, actor, { name: '跨字段姓名' }, 'cross-field-name'),
      () => updateParentProfile(service, actor, { phone: '13900139000' }, 'cross-field-phone'),
    )
    const crossField = await prisma.user.findUniqueOrThrow({ where: { id: account.userId } })
    assert.equal(crossField.name, '跨字段姓名')
    assert.equal(crossField.phone, '13900139000')

    await runWithFirstAuditHeld(
      held => updateParentProfile(held, actor, { name: '资料改密并行' }, 'profile-password'),
      () => service.changeSelfPassword(actor, { oldPassword: 'Current123', newPassword: 'Changed123' }, audit),
    )
    const profileAndPassword = await prisma.user.findUniqueOrThrow({ where: { id: account.userId } })
    assert.equal(profileAndPassword.name, '资料改密并行')
    assert.equal(bcrypt.compareSync('Changed123', profileAndPassword.password), true)
    assert.equal(profileAndPassword.tokenVersion, 2)
  } finally {
    await deleteParentAccount(prisma, account)
    await prisma.$disconnect()
  }
})

test('opt-in dedicated PostgreSQL rolls back successful writes when audit fails and maps rejection-audit failure to unavailable', { skip: !testDatabaseUrl }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: testDatabaseUrl } } })
  const account = await createParentAccount(prisma, `${process.pid}-${Date.now()}`)
  const service = new IdentitySelfAccountService(prismaWithFailingAudit(prisma) as any)
  const actor = { userId: account.userId, activeRole: 'parent' as const }
  const audit = { ipAddress: '127.0.0.1' }
  try {
    for (const command of [
      () => updateParentProfile(service, actor, { name: '不得提交' }, 'audit-failure-profile'),
      () => service.updateSelfProfile(actor, { unexpected: 'secret' }, 'audit-failure-invalid', audit),
    ]) {
      await assert.rejects(
        command(),
        (error: unknown) => error instanceof SelfAccountError && error.code === 'account_unavailable',
      )
    }
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: account.userId } })).name, '原姓名')
    assert.equal(await prisma.auditLog.count({ where: { userId: account.userId } }), 0)
  } finally {
    await deleteParentAccount(prisma, account)
    await prisma.$disconnect()
  }
})

test('opt-in dedicated PostgreSQL keeps two parent actors isolated while a shared account reads the same User fact', { skip: !testDatabaseUrl }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: testDatabaseUrl } } })
  const first = await createParentAccount(prisma, `${process.pid}-${Date.now()}-a`)
  const second = await createParentAccount(prisma, `${process.pid}-${Date.now()}-b`)
  const service = new IdentitySelfAccountService(prisma)
  try {
    await updateParentProfile(service, { userId: first.userId, activeRole: 'parent' }, { name: '只改第一账号' }, 'isolated-parent-profile')
    const firstView = await service.readSelfAccount(
      { userId: first.userId, activeRole: 'parent' },
      { ipAddress: '127.0.0.1' },
    )
    const secondView = await service.readSelfAccount(
      { userId: second.userId, activeRole: 'parent' },
      { ipAddress: '127.0.0.1' },
    )
    assert.equal(firstView.name, '只改第一账号')
    assert.equal(secondView.name, '原姓名')
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: first.userId } })).name, firstView.name)
  } finally {
    await deleteParentAccount(prisma, first)
    await deleteParentAccount(prisma, second)
    await prisma.$disconnect()
  }
})

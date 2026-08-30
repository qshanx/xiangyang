import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { UnauthorizedException } from '@nestjs/common'
import * as bcrypt from 'bcryptjs'
import { AuthService } from '../src/auth/auth.service'

process.env.JWT_SECRET ??= 'test-secret'

const { JwtStrategy } = require('../src/auth/strategies/jwt.strategy') as typeof import('../src/auth/strategies/jwt.strategy')

const user = {
  id: 7,
  username: 'shared-user',
  password: bcrypt.hashSync('Test1234', 4),
  name: '小向',
  phone: '13800138000',
  avatar: null,
  status: 1,
  tokenVersion: 3,
}

const roleRows = [
  {
    role: {
      name: 'student',
      permissions: [{ permission: { code: 'student.read' } }],
    },
  },
  {
    role: {
      name: 'parent',
      permissions: [{ permission: { code: 'parent.read' } }],
    },
  },
]

function createJwtService() {
  return {
    sign(payload: Record<string, unknown>) {
      return JSON.stringify(payload)
    },
    verify(token: string) {
      return JSON.parse(token)
    },
  }
}

function createPrisma(roles = roleRows) {
  return {
    user: {
      findUnique: async (args: any) => {
        if (args.where.username) return user
        if (args.select) return { tokenVersion: user.tokenVersion }
        return user
      },
    },
    userRole: {
      findMany: async () => roles,
    },
    loginLog: {
      create: async () => ({ id: 1 }),
    },
  }
}

test('multi-role login binds both credentials to the server-confirmed requested role', async () => {
  const service = new AuthService(createPrisma() as any, createJwtService() as any)

  const result = await service.login({
    username: user.username,
    password: 'Test1234',
    role: 'parent',
  } as any)

  assert.equal(result.activeRole, 'parent')
  assert.deepEqual(result.availableRoles, ['student', 'parent'])
  assert.deepEqual(result.roles, ['parent'])
  assert.deepEqual(result.permissions, ['parent.read'])
  assert.equal(JSON.parse(result.accessToken).type, 'access')
  assert.equal(JSON.parse(result.refreshToken).type, 'refresh')
  assert.equal(JSON.parse(result.accessToken).activeRole, 'parent')
  assert.equal(JSON.parse(result.refreshToken).activeRole, 'parent')
})

test('multi-role login fails closed when the requested role is absent or not owned', async () => {
  const service = new AuthService(createPrisma() as any, createJwtService() as any)

  await assert.rejects(
    service.login({ username: user.username, password: 'Test1234' } as any),
    UnauthorizedException,
  )
  await assert.rejects(
    service.login({ username: user.username, password: 'Test1234', role: 'teacher' } as any),
    UnauthorizedException,
  )
})

test('switching active role revalidates membership and replaces both credentials', async () => {
  const service = new AuthService(createPrisma() as any, createJwtService() as any)

  const result = await service.switchActiveRole(user.id, 'student')

  assert.equal(result.activeRole, 'student')
  assert.deepEqual(result.availableRoles, ['student', 'parent'])
  assert.equal(JSON.parse(result.accessToken).activeRole, 'student')
  assert.equal(JSON.parse(result.refreshToken).activeRole, 'student')

  await assert.rejects(service.switchActiveRole(user.id, 'teacher'), UnauthorizedException)
})

test('a local three-role demo identity can log in and switch across student, parent, and teacher', async () => {
  const threeRoleRows = [...roleRows, {
    role: { name: 'teacher', permissions: [{ permission: { code: 'teacher.read' } }] },
  }]
  const service = new AuthService(createPrisma(threeRoleRows) as any, createJwtService() as any)

  const login = await service.login({
    username: user.username,
    password: 'Test1234',
    role: 'teacher',
  } as any)
  assert.equal(login.activeRole, 'teacher')
  assert.deepEqual(login.availableRoles, ['student', 'parent', 'teacher'])
  assert.deepEqual(login.permissions, ['teacher.read'])

  for (const role of ['student', 'parent', 'teacher']) {
    const switched = await service.switchActiveRole(user.id, role)
    assert.equal(switched.activeRole, role)
    assert.deepEqual(switched.availableRoles, ['student', 'parent', 'teacher'])
  }
})

test('refresh rejects credentials whose bound role is no longer assigned', async () => {
  const service = new AuthService(createPrisma(roleRows.slice(0, 1)) as any, createJwtService() as any)
  const refreshToken = JSON.stringify({
    sub: user.id,
    username: user.username,
    tver: user.tokenVersion,
    type: 'refresh',
    activeRole: 'parent',
  })

  await assert.rejects(service.refresh({ refreshToken }), UnauthorizedException)
})

test('refresh accepts only role-bound refresh credentials', async () => {
  const service = new AuthService(createPrisma() as any, createJwtService() as any)

  await assert.rejects(service.refresh({
    refreshToken: JSON.stringify({
      sub: user.id,
      username: user.username,
      tver: user.tokenVersion,
      type: 'access',
      activeRole: 'parent',
    }),
  }), UnauthorizedException)
})

test('JWT validation accepts only role-bound access credentials', async () => {
  const strategy = new JwtStrategy({
    user: {
      findUnique: async () => ({ ...user, roles: roleRows }),
    },
  } as any)

  const requestUser = await strategy.validate({
    sub: user.id,
    username: user.username,
    tver: user.tokenVersion,
    type: 'access',
    activeRole: 'parent',
  })

  assert.equal(requestUser.activeRole, 'parent')
  assert.deepEqual(requestUser.availableRoles, ['student', 'parent'])
  assert.deepEqual(requestUser.permissions, ['parent.read'])

  await assert.rejects(strategy.validate({
    sub: user.id,
    username: user.username,
    tver: user.tokenVersion,
    type: 'refresh',
    activeRole: 'parent',
  } as any), UnauthorizedException)

  await assert.rejects(strategy.validate({
    sub: user.id,
    username: user.username,
    tver: user.tokenVersion,
    activeRole: 'parent',
  } as any), UnauthorizedException)

  await assert.rejects(strategy.validate({
    sub: user.id,
    username: user.username,
    tver: user.tokenVersion,
    type: 'access',
    activeRole: 'teacher',
  }), UnauthorizedException)
})

test('password tokenVersion change invalidates both role sessions and a new login restores access', async () => {
  let tokenVersion = user.tokenVersion
  const jwt = createJwtService()
  const prisma = createPrisma() as any
  prisma.user.findUnique = async (args: any) => {
    if (args.where.username) return { ...user, tokenVersion }
    if (args.select) return { tokenVersion }
    return { ...user, tokenVersion, roles: roleRows }
  }
  const strategy = new JwtStrategy(prisma)
  const service = new AuthService(prisma, jwt as any)
  const oldAccess = (activeRole: 'student' | 'parent') => ({
    sub: user.id, username: user.username, tver: user.tokenVersion, type: 'access' as const, activeRole,
  })
  const oldRefresh = (activeRole: 'student' | 'parent') => JSON.stringify({
    sub: user.id, username: user.username, tver: user.tokenVersion, type: 'refresh', activeRole,
  })

  tokenVersion += 1
  for (const role of ['student', 'parent'] as const) {
    await assert.rejects(strategy.validate(oldAccess(role)), UnauthorizedException)
    await assert.rejects(service.refresh({ refreshToken: oldRefresh(role) }), UnauthorizedException)
  }

  const login = await service.login({ username: user.username, password: 'Test1234', role: 'parent' } as any)
  assert.equal(JSON.parse(login.accessToken).tver, tokenVersion)
  assert.equal(JSON.parse(login.refreshToken).tver, tokenVersion)
  assert.equal((await strategy.validate(JSON.parse(login.accessToken))).activeRole, 'parent')
})

test('student registration creates one shared account with student and parent roles but no guardian binding', async () => {
  const writes: Array<{ model: string; data: any }> = []
  const registeredUser = { ...user, id: 18, username: 'new-student', tokenVersion: 1 }
  const prisma: any = {
    user: {
      findUnique: async (args: any) => args.where.username === registeredUser.username ? registeredUser : null,
    },
    role: {
      findMany: async () => [{ id: 1, name: 'student' }, { id: 2, name: 'parent' }],
    },
    $transaction: async (callback: (tx: any) => unknown) => callback({
      user: {
        create: async (args: any) => {
          writes.push({ model: 'user', data: args.data })
          return registeredUser
        },
      },
      studentProfile: {
        create: async (args: any) => writes.push({ model: 'studentProfile', data: args.data }),
      },
      teacherProfile: {
        create: async (args: any) => writes.push({ model: 'teacherProfile', data: args.data }),
      },
      userRole: {
        createMany: async (args: any) => writes.push({ model: 'userRole', data: args.data }),
      },
    }),
  }
  let lookupCount = 0
  prisma.user.findUnique = async (args: any) => {
    if (args.select) return { tokenVersion: 1 }
    lookupCount += 1
    return lookupCount === 1 ? null : registeredUser
  }
  const service = new AuthService(prisma as any, createJwtService() as any)

  const result: any = await service.register({
    username: registeredUser.username,
    password: 'Test1234',
    name: registeredUser.name,
    phone: registeredUser.phone,
    role: 'student',
  })

  assert.equal(result.activeRole, 'student')
  assert.deepEqual(result.availableRoles, ['student', 'parent'])
  assert.equal(JSON.parse(result.accessToken!).activeRole, 'student')
  assert.equal(JSON.parse(result.refreshToken!).activeRole, 'student')
  assert.deepEqual(writes.filter((write) => write.model === 'userRole')[0].data, [
    { userId: registeredUser.id, roleId: 1 },
    { userId: registeredUser.id, roleId: 2 },
  ])
  assert.equal(writes.some((write) => write.model === 'studentProfile'), true)
  assert.equal(writes.some((write) => write.model === 'parentChild'), false)
})

test('public registration does not create a new independent parent account', async () => {
  const service = new AuthService({
    user: { findUnique: async () => null },
  } as any, createJwtService() as any)

  await assert.rejects(service.register({
    username: 'new-parent',
    password: 'Test1234',
    name: '家长',
    phone: '13900139000',
    role: 'parent',
  }), /已有独立家长账号请直接登录/)
})

import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { ServiceUnavailableException } from '@nestjs/common'
import { UsersService } from '../src/users/users.service'

function createPrisma(options: { lockFails?: boolean } = {}) {
  const operations: string[] = []
  const user = {
    id: 9,
    username: 'shared-9',
    studentProfile: { userId: 9 },
    parentProfile: null,
    teacherProfile: null,
  }
  const prisma: any = {
    user: { findUnique: async () => user },
    role: { findMany: async () => [{ id: 1, name: 'student' }] },
    auditLog: { create: async () => ({ id: 1 }) },
    $transaction: async (callback: (tx: any) => Promise<unknown>) => callback({
      $executeRawUnsafe: async (sql: string) => {
        operations.push(sql)
        if (options.lockFails) throw new Error('canceling statement due to lock timeout')
        return 0
      },
      $queryRawUnsafe: async (sql: string) => {
        operations.push(sql)
        return sql.includes('FROM users') ? [{ id: user.id }] : [{ id: 1 }]
      },
      userRole: {
        deleteMany: async () => { operations.push('delete user roles') },
        create: async () => { operations.push('create user role') },
      },
    }),
  }
  return { prisma, operations }
}

test('role assignment locks User then UserRole with a finite timeout before replacement', async () => {
  const { prisma, operations } = createPrisma()
  const service = new UsersService(prisma)

  await service.assignRoles(9, [1], 99, '127.0.0.1')

  assert.match(operations[0], /SET LOCAL lock_timeout = '1500ms'/)
  assert.match(operations[1], /FROM users WHERE id = \$1 FOR UPDATE/)
  assert.match(operations[2], /FROM user_roles WHERE user_id = \$1 ORDER BY id FOR UPDATE/)
  assert.deepEqual(operations.slice(3), ['delete user roles', 'create user role'])
})

test('role assignment lock timeout fails closed before deleting roles', async () => {
  const { prisma, operations } = createPrisma({ lockFails: true })
  const service = new UsersService(prisma)

  let error: unknown
  try {
    await service.assignRoles(9, [1], 99, '127.0.0.1')
  } catch (caught) {
    error = caught
  }

  assert.ok(error instanceof ServiceUnavailableException)
  assert.deepEqual(error.getResponse(), {
    code: 'account_unavailable',
    message: '账户服务暂不可用',
  })
  assert.equal(operations.includes('delete user roles'), false)
})

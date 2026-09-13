import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import * as http from 'node:http'
import type { AddressInfo } from 'node:net'
import { Module, ValidationPipe } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { CommonModule } from '../src/common/common.module'
import { IDENTITY_SELF_ACCOUNT, type IdentitySelfAccount } from '../src/identity-self-account/identity-self-account'
import { SelfAccountError } from '../src/identity-self-account/identity-self-account.service'
import { LEARNING_ACCESS, PARENT_TASK_SUMMARY } from '../src/learning-core/public/v1'
import { ParentSelfAccountController } from '../src/parent/parent-self-account.controller'
import { ParentTaskSummaryController } from '../src/parent/parent-task-summary.controller'

type HttpResult = { status: number; body: Record<string, any> }

function requestJson(url: string, options: { method?: string; token?: string; idempotencyKey?: string; body?: unknown } = {}): Promise<HttpResult> {
  const target = new URL(url)
  const serialized = options.body === undefined ? undefined : JSON.stringify(options.body)
  return new Promise((resolve, reject) => {
    const request = http.request({
      hostname: target.hostname,
      port: target.port,
      path: `${target.pathname}${target.search}`,
      method: options.method ?? 'GET',
      headers: {
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
        ...(options.idempotencyKey ? { 'idempotency-key': options.idempotencyKey } : {}),
        ...(serialized === undefined ? {} : {
          'content-type': 'application/json',
          'content-length': Buffer.byteLength(serialized),
        }),
      },
    }, response => {
      const chunks: Buffer[] = []
      response.on('data', chunk => chunks.push(Buffer.from(chunk)))
      response.on('end', () => {
        try {
          resolve({
            status: response.statusCode ?? 0,
            body: JSON.parse(Buffer.concat(chunks).toString('utf8')),
          })
        } catch (error) { reject(error) }
      })
    })
    request.on('error', reject)
    if (serialized !== undefined) request.write(serialized)
    request.end()
  })
}

test('parent self-account HTTP rejects GET bodies and target-account identifiers before the account module', async () => {
  const jwtSecret = 'parent-self-account-http-secret'
  const previousSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = jwtSecret
  let accountCalls = 0
  let legacyRouteCalls = 0
  const receivedPayloads: unknown[] = []
  const accountView = { username: 'parent1', name: '家长', phone: null, createdAt: '2026-08-28T00:00:00.000Z', accountStateVersion: 'A'.repeat(43) }
  const accounts: IdentitySelfAccount = {
    updateStudentAvatar: async () => assert.fail('unexpected student avatar change'),
    changeStudentPassword: async () => assert.fail('unexpected student password change'),
    updateStudentDisplayName: async () => assert.fail('unexpected student display name change'),
    readSelfAccount: async () => {
      accountCalls += 1
      return accountView
    },
    readStudentSelfAccount: async () => {
      accountCalls += 1
      return {
        username: 'student2',
        name: '测试学生',
        maskedPhone: null,
        avatarPreset: 'sun',
        createdAt: '2026-08-28T00:00:00.000Z',
        accountStateVersion: 'C'.repeat(43),
        capabilities: {
          canEditDisplayName: true,
          canChangePassword: true,
          canEditPhone: false,
          canEditEnrollment: false,
        },
        enrollment: {
          status: 'missing' as const,
          messageCode: 'student_profile_not_created' as const,
          viewVersion: 'D'.repeat(43),
        },
      }
    },
    updateSelfProfile: async (_actor, payload, idempotencyKey) => {
      accountCalls += 1
      receivedPayloads.push(payload)
      assert.equal(idempotencyKey, 'parent-update-1')
      if (payload && typeof payload === 'object' && Object.prototype.hasOwnProperty.call(payload, 'nickname')) {
        throw new SelfAccountError('account_invalid_request', 'unknown_field')
      }
      return { accountStateVersion: 'B'.repeat(43) }
    },
    changeSelfPassword: async () => {
      accountCalls += 1
      return { changed: true }
    },
  }
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  const prisma = { user: { findUnique: async ({ where }: { where: { id: number } }) => {
    if (where.id === 3) throw new Error('database offline')
    const role = where.id === 2 ? 'student' : 'parent'
    return {
      id: where.id, username: `${role}${where.id}`, name: '测试用户', status: 1, tokenVersion: 1,
      roles: [{ role: { name: role, permissions: [] } }],
    }
  } } }
  const access = {
    listBoundLearners: async () => {
      legacyRouteCalls += 1
      return { learners: [], auditRef: 'audit:http-compatibility' }
    },
  }

  @Module({
    imports: [CommonModule, PassportModule.register({ defaultStrategy: 'jwt' })],
    controllers: [ParentSelfAccountController, ParentTaskSummaryController],
    providers: [
      JwtStrategy,
      { provide: 'PRISMA', useValue: prisma },
      { provide: IDENTITY_SELF_ACCOUNT, useValue: accounts },
      { provide: LEARNING_ACCESS, useValue: access },
      { provide: PARENT_TASK_SUMMARY, useValue: {} },
      { provide: APP_GUARD, useClass: JwtAuthGuard },
      { provide: APP_GUARD, useClass: ActiveRoleGuard },
    ],
  })
  class ParentSelfAccountHttpModule {}

  const app = await NestFactory.create(ParentSelfAccountHttpModule, { logger: false })
  app.setGlobalPrefix('api')
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  }))
  try {
    await app.listen(0, '127.0.0.1')
    const address = app.getHttpServer().address() as AddressInfo
    const root = `http://127.0.0.1:${address.port}/api`
    const token = (sub: number, activeRole: string) => new JwtService({ secret: jwtSecret }).sign({
      sub, username: `user${sub}`, type: 'access', activeRole, tver: 1,
    })
    const parentToken = token(1, 'parent')
    const result = await requestJson(`${root}/parent/account`, {
      token: parentToken,
      body: { userId: 8 },
    })

    assert.equal(result.status, 400)
    assert.equal(result.body.errorCode, 'account_invalid_request')
    assert.equal(accountCalls, 0)

    for (const field of ['id', 'userId', 'targetUserId', 'targetId', 'accountId', 'targetAccountId']) {
      for (const path of ['/api/parent/account', '/api/parent/account/password']) {
        const rejected = await requestJson(`http://127.0.0.1:${address.port}${path}`, {
          method: path.endsWith('/password') ? 'POST' : 'PATCH',
          token: parentToken,
          body: { [field]: 8 },
        })
        assert.equal(rejected.status, 400, `${path} must reject ${field}`)
        assert.equal(rejected.body.errorCode, 'account_invalid_request')
        assert.equal(accountCalls, 0)
      }
    }

    const rejectedQuery = await requestJson(`${root}/parent/account?targetId=8`, {
      method: 'PATCH', token: parentToken, body: { name: '新家长' },
    })
    assert.equal(rejectedQuery.status, 400)
    assert.equal(rejectedQuery.body.errorCode, 'account_invalid_request')
    assert.equal(accountCalls, 0)

    const successfulRead = await requestJson(`${root}/parent/account`, { token: parentToken })
    assert.equal(successfulRead.status, 200)
    assert.deepEqual(Object.keys(successfulRead.body).sort(), ['code', 'data', 'message', 'timestamp'])
    assert.equal(successfulRead.body.code, 200)
    assert.equal(successfulRead.body.message, '操作成功')
    assert.deepEqual(successfulRead.body.data, accountView)

    const successfulUpdate = await requestJson(`${root}/parent/account`, {
      method: 'PATCH', token: parentToken, idempotencyKey: 'parent-update-1', body: { name: '新家长', expectedAccountStateVersion: 'A'.repeat(43) },
    })
    assert.equal(successfulUpdate.status, 200)
    assert.deepEqual(successfulUpdate.body.data, { accountStateVersion: 'B'.repeat(43) })
    assert.deepEqual(receivedPayloads.at(-1), { name: '新家长', expectedAccountStateVersion: 'A'.repeat(43) })

    const unknownField = await requestJson(`${root}/parent/account`, {
      method: 'PATCH', token: parentToken, idempotencyKey: 'parent-update-1', body: { nickname: '普通未知字段', expectedAccountStateVersion: 'A'.repeat(43) },
    })
    assert.equal(unknownField.status, 400)
    assert.equal(unknownField.body.errorCode, 'account_invalid_request')
    assert.deepEqual(receivedPayloads.at(-1), { nickname: '普通未知字段', expectedAccountStateVersion: 'A'.repeat(43) })

    const callsBeforeGuards = accountCalls
    const unauthorized = await requestJson(`${root}/parent/account`)
    assert.equal(unauthorized.status, 401)
    assert.equal(unauthorized.body.errorCode, 'auth_session_invalid')

    const forbidden = await requestJson(`${root}/parent/account`, { token: token(2, 'student') })
    assert.equal(forbidden.status, 403)
    assert.equal(forbidden.body.errorCode, 'active_role_forbidden')

    const unavailable = await requestJson(`${root}/parent/account`, { token: token(3, 'parent') })
    assert.equal(unavailable.status, 503)
    assert.equal(unavailable.body.errorCode, 'auth_unavailable')
    assert.equal(accountCalls, callsBeforeGuards)

    const existingProtectedRoute = await requestJson(`${root}/parent/task-summary-children`, { token: parentToken })
    assert.equal(existingProtectedRoute.status, 200)
    assert.deepEqual(existingProtectedRoute.body.data, [])
    assert.equal(legacyRouteCalls, 1)

    const existingRouteUnauthorized = await requestJson(`${root}/parent/task-summary-children`)
    assert.equal(existingRouteUnauthorized.status, 401)
    assert.equal(existingRouteUnauthorized.body.errorCode, 'auth_session_invalid')
    assert.equal(legacyRouteCalls, 1)
  } finally {
    await app.close()
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
  }
})

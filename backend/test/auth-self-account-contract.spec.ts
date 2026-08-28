import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import {
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common'
import { AuthService } from '../src/auth/auth.service'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'

process.env.JWT_SECRET ??= 'test-secret'

const { JwtStrategy } = require('../src/auth/strategies/jwt.strategy') as typeof import('../src/auth/strategies/jwt.strategy')

const user = {
  id: 41,
  username: 'parent-41',
  name: '家长',
  status: 1,
  tokenVersion: 5,
  roles: [{
    role: {
      name: 'parent',
      permissions: [{ permission: { code: 'parent.read' } }],
    },
  }],
}

function responseOf(error: unknown) {
  assert.ok(error instanceof UnauthorizedException
    || error instanceof ForbiddenException
    || error instanceof ServiceUnavailableException)
  return error.getResponse() as { code?: string; message?: string }
}

async function rejectionOf(run: () => Promise<unknown>) {
  try {
    await run()
  } catch (error) {
    return error
  }
  assert.fail('expected rejection')
}

function thrownBy(run: () => unknown) {
  try {
    run()
  } catch (error) {
    return error
  }
  assert.fail('expected throw')
}

function jwtService(payload: Record<string, unknown>) {
  return {
    verify: () => payload,
    sign: (value: unknown) => JSON.stringify(value),
  }
}

test('access credentials require an integer tver and expose stable invalid-session errors', async () => {
  const strategy = new JwtStrategy({
    user: { findUnique: async () => user },
  } as any)

  const error = await rejectionOf(() => strategy.validate({
    sub: user.id,
    username: user.username,
    type: 'access',
    activeRole: 'parent',
  } as any))

  assert.equal((error as UnauthorizedException).getStatus(), 401)
  assert.deepEqual(responseOf(error), {
    code: 'auth_session_invalid',
    message: '登录状态已失效，请重新登录',
  })

  let databaseCalls = 0
  const invalidSubjectStrategy = new JwtStrategy({
    user: { findUnique: async () => { databaseCalls++; return user } },
  } as any)
  const invalidSubject = await rejectionOf(() => invalidSubjectStrategy.validate({
    sub: '41',
    username: user.username,
    type: 'access',
    activeRole: 'parent',
    tver: user.tokenVersion,
  } as any))
  assert.equal((invalidSubject as UnauthorizedException).getStatus(), 401)
  assert.equal(responseOf(invalidSubject).code, 'auth_session_invalid')
  assert.equal(databaseCalls, 0)
})

test('access authentication dependency failure is a stable 503 rather than a false logout', async () => {
  const strategy = new JwtStrategy({
    user: { findUnique: async () => { throw new Error('database offline') } },
  } as any)

  const error = await rejectionOf(() => strategy.validate({
    sub: user.id,
    username: user.username,
    type: 'access',
    activeRole: 'parent',
    tver: user.tokenVersion,
  }))

  assert.equal((error as ServiceUnavailableException).getStatus(), 503)
  assert.deepEqual(responseOf(error), {
    code: 'auth_unavailable',
    message: '认证服务暂不可用',
  })
})

test('refresh distinguishes credential failure from authentication dependency failure', async () => {
  const semanticService = new AuthService({
    user: { findUnique: async () => user },
  } as any, jwtService({
    sub: user.id,
    username: user.username,
    type: 'refresh',
    activeRole: 'parent',
  }) as any)
  const semanticError = await rejectionOf(() => semanticService.refresh({ refreshToken: 'token' }))
  assert.equal((semanticError as UnauthorizedException).getStatus(), 401)
  assert.equal(responseOf(semanticError).code, 'auth_session_invalid')

  const dependencyService = new AuthService({
    user: { findUnique: async () => { throw new Error('database offline') } },
  } as any, jwtService({
    sub: user.id,
    username: user.username,
    type: 'refresh',
    activeRole: 'parent',
    tver: user.tokenVersion,
  }) as any)
  const dependencyError = await rejectionOf(() => dependencyService.refresh({ refreshToken: 'token' }))
  assert.equal((dependencyError as ServiceUnavailableException).getStatus(), 503)
  assert.equal(responseOf(dependencyError).code, 'auth_unavailable')
})

test('me and active-role preserve stable 503 dependency semantics', async () => {
  const service = new AuthService({
    user: { findUnique: async () => { throw new Error('database offline') } },
  } as any, jwtService({}) as any)

  for (const run of [
    () => service.getMe(user.id, 'parent'),
    () => service.switchActiveRole(user.id, 'parent'),
  ]) {
    const error = await rejectionOf(run)
    assert.equal((error as ServiceUnavailableException).getStatus(), 503)
    assert.equal(responseOf(error).code, 'auth_unavailable')
  }
})

test('global guards expose stable authentication and active-role codes', () => {
  const jwtGuard = new JwtAuthGuard({} as any)
  const authError = thrownBy(() => jwtGuard.handleRequest(null, null, null))
  assert.equal((authError as UnauthorizedException).getStatus(), 401)
  assert.equal(responseOf(authError).code, 'auth_session_invalid')

  const activeRoleGuard = new ActiveRoleGuard({
    getAllAndOverride: (key: string) => key === 'isPublic' ? false : 'parent',
  } as any)
  const roleError = thrownBy(() => activeRoleGuard.canActivate({
    getHandler: () => 'handler',
    getClass: () => 'controller',
    switchToHttp: () => ({ getRequest: () => ({ user: { activeRole: 'student' } }) }),
  } as any))
  assert.equal((roleError as ForbiddenException).getStatus(), 403)
  assert.equal(responseOf(roleError).code, 'active_role_forbidden')
})

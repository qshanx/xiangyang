import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { NestFactory } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'
import { CommonModule } from '../src/common/common.module'
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { LearningCoreError, LEARNING_ACCESS, PARENT_TASK_SUMMARY, type LearningAccess, type ParentTaskSummary } from '../src/learning-core/public/v1'
import { ParentTaskSummaryController } from '../src/parent/parent-task-summary.controller'

test('parent task summary guards reach the real exceptions filter before the LearningCore handler', async () => {
  const jwtSecret = 'parent-task-summary-http-smoke-secret'
  const previousSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = jwtSecret
  let sourceReads = 0
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  const summary: ParentTaskSummary = {
    list: async () => { sourceReads += 1; return { items: [], cursor: null } },
    read: async () => { sourceReads += 1; throw new Error('not used') },
    calendarMonth: async query => {
      if (query.month === '2026-07') throw new LearningCoreError('invalid_state', '日历已更新')
      if (query.month === '2026-06') throw new LearningCoreError('dependency_unavailable', '日历暂不可用')
      return { days: [], calendarScope: 'opaque-scope' }
    },
    calendarDay: async () => ({ items: [], nextCursor: null }),
    calendarFuture: async () => ({ todayLocalDate: '2026-08-28', throughLocalDate: '2026-09-03', days: [], overdue: { pending: 0 }, futureScope: 'opaque-scope' }),
    calendarFutureDay: async () => ({ items: [], nextCursor: null }),
    calendarFutureOverdue: async () => ({ items: [], nextCursor: null }),
  }
  const access: LearningAccess = {
    authorize: async () => { throw new Error('not used') },
    listAuthorizedLearners: async () => ({ learners: [], auditRef: 'audit:smoke' }),
    listAuthorizedClasses: async () => ({ classes: [], auditRef: 'audit:smoke' }),
    listBoundLearners: async () => ({ learners: [], auditRef: 'audit:smoke' }),
    listGuardianRelationManagement: async () => { throw new Error('not used') },
    unbindGuardianRelation: async () => { throw new Error('not used') },
    changeRelation: async () => { throw new Error('not used') },
  }
  const prisma = { user: { findUnique: async ({ where }: { where: { id: number } }) => ({
    id: where.id, username: `user${where.id}`, name: '测试用户', status: 1, tokenVersion: 1,
    roles: [{ role: { name: where.id === 2 ? 'student' : 'parent', permissions: [] } }],
  }) } }

  @Module({
    imports: [CommonModule, PassportModule.register({ defaultStrategy: 'jwt' })],
    controllers: [ParentTaskSummaryController],
    providers: [
      JwtStrategy,
      { provide: 'PRISMA', useValue: prisma },
      { provide: PARENT_TASK_SUMMARY, useValue: summary },
      { provide: LEARNING_ACCESS, useValue: access },
      { provide: APP_GUARD, useClass: JwtAuthGuard },
      { provide: APP_GUARD, useClass: ActiveRoleGuard },
    ],
  })
  class ParentTaskSummaryHttpSmokeModule {}

  const app = await NestFactory.create(ParentTaskSummaryHttpSmokeModule, { logger: false })
  app.setGlobalPrefix('api')
  try {
    await app.listen(0, '127.0.0.1')
    const address = app.getHttpServer().address() as AddressInfo
    const url = `http://127.0.0.1:${address.port}/api/parent/children/8/learning-calendar?month=2026-08`
    for (const [token, status] of [[undefined, 401], [new JwtService({ secret: jwtSecret }).sign({ sub: 2, username: 'student2', type: 'access', activeRole: 'student', tver: 1 }), 403]] as const) {
      const response = await fetch(url, { headers: token ? { authorization: `Bearer ${token}` } : {} })
      const body = await response.json() as Record<string, unknown>
      assert.equal(response.status, status)
      assert.equal(body.code, status)
      assert.equal(body.data, null)
      assert.equal(body.errorCode, status === 401 ? 'auth_session_invalid' : 'active_role_forbidden')
      assert.equal(response.headers.get('cache-control'), 'private, no-store')
    }
    const parentToken = new JwtService({ secret: jwtSecret }).sign({ sub: 1, username: 'parent1', type: 'access', activeRole: 'parent', tver: 1 })
    const calendar = await fetch(`http://127.0.0.1:${address.port}/api/parent/children/8/learning-calendar?month=2026-08`, { headers: { authorization: `Bearer ${parentToken}` } })
    assert.equal(calendar.status, 200)
    assert.equal(calendar.headers.get('cache-control'), 'private, no-store')
    const invalidCalendar = await fetch(`http://127.0.0.1:${address.port}/api/parent/children/8/learning-calendar?month=2026-13`, { headers: { authorization: `Bearer ${parentToken}` } })
    assert.equal(invalidCalendar.status, 400)
    assert.equal(invalidCalendar.headers.get('cache-control'), 'private, no-store')
    for (const [month, status] of [['2026-07', 409], ['2026-06', 503]] as const) {
      const response = await fetch(`http://127.0.0.1:${address.port}/api/parent/children/8/learning-calendar?month=${month}`, { headers: { authorization: `Bearer ${parentToken}` } })
      assert.equal(response.status, status)
      assert.equal(response.headers.get('cache-control'), 'private, no-store')
    }
    for (const path of [
      '/api/parent/children/8/learning-calendar/future',
      '/api/parent/children/8/learning-calendar/future/days/2026-08-28?futureScope=opaque-scope',
      '/api/parent/children/8/learning-calendar/future/overdue?futureScope=opaque-scope',
    ]) {
      const response = await fetch(`http://127.0.0.1:${address.port}${path}`, { headers: { authorization: `Bearer ${parentToken}` } })
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('cache-control'), 'private, no-store')
    }
    const invalidFuture = await fetch(`http://127.0.0.1:${address.port}/api/parent/children/8/learning-calendar/future?timezone=UTC`, { headers: { authorization: `Bearer ${parentToken}` } })
    assert.equal(invalidFuture.status, 400)
    assert.equal(invalidFuture.headers.get('cache-control'), 'private, no-store')
    assert.equal(sourceReads, 0)
  } finally {
    await app.close()
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
  }
})

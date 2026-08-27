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
import { LEARNING_ACCESS, PARENT_TASK_SUMMARY, type LearningAccess, type ParentTaskSummary } from '../src/learning-core/public/v1'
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
  }
  const access: LearningAccess = {
    authorize: async () => { throw new Error('not used') },
    listAuthorizedLearners: async () => ({ learners: [], auditRef: 'audit:smoke' }),
    listBoundLearners: async () => ({ learners: [], auditRef: 'audit:smoke' }),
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
    const url = `http://127.0.0.1:${address.port}/api/parent/task-summary-children`
    for (const [token, status] of [[undefined, 401], [new JwtService({ secret: jwtSecret }).sign({ sub: 2, username: 'student2', type: 'access', activeRole: 'student', tver: 1 }), 403]] as const) {
      const response = await fetch(url, { headers: token ? { authorization: `Bearer ${token}` } : {} })
      const body = await response.json() as Record<string, unknown>
      assert.equal(response.status, status)
      assert.equal(body.code, status)
      assert.equal(body.data, null)
      assert.equal(body.errorCode, undefined)
    }
    assert.equal(sourceReads, 0)
  } finally {
    await app.close()
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
  }
})

import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { Module } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'
import { CommonModule } from '../src/common/common.module'
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { JwtStrategy } from '../src/auth/strategies/jwt.strategy'
import { LEARNING_ACCESS, LEARNING_PROJECTION, type LearningProjection } from '../src/learning-core/public/v1'
import { ParentLearningProjectionController } from '../src/parent/parent-learning-projection.controller'

test('parent periodic-summary HTTP routes use authenticated parent context and no-store responses', async () => {
  const jwtSecret = 'parent-periodic-summary-http-smoke-secret'
  const previousSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = jwtSecret
  const reads: any[] = []
  const projection: LearningProjection = {
    read: async query => {
      reads.push(query)
      if (query.view === 'periodic_learning_summary_history') return { view: query.view, scope: 'guardian_summary', learnerRef: query.learnerRef, accessAuditRef: 'audit:1', items: [], nextCursor: null } as any
      if (query.view === 'periodic_learning_summary_detail') return { view: query.view, scope: 'guardian_summary', learnerRef: query.learnerRef, accessAuditRef: 'audit:1', summary: { summaryRef: query.summaryRef } } as any
      return { view: query.view, scope: 'guardian_summary', learnerRef: (query as any).learnerRef, accessAuditRef: 'audit:1', revisions: [] } as any
    },
  }
  const prisma = { user: { findUnique: async ({ where }: { where: { id: number } }) => ({
    id: where.id, username: `parent${where.id}`, name: '测试家长', status: 1, tokenVersion: 1,
    roles: [{ role: { name: 'parent', permissions: [] } }],
  }) } }

  @Module({
    imports: [CommonModule, PassportModule.register({ defaultStrategy: 'jwt' })],
    controllers: [ParentLearningProjectionController],
    providers: [
      JwtStrategy,
      { provide: 'PRISMA', useValue: prisma },
      { provide: LEARNING_PROJECTION, useValue: projection },
      { provide: LEARNING_ACCESS, useValue: {} },
      { provide: APP_GUARD, useClass: JwtAuthGuard },
      { provide: APP_GUARD, useClass: ActiveRoleGuard },
    ],
  })
  class ParentPeriodicLearningSummaryHttpSmokeModule {}

  const app = await NestFactory.create(ParentPeriodicLearningSummaryHttpSmokeModule, { logger: false })
  app.setGlobalPrefix('api')
  try {
    await app.listen(0, '127.0.0.1')
    const address = app.getHttpServer().address() as AddressInfo
    const root = `http://127.0.0.1:${address.port}/api/parent/children/8/learning-summaries`
    const token = new JwtService({ secret: jwtSecret }).sign({ sub: 3, username: 'parent3', type: 'access', activeRole: 'parent', tver: 1 })
    for (const path of ['?type=stage', '/periodic-learning-summary:1', '/periodic-learning-summary:1/revisions']) {
      const response = await fetch(`${root}${path}`, { headers: { authorization: `Bearer ${token}` } })
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('cache-control'), 'private, no-store')
    }
    const invalid = await fetch(`${root}?type=stage&unknown=1`, { headers: { authorization: `Bearer ${token}` } })
    assert.equal(invalid.status, 400)
    assert.equal(invalid.headers.get('cache-control'), 'private, no-store')
    assert.ok(reads.every(read => read.actor.actorId === 'parent:3' && read.learnerRef === 'student:8'))
  } finally {
    await app.close()
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
  }
})

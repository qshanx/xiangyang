import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { Module, ValidationPipe } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { CommonModule } from '../src/common/common.module'
import { LEARNING_UNIT, type LearningUnit } from '../src/learning-core/public/v1'
import {
  InMemoryLearningRoundStore,
  LearningRoundHandler,
} from '../src/learning-core/round/implementation/learning-round-handler'
import { StudentLearningRoundController } from '../src/student/student-learning-round.controller'

test('learning-round HTTP Guard → Filter smoke fails closed before owners/DB and validates command input', async () => {
  const jwtSecret = 'learning-round-http-smoke-secret'
  const previousSecret = process.env.JWT_SECRET
  const previousEnabled = process.env.AI_LEARNING_ROUND_ENABLED
  process.env.JWT_SECRET = jwtSecret
  delete process.env.AI_LEARNING_ROUND_ENABLED
  let ownerReads = 0
  let unitCalls = 0
  const store = new InMemoryLearningRoundStore()
  const handler = new LearningRoundHandler({
    store,
    lessonSource: {
      readGoalSource: async () => { ownerReads += 1; throw new Error('must not reach owner') },
      checkBoundSource: async () => { ownerReads += 1; return 'authorized' },
    },
    content: { resolveGoalContent: async () => { ownerReads += 1; return [] } },
    catalog: { listLessonKnowledgePoints: async () => { ownerReads += 1; return { membershipRevision: 'never', candidates: [] } } },
    calendar: { async localDate() { return { localDate: '2026-08-28', timezone: 'Asia/Shanghai', dayStartAt: '2026-08-28T00:00:00.000+08:00' } } },
    isEnabled: () => false,
  })
  const learningUnit = {
    read: async (query: any) => { unitCalls += 1; return handler.read(query) },
    execute: async (command: any) => { unitCalls += 1; return handler.execute(command) },
  } as unknown as LearningUnit
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  const prisma = { user: { findUnique: async ({ where }: { where: { id: number } }) => {
    const role = where.id === 2 ? 'parent' : 'student'
    return {
      id: where.id, username: `${role}${where.id}`, name: '测试用户', status: 1, tokenVersion: 1,
      roles: [{ role: { name: role, permissions: [] } }],
    }
  } } }

  @Module({
    imports: [CommonModule, PassportModule.register({ defaultStrategy: 'jwt' })],
    controllers: [StudentLearningRoundController],
    providers: [
      JwtStrategy,
      { provide: 'PRISMA', useValue: prisma },
      { provide: LEARNING_UNIT, useValue: learningUnit },
      { provide: APP_GUARD, useClass: JwtAuthGuard },
      { provide: APP_GUARD, useClass: ActiveRoleGuard },
    ],
  })
  class LearningRoundHttpSmokeModule {}

  const app = await NestFactory.create(LearningRoundHttpSmokeModule, { logger: false })
  app.setGlobalPrefix('api')
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
  try {
    await app.listen(0, '127.0.0.1')
    const address = app.getHttpServer().address() as AddressInfo
    const root = `http://127.0.0.1:${address.port}/api/student`
    const token = (id: number, activeRole: string) => new JwtService({ secret: jwtSecret }).sign({
      sub: id, username: `user${id}`, type: 'access', activeRole, tver: 1,
    })
    const noAuth = await fetch(`${root}/learning-rounds/current`)
    assert.equal(noAuth.status, 401)
    assert.equal((await noAuth.json() as any).code, 401)

    const forbidden = await fetch(`${root}/learning-rounds/current`, {
      headers: { authorization: `Bearer ${token(2, 'parent')}` },
    })
    assert.equal(forbidden.status, 403)
    assert.equal((await forbidden.json() as any).code, 403)
    assert.equal(unitCalls, 0)

    const studentHeaders = { authorization: `Bearer ${token(8, 'student')}`, 'content-type': 'application/json' }
    const disabled = await fetch(`${root}/learning-rounds/current`, { headers: studentHeaders })
    const disabledBody = await disabled.json() as any
    assert.equal(disabled.status, 404)
    assert.equal(disabledBody.errorCode, 'feature_disabled')
    assert.equal(ownerReads, 0)
    assert.equal(store.writeCount, 0)

    const invalidDto = await fetch(`${root}/learning-rounds`, {
      method: 'POST', headers: studentHeaders,
      body: JSON.stringify({ lessonId: 0, expectedGoalVersion: 'not-a-hash', unexpected: true }),
    })
    assert.equal(invalidDto.status, 400)
    assert.equal(unitCalls, 1)

    const missingKey = await fetch(`${root}/learning-rounds`, {
      method: 'POST', headers: studentHeaders,
      body: JSON.stringify({ lessonId: 21, expectedGoalVersion: 'a'.repeat(64) }),
    })
    const missingKeyBody = await missingKey.json() as any
    assert.equal(missingKey.status, 400)
    assert.equal(missingKeyBody.errorCode, 'invalid_command')
    assert.equal(unitCalls, 1)

    const commandDisabled = await fetch(`${root}/learning-rounds`, {
      method: 'POST', headers: { ...studentHeaders, 'idempotency-key': 'round-smoke-key' },
      body: JSON.stringify({ lessonId: 21, expectedGoalVersion: 'a'.repeat(64) }),
    })
    assert.equal(commandDisabled.status, 404)
    assert.equal((await commandDisabled.json() as any).errorCode, 'feature_disabled')
    assert.equal(ownerReads, 0)
    assert.equal(store.writeCount, 0)
  } finally {
    await app.close()
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
    if (previousEnabled === undefined) delete process.env.AI_LEARNING_ROUND_ENABLED
    else process.env.AI_LEARNING_ROUND_ENABLED = previousEnabled
  }
})

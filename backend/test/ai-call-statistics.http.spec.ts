import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { Module } from '@nestjs/common'
import { NestFactory, Reflector } from '@nestjs/core'
import { AiModelsController } from '../src/ai-models/ai-models.controller'
import { AiModelsService } from '../src/ai-models/ai-models.service'
import { AiCallStatisticsService } from '../src/ai-models/ai-call-statistics.service'
import { PermissionGuard } from '../src/auth/guards/permission.guard'

@Module({ controllers: [AiModelsController], providers: [
  { provide: AiModelsService, useValue: { findOne: () => { throw new Error('static route was captured by :id') } } },
  { provide: AiCallStatisticsService, useValue: { read: async () => ({ groups: [], recent: [], options: [] }) } },
] })
class TestModule {}

test('statistics HTTP route enforces active admin identity and model-view permission', async () => {
  const app = await NestFactory.create(TestModule, { logger: false })
  app.use((req: any, _res: any, next: any) => { req.user = { roles: req.headers['x-test-role'] ? [req.headers['x-test-role']] : [], permissions: req.headers['x-test-permission'] ? ['ai_model:view'] : [] }; next() })
  app.useGlobalGuards(new PermissionGuard(new Reflector()))
  await app.listen(0, '127.0.0.1')
  const url = `${await app.getUrl()}/ai-models/call-statistics`
  try {
    for (const role of ['student', 'teacher', 'parent']) {
      assert.equal((await fetch(url, { headers: { 'x-test-role': role, 'x-test-permission': 'yes' } })).status, 403)
    }
    assert.equal((await fetch(url, { headers: { 'x-test-role': 'admin_normal' } })).status, 403)
    const response = await fetch(url, { headers: { 'x-test-role': 'admin_super' } })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { groups: [], recent: [], options: [] })
  } finally { await app.close() }
})

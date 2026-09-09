import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import { AiCallStatisticsService } from '../src/ai-models/ai-call-statistics.service'
import { recordAiCall } from '../src/ai-models/ai-call-metrics'

test('isolated PostgreSQL persists observations and computes filtered aggregates', { skip: !process.env.AI_METRICS_TEST_DATABASE_URL }, async () => {
  const url = process.env.AI_METRICS_TEST_DATABASE_URL!
  assert.ok(new URL(url).hostname === '127.0.0.1', 'only isolated loopback database is allowed')
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  const modelCode = `metrics-test-${Date.now()}`
  try {
    for (const [elapsedMs, outcome, firstContentMs] of [[1000, 'success', 200], [3000, 'success', 400], [8000, 'failed', null]] as const) {
      await recordAiCall(prisma, { operation: 'recognition', modelCode, provider: 'test', route: 'provider_default', streaming: true, outcome, elapsedMs, firstContentMs })
    }
    const service = new AiCallStatisticsService(prisma)
    const result: any = await service.read({ days: '7', model: modelCode, operation: 'recognition' })
    assert.equal(result.groups.length, 1)
    assert.deepEqual([result.groups[0].count, result.groups[0].succeeded, result.groups[0].failed, result.groups[0].averageMs, result.groups[0].p95Ms, result.groups[0].firstContentMs, result.groups[0].firstContentSamples], [3, 2, 1, 4000, 8000, 300, 2])
    assert.equal(result.recent.length, 3)
    assert.ok(result.recent.every((row: any) => row.createdAt <= result.asOf && row.createdAt >= result.since))
    assert.equal((await service.read({ model: "' OR 1=1 --" }) as any).groups.length, 0)
    await assert.rejects(prisma.$executeRaw`INSERT INTO ai_call_metrics (operation, model_code, provider, route, streaming, outcome, elapsed_ms, first_content_ms) VALUES ('recognition', ${modelCode}, 'test', 'provider_default', true, 'success', 1, 2)`)
  } finally {
    await prisma.$executeRaw`DELETE FROM ai_call_metrics WHERE model_code = ${modelCode}`
    await prisma.$disconnect()
  }
})

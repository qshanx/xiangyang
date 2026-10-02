import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import { AiCallStatisticsService } from '../src/ai-models/ai-call-statistics.service'
import { recordAiCall } from '../src/ai-models/ai-call-metrics'
import { CoachLatencyRetentionService } from '../src/ai-models/coach-latency-retention.service'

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

test('trace lookup joins client/server/model rows, client retries deduplicate, first-content P95 ignores missing values', { skip: !process.env.AI_METRICS_TEST_DATABASE_URL },async()=>{
 const url=process.env.AI_METRICS_TEST_DATABASE_URL!;assert.equal(new URL(url).hostname,'127.0.0.1')
 const prisma=new PrismaClient({datasources:{db:{url}}}),traceId=require('node:crypto').randomUUID()
 const details={traceId,stage:'guide',messageKind:'acknowledgement',acceptedMs:50}
 const base={provider:'internal',route:'provider_default' as const,streaming:true,outcome:'success' as const,modelCode:'acknowledgement',details,elapsedMs:3000,firstContentMs:500}
 try{
  await recordAiCall(prisma,{...base,operation:'wrongbook_client_guide'})
  await recordAiCall(prisma,{...base,operation:'wrongbook_client_guide'})
  await recordAiCall(prisma,{...base,operation:'wrongbook_server_guide'})
  await recordAiCall(prisma,{...base,operation:'guidance',modelCode:'synthetic-model'})
  const result:any=await new AiCallStatisticsService(prisma).read({traceId})
  assert.equal(result.recent.length,3);assert.equal(result.groups.length,3)
  assert.ok(result.groups.every((g:any)=>g.count===1&&g.firstContentP95Ms===500))
  assert.ok(result.recent.every((r:any)=>r.details.traceId===traceId))
  assert.equal((await new AiCallStatisticsService(prisma).read({traceId:require('node:crypto').randomUUID()}) as any).recent.length,0)
 }finally{await prisma.$executeRaw`DELETE FROM ai_call_metrics WHERE details->>'traceId' = ${traceId}`;await prisma.$disconnect()}
})

test('AI coach client trace deduplicates and reports visible-frame P95 separately from server timing', { skip: !process.env.AI_METRICS_TEST_DATABASE_URL }, async () => {
 const url = process.env.AI_METRICS_TEST_DATABASE_URL!
 assert.equal(new URL(url).hostname, '127.0.0.1')
 const prisma = new PrismaClient({ datasources: { db: { url } } })
 const traceId = require('node:crypto').randomUUID()
 const details = { traceId, mode: 'ordinary', firstFrameMs: 320, sessionReadyMs: 10 }
 const base = { modelCode: 'ordinary', provider: 'internal', route: 'provider_default' as const,
   streaming: true, outcome: 'success' as const, elapsedMs: 800, firstContentMs: 280, details }
 try {
   await recordAiCall(prisma, { ...base, operation: 'coach_client_chat' })
   await recordAiCall(prisma, { ...base, operation: 'coach_client_chat' })
   await recordAiCall(prisma, { ...base, operation: 'coach_server_chat', elapsedMs: 650 })
   const result: any = await new AiCallStatisticsService(prisma).read({ traceId })
   assert.equal(result.recent.length, 2)
   const client = result.groups.find((group: any) => group.operation === 'coach_client_chat')
   const server = result.groups.find((group: any) => group.operation === 'coach_server_chat')
   assert.deepEqual([client.count, client.firstFrameP95Ms, client.firstFrameSamples], [1, 320, 1])
   assert.equal(server.firstFrameP95Ms, null)
   await recordAiCall(prisma, { ...base, operation: 'recognition' })
   await prisma.$executeRaw`UPDATE ai_call_metrics SET created_at = CURRENT_TIMESTAMP - INTERVAL '31 days' WHERE details->>'traceId' = ${traceId}`
   await new CoachLatencyRetentionService(prisma).sweep()
   const retained: any[] = await prisma.$queryRaw`SELECT operation FROM ai_call_metrics WHERE details->>'traceId' = ${traceId}`
   assert.deepEqual(retained.map(row => row.operation), ['recognition'])
 } finally {
   await prisma.$executeRaw`DELETE FROM ai_call_metrics WHERE details->>'traceId' = ${traceId}`
   await prisma.$disconnect()
 }
})

import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { measureAiCall, measureAiStream } from '../src/ai-models/ai-call-metrics'
import { assertStatisticsAccess, AiCallStatisticsService } from '../src/ai-models/ai-call-statistics.service'
const identity = { operation: 'recognition', modelCode: 'test', provider: 'test', route: 'provider_default' as const }
function store() {
  const rows: any[][] = []
  return { rows, prisma: { $executeRaw: async (_sql: any, ...values: any[]) => { rows.push(values) } } as any }
}
test('successful nonstream has no fabricated first content time', async () => {
  const { prisma, rows } = store()
  assert.equal(await measureAiCall(prisma, identity, async () => 'answer'), 'answer')
  assert.equal(rows.length, 1); assert.equal(rows[0][5], 'success'); assert.equal(rows[0][7], null)
})
test('failure preserves error and never persists raw content', async () => {
  const { prisma, rows } = store(); const error = new Error('secret-provider-body')
  await assert.rejects(measureAiCall(prisma, identity, async () => { throw error }), value => value === error)
  assert.equal(rows[0][5], 'failed'); assert.ok(!JSON.stringify(rows).includes(error.message))
})
test('empty response is failed without changing existing returned value', async () => {
  const { prisma, rows } = store()
  assert.equal(await measureAiCall(prisma, identity, async () => '（模型返回为空）'), '（模型返回为空）')
  assert.equal(rows[0][5], 'failed')
})
test('stream ignores empty deltas; success measured exactly once', async () => {
  const { prisma, rows } = store()
  const output: string[] = []
  for await (const part of measureAiStream(prisma, identity, async function* () { yield ''; yield '正文'; yield '后续' })) output.push(part)
  assert.deepEqual(output, ['', '正文', '后续']); assert.equal(rows.length, 1)
  assert.equal(rows[0][5], 'success'); assert.ok(rows[0][7] >= 0); assert.ok(rows[0][7] <= rows[0][6])
})
test('abandoned stream is cancelled; provider failure is failed', async () => {
  const { prisma, rows } = store()
  for await (const part of measureAiStream(prisma, identity, async function* () { yield '正文'; yield '后续' })) break
  assert.equal(rows[0][5], 'cancelled')
  await assert.rejects(async () => { for await (const part of measureAiStream(prisma, identity, async function* () { yield '正文'; throw new Error('failure') })) {} })
  assert.equal(rows[1][5], 'failed')
})
test('observation storage failure does not lose a successful answer', async () => {
  assert.equal(await measureAiCall({ $executeRaw: async () => { throw new Error('db-secret') } } as any, identity, async () => 'answer'), 'answer')
})
test('active non-admin identities cannot read statistics', () => {
  for (const roles of [undefined, ['student'], ['teacher'], ['parent']]) assert.throws(() => assertStatisticsAccess({ roles }))
  assert.doesNotThrow(() => assertStatisticsAccess({ roles: ['admin_super'] }))
})
test('invalid ranges are rejected before database query', async () => {
  const service = new AiCallStatisticsService({} as any)
  await assert.rejects(service.read({ days: '365' }))
  await assert.rejects(service.read({ days: 'NaN' }))
})

test('主动停止信号与上游异常分开统计，即使读取中抛出 AbortError', async () => {
  const { prisma, rows } = store(), abort = new AbortController()
  await assert.rejects(async () => {
    for await (const _ of measureAiStream(prisma, identity, async function* () {
      yield '正文'; abort.abort(); abort.signal.throwIfAborted()
    }, abort.signal)) {}
  })
  assert.equal(rows[0][5], 'cancelled')
})

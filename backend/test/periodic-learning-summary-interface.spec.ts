import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PeriodicLearningSummaryHandler } from '../src/learning-core/periodic-summary/implementation/periodic-learning-summary-handler'
import { InMemoryPeriodicSummaryStore } from '../src/learning-core/periodic-summary/adapters/in-memory-periodic-summary-store'

const now = '2026-08-29T00:00:00.000Z'
const range = { type: 'range' as const, timezone: 'Asia/Shanghai', timezoneSource: 'system_default' as const, localStart: '2026-08-01', localEnd: '2026-08-02', periodStart: '2026-07-31T16:00:00.000Z', periodEnd: '2026-08-02T16:00:00.000Z', localDayCount: 2, policyVersion: 1 }

function evidence(records = []) {
  return {
    async querySnapshot(input) {
      const version = input.throughSourceVersion ?? 'fence:1'
      return { records, sourceVersion: version }
    },
    async compareSourceVersions({ candidate, reference }) {
      const c = Number(candidate.split(':')[1]); const r = Number(reference.split(':')[1])
      return c === r ? 'same' : c > r ? 'newer' : 'older'
    },
  }
}

function command(key = 'request-1') {
  return { type: 'request_stage_summary' as const, actor: { actorId: 'student:1', role: 'student' as const }, learnerRef: 'student:1', startDate: '2026-08-01', endDate: '2026-08-02', context: { requestId: 'request:1', correlationId: 'correlation:1', idempotencyKey: key, occurredAt: now } }
}

test('阶段总结只允许本人、由公共关闭日历规范化范围且不超过 366 天，并重放同一幂等键', async () => {
  const selectors: unknown[] = []
  const handler = new PeriodicLearningSummaryHandler({ async normalizeClosedPeriod(input) { selectors.push(input.selector); return range } }, evidence(), new InMemoryPeriodicSummaryStore())
  const first = await handler.dispatch(command())
  assert.equal(first.status, 'pending')
  assert.deepEqual(await handler.dispatch(command()), first)
  assert.deepEqual(selectors, [{ type: 'range', startDate: '2026-08-01', endDate: '2026-08-02' }, { type: 'range', startDate: '2026-08-01', endDate: '2026-08-02' }])
  await assert.rejects(() => handler.dispatch({ ...command('request-2'), actor: { actorId: 'student:2', role: 'student' } }), { code: 'forbidden' })
  assert.equal((await handler.dispatch({ ...command('request-3'), context: { ...command().context, idempotencyKey: 'request-3', occurredAt: '2026-08-01T00:00:00.000Z' } })).status, 'pending')
})

test('同一 key 的不同范围冲突，完成任务不能由其他学生读取', async () => {
  const handler = new PeriodicLearningSummaryHandler({ async normalizeClosedPeriod() { return range } }, evidence(), new InMemoryPeriodicSummaryStore())
  const receipt = await handler.dispatch(command())
  await assert.rejects(() => handler.dispatch({ ...command(), endDate: '2026-08-03' }), { code: 'idempotency_conflict' })
  await assert.rejects(() => handler.readJob({ actor: { actorId: 'student:2', role: 'student' }, jobRef: receipt.jobRef, context: { requestId: 'request:2', correlationId: 'correlation:2', occurredAt: now } }), { code: 'not_found' })
})

test('阶段总结保留 366 天上限，即使公共 Calendar 已确认范围关闭', async () => {
  const handler = new PeriodicLearningSummaryHandler({
    async normalizeClosedPeriod() { return { ...range, localDayCount: 367 } },
  }, evidence(), new InMemoryPeriodicSummaryStore())
  await assert.rejects(() => handler.dispatch(command('over-366')), { code: 'invalid_command' })
})

test('无证据生成不可变三端 snapshots，家长快照不泄漏内容或知识点引用', async () => {
  const store = new InMemoryPeriodicSummaryStore()
  const handler = new PeriodicLearningSummaryHandler({ async normalizeClosedPeriod() { return range } }, evidence(), store)
  const receipt = await handler.dispatch(command())
  await handler.process(receipt.jobRef, now)
  const complete = await handler.readJob({ actor: command().actor, jobRef: receipt.jobRef, context: { requestId: 'request:2', correlationId: 'correlation:2', occurredAt: now } })
  assert.equal(complete.status, 'completed')
  const summary = await store.latest('student:1', 'stage', range)
  assert.equal(summary?.snapshots.length, 3)
  assert.equal(summary?.snapshots[0].status, 'insufficient_data')
  assert.equal('contentRefs' in (summary?.snapshots[1].payload ?? {}), false)
})

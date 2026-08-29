import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PeriodicLearningSummaryHandler } from '../src/learning-core/periodic-summary/implementation/periodic-learning-summary-handler'
import { InMemoryPeriodicSummaryStore } from '../src/learning-core/periodic-summary/adapters/in-memory-periodic-summary-store'

const now = '2026-08-29T00:00:00.000Z'
const range = { type: 'range' as const, timezone: 'Asia/Shanghai', timezoneSource: 'system_default' as const, localStart: '2026-08-01', localEnd: '2026-08-02', periodStart: '2026-07-31T16:00:00.000Z', periodEnd: '2026-08-02T16:00:00.000Z', localDayCount: 2, policyVersion: 1 }
const fact = { evidenceRef: 'learning-evidence:1', learnerRef: 'student:1', idempotencyKey: 'fact:1', correlationId: 'correlation:fact', behaviorType: 'practice_submitted' as const, source: { type: 'practice' as const, ref: 'practice:1' }, result: { status: 'completed' as const, score: 1, correct: true }, contentRefs: ['lesson:1'], knowledgePointRefs: ['knowledge-point:1'], occurredAt: '2026-08-01T01:00:00.000Z' }
function command(key: string) { return { type: 'request_stage_summary' as const, actor: { actorId: 'student:1', role: 'student' as const }, learnerRef: 'student:1', startDate: '2026-08-01', endDate: '2026-08-02', context: { requestId: `request:${key}`, correlationId: `correlation:${key}`, idempotencyKey: key, occurredAt: now } } }

test('新 key 重试创建新 job，但相同证据集合收敛到同一 immutable summary', async () => {
  let broken = true
  const store = new InMemoryPeriodicSummaryStore()
  const handler = new PeriodicLearningSummaryHandler({ async normalizeClosedPeriod() { return range } }, {
    async query(input) { if (broken) throw new Error('temporary dependency'); return { records: [fact], sourceVersion: input.throughSourceVersion ?? 'fence:1' } },
    async compareSourceVersions() { return 'same' as const },
  }, store)
  const failed = await handler.dispatch(command('first'))
  await handler.process(failed.jobRef, now)
  await handler.process(failed.jobRef, '2026-08-29T00:00:31.000Z')
  await handler.process(failed.jobRef, '2026-08-29T00:01:02.000Z')
  assert.equal((await handler.readJob({ actor: command('first').actor, jobRef: failed.jobRef, context: command('first').context })).status, 'failed')
  broken = false
  const retry = await handler.dispatch(command('retry'))
  await handler.process(retry.jobRef, now)
  assert.equal((await handler.readJob({ actor: command('retry').actor, jobRef: retry.jobRef, context: command('retry').context })).status, 'completed')
  assert.equal((await handler.dispatch(command('retry'))).jobRef, retry.jobRef)
})

test('较旧 fence 的 worker 只能收敛到最新 revision，不能覆盖它', async () => {
  const store = new InMemoryPeriodicSummaryStore()
  let version = 'fence:2'
  const handler = new PeriodicLearningSummaryHandler({ async normalizeClosedPeriod() { return range } }, {
    async query(input) { return { records: [fact], sourceVersion: input.throughSourceVersion ?? version } },
    async compareSourceVersions({ candidate, reference }) { return candidate === reference ? 'same' as const : candidate > reference ? 'newer' as const : 'older' as const },
  }, store)
  const newJob = await handler.dispatch(command('new')); await handler.process(newJob.jobRef, now)
  version = 'fence:1'
  const oldJob = await handler.dispatch(command('old')); await handler.process(oldJob.jobRef, now)
  const latest = await store.latest('student:1', range)
  assert.equal(latest?.revision, 1)
  assert.equal((await handler.readJob({ actor: command('old').actor, jobRef: oldJob.jobRef, context: command('old').context })).summaryRef, latest?.summaryRef)
})

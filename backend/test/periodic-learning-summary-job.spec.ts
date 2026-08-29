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
    async querySnapshot(input) { if (broken) throw new Error('temporary dependency'); return { records: [fact], sourceVersion: input.throughSourceVersion ?? 'fence:1' } },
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
    async querySnapshot(input) { return { records: [fact], sourceVersion: input.throughSourceVersion ?? version } },
    async compareSourceVersions({ candidate, reference }) { return candidate === reference ? 'same' as const : candidate > reference ? 'newer' as const : 'older' as const },
  }, store)
  const newJob = await handler.dispatch(command('new')); await handler.process(newJob.jobRef, now)
  version = 'fence:1'
  const oldJob = await handler.dispatch(command('old')); await handler.process(oldJob.jobRef, now)
  const latest = await store.latest('student:1', 'stage', range)
  assert.equal(latest?.revision, 1)
  assert.equal((await handler.readJob({ actor: command('old').actor, jobRef: oldJob.jobRef, context: command('old').context })).summaryRef, latest?.summaryRef)
})

test('同一迟到 Evidence event 只推进一次 generation，下一 event 才生成下一 immutable revision', async () => {
  const store = new InMemoryPeriodicSummaryStore()
  let version = 'fence:1'
  let records = [fact]
  const handler = new PeriodicLearningSummaryHandler({ async normalizeClosedPeriod() { return range } }, {
    async querySnapshot(input) { return { records, sourceVersion: input.throughSourceVersion ?? version } },
    async compareSourceVersions({ candidate, reference }) { return candidate === reference ? 'same' as const : 'newer' as const },
  }, store)
  const first = await handler.dispatch(command('manual'))
  await handler.process(first.jobRef, now)
  assert.equal((await store.latest('student:1', 'stage', range))?.revision, 1)

  version = 'fence:2'
  records = [fact, { ...fact, evidenceRef: 'learning-evidence:2', idempotencyKey: 'fact:2' }]
  await handler.handleRecordedEvidence({ eventId: 'learning-evidence-recorded:2', learnerRef: 'student:1', occurredAt: fact.occurredAt })
  await handler.handleRecordedEvidence({ eventId: 'learning-evidence-recorded:2', learnerRef: 'student:1', occurredAt: fact.occurredAt })
  await handler.recover('2026-08-29T00:00:31.000Z')
  assert.equal((await store.latest('student:1', 'stage', range))?.revision, 2)
  await handler.recover('2026-08-29T00:01:02.000Z')
  assert.equal((await store.latest('student:1', 'stage', range))?.revision, 2)

  version = 'fence:3'
  records = [...records, { ...fact, evidenceRef: 'learning-evidence:3', idempotencyKey: 'fact:3' }]
  await handler.handleRecordedEvidence({ eventId: 'learning-evidence-recorded:3', learnerRef: 'student:1', occurredAt: fact.occurredAt })
  await handler.recover('2026-08-29T00:01:33.000Z')
  assert.equal((await store.latest('student:1', 'stage', range))?.revision, 3)
})

test('迟到 Evidence 未改变快照时，完成 generation 不留下重复 refresh claim', async () => {
  const store = new InMemoryPeriodicSummaryStore()
  const handler = new PeriodicLearningSummaryHandler({ async normalizeClosedPeriod() { return range } }, {
    async querySnapshot(input) { return { records: [fact], sourceVersion: input.throughSourceVersion ?? 'fence:1' } },
    async compareSourceVersions() { return 'same' as const },
  }, store)
  const first = await handler.dispatch(command('stable-first'))
  await handler.process(first.jobRef, now)
  await handler.handleRecordedEvidence({ eventId: 'learning-evidence-recorded:stable', learnerRef: 'student:1', occurredAt: fact.occurredAt })
  await handler.recover('2026-08-29T00:00:31.000Z')
  assert.equal((await store.latest('student:1', 'stage', range))?.revision, 1)
  // If finalize/complete did not atomically advance appliedGeneration, this
  // second recovery would repeatedly reclaim the same generation.
  await handler.recover('2026-08-29T00:01:02.000Z')
  assert.equal((await store.latest('student:1', 'stage', range))?.revision, 1)
})

test('automatic cursor atomically advances and then yields to the next untouched cursor', async () => {
  const store = new InMemoryPeriodicSummaryStore()
  await store.reconcileAutomation({ now, timezone: 'Asia/Shanghai', policyVersion: 1, eligibleLearnerRefs: ['student:1', 'student:2'] })
  const first = await store.claimAutomation(now, '2026-08-29T00:00:30.000Z')
  assert.equal(first?.learnerRef, 'student:1')
  await store.createAutomaticPeriodJob({ cursor: first!, job: {
    jobRef: 'periodic-summary-job:auto-1', learnerRef: 'student:1', idempotencyKey: 'automatic-1', fingerprint: 'a'.repeat(64), trigger: 'automatic_period', summaryType: 'week', businessKey: 'automatic-1', startDate: range.localStart, endDate: range.localEnd, range, correlationId: 'auto-1', status: 'pending', attempts: 0,
  } })
  const second = await store.claimAutomation(now, '2026-08-29T00:00:30.000Z')
  assert.equal(second?.learnerRef, 'student:1')
  assert.equal(second?.type, 'month')
  await store.releaseAutomation(second!)
  const third = await store.claimAutomation('2026-08-29T00:00:31.000Z', '2026-08-29T00:01:01.000Z')
  assert.equal(third?.learnerRef, 'student:2')
  const resumed = await store.claimAutomation('2026-08-29T00:01:02.000Z', '2026-08-29T00:01:32.000Z')
  assert.equal(resumed?.learnerRef, 'student:2')
  assert.equal(resumed?.type, 'month')
  await store.releaseAutomation(resumed!)
  const replayed = await store.claimAutomation('2026-08-29T00:01:33.000Z', '2026-08-29T00:02:03.000Z')
  assert.equal(replayed?.learnerRef, 'student:1')
  assert.equal(replayed?.cursorAfter, range.periodEnd)
})

test('自动周期按 range 与 policy 固定 business key，重放不依赖客户端幂等键', async () => {
  const store = new InMemoryPeriodicSummaryStore()
  const handler = new PeriodicLearningSummaryHandler({ async normalizeClosedPeriod() { return range } }, {
    async querySnapshot(input) { return { records: [fact], sourceVersion: input.throughSourceVersion ?? 'fence:1' } },
    async compareSourceVersions() { return 'same' as const },
  }, store)
  const first = await handler.scheduleAutomaticPeriod({ learnerRef: 'student:1', range, type: 'week', correlationId: 'automation:1' })
  const replay = await handler.scheduleAutomaticPeriod({ learnerRef: 'student:1', range, type: 'week', correlationId: 'automation:2' })
  assert.equal(first.jobRef, replay.jobRef)
  await handler.process(first.jobRef, now)
  assert.equal((await handler.readJob({ actor: command('automatic').actor, jobRef: first.jobRef, context: command('automatic').context })).status, 'completed')
})

test('automatic week 与 stage 同期分别生成，week 读取不会混入 stage', async () => {
  const store = new InMemoryPeriodicSummaryStore()
  const handler = new PeriodicLearningSummaryHandler({ async normalizeClosedPeriod() { return range } }, {
    async querySnapshot(input) { return { records: [fact], sourceVersion: input.throughSourceVersion ?? 'fence:1' } },
    async compareSourceVersions() { return 'same' as const },
  }, store)
  const stage = await handler.dispatch(command('same-period-stage'))
  const week = await handler.scheduleAutomaticPeriod({ learnerRef: 'student:1', range, type: 'week', correlationId: 'automation:week' })
  await handler.process(stage.jobRef, now)
  await handler.process(week.jobRef, now)

  const weekSummary = await store.latest('student:1', 'week', range)
  const stageSummary = await store.latest('student:1', 'stage', range)
  assert.equal(weekSummary?.type, 'week')
  assert.equal(stageSummary?.type, 'stage')
  assert.notEqual(weekSummary?.summaryRef, stageSummary?.summaryRef)
})

test('自动 sweep 首次与恢复都不回填暂停前周期，且无已关闭周期时只经 Calendar seam 释放 cursor', async () => {
  const store = new InMemoryPeriodicSummaryStore()
  let eligible = true
  let closedRange = { ...range, localStart: '2026-08-18', localEnd: '2026-08-25', periodEnd: '2026-08-24T16:00:00.000Z' }
  const selectors: unknown[] = []
  const handler = new PeriodicLearningSummaryHandler({ async normalizeClosedPeriod(input) { selectors.push(input.selector); return closedRange }, async nextClosedPeriod(input) { selectors.push(input); return null } }, {
    async querySnapshot(input) { return { records: [], sourceVersion: input.throughSourceVersion ?? 'fence:1' } },
    async compareSourceVersions() { return 'same' as const },
  }, store, {
    async listEligible() { return { learnerRefs: eligible ? ['student:1'] : [] } },
    async isEligible() { return eligible },
  })
  await handler.tick(now)
  const key = 'automatic_period:student:1:week:2026-08-18:2026-08-25:Asia/Shanghai:1'
  assert.equal(await store.findJobByIdempotency('student:1', key), null)
  eligible = false
  await handler.tick('2026-08-30T00:00:00.000Z')
  eligible = true
  await handler.tick('2026-08-31T00:00:00.000Z')
  assert.equal(await store.findJobByIdempotency('student:1', key), null)
  assert.equal(selectors.every(selector => (selector as { type: string }).type === 'week' || (selector as { type: string }).type === 'month'), true)
})

test('已 claim automatic job 在最终化前失去资格时取消且不写 summary', async () => {
  const store = new InMemoryPeriodicSummaryStore()
  const handler = new PeriodicLearningSummaryHandler({ async normalizeClosedPeriod() { return range } }, {
    async querySnapshot(input) { return { records: [fact], sourceVersion: input.throughSourceVersion ?? 'fence:1' } },
    async compareSourceVersions() { return 'same' as const },
  }, store, { async listEligible() { return { learnerRefs: [] } }, async isEligible() { return false } })
  const receipt = await handler.scheduleAutomaticPeriod({ learnerRef: 'student:1', range, type: 'week', correlationId: 'automation:cancel' })
  await handler.process(receipt.jobRef, now)
  assert.equal((await handler.readJob({ actor: command('cancel').actor, jobRef: receipt.jobRef, context: command('cancel').context })).status, 'cancelled_ineligible')
  assert.equal(await store.latest('student:1', 'week', range), null)
})

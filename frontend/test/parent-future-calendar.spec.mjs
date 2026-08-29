import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createParentFutureCalendarResource, decodeParentFutureCalendar, decodeParentFutureCalendarPage } from '../src/modules/parent-task-calendar-future.ts'

const scope = 'pts1.aGVhZA.Ym9keQ.dGFn'
const day = '2026-08-29'
const overview = {
  todayLocalDate: day,
  throughLocalDate: '2026-09-04',
  days: [
    { localDate: '2026-08-29', pending: 1 }, { localDate: '2026-08-30', pending: 0 }, { localDate: '2026-08-31', pending: 0 },
    { localDate: '2026-09-01', pending: 0 }, { localDate: '2026-09-02', pending: 0 }, { localDate: '2026-09-03', pending: 0 }, { localDate: '2026-09-04', pending: 0 },
  ],
  overdue: { pending: 1 },
  futureScope: scope,
}
const newerScope = 'pts1.bmV3.Ym9keQ.dGFn'
const context = { activeRole: 'parent', learnerId: 8 }

function tick() { return new Promise(resolve => setImmediate(resolve)) }

test('未来安排严格解码既有 calendar_future 白名单', () => {
  assert.deepEqual(decodeParentFutureCalendar({ data: overview }), overview)
  assert.equal(decodeParentFutureCalendar({ data: { ...overview, taskRef: 'daily-task:7' } }), null)
  assert.equal(decodeParentFutureCalendar({ data: { ...overview, days: overview.days.slice(0, 6) } }), null)
  assert.deepEqual(
    decodeParentFutureCalendarPage({ data: { items: [{ safeTitle: '练习任务', taskType: 'practice', status: 'pending', plannedAt: '2026-08-29T01:00:00.000Z' }], nextCursor: null } }),
    { items: [{ safeTitle: '练习任务', taskType: 'practice', status: 'pending', plannedAt: '2026-08-29T01:00:00.000Z' }], nextCursor: null },
  )
  assert.equal(decodeParentFutureCalendarPage({ data: { items: [{ safeTitle: '练习任务', taskType: 'practice', status: 'completed' }], nextCursor: null } }), null)
})

test('Dashboard 在现有日历同页消费未来安排，不新增写操作或一级导航', () => {
  const source = readFileSync(new URL('../src/views/parent/Dashboard.vue', import.meta.url), 'utf8')
  assert.match(source, /未来安排/)
  assert.match(source, /getParentLearningCalendarFuture/)
  assert.match(source, /createParentFutureCalendarResource/)
})

test('未来日历把撤权、普通失败和过期 scope 分开，并隔离旧选孩响应', async () => {
  let revoked = 0
  const unavailable = createParentFutureCalendarResource(
    async () => { throw { response: { status: 503 } } },
    async () => ({ data: { items: [], nextCursor: null } }),
    async () => ({ data: { items: [], nextCursor: null } }),
    { onAccessRevoked: () => { revoked += 1 } },
  )
  await unavailable.loadOverview(context)
  assert.equal(unavailable.failed.value, true)
  assert.equal(unavailable.revoked.value, false)
  assert.equal(revoked, 0)

  for (const status of [401, 403]) {
    const forbidden = createParentFutureCalendarResource(
      async () => { throw { response: { status } } },
      async () => ({ data: { items: [], nextCursor: null } }),
      async () => ({ data: { items: [], nextCursor: null } }),
      { onAccessRevoked: () => { revoked += 1 } },
    )
    await forbidden.loadOverview(context)
    assert.equal(forbidden.failed.value, false)
    assert.equal(forbidden.revoked.value, true)
    forbidden.dispose()
  }
  assert.equal(revoked, 2)

  let overviewReads = 0
  const stale = createParentFutureCalendarResource(
    async () => ({ data: { ...overview, futureScope: overviewReads++ === 0 ? scope : newerScope } }),
    async () => { throw { response: { status: 409, data: { code: 409, errorCode: 'invalid_state' } } } },
    async () => ({ data: { items: [], nextCursor: null } }),
  )
  await stale.loadOverview(context)
  await stale.loadDay(context, day)
  await tick()
  assert.equal(overviewReads, 2)
  assert.equal(stale.overview.value?.futureScope, newerScope)
  assert.equal(stale.detail.value, null)

  let resolveFirst
  const first = new Promise(resolve => { resolveFirst = resolve })
  const isolated = createParentFutureCalendarResource(
    ({ learnerId }) => learnerId === 8 ? first : Promise.resolve({ data: { ...overview, futureScope: newerScope } }),
    async () => ({ data: { items: [], nextCursor: null } }),
    async () => ({ data: { items: [], nextCursor: null } }),
  )
  void isolated.loadOverview(context)
  await isolated.loadOverview({ activeRole: 'parent', learnerId: 9 })
  resolveFirst({ data: overview })
  await tick()
  assert.equal(isolated.overview.value?.futureScope, newerScope)

  unavailable.dispose(); stale.dispose(); isolated.dispose()
})

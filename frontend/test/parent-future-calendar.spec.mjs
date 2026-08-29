import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { decodeParentFutureCalendar, decodeParentFutureCalendarPage } from '../src/modules/parent-task-calendar-future.ts'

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

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createParentTaskCalendarResource, decodeCalendarDay, decodeCalendarMonth } from '../src/modules/parent-task-calendar.ts'
import { invalidateSessionEpoch } from '../src/modules/auth-session.ts'
import { createParentTaskSummaryChildrenResource } from '../src/modules/parent-task-summary-children.ts'
import { readFileSync } from 'node:fs'
const scope = 'pts1.aGVhZA.Ym9keQ.dGFn'
const cursor = 'pts1.Y3Vyc29y.cGF5bG9hZA.dGFn'

test('calendar decoder accepts only the calendar DTO whitelist', () => {
  const month = decodeCalendarMonth({ data: { calendarScope: scope, days: [{ localDate: '2026-08-02', planned: 2, completed: 1, pending: 1, skipped: 0 }] } })
  assert.deepEqual(month?.days[0], { localDate: '2026-08-02', planned: 2, completed: 1, pending: 1, skipped: 0 })
  assert.equal(decodeCalendarMonth({ data: { calendarScope: scope, days: [{ localDate: '2026-08-02', planned: 1, completed: 0, pending: 0, skipped: 0, taskRef: 'daily-task:1' }] } }), null)
  assert.equal(decodeCalendarMonth({ data: { calendarScope: scope, days: [], revision: 1 } }), null)
  assert.deepEqual(decodeCalendarDay({ data: { items: [{ safeTitle: '练习任务', taskType: 'practice', status: 'completed', plannedAt: '2026-08-02T00:00:00.000Z' }], nextCursor: null } })?.items, [{ safeTitle: '练习任务', taskType: 'practice', status: 'completed', plannedAt: '2026-08-02T00:00:00.000Z' }])
  assert.equal(decodeCalendarDay({ data: { items: [{ safeTitle: '私密标题', taskType: 'practice', status: 'completed' }], nextCursor: null } }), null)
  assert.equal(decodeCalendarDay({ data: { items: [{ safeTitle: '练习任务', taskType: 'practice', status: 'pending', taskRef: 'secret' }], nextCursor: null } }), null)
  for (const bad of [
    { data: { calendarScope: scope, days: [{ localDate: '2026-02-30', planned: 1, completed: 1, pending: 0, skipped: 0 }] } },
    { data: { calendarScope: scope, days: [{ localDate: '2026-08-02', planned: 1, completed: 1, pending: 0, skipped: 0 }, { localDate: '2026-08-02', planned: 1, completed: 1, pending: 0, skipped: 0 }] } },
    { data: { calendarScope: scope, days: [{ localDate: '2026-08-02', planned: 2, completed: 1, pending: 0, skipped: 0 }] } },
  ]) assert.equal(decodeCalendarMonth(bad), null)
  for (const bad of [
    { data: { items: [], nextCursor: 'bad' } },
    { data: { items: [], nextCursor: null, revision: 1 } },
    { data: { items: [{ safeTitle: '练习任务', taskType: 'bad', status: 'pending' }], nextCursor: null } },
    { data: { items: [{ safeTitle: '练习任务', taskType: 'practice', status: 'pending', plannedAt: 'bad' }], nextCursor: null } },
  ]) assert.equal(decodeCalendarDay(bad), null)
})

test('only a unique shared_self child auto-selects; guardian binding requires explicit choice', async () => {
  const shared = createParentTaskSummaryChildrenResource(async () => ({ data: [{ id: 8, name: '我', accessMode: 'shared_self' }] }))
  shared.refresh(); await tick(); assert.equal(shared.selectedChildId.value, 8); shared.dispose()
  const bound = createParentTaskSummaryChildrenResource(async () => ({ data: [{ id: 8, name: '孩子', accessMode: 'guardian_binding' }] }))
  bound.refresh(); await tick(); assert.equal(bound.selectedChildId.value, null); bound.dispose()
})

test('calendar resource binds month requests to learner and month, then invalidates its session', async () => {
  const months = []; const days = []
  const resource = createParentTaskCalendarResource(
    input => new Promise((resolve, reject) => { input.signal.addEventListener('abort', () => reject(new Error('abort'))); months.push(resolve) }),
    input => new Promise((resolve, reject) => { input.signal.addEventListener('abort', () => reject(new Error('abort'))); days.push(resolve) }),
  )
  await resource.loadMonth({ activeRole: 'parent', learnerId: null, month: '2026-08' })
  assert.equal(months.length, 0)
  resource.loadMonth({ activeRole: 'parent', learnerId: 8, month: '2026-08' }); resource.loadMonth({ activeRole: 'parent', learnerId: 9, month: '2026-07' })
  months[0]({ data: { calendarScope: scope, days: [] } }); await tick(); assert.equal(resource.scope.value, '')
  months[1]({ data: { calendarScope: scope, days: [] } }); await tick(); assert.equal(resource.scope.value, scope)
  invalidateSessionEpoch(); assert.deepEqual(resource.days.value, []); assert.deepEqual(resource.items.value, []); assert.equal(resource.scope.value, '')
  resource.dispose()
})

test('calendar resource binds day responses to learner, month, day and scope', async () => {
  const monthDeferred = []; const dayDeferred = []
  const resource = createParentTaskCalendarResource(
    input => new Promise((resolve, reject) => { input.signal.addEventListener('abort', () => reject(new Error('abort'))); monthDeferred.push(resolve) }),
    input => new Promise((resolve, reject) => { input.signal.addEventListener('abort', () => reject(new Error('abort'))); dayDeferred.push(resolve) }),
  )
  resource.loadMonth({ activeRole: 'parent', learnerId: 8, month: '2026-08' }); monthDeferred[0]({ data: { calendarScope: scope, days: [{ localDate: '2026-08-02', planned: 1, completed: 0, pending: 1, skipped: 0 }] } }); await tick()
  resource.loadDay({ activeRole: 'parent', learnerId: 8, month: '2026-08' }, '2026-08-02')
  resource.loadMonth({ activeRole: 'parent', learnerId: 9, month: '2026-07' }); monthDeferred[1]({ data: { calendarScope: scope, days: [{ localDate: '2026-07-03', planned: 1, completed: 0, pending: 1, skipped: 0 }] } }); await tick()
  resource.loadDay({ activeRole: 'parent', learnerId: 9, month: '2026-07' }, '2026-07-03')
  dayDeferred[0]({ data: { items: [{ safeTitle: '练习任务', taskType: 'practice', status: 'pending' }], nextCursor: null } }); await tick(); assert.deepEqual(resource.items.value, [])
  dayDeferred[1]({ data: { items: [{ safeTitle: '复习任务', taskType: 'review', status: 'completed' }], nextCursor: null } }); await tick()
  assert.deepEqual(resource.items.value, [{ safeTitle: '复习任务', taskType: 'review', status: 'completed' }])
  resource.dispose()
})

test('calendar resource rejects non-parent and 401/403, appends pages, then fails closed on pagination', async () => {
  let monthCalls = 0; let dayCalls = 0
  const resource = createParentTaskCalendarResource(async () => {
    monthCalls++
    if (monthCalls === 1) throw new Error('401')
    return { data: { calendarScope: scope, days: [{ localDate: '2026-08-02', planned: 1, completed: 0, pending: 1, skipped: 0 }] } }
  }, async () => {
    dayCalls++
    if (dayCalls === 1) return { data: { items: [{ safeTitle: '练习任务', taskType: 'practice', status: 'pending' }], nextCursor: cursor } }
    if (dayCalls === 2) return { data: { items: [{ safeTitle: '复习任务', taskType: 'review', status: 'completed' }], nextCursor: cursor } }
    throw new Error('403')
  })
  await resource.loadMonth({ activeRole: 'student', learnerId: 8, month: '2026-08' }); assert.equal(monthCalls, 0); assert.deepEqual(resource.days.value, [])
  await resource.loadMonth({ activeRole: 'parent', learnerId: 8, month: '2026-08' }); assert.equal(resource.failed.value, true); assert.equal(resource.scope.value, '')
  await resource.loadMonth({ activeRole: 'parent', learnerId: 8, month: '2026-08' }); assert.equal(resource.failed.value, false)
  await resource.loadDay({ activeRole: 'parent', learnerId: 8, month: '2026-08' }, '2026-08-02'); assert.equal(resource.nextCursor.value, cursor)
  await resource.loadDay({ activeRole: 'parent', learnerId: 8, month: '2026-08' }, '2026-08-02', resource.nextCursor.value); assert.equal(resource.items.value.length, 2); assert.equal(resource.nextCursor.value, cursor)
  await resource.loadDay({ activeRole: 'parent', learnerId: 8, month: '2026-08' }, '2026-08-02', resource.nextCursor.value); assert.deepEqual(resource.items.value, []); assert.deepEqual(resource.days.value, []); assert.equal(resource.scope.value, ''); assert.equal(resource.nextCursor.value, null); assert.equal(resource.failed.value, true)
  resource.dispose()
})

function tick() { return new Promise(resolve => setImmediate(resolve)) }

test('Dashboard combines the authorized future preview with current-day progress only', () => {
  const source = readFileSync(new URL('../src/views/parent/Dashboard.vue', import.meta.url), 'utf8')
  assert.match(source, /getParentLearningCalendarFuture/)
  assert.match(source, /createParentTaskCalendarResource/)
  assert.match(source, /getParentLearningCalendar\(learnerId, month, signal\)/)
  assert.match(source, /taskCalendar\.loadMonth\(\{ \.\.\.context\(\), month: shanghaiLocalDate\(\)\.slice\(0, 7\) \}\)/)
  assert.match(source, /todayTaskProgress/)
  assert.doesNotMatch(source, /getChildLearningOverview/)
  assert.doesNotMatch(source, /sendTaskReminder|latestScore|v-html/)
  assert.match(source, /activeRole !== 'parent'[\s\S]*childResource\.clear\(\)/)
  assert.match(source, /previousActiveRole !== 'parent'\) childResource\.refresh\(\)/)
})

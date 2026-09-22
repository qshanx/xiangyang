import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { summarizeTestCenterFunnel, summarizeUsage, summarizeTiming, analyticsWindow, type ActivityDay } from '../src/product-analytics/product-analytics.metrics'
import { canViewAnalytics, ProductAnalyticsService } from '../src/product-analytics/product-analytics.service'

const collected = new Date('2026-09-01T00:00:00+08:00')
const now = new Date('2026-09-21T12:00:00+08:00')
const users = [ { id: 1, createdAt: new Date('2026-09-12T12:00:00+08:00') },
  { id: 2, createdAt: new Date('2026-09-21T11:00:00+08:00') },
  { id: 3, createdAt: new Date('2026-08-31T12:00:00+08:00') } ]
const row = (overrides: Partial<ActivityDay>): ActivityDay => ({ userId: 1, createdAt: users[0].createdAt, day: '2026-09-12', module: 'ai_coach', action: 'question_sent', count: 10, activated: true, ...overrides })

test('activation maturity, repeat days, distinct users and calendar-day retention have explicit denominators', () => {
  const result = summarizeUsage(users, [row({}), row({ day: '2026-09-13', activated: false }), row({ day: '2026-09-19', activated: false }),
    row({ userId: 2, createdAt: users[1].createdAt, day: '2026-09-21', action: 'module_viewed', count: 1 })], 30, now, collected)
  assert.equal(result.newUsers, 3)
  assert.deepEqual(result.activation, { users: 1, eligible: 1, pending: 1, uncovered: 1, rate: 1 })
  assert.equal(result.modules[0].users, 1)
  assert.equal(result.modules[0].actions, 30)
  assert.equal(result.modules[0].averageDays, 3)
  assert.equal(result.modules[0].repeatUsers, 1)
  assert.equal(result.retention.day1.rate, 1)
  assert.equal(result.retention.day7.rate, 1)
  assert.equal(result.trend.find(p => p.date === '2026-09-12')!.aiUsers, 1)
  assert.equal(result.trend.find(p => p.date === '2026-08-31')!.covered, false)
})
test('no samples is unavailable, incomplete retention day stays pending, old account remains old', () => {
  const result = summarizeUsage([], [], 7, now, collected)
  assert.equal(result.activation.rate, null)
  assert.equal(result.retention.day7.rate, null)
  assert.equal(result.modules[0].averageDays, null)
  const recent = { id: 4, createdAt: new Date('2026-09-20T01:00:00+08:00') }
  const active = summarizeUsage([recent], [row({ userId: 4, createdAt: recent.createdAt, day: '2026-09-20' })], 7, now, collected)
  assert.equal(active.retention.day1.pending, 1)
  assert.equal(active.retention.day1.eligible, 0)
})
test('only current administrator identity and explicit permission grant allow reading', async () => {
  assert.equal(canViewAnalytics({ activeRole: 'admin_super' }), true)
  assert.equal(canViewAnalytics({ activeRole: 'admin_regular', permissions: ['product_analytics:view'] }), true)
  for (const role of ['student', 'parent', 'teacher', 'admin_quality_reviewer', 'admin_regular']) {
    assert.equal(canViewAnalytics({ activeRole: role }), false)
  }
  assert.equal(canViewAnalytics({ activeRole: 'student', permissions: ['product_analytics:view'] }), false)
  const service = new ProductAnalyticsService({} as any)
  await assert.rejects(service.readDashboard({ activeRole: 'teacher' }), /无客户/)
  await assert.rejects(service.readDashboard({ activeRole: 'admin_super' }, { days: '900' }), /7 天/)
})
test('client cannot declare business success, other identities, private fields or another learner question', async () => {
  let inserts = 0
  const service = new ProductAnalyticsService({ wrongQuestion: { count: async () => 0 }, $executeRaw: async () => inserts++ } as any)
  const student = { id: 1, activeRole: 'student' }
  const event = { eventId: 'event-123456789012345', module: 'wrong_book', action: 'module_viewed' }
  await service.captureEvent(student, event)
  assert.equal(inserts, 1)
  for (const input of [{ ...event, module: ['wrong_book'] }, { ...event, userId: 3 }, { ...event, content: 'secret' }, { ...event, action: 'question_sent' }, { ...event, questionId: 1 }]) {
    await assert.rejects(service.captureEvent(student, input))
  }
  await assert.rejects(service.captureEvent(student, { ...event, action: 'question_viewed', questionId: 999 }), /无权/)
  await assert.rejects(service.captureEvent({ id: 1, activeRole: 'teacher' }, event), /仅学生/)
  assert.equal(inserts, 1)
})


test('custom range includes both Shanghai dates, supports month boundaries and rejects invalid or expired dates', () => {
  const window = analyticsWindow(now, '7', '2026-09-01', '2026-09-07')
  assert.equal(window.days, 7)
  assert.equal(window.start.toISOString(), '2026-08-31T16:00:00.000Z')
  assert.equal(window.cutoff.toISOString(), '2026-09-07T16:00:00.000Z')
  assert.equal(analyticsWindow(now, '7', '2026-08-01', '2026-08-31').days, 31)
  assert.equal(analyticsWindow(now, '7', '2026-09-21', '2026-09-21').cutoff.getTime(), now.getTime())
  assert.equal(analyticsWindow(new Date('2024-03-01T12:00:00+08:00'), '7', '2024-02-29', '2024-02-29').days, 1)
  for (const pair of [['2026-09-07', '2026-09-01'], ['2026-09-01', '2026-09-22'], ['2026-02-30','2026-09-01'], ['2026-01-01','2026-01-07'], ['2026-09-01', undefined]]) {
    assert.throws(() => analyticsWindow(now, '7', pair[0], pair[1]))
  }
})

test('historical range preserves inclusive daily series and stops maturity at the selected cutoff', () => {
  const window = analyticsWindow(now, '7', '2026-09-12', '2026-09-12')
  const result = summarizeUsage([users[0]], [row({})], window.days, window.cutoff, collected, window.start)
  assert.equal(result.trend.length, 1)
  assert.equal(result.trend[0].date, '2026-09-12')
  assert.equal(result.activation.pending, 1)
  assert.equal(result.activation.eligible, 0)
  assert.equal(result.endDate, '2026-09-12')
  assert.equal(result.retention.day1.rate, null)
})

test('timed visits deduplicate across dates while durations add and empty averages stay unavailable', () => {
 const rows = [
  { userId: 1, module: 'ai_coach', usageId: 'one', day: '2026-09-20', seconds: 15 },
  { userId: 1, module: 'ai_coach', usageId: 'one', day: '2026-09-21', seconds: 10 },
  { userId: 2, module: 'ai_coach', usageId: 'one', day: '2026-09-21', seconds: 5 },
 ]
 const result = summarizeTiming(rows)
 assert.equal(result[0].visits, 2); assert.equal(result[0].users, 2)
 assert.equal(result[0].seconds, 30); assert.equal(result[0].averageSeconds, 15)
 assert.equal(result[1].averageSeconds, null); assert.equal(result[1].visitsPerUser, null)
})

test('test-center funnel deduplicates attempts, uses starts as the sample, and keeps blocks outside success stages', () => {
  const funnel = summarizeTestCenterFunnel([
    { attemptId: 'a', userId: 1, action: 'started' }, { attemptId: 'a', userId: 1, action: 'started' },
    { attemptId: 'b', userId: 1, action: 'started' }, { attemptId: 'a', userId: 1, action: 'saved' },
    { attemptId: 'a', userId: 1, action: 'submitted' }, { attemptId: 'a', userId: 1, action: 'published' },
    { attemptId: 'b', userId: 1, action: 'deadline_blocked' }, { attemptId: 'b', userId: 1, action: 'deadline_blocked' },
    { attemptId: 'c', userId: 2, action: 'save_conflict' },
  ])
  assert.deepEqual(funnel.sample, { attempts: 2, students: 1 })
  assert.deepEqual(funnel.stages.map(stage => [stage.action, stage.attempts, stage.rate]), [['started', 2, 1], ['saved', 1, .5], ['submitted', 1, .5], ['published', 1, .5]])
  assert.deepEqual(funnel.blocked.map(block => [block.action, block.attempts, block.students]), [['deadline_blocked', 1, 1], ['save_conflict', 1, 1]])
})

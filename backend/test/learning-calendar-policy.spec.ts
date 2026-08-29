import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import {
  LearningCalendarInputError,
  localDateRangeBoundsUtc,
  resolveLearningTimezone,
} from '../src/learning-core/calendar/learning-calendar-policy'
import { LearningCalendarPolicyHandler } from '../src/learning-core/plan/implementation/learning-calendar-policy-handler'
import { LearningPlanHandler } from '../src/learning-core/plan/implementation/learning-plan-handler'
import { InMemoryLearningPlan } from '../src/learning-core/plan/adapters/in-memory/in-memory-learning-plan'
import { LearningCoreError } from '../src/learning-core/public/v1'

test('calendar range converts inclusive Shanghai local dates into a half-open UTC period', () => {
  assert.equal(resolveLearningTimezone(), 'Asia/Shanghai')
  assert.deepEqual(localDateRangeBoundsUtc({
    startDate: '2026-02-28', endDate: '2026-03-01', timezone: 'Asia/Shanghai',
  }), {
    localStart: '2026-02-28',
    localEnd: '2026-03-01',
    periodStart: '2026-02-27T16:00:00.000Z',
    periodEnd: '2026-03-01T16:00:00.000Z',
    localDayCount: 2,
  })
  assert.equal(localDateRangeBoundsUtc({
    startDate: '2024-02-29', endDate: '2024-02-29', timezone: 'Asia/Shanghai',
  }).periodEnd, '2024-02-29T16:00:00.000Z')
  assert.equal(localDateRangeBoundsUtc({
    startDate: '2026-12-31', endDate: '2026-12-31', timezone: 'Asia/Shanghai',
  }).periodEnd, '2026-12-31T16:00:00.000Z')
})

test('calendar range rejects non-canonical dates, inverse ranges, and unknown zones', () => {
  for (const input of [
    { startDate: '2026-02-30', endDate: '2026-02-30', timezone: 'Asia/Shanghai' },
    { startDate: '2026-2-03', endDate: '2026-02-03', timezone: 'Asia/Shanghai' },
    { startDate: '2026-02-03T00:00:00Z', endDate: '2026-02-03', timezone: 'Asia/Shanghai' },
    { startDate: ' 2026-02-03', endDate: '2026-02-03', timezone: 'Asia/Shanghai' },
    { startDate: '2026-02-04', endDate: '2026-02-03', timezone: 'Asia/Shanghai' },
    { startDate: '2026-02-03', endDate: '2026-02-03', timezone: 'Mars/Olympus_Mons' },
  ]) {
    assert.throws(() => localDateRangeBoundsUtc(input), LearningCalendarInputError)
  }
})

test('calendar range uses each DST local midnight rather than a fixed 24-hour duration', () => {
  const spring = localDateRangeBoundsUtc({
    startDate: '2026-03-08', endDate: '2026-03-08', timezone: 'America/New_York',
  })
  assert.equal(spring.periodStart, '2026-03-08T05:00:00.000Z')
  assert.equal(spring.periodEnd, '2026-03-09T04:00:00.000Z')
  assert.equal(Date.parse(spring.periodEnd) - Date.parse(spring.periodStart), 23 * 60 * 60 * 1000)

  const autumn = localDateRangeBoundsUtc({
    startDate: '2026-11-01', endDate: '2026-11-01', timezone: 'America/New_York',
  })
  assert.equal(autumn.periodStart, '2026-11-01T04:00:00.000Z')
  assert.equal(autumn.periodEnd, '2026-11-02T05:00:00.000Z')
  assert.equal(Date.parse(autumn.periodEnd) - Date.parse(autumn.periodStart), 25 * 60 * 60 * 1000)
})

test('calendar range rejects an IANA local date skipped in its entirety', () => {
  assert.throws(() => localDateRangeBoundsUtc({
    startDate: '2011-12-30', endDate: '2011-12-30', timezone: 'Pacific/Apia',
  }), LearningCalendarInputError)
})

test('public calendar policy returns the stable range DTO and maps invalid command input', async () => {
  const policy = new LearningCalendarPolicyHandler({ readCalendarRevision: async () => 7 })
  assert.deepEqual(await policy.range({ startDate: '2026-08-28', endDate: '2026-08-29' }), {
    timezone: 'Asia/Shanghai',
    localStart: '2026-08-28',
    localEnd: '2026-08-29',
    periodStart: '2026-08-27T16:00:00.000Z',
    periodEnd: '2026-08-29T16:00:00.000Z',
    localDayCount: 2,
    policyVersion: 1,
  })
  await assert.rejects(
    policy.range({ startDate: '2026-02-30', endDate: '2026-02-30' }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
  )
})

test('calendar month uses the injected server clock and accepts only current plus the prior 24 months', async () => {
  const policy = new LearningCalendarPolicyHandler(
    { readCalendarRevision: async () => 1 },
    { now: () => new Date('2026-08-29T03:00:00.000Z') },
  )
  const current = await policy.month({ yearMonth: '2026-08' })
  assert.equal(current.localDates.length, 31)
  assert.equal(current.localDates[0], '2026-08-01')
  assert.equal((await policy.month({ yearMonth: '2024-08' })).localEnd, '2024-08-31')
  for (const yearMonth of ['2026-09', '2024-07']) {
    await assert.rejects(policy.month({ yearMonth }), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command')
  }
})

test('both LearningPlan implementations delegate range to the neutral policy and preserve invalid_command', async () => {
  const input = { startDate: '2026-08-28', endDate: '2026-08-29' }
  const expected = await new LearningCalendarPolicyHandler({ readCalendarRevision: async () => 1 }).range(input)
  const handler = new LearningPlanHandler({ readCalendarRevision: async () => 1 } as any, [])
  const inMemory = new InMemoryLearningPlan()
  assert.deepEqual(await handler.range(input), expected)
  assert.deepEqual(await inMemory.range(input), expected)
  for (const plan of [handler, inMemory]) {
    await assert.rejects(
      plan.range({ startDate: '2026-02-30', endDate: '2026-02-30' }),
      (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
    )
  }
})

test('public calendar policy normalizes closed ISO weeks, Gregorian months, and explicit ranges', async () => {
  const policy = new LearningCalendarPolicyHandler(
    { readCalendarRevision: async () => 1 },
    { now: () => new Date('2026-09-01T00:00:00.000Z') },
  )
  assert.deepEqual(await policy.normalizeClosedPeriod({ selector: { type: 'week', anchorDate: '2026-08-26' } }), {
    type: 'week', timezone: 'Asia/Shanghai', timezoneSource: 'system_default',
    localStart: '2026-08-24', localEnd: '2026-08-30',
    periodStart: '2026-08-23T16:00:00.000Z', periodEnd: '2026-08-30T16:00:00.000Z',
    localDayCount: 7, policyVersion: 1,
  })
  for (const anchorDate of ['2026-08-24', '2026-08-30']) {
    assert.deepEqual(
      (await policy.normalizeClosedPeriod({ selector: { type: 'week', anchorDate } })).localStart,
      '2026-08-24',
    )
  }
  assert.deepEqual(
    await policy.normalizeClosedPeriod({ selector: { type: 'week', anchorDate: '2025-12-31' } }),
    {
      type: 'week', timezone: 'Asia/Shanghai', timezoneSource: 'system_default',
      localStart: '2025-12-29', localEnd: '2026-01-04',
      periodStart: '2025-12-28T16:00:00.000Z', periodEnd: '2026-01-04T16:00:00.000Z',
      localDayCount: 7, policyVersion: 1,
    },
  )
  assert.deepEqual(await policy.normalizeClosedPeriod({ selector: { type: 'month', yearMonth: '2024-02' } }), {
    type: 'month', timezone: 'Asia/Shanghai', timezoneSource: 'system_default',
    localStart: '2024-02-01', localEnd: '2024-02-29',
    periodStart: '2024-01-31T16:00:00.000Z', periodEnd: '2024-02-29T16:00:00.000Z',
    localDayCount: 29, policyVersion: 1,
  })
  assert.equal(
    (await policy.normalizeClosedPeriod({ selector: { type: 'month', yearMonth: '2025-12' } })).localEnd,
    '2025-12-31',
  )
  assert.equal(
    (await policy.normalizeClosedPeriod({ selector: { type: 'month', yearMonth: '2026-04' } })).localEnd,
    '2026-04-30',
  )
  assert.deepEqual(await policy.normalizeClosedPeriod({ selector: { type: 'range', startDate: '2026-08-28', endDate: '2026-08-29' } }), {
    type: 'range', timezone: 'Asia/Shanghai', timezoneSource: 'system_default',
    localStart: '2026-08-28', localEnd: '2026-08-29',
    periodStart: '2026-08-27T16:00:00.000Z', periodEnd: '2026-08-29T16:00:00.000Z',
    localDayCount: 2, policyVersion: 1,
  })
})

test('closed periods use only the injected trusted clock and fail closed at the boundary', async () => {
  const before = new LearningCalendarPolicyHandler(
    { readCalendarRevision: async () => 1 },
    { now: () => new Date('2026-08-29T15:59:59.999Z') },
  )
  const atBoundary = new LearningCalendarPolicyHandler(
    { readCalendarRevision: async () => 1 },
    { now: () => new Date('2026-08-29T16:00:00.000Z') },
  )
  const afterBoundary = new LearningCalendarPolicyHandler(
    { readCalendarRevision: async () => 1 },
    { now: () => new Date('2026-08-30T00:00:00.000Z') },
  )
  const selector = { type: 'range' as const, startDate: '2026-08-28', endDate: '2026-08-29' }
  await assert.rejects(before.normalizeClosedPeriod({ selector }), { code: 'invalid_command' })
  assert.equal((await atBoundary.normalizeClosedPeriod({ selector })).periodEnd, '2026-08-29T16:00:00.000Z')
  assert.equal((await afterBoundary.normalizeClosedPeriod({ selector })).localEnd, '2026-08-29')
  await assert.rejects(
    new LearningCalendarPolicyHandler({ readCalendarRevision: async () => 1 }, {} as any)
      .normalizeClosedPeriod({ selector }),
    { code: 'dependency_unavailable' },
  )
  await assert.rejects(
    atBoundary.normalizeClosedPeriod({ selector: { type: 'month', yearMonth: '2026-09' } }),
    { code: 'invalid_command' },
  )
  for (const currentSelector of [
    { type: 'week' as const, anchorDate: '2026-09-01' },
    { type: 'month' as const, yearMonth: '2026-09' },
  ]) {
    await assert.rejects(policyAt('2026-09-01T00:00:00.000Z').normalizeClosedPeriod({ selector: currentSelector }), { code: 'invalid_command' })
  }
  await assert.rejects(
    new LearningCalendarPolicyHandler({ readCalendarRevision: async () => 1 }, { now: () => new Date('invalid') })
      .normalizeClosedPeriod({ selector }),
    { code: 'dependency_unavailable' },
  )
})

test('next closed period returns null when the next natural period is not closed', async () => {
  const policy = new LearningCalendarPolicyHandler(
    { readCalendarRevision: async () => 1 },
    { now: () => new Date('2026-08-29T00:00:00.000Z') },
  )
  assert.equal(await policy.nextClosedPeriod({ type: 'week', after: '2026-08-24T16:00:00.000Z' }), null)
})

test('closed period rejects malformed selectors while Plan implementations delegate the same result', async () => {
  const policy = new LearningCalendarPolicyHandler(
    { readCalendarRevision: async () => 1 },
    { now: () => new Date('2026-09-01T00:00:00.000Z') },
  )
  for (const selector of [
    { type: 'month', yearMonth: '2024-2' },
    { type: 'month', yearMonth: '2024-13' },
    { type: 'month', yearMonth: 'year-month' },
    { type: 'month', yearMonth: '2024-02', extra: true },
    { type: 'week', anchorDate: '2026-02-30' },
    { type: 'range', startDate: '2026-08-30', endDate: '2026-08-29' },
    { type: 'week', anchorDate: '2026-08-26', extra: true },
  ]) {
    await assert.rejects(policy.normalizeClosedPeriod({ selector } as any), { code: 'invalid_command' })
  }
  const handler = new LearningPlanHandler({ readCalendarRevision: async () => 1 } as any, [])
  const inMemory = new InMemoryLearningPlan()
  for (const selector of [
    { type: 'week' as const, anchorDate: '2026-08-12' },
    { type: 'month' as const, yearMonth: '2026-07' },
    { type: 'range' as const, startDate: '2026-08-01', endDate: '2026-08-02' },
  ]) {
    const expected = await handler.normalizeClosedPeriod({ selector })
    assert.deepEqual(await inMemory.normalizeClosedPeriod({ selector }), expected)
  }
})

function policyAt(now: string): LearningCalendarPolicyHandler {
  return new LearningCalendarPolicyHandler(
    { readCalendarRevision: async () => 1 },
    { now: () => new Date(now) },
  )
}

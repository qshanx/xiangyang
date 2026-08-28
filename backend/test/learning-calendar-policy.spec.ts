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

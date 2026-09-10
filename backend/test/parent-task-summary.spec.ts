import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
process.env.JWT_SECRET ??= 'parent-task-summary-test-secret'

import { LearningCoreError, type LearningAccess } from '../src/learning-core/public/v1'
import type {
  ParentTaskCalendarReader,
  ParentTaskCalendarDayFact,
  ParentTaskCalendarMonthFact,
  ParentTaskCurrentFact,
  ParentTaskReminderFact,
  ParentTaskSummaryReminderReader,
  ParentTaskSummaryTaskReader,
} from '../src/learning-core/public/v1'
import type { LearningCalendarPolicy } from '../src/learning-core/plan/public/v1'
import { ParentTaskSummaryHandler } from '../src/learning-core/parent-task-summary/implementation/parent-task-summary-handler'
import { ParentTaskSummaryTokenCodec } from '../src/learning-core/parent-task-summary/implementation/parent-task-summary-token-codec'

const context = { requestId: 'request-53', correlationId: 'correlation-53', occurredAt: '2026-08-28T08:00:00.000Z' }
const reminder: ParentTaskReminderFact = { taskRef: 'daily-task:10', sentAt: '2026-08-28T07:00:00.000Z' }
const task: ParentTaskCurrentFact = { taskRef: 'daily-task:10', taskType: 'practice', status: 'pending', plannedAt: '2026-08-28T00:00:00.000Z', dueAt: null }

function allowAccess(): LearningAccess {
  return { authorize: async query => ({ decision: 'allow', reason: 'guardian_binding', accessMode: 'guardian_binding', capability: query.capability, parentRef: query.actor.actorId, learnerRef: query.learnerRef, projectionScope: 'guardian_summary', auditRef: 'audit:53' }), listAuthorizedLearners: async () => ({ learners: [], auditRef: 'audit:53' }), listAuthorizedClasses: async () => ({ classes: [], auditRef: 'audit:53' }), listBoundLearners: async () => ({ learners: [], auditRef: 'audit:53' }), listGuardianRelationManagement: async () => { throw new Error('not used') }, unbindGuardianRelation: async () => { throw new Error('not used') }, changeRelation: async () => { throw new Error('not used') } }
}

function reader(rows: ParentTaskReminderFact[] = [reminder]) {
  let listCalls = 0
  let findCalls = 0
  let lastList: any
  const value: ParentTaskSummaryReminderReader = {
    listForLearner: async input => { listCalls += 1; lastList = input; return rows },
    findForLearnerTask: async input => { findCalls += 1; return rows.find(row => row.taskRef === input.taskRef) ?? null },
  }
  return { value, counts: () => ({ listCalls, findCalls, lastList }) }
}

function taskReader(result: ParentTaskCurrentFact | null = task) {
  let calls = 0
  const value: ParentTaskSummaryTaskReader = { findForLearnerTask: async input => {
    calls += 1
    return result === null ? null : { ...result, taskRef: input.taskRef }
  } }
  return { value, calls: () => calls }
}

function handler(access = allowAccess(), reminders = reader(), tasks = taskReader()) {
  return { handler: new ParentTaskSummaryHandler(access, reminders.value, tasks.value, new ParentTaskSummaryTokenCodec('issue-53-test-secret')), reminders, tasks }
}

test('two authorized parents receive the same safe summary without reminder ownership fields', async () => {
  const fixture = handler()
  const first = await fixture.handler.list({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', context })
  const second = await fixture.handler.list({ actor: { actorId: 'parent:2', role: 'parent' }, learnerRef: 'student:8', context })
  assert.deepEqual(first.items.map(item => ({ safeTitle: item.safeTitle, lastReminderAt: item.lastReminderAt })), [{ safeTitle: '练习任务', lastReminderAt: reminder.sentAt }])
  assert.deepEqual(second.items.map(item => ({ safeTitle: item.safeTitle, lastReminderAt: item.lastReminderAt })), [{ safeTitle: '练习任务', lastReminderAt: reminder.sentAt }])
  assert.equal(JSON.stringify(first).includes('daily-task:'), false)
  assert.equal(JSON.stringify(first).includes('parentId'), false)
  const firstDetail = await fixture.handler.read({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', destination: first.items[0].destination, context })
  const secondDetail = await fixture.handler.read({ actor: { actorId: 'parent:2', role: 'parent' }, learnerRef: 'student:8', destination: second.items[0].destination, context })
  assert.deepEqual(
    { ...firstDetail, destination: { kind: firstDetail.destination.kind } },
    { ...secondDetail, destination: { kind: secondDetail.destination.kind } },
  )
})

test('owner and HTTP adapter keep the Prisma and Intervention implementation boundary closed', () => {
  for (const relative of [
    'src/learning-core/parent-task-summary/implementation/parent-task-summary-handler.ts',
    'src/parent/parent-task-summary.controller.ts',
  ]) {
    const source = readFileSync(join(process.cwd(), relative), 'utf8')
    assert.doesNotMatch(source, /@prisma\/client|learning-core\/intervention\/(implementation|adapters)|Prisma\w*|LearningReminder/)
  }
})

test('deny is audited by LearningAccess and reads no reminder or task source', async () => {
  const access = { ...allowAccess(), authorize: async (query: any) => ({ decision: 'deny', reason: 'not_authorized', capability: query.capability, learnerRef: query.learnerRef, auditRef: 'audit:deny' }) } as LearningAccess
  const fixture = handler(access)
  await assert.rejects(() => fixture.handler.list({ actor: { actorId: 'parent:9', role: 'parent' }, learnerRef: 'student:8', context }), errorCode('not_found'))
  assert.deepEqual(fixture.reminders.counts(), { listCalls: 0, findCalls: 0, lastList: undefined })
  assert.equal(fixture.tasks.calls(), 0)
})

test('AEAD tokens reject tampering and a token bound to another parent before any source read', async () => {
  const fixture = handler()
  const listed = await fixture.handler.list({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', context })
  const ref = listed.items[0].destination.ref
  assert.equal(ref.includes('daily-task:10'), false)
  await assert.rejects(() => fixture.handler.read({ actor: { actorId: 'parent:2', role: 'parent' }, learnerRef: 'student:8', destination: listed.items[0].destination, context }), errorCode('invalid_command'))
  await assert.rejects(() => fixture.handler.read({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', destination: { kind: 'parent_task_summary', ref: `${ref}x` }, context }), errorCode('invalid_command'))
  assert.deepEqual(fixture.reminders.counts(), { listCalls: 1, findCalls: 0, lastList: fixture.reminders.counts().lastList })
  assert.equal(fixture.tasks.calls(), 1)
})

test('opaque tokens fail closed across learner role version time and numeric contexts', async () => {
  const codec = new ParentTaskSummaryTokenCodec('issue-53-test-secret')
  const binding = { actorId: 'parent:1' as const, role: 'parent' as const, learnerRef: 'student:8' as const, view: 'parent_task_summary' as const }
  const destination = codec.destination(binding, 'daily-task:10')
  for (const differentBinding of [
    { ...binding, learnerRef: 'student:9' as const },
    { ...binding, role: 'student' as any },
    { ...binding, view: 'other_view' as any },
  ]) assert.throws(() => codec.openDestination(destination, differentBinding), errorCode('invalid_command'))
  assert.throws(() => new ParentTaskSummaryTokenCodec('rotated-token-secret').openDestination(destination, binding), errorCode('invalid_command'))
  for (const cursor of [
    codec.cursor(binding, { asOf: 'bad-time', lastSentAt: reminder.sentAt, lastDailyTaskId: 10 }),
    codec.cursor(binding, { asOf: context.occurredAt, lastSentAt: reminder.sentAt, lastDailyTaskId: 0 }),
  ]) assert.throws(() => codec.openCursor(cursor, binding), errorCode('invalid_command'))
})

test('runtime cursor and revoked next page fail before every reminder or task source read', async () => {
  const fixture = handler()
  for (const cursor of [['pts1.a'], { ref: 'pts1.a' }, ''] as any[]) {
    await assert.rejects(() => fixture.handler.list({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', cursor, context } as any), errorCode('invalid_command'))
  }
  assert.equal(fixture.reminders.counts().listCalls, 0)
  assert.equal(fixture.tasks.calls(), 0)
  const cursor = new ParentTaskSummaryTokenCodec('issue-53-test-secret').cursor(
    { actorId: 'parent:1', role: 'parent', learnerRef: 'student:8', view: 'parent_task_summary' },
    { asOf: context.occurredAt, lastSentAt: reminder.sentAt, lastDailyTaskId: 10 },
  )
  const denied = handler({ ...allowAccess(), authorize: async query => ({ decision: 'deny', reason: 'not_authorized', capability: query.capability, learnerRef: query.learnerRef, auditRef: 'audit:revoked' }) } as LearningAccess)
  await assert.rejects(() => denied.handler.list({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', cursor, context }), errorCode('not_found'))
  assert.equal(denied.reminders.counts().listCalls, 0)
  assert.equal(denied.tasks.calls(), 0)
})

test('detail proves reminder source before task reader and fails closed for missing task', async () => {
  const noSource = handler(allowAccess(), reader([]))
  const codec = new ParentTaskSummaryTokenCodec('issue-53-test-secret')
  const destination = { kind: 'parent_task_summary' as const, ref: codec.destination({ actorId: 'parent:1', role: 'parent', learnerRef: 'student:8', view: 'parent_task_summary' }, 'daily-task:10') }
  await assert.rejects(() => noSource.handler.read({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', destination, context }), errorCode('not_found'))
  assert.equal(noSource.tasks.calls(), 0)
  const missingTask = handler(allowAccess(), reader(), taskReader(null))
  await assert.rejects(() => missingTask.handler.read({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', destination, context }), errorCode('dependency_unavailable'))
})

test('invalid task enum and UTC fields fail closed after the reminder source', async () => {
  const destination = { kind: 'parent_task_summary' as const, ref: new ParentTaskSummaryTokenCodec('issue-53-test-secret').destination({ actorId: 'parent:1', role: 'parent', learnerRef: 'student:8', view: 'parent_task_summary' }, 'daily-task:10') }
  for (const invalid of [
    { ...task, taskType: 'unknown' as any },
    { ...task, plannedAt: '2026-08-28 00:00:00' },
    { ...task, dueAt: '2026-08-28 00:00:00' },
  ]) {
    const fixture = handler(allowAccess(), reader(), taskReader(invalid as ParentTaskCurrentFact))
    await assert.rejects(() => fixture.handler.read({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', destination, context }), errorCode('dependency_unavailable'))
    assert.equal(fixture.reminders.counts().findCalls, 1)
  }
})

test('cursor preserves asOf and numeric tuple tie breaker without raw task reference', async () => {
  const sameSecond = [
    ...Array.from({ length: 20 }, (_, index) => ({ taskRef: `daily-task:${20 - index}` as `daily-task:${number}`, sentAt: '2026-08-28T07:00:00.000Z' })),
  ]
  const fixture = handler(allowAccess(), reader(sameSecond))
  const first = await fixture.handler.list({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', context })
  assert.ok(first.cursor)
  assert.equal(first.cursor?.includes('daily-task:'), false)
  await fixture.handler.list({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', cursor: first.cursor!, context })
  const input = fixture.reminders.counts().lastList
  assert.deepEqual(input.after, { sentAt: '2026-08-28T07:00:00.000Z', dailyTaskId: 1 })
  assert.equal(input.take, 20)
  assert.equal(input.asOf.endsWith('Z'), true)
})

function errorCode(code: string) {
  return (error: unknown) => error instanceof LearningCoreError && error.code === code
}

const calendarRange = async () => ({
  timezone: 'Asia/Shanghai', localStart: '2026-08-28', localEnd: '2026-08-28',
  periodStart: '2026-08-27T16:00:00.000Z', periodEnd: '2026-08-28T16:00:00.000Z',
  localDayCount: 1, policyVersion: 1,
})

test('calendar future uses the policy-owned seven-day window and only exposes pending counts', async () => {
  const policy: LearningCalendarPolicy = { month: async () => { throw new Error('unexpected month call') }, normalizeClosedPeriod: async () => { throw new Error('unexpected closed period call') }, nextClosedPeriod: async () => { throw new Error('unexpected next period call') },
    scope: async () => ({ timezone: 'Asia/Shanghai', todayLocalDate: '2026-12-29', throughLocalDate: '2026-12-29', futureThroughLocalDate: '2027-01-04', earliestLocalDate: '2026-06-01', policyVersion: 1, calendarRevision: 3 }),
    localDate: async () => ({ localDate: '2026-12-29', timezone: 'Asia/Shanghai', dayStartAt: '2026-12-28T16:00:00.000Z' }),
    range: calendarRange,
  }
  const calendar: any = {
    future: async () => ({ days: [{ localDate: '2026-12-29', pending: 1 }], overdue: { pending: 2 } }),
    futureDay: async () => [], futureOverdue: async () => [],
  }
  const fixture: any = new ParentTaskSummaryHandler(allowAccess(), reader([]).value, taskReader().value,
    new ParentTaskSummaryTokenCodec('issue-63-future-secret'), policy, calendar)
  const result = await fixture.calendarFuture({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', context })
  assert.deepEqual(result.days, [
    { localDate: '2026-12-29', pending: 1 },
    { localDate: '2026-12-30', pending: 0 },
    { localDate: '2026-12-31', pending: 0 },
    { localDate: '2027-01-01', pending: 0 },
    { localDate: '2027-01-02', pending: 0 },
    { localDate: '2027-01-03', pending: 0 },
    { localDate: '2027-01-04', pending: 0 },
  ])
  assert.deepEqual(result.overdue, { pending: 2 })
  assert.equal(JSON.stringify(result).includes('daily-task:'), false)
})

test('future scope rechecks Shanghai day, policy and revision before reader access', async () => {
  let reads = 0
  const policy: LearningCalendarPolicy = { month: async () => { throw new Error('unexpected month call') }, normalizeClosedPeriod: async () => { throw new Error('unexpected closed period call') }, nextClosedPeriod: async () => { throw new Error('unexpected next period call') },
    scope: async ({ occurredAt }) => ({ timezone: 'Asia/Shanghai', todayLocalDate: occurredAt < '2026-08-28T16:00:00.000Z' ? '2026-08-28' : '2026-08-29', throughLocalDate: occurredAt < '2026-08-28T16:00:00.000Z' ? '2026-08-28' : '2026-08-29', futureThroughLocalDate: occurredAt < '2026-08-28T16:00:00.000Z' ? '2026-09-03' : '2026-09-04', earliestLocalDate: '2026-02-01', policyVersion: 1, calendarRevision: 3 }),
    localDate: async () => ({ localDate: '2026-08-28', timezone: 'Asia/Shanghai', dayStartAt: '2026-08-27T16:00:00.000Z' }),
    range: calendarRange,
  }
  const calendar: any = { future: async () => ({ days: [], overdue: { pending: 0 } }), futureDay: async () => { reads += 1; return [] }, futureOverdue: async () => [] }
  const fixture: any = new ParentTaskSummaryHandler(allowAccess(), reader([]).value, taskReader().value, new ParentTaskSummaryTokenCodec('issue-63-midnight-secret'), policy, calendar)
  const scope = (await fixture.calendarFuture({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', context })).futureScope
  await assert.rejects(() => fixture.calendarFutureDay({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', localDate: '2026-08-28', futureScope: scope, context: { ...context, occurredAt: '2026-08-28T16:00:00.000Z' } }), errorCode('invalid_state'))
  assert.equal(reads, 0)
})

test('future overdue cursor binds the last localDate across a 50+1 keyset page', async () => {
  const policy: LearningCalendarPolicy = { month: async () => { throw new Error('unexpected month call') }, normalizeClosedPeriod: async () => { throw new Error('unexpected closed period call') }, nextClosedPeriod: async () => { throw new Error('unexpected next period call') },
    scope: async () => ({ timezone: 'Asia/Shanghai', todayLocalDate: '2026-08-28', throughLocalDate: '2026-08-28', futureThroughLocalDate: '2026-09-03', earliestLocalDate: '2026-02-01', policyVersion: 1, calendarRevision: 3 }),
    localDate: async () => ({ localDate: '2026-08-28', timezone: 'Asia/Shanghai', dayStartAt: '2026-08-27T16:00:00.000Z' }),
    range: calendarRange,
  }
  const rows = Array.from({ length: 51 }, (_, index) => ({ taskRef: `daily-task:${index + 1}` as `daily-task:${number}`, localDate: index < 50 ? '2026-08-26' : '2026-08-27', taskType: 'daily' as const, status: 'pending' as const, plannedAt: '2026-08-26T00:00:00.000Z', dueAt: null, sort: { plannedAt: '2026-08-26T00:00:00.000Z', taskId: index + 1 } }))
  const seen: any[] = []
  const calendar: any = { future: async () => ({ days: [], overdue: { pending: 51 } }), futureDay: async () => [], futureOverdue: async (input: any) => { seen.push(input); return rows } }
  const fixture: any = new ParentTaskSummaryHandler(allowAccess(), reader([]).value, taskReader().value, new ParentTaskSummaryTokenCodec('issue-63-overdue-secret'), policy, calendar)
  const scope = (await fixture.calendarFuture({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', context })).futureScope
  const page = await fixture.calendarFutureOverdue({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', futureScope: scope, context })
  assert.equal(page.items.length, 50)
  assert.equal(page.items[0].localDate, '2026-08-26')
  assert.ok(page.nextCursor)
  await fixture.calendarFutureOverdue({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', futureScope: scope, cursor: page.nextCursor, context })
  assert.deepEqual(seen[1].after, { localDate: '2026-08-26', plannedAt: '2026-08-26T00:00:00.000Z', taskId: 50 })
})

test('future authorization accepts shared_self and guardian_binding, but deny or revocation reads no calendar source', async () => {
  const policy: LearningCalendarPolicy = { month: async () => { throw new Error('unexpected month call') }, normalizeClosedPeriod: async () => { throw new Error('unexpected closed period call') }, nextClosedPeriod: async () => { throw new Error('unexpected next period call') }, scope: async () => ({ timezone: 'Asia/Shanghai', todayLocalDate: '2026-08-28', throughLocalDate: '2026-08-28', futureThroughLocalDate: '2026-09-03', earliestLocalDate: '2026-02-01', policyVersion: 1, calendarRevision: 3 }), localDate: async () => ({ localDate: '2026-08-28', timezone: 'Asia/Shanghai', dayStartAt: '2026-08-27T16:00:00.000Z' }), range: calendarRange }
  let mode: 'shared_self' | 'guardian_binding' | 'deny' = 'shared_self'; let future = 0; let day = 0; let overdue = 0
  const access = { ...allowAccess(), authorize: async (query: any) => mode === 'deny' ? ({ decision: 'deny', reason: 'not_authorized', capability: query.capability, learnerRef: query.learnerRef, auditRef: 'audit:deny' }) : ({ decision: 'allow', reason: mode, accessMode: mode, capability: query.capability, parentRef: query.actor.actorId, learnerRef: query.learnerRef, projectionScope: 'guardian_summary', auditRef: 'audit:allow' }) } as LearningAccess
  const rows = Array.from({ length: 51 }, (_, index) => ({ taskRef: `daily-task:${index + 1}` as `daily-task:${number}`, localDate: '2026-08-28', taskType: 'daily' as const, status: 'pending' as const, plannedAt: '2026-08-28T00:00:00.000Z', dueAt: null, sort: { plannedAt: '2026-08-28T00:00:00.000Z', taskId: index + 1 } }))
  const calendar: any = { future: async () => { future += 1; return { days: [], overdue: { pending: 0 } } }, futureDay: async () => { day += 1; return rows }, futureOverdue: async () => { overdue += 1; return [] } }
  const fixture: any = new ParentTaskSummaryHandler(access, reader([]).value, taskReader().value, new ParentTaskSummaryTokenCodec('issue-63-access-secret'), policy, calendar)
  const shared = await fixture.calendarFuture({ actor: { actorId: 'parent:8', role: 'parent' }, learnerRef: 'student:8', context })
  assert.equal(future, 1)
  mode = 'guardian_binding'
  const guardian = await fixture.calendarFuture({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', context })
  assert.equal(future, 2)
  const page = await fixture.calendarFutureDay({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', localDate: '2026-08-28', futureScope: guardian.futureScope, context })
  assert.equal(day, 1)
  mode = 'deny'
  await assert.rejects(() => fixture.calendarFutureDay({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', localDate: '2026-08-28', futureScope: guardian.futureScope, cursor: page.nextCursor, context }), errorCode('not_found'))
  await assert.rejects(() => fixture.calendarFutureOverdue({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', futureScope: guardian.futureScope, context }), errorCode('not_found'))
  await assert.rejects(() => fixture.calendarFuture({ actor: { actorId: 'parent:8', role: 'parent' }, learnerRef: 'student:8', context }), errorCode('not_found'))
  assert.deepEqual({ future, day, overdue }, { future: 2, day: 1, overdue: 0 })
  assert.ok(shared.futureScope)
})

test('future DTO is pending-only and rejects a completed fact before exposing it', async () => {
  const publicContract = readFileSync(join(process.cwd(), 'src/learning-core/parent-task-summary/public/v1/parent-task-summary.interface.ts'), 'utf8')
  assert.match(publicContract, /export type ParentTaskCalendarFutureItem = \{[\s\S]*?status: 'pending'/)
  assert.doesNotMatch(publicContract, /ParentTaskCalendarFuturePage = \{ items: ParentTaskCalendarItem\[\]/)
  const policy: LearningCalendarPolicy = { month: async () => { throw new Error('unexpected month call') }, normalizeClosedPeriod: async () => { throw new Error('unexpected closed period call') }, nextClosedPeriod: async () => { throw new Error('unexpected next period call') }, scope: async () => ({ timezone: 'Asia/Shanghai', todayLocalDate: '2026-08-28', throughLocalDate: '2026-08-28', futureThroughLocalDate: '2026-09-03', earliestLocalDate: '2026-02-01', policyVersion: 1, calendarRevision: 3 }), localDate: async () => ({ localDate: '2026-08-28', timezone: 'Asia/Shanghai', dayStartAt: '2026-08-27T16:00:00.000Z' }), range: calendarRange }
  const calendar: any = { future: async () => ({ days: [], overdue: { pending: 0 } }), futureDay: async () => [{ taskRef: 'daily-task:1', localDate: '2026-08-28', taskType: 'daily', status: 'completed', plannedAt: '2026-08-28T00:00:00.000Z', dueAt: null, sort: { plannedAt: '2026-08-28T00:00:00.000Z', taskId: 1 } }], futureOverdue: async () => [] }
  const fixture: any = new ParentTaskSummaryHandler(allowAccess(), reader([]).value, taskReader().value, new ParentTaskSummaryTokenCodec('issue-63-dto-secret'), policy, calendar)
  const scope = (await fixture.calendarFuture({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', context })).futureScope
  await assert.rejects(() => fixture.calendarFutureDay({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', localDate: '2026-08-28', futureScope: scope, context }), errorCode('dependency_unavailable'))
})

test('future scope and cursor reject replay, tamper, expiry, and changed policy before a reader call', async () => {
  let current = { timezone: 'Asia/Shanghai', todayLocalDate: '2026-08-28', throughLocalDate: '2026-08-28', futureThroughLocalDate: '2026-09-03', earliestLocalDate: '2026-02-01', policyVersion: 1, calendarRevision: 3 }
  const policy: LearningCalendarPolicy = { month: async () => { throw new Error('unexpected month call') }, normalizeClosedPeriod: async () => { throw new Error('unexpected closed period call') }, nextClosedPeriod: async () => { throw new Error('unexpected next period call') }, scope: async () => current, localDate: async () => ({ localDate: current.todayLocalDate, timezone: current.timezone, dayStartAt: '2026-08-27T16:00:00.000Z' }), range: calendarRange }
  let dayReads = 0; let overdueReads = 0
  const rows = Array.from({ length: 51 }, (_, index) => ({ taskRef: `daily-task:${index + 1}` as `daily-task:${number}`, localDate: '2026-08-28', taskType: 'daily' as const, status: 'pending' as const, plannedAt: '2026-08-28T00:00:00.000Z', dueAt: null, sort: { plannedAt: '2026-08-28T00:00:00.000Z', taskId: index + 1 } }))
  const calendar: any = { future: async () => ({ days: [], overdue: { pending: 0 } }), futureDay: async () => { dayReads += 1; return rows }, futureOverdue: async () => { overdueReads += 1; return [] } }
  let now = new Date('2026-08-28T08:00:00.000Z')
  const fixture: any = new ParentTaskSummaryHandler(allowAccess(), reader([]).value, taskReader().value, new ParentTaskSummaryTokenCodec('issue-63-replay-secret', () => now), policy, calendar)
  const base = { actor: { actorId: 'parent:1' as const, role: 'parent' as const }, learnerRef: 'student:8' as const, context }
  const scope = (await fixture.calendarFuture(base)).futureScope
  const page = await fixture.calendarFutureDay({ ...base, localDate: '2026-08-28', futureScope: scope })
  const cursor = page.nextCursor!
  for (const replay of [
    () => fixture.calendarFutureDay({ ...base, actor: { actorId: 'parent:2', role: 'parent' }, localDate: '2026-08-28', futureScope: scope }),
    () => fixture.calendarFutureDay({ ...base, learnerRef: 'student:9', localDate: '2026-08-28', futureScope: scope }),
    () => fixture.calendarFutureOverdue({ ...base, futureScope: scope, cursor }),
    () => fixture.calendarFutureDay({ ...base, localDate: '2026-08-29', futureScope: scope, cursor }),
    () => fixture.calendarFutureDay({ ...base, localDate: '2026-08-28', futureScope: scope, cursor: `${cursor}x` }),
  ]) await assert.rejects(replay, errorCode('invalid_command'))
  assert.deepEqual({ dayReads, overdueReads }, { dayReads: 1, overdueReads: 0 })
  for (const change of [
    { policyVersion: 2 }, { timezone: 'UTC' }, { calendarRevision: 4 }, { todayLocalDate: '2026-08-29', futureThroughLocalDate: '2026-09-04' },
  ]) {
    current = { ...current, ...change }
    await assert.rejects(() => fixture.calendarFutureDay({ ...base, localDate: '2026-08-28', futureScope: scope }), errorCode('invalid_state'))
    current = { timezone: 'Asia/Shanghai', todayLocalDate: '2026-08-28', throughLocalDate: '2026-08-28', futureThroughLocalDate: '2026-09-03', earliestLocalDate: '2026-02-01', policyVersion: 1, calendarRevision: 3 }
  }
  assert.deepEqual({ dayReads, overdueReads }, { dayReads: 1, overdueReads: 0 })
  now = new Date('2026-08-28T08:16:00.000Z')
  await assert.rejects(() => fixture.calendarFutureDay({ ...base, localDate: '2026-08-28', futureScope: scope }), errorCode('invalid_command'))
  assert.deepEqual({ dayReads, overdueReads }, { dayReads: 1, overdueReads: 0 })
})

test('calendar month and day expose only canonical scheduled facts without reminder dependence', async () => {
  const policy: LearningCalendarPolicy = { month: async () => { throw new Error('unexpected month call') }, normalizeClosedPeriod: async () => { throw new Error('unexpected closed period call') }, nextClosedPeriod: async () => { throw new Error('unexpected next period call') },
    scope: async () => ({ timezone: 'Asia/Shanghai', todayLocalDate: '2026-08-28', throughLocalDate: '2026-08-28', earliestLocalDate: '2026-02-01', policyVersion: 1, calendarRevision: 3 }),
    localDate: async () => ({ localDate: '2026-08-28', timezone: 'Asia/Shanghai', dayStartAt: '2026-08-27T16:00:00.000Z' }),
    range: calendarRange,
  }
  const months: ParentTaskCalendarMonthFact[] = [
    { localDate: '2026-08-02', planned: 2, completed: 1, pending: 1, skipped: 0 },
  ]
  const days: ParentTaskCalendarDayFact[] = [
    { taskRef: 'daily-task:10', localDate: '2026-08-02', taskType: 'practice', status: 'completed', plannedAt: '2026-08-02T00:00:00.000Z', dueAt: null, sort: { plannedAt: '2026-08-02T00:00:00.000Z', taskId: 10 } },
  ]
  const calendars: ParentTaskCalendarReader = {
    month: async () => months,
    day: async () => days,
    future: async () => ({ days: [], overdue: { pending: 0 } }), futureDay: async () => [], futureOverdue: async () => [],
  }
  const fixture = new ParentTaskSummaryHandler(allowAccess(), reader([]).value, taskReader().value,
    new ParentTaskSummaryTokenCodec('issue-57-test-secret'), policy, calendars)
  const month = await fixture.calendarMonth({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', month: '2026-08', context })
  assert.deepEqual(month.days, months)
  assert.equal(JSON.stringify(month).includes('daily-task:'), false)
  const detail = await fixture.calendarDay({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', localDate: '2026-08-02', calendarScope: month.calendarScope, context })
  assert.deepEqual(detail.items, [{ safeTitle: '练习任务', taskType: 'practice', status: 'completed', plannedAt: '2026-08-02T00:00:00.000Z' }])
  assert.equal(detail.nextCursor, null)
  days[0] = { ...days[0], taskType: 'unknown' as any }
  await assert.rejects(() => fixture.calendarDay({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', localDate: '2026-08-02', calendarScope: month.calendarScope, context }), errorCode('dependency_unavailable'))
})

test('calendar scope and cursor expire before a calendar source read', async () => {
  let now = new Date('2026-08-28T08:00:00.000Z')
  const policy: LearningCalendarPolicy = { month: async () => { throw new Error('unexpected month call') }, normalizeClosedPeriod: async () => { throw new Error('unexpected closed period call') }, nextClosedPeriod: async () => { throw new Error('unexpected next period call') },
    scope: async () => ({ timezone: 'Asia/Shanghai', todayLocalDate: '2026-08-28', throughLocalDate: '2026-08-28', earliestLocalDate: '2026-02-01', policyVersion: 1, calendarRevision: 3 }),
    localDate: async () => ({ localDate: '2026-08-28', timezone: 'Asia/Shanghai', dayStartAt: '2026-08-27T16:00:00.000Z' }),
    range: calendarRange,
  }
  let monthReads = 0; let dayReads = 0
  const calendars: ParentTaskCalendarReader = {
    month: async () => { monthReads += 1; return [{ localDate: '2026-08-02', planned: 1, completed: 1, pending: 0, skipped: 0 }] },
    day: async () => { dayReads += 1; return [] },
    future: async () => ({ days: [], overdue: { pending: 0 } }), futureDay: async () => [], futureOverdue: async () => [],
  }
  const codec = new ParentTaskSummaryTokenCodec('issue-57-expiry-secret', () => now)
  const fixture = new ParentTaskSummaryHandler(allowAccess(), reader([]).value, taskReader().value, codec, policy, calendars)
  const scope = (await fixture.calendarMonth({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', month: '2026-08', context })).calendarScope
  const cursor = codec.calendarCursor({ actorId: 'parent:1', role: 'parent', learnerRef: 'student:8' }, { month: '2026-08', localDate: '2026-08-02', throughLocalDate: '2026-08-28', timezone: 'Asia/Shanghai', policyVersion: 1, calendarRevision: 3, asOf: context.occurredAt, plannedAt: '2026-08-02T00:00:00.000Z', taskId: 10 })
  now = new Date('2026-08-28T08:16:00.000Z')
  await assert.rejects(() => fixture.calendarDay({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', localDate: '2026-08-02', calendarScope: scope, context }), errorCode('invalid_command'))
  assert.throws(() => codec.openCalendarCursor(cursor, { actorId: 'parent:1', role: 'parent', learnerRef: 'student:8' }), errorCode('invalid_command'))
  assert.equal(dayReads, 0)
  assert.equal(monthReads, 1)
})

test('calendar day rejects a Gregorian-invalid or absent day before its day source', async () => {
  const policy: LearningCalendarPolicy = { month: async () => { throw new Error('unexpected month call') }, normalizeClosedPeriod: async () => { throw new Error('unexpected closed period call') }, nextClosedPeriod: async () => { throw new Error('unexpected next period call') },
    scope: async () => ({ timezone: 'Asia/Shanghai', todayLocalDate: '2026-08-28', throughLocalDate: '2026-08-28', earliestLocalDate: '2026-02-01', policyVersion: 1, calendarRevision: 3 }),
    localDate: async () => ({ localDate: '2026-08-28', timezone: 'Asia/Shanghai', dayStartAt: '2026-08-27T16:00:00.000Z' }),
    range: calendarRange,
  }
  let dayReads = 0
  const calendars: ParentTaskCalendarReader = { month: async () => [], day: async () => { dayReads += 1; return [] }, future: async () => ({ days: [], overdue: { pending: 0 } }), futureDay: async () => [], futureOverdue: async () => [] }
  const fixture = new ParentTaskSummaryHandler(allowAccess(), reader([]).value, taskReader().value, new ParentTaskSummaryTokenCodec('issue-57-day-secret'), policy, calendars)
  const scope = new ParentTaskSummaryTokenCodec('issue-57-day-secret').calendarScope({ actorId: 'parent:1', role: 'parent', learnerRef: 'student:8' }, { month: '2026-08', throughLocalDate: '2026-08-28', timezone: 'Asia/Shanghai', policyVersion: 1, calendarRevision: 3, asOf: context.occurredAt })
  await assert.rejects(() => fixture.calendarDay({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', localDate: '2026-02-30', calendarScope: scope, context }), errorCode('invalid_command'))
  await assert.rejects(() => fixture.calendarDay({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', localDate: '2026-08-02', calendarScope: scope, context }), errorCode('not_found'))
  assert.equal(dayReads, 0)
})

test('calendar scope closes future days before the month or day source', async () => {
  const policy: LearningCalendarPolicy = { month: async () => { throw new Error('unexpected month call') }, normalizeClosedPeriod: async () => { throw new Error('unexpected closed period call') }, nextClosedPeriod: async () => { throw new Error('unexpected next period call') },
    scope: async () => ({ timezone: 'Asia/Shanghai', todayLocalDate: '2026-08-27', throughLocalDate: '2026-08-27', earliestLocalDate: '2026-02-01', policyVersion: 1, calendarRevision: 1 }),
    localDate: async () => ({ localDate: '2026-08-27', timezone: 'Asia/Shanghai', dayStartAt: '2026-08-26T16:00:00.000Z' }),
    range: calendarRange,
  }
  let monthReads = 0; let dayReads = 0
  const calendars: ParentTaskCalendarReader = { month: async () => { monthReads += 1; return [] }, day: async () => { dayReads += 1; return [] }, future: async () => ({ days: [], overdue: { pending: 0 } }), futureDay: async () => [], futureOverdue: async () => [] }
  const fixture = new ParentTaskSummaryHandler(allowAccess(), reader([]).value, taskReader().value, new ParentTaskSummaryTokenCodec('issue-57-future-secret'), policy, calendars)
  const scope = new ParentTaskSummaryTokenCodec('issue-57-future-secret').calendarScope({ actorId: 'parent:1', role: 'parent', learnerRef: 'student:8' }, { month: '2026-08', throughLocalDate: '2026-08-27', timezone: 'Asia/Shanghai', policyVersion: 1, calendarRevision: 1, asOf: context.occurredAt })
  await assert.rejects(() => fixture.calendarDay({ actor: { actorId: 'parent:1', role: 'parent' }, learnerRef: 'student:8', localDate: '2026-08-28', calendarScope: scope, context }), errorCode('invalid_command'))
  assert.equal(monthReads, 0)
  assert.equal(dayReads, 0)
})

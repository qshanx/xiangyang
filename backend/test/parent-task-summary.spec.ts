import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
process.env.JWT_SECRET ??= 'parent-task-summary-test-secret'

import { LearningCoreError, type LearningAccess } from '../src/learning-core/public/v1'
import type {
  ParentTaskCurrentFact,
  ParentTaskReminderFact,
  ParentTaskSummaryReminderReader,
  ParentTaskSummaryTaskReader,
} from '../src/learning-core/public/v1'
import { ParentTaskSummaryHandler } from '../src/learning-core/parent-task-summary/implementation/parent-task-summary-handler'
import { ParentTaskSummaryTokenCodec } from '../src/learning-core/parent-task-summary/implementation/parent-task-summary-token-codec'

const context = { requestId: 'request-53', correlationId: 'correlation-53', occurredAt: '2026-08-28T08:00:00.000Z' }
const reminder: ParentTaskReminderFact = { taskRef: 'daily-task:10', sentAt: '2026-08-28T07:00:00.000Z' }
const task: ParentTaskCurrentFact = { taskRef: 'daily-task:10', taskType: 'practice', status: 'pending', plannedAt: '2026-08-28T00:00:00.000Z', dueAt: null }

function allowAccess(): LearningAccess {
  return { authorize: async query => ({ decision: 'allow', reason: 'guardian_binding', accessMode: 'guardian_binding', capability: query.capability, parentRef: query.actor.actorId, learnerRef: query.learnerRef, projectionScope: 'guardian_summary', auditRef: 'audit:53' }), listAuthorizedLearners: async () => ({ learners: [], auditRef: 'audit:53' }), listBoundLearners: async () => ({ learners: [], auditRef: 'audit:53' }), changeRelation: async () => { throw new Error('not used') } }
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

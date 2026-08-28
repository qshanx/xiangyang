import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HttpException } from '@nestjs/common'
import { LearningCoreError, type LearningAccess, type ParentTaskSummary } from '../src/learning-core/public/v1'
import { ParentTaskSummaryController } from '../src/parent/parent-task-summary.controller'

const access: LearningAccess = {
  authorize: async () => { throw new Error('not used') },
  listAuthorizedLearners: async () => ({ learners: [], auditRef: 'audit:53' }),
  listAuthorizedClasses: async () => ({ classes: [], auditRef: 'audit:53' }),
  listBoundLearners: async () => ({ learners: [], auditRef: 'audit:53' }),
  listGuardianRelationManagement: async () => { throw new Error('not used') },
  unbindGuardianRelation: async () => { throw new Error('not used') },
  changeRelation: async () => { throw new Error('not used') },
}

test('parent task summary HTTP adapter passes only trusted parent actor and maps handler errors', async () => {
  const queries: any[] = []
  const summary: ParentTaskSummary = {
    list: async query => { queries.push(query); return { items: [], cursor: null } },
    read: async () => { throw new LearningCoreError('not_found', '任务摘要不可用') }, calendarMonth: async () => ({ days: [], calendarScope: 'scope' }), calendarDay: async () => ({ items: [], nextCursor: null }), calendarFuture: async () => ({ todayLocalDate: '2026-08-28', throughLocalDate: '2026-09-03', days: [], overdue: { pending: 0 }, futureScope: 'scope' }), calendarFutureDay: async () => ({ items: [], nextCursor: null }), calendarFutureOverdue: async () => ({ items: [], nextCursor: null }),
  }
  const controller = new ParentTaskSummaryController(summary, access)
  assert.deepEqual(await controller.list('8', undefined, { user: { id: 1, activeRole: 'parent' }, headers: { 'x-request-id': 'http-53' } }), { items: [], cursor: null })
  assert.deepEqual(queries[0].actor, { actorId: 'parent:1', role: 'parent' })
  assert.equal(queries[0].learnerRef, 'student:8')
  await assert.rejects(
    () => controller.read('8', 'pts1.x.y.z', { user: { id: 1, activeRole: 'parent' }, headers: {} }),
    (error: unknown) => error instanceof HttpException && error.getStatus() === 404 && (error.getResponse() as any).code === 'not_found',
  )
})

test('invalid child and non-parent request never reaches the parent task summary owner', async () => {
  let calls = 0
  const summary = {
    list: async () => { calls += 1; return { items: [], cursor: null } },
    read: async () => { throw new Error('must not be called') }, calendarMonth: async () => ({ days: [], calendarScope: 'scope' }), calendarDay: async () => ({ items: [], nextCursor: null }), calendarFuture: async () => ({ todayLocalDate: '2026-08-28', throughLocalDate: '2026-09-03', days: [], overdue: { pending: 0 }, futureScope: 'scope' }), calendarFutureDay: async () => ({ items: [], nextCursor: null }), calendarFutureOverdue: async () => ({ items: [], nextCursor: null }),
  } as ParentTaskSummary
  const controller = new ParentTaskSummaryController(summary, access)
  for (const request of [
    () => controller.list('08', undefined, { user: { id: 1, activeRole: 'parent' }, headers: {} }),
    () => controller.list('8', undefined, { user: { id: 1, activeRole: 'student' }, headers: {} }),
  ]) {
    await assert.rejects(request, (error: unknown) => error instanceof HttpException && error.getStatus() === 400)
  }
  assert.equal(calls, 0)
})

test('task summary child selection uses the summary capability rather than a projection capability', async () => {
  let query: any
  const controller = new ParentTaskSummaryController({
    list: async () => ({ items: [], cursor: null }), read: async () => { throw new Error('not used') }, calendarMonth: async () => ({ days: [], calendarScope: 'scope' }), calendarDay: async () => ({ items: [], nextCursor: null }), calendarFuture: async () => ({ todayLocalDate: '2026-08-28', throughLocalDate: '2026-09-03', days: [], overdue: { pending: 0 }, futureScope: 'scope' }), calendarFutureDay: async () => ({ items: [], nextCursor: null }), calendarFutureOverdue: async () => ({ items: [], nextCursor: null }),
  }, { ...access, listBoundLearners: async value => {
    query = value
    return { learners: [{ learnerRef: 'student:8', displayName: '小向', accessMode: 'guardian_binding' }], auditRef: 'audit:53' }
  } })
  assert.deepEqual(await controller.children({ user: { id: 1, activeRole: 'parent' }, headers: {} }), [{ id: 8, name: '小向', accessMode: 'guardian_binding' }])
  assert.equal(query.capability, 'parent_task_summary.read')
})

test('cursor accepts only one non-empty opaque string and rejects array/object before source access', async () => {
  let reads = 0
  const controller = new ParentTaskSummaryController({
    list: async () => { reads += 1; return { items: [], cursor: null } }, read: async () => { throw new Error('not used') }, calendarMonth: async () => ({ days: [], calendarScope: 'scope' }), calendarDay: async () => ({ items: [], nextCursor: null }), calendarFuture: async () => ({ todayLocalDate: '2026-08-28', throughLocalDate: '2026-09-03', days: [], overdue: { pending: 0 }, futureScope: 'scope' }), calendarFutureDay: async () => ({ items: [], nextCursor: null }), calendarFutureOverdue: async () => ({ items: [], nextCursor: null }),
  }, access)
  for (const cursor of ['', ['pts1.a', 'pts1.b'], { cursor: 'pts1.a' }]) {
    await assert.rejects(
      () => (controller as any).list('8', cursor, { user: { id: 1, activeRole: 'parent' }, headers: {} }),
      (error: unknown) => error instanceof HttpException && error.getStatus() === 400 && (error.getResponse() as any).code === 'invalid_command',
    )
  }
  assert.equal(reads, 0)
})

test('calendar HTTP adapter accepts only month/scope/day primitives and forwards no task destination', async () => {
  let monthQuery: any
  const controller = new ParentTaskSummaryController({
    list: async () => ({ items: [], cursor: null }), read: async () => { throw new Error('not used') },
    calendarMonth: async query => { monthQuery = query; return { days: [], calendarScope: 'opaque-scope' } },
    calendarDay: async () => ({ items: [], nextCursor: null }), calendarFuture: async () => ({ todayLocalDate: '2026-08-28', throughLocalDate: '2026-09-03', days: [], overdue: { pending: 0 }, futureScope: 'scope' }), calendarFutureDay: async () => ({ items: [], nextCursor: null }), calendarFutureOverdue: async () => ({ items: [], nextCursor: null }),
  }, access)
  assert.deepEqual(await controller.calendarMonth('8', { month: '2026-08' }, { user: { id: 1, activeRole: 'parent' }, headers: {} }), { days: [], calendarScope: 'opaque-scope' })
  assert.equal(monthQuery.learnerRef, 'student:8')
  await assert.rejects(() => controller.calendarDay('8', '2026-08-02', { calendarScope: ['scope'] }, { user: { id: 1, activeRole: 'parent' }, headers: {} }), (error: unknown) => error instanceof HttpException && error.getStatus() === 400)
  await assert.rejects(() => controller.calendarMonth('8', { month: '2026-08', timezone: 'Asia/Shanghai' }, { user: { id: 1, activeRole: 'parent' }, headers: {} }), (error: unknown) => error instanceof HttpException && error.getStatus() === 400)
  await assert.rejects(() => controller.calendarDay('8', '2026-08-02', { calendarScope: 'scope', limit: '50' }, { user: { id: 1, activeRole: 'parent' }, headers: {} }), (error: unknown) => error instanceof HttpException && error.getStatus() === 400)
})

test('future calendar routes accept only their narrow query contracts', async () => {
  let calls = 0
  const controller = new ParentTaskSummaryController({
    list: async () => ({ items: [], cursor: null }), read: async () => { throw new Error('not used') }, calendarMonth: async () => ({ days: [], calendarScope: 'scope' }), calendarDay: async () => ({ items: [], nextCursor: null }),
    calendarFuture: async () => { calls += 1; return { todayLocalDate: '2026-08-28', throughLocalDate: '2026-09-03', days: [], overdue: { pending: 0 }, futureScope: 'scope' } }, calendarFutureDay: async () => { calls += 1; return { items: [], nextCursor: null } }, calendarFutureOverdue: async () => { calls += 1; return { items: [], nextCursor: null } },
  }, access)
  const req = { user: { id: 1, activeRole: 'parent' }, headers: {} }
  await controller.calendarFuture('8', {}, req)
  await controller.calendarFutureDay('8', '2026-08-28', { futureScope: 'scope' }, req)
  await controller.calendarFutureOverdue('8', { futureScope: 'scope', cursor: 'cursor' }, req)
  for (const invalid of [
    () => controller.calendarFuture('8', { timezone: 'UTC' }, req),
    () => controller.calendarFutureDay('8', '2026-08-28', { futureScope: 'scope', limit: '50' }, req),
    () => controller.calendarFutureOverdue('8', { futureScope: ['scope'] }, req),
  ]) await assert.rejects(invalid, (error: unknown) => error instanceof HttpException && error.getStatus() === 400)
  assert.equal(calls, 3)
})

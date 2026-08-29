import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { ClassTeachingReviewHandler } from '../src/learning-core/periodic-summary/implementation/class-teaching-review-handler'

const now = '2026-08-29T00:00:00.000Z'
const range = {
  type: 'range' as const, timezone: 'Asia/Shanghai', timezoneSource: 'system_default' as const, policyVersion: 1,
  localStart: '2026-08-01', localEnd: '2026-08-02',
  periodStart: '2026-07-31T16:00:00.000Z', periodEnd: '2026-08-02T16:00:00.000Z', localDayCount: 2,
}
const query = {
  actor: { actorId: 'teacher:21', role: 'teacher' as const }, classRef: 'class:5', startDate: '2026-08-01', endDate: '2026-08-02',
  context: { requestId: 'request:class-review', correlationId: 'correlation:class-review', occurredAt: now },
}

test('head teacher can trigger and read the same safe class teaching review snapshot', async () => {
  const accessQueries: unknown[] = []
  const handler = new ClassTeachingReviewHandler(
    { async normalizeClosedPeriod() { return range } },
    {
      async listAuthorizedClasses(input) {
        accessQueries.push(input)
        return { classes: [{ classRef: 'class:5', displayName: '五年级一班', learnerCount: 2, accessScope: { role: 'head_teacher' as const, coverage: 'class_summary' as const } }], auditRef: 'learning-access-audit:5' }
      },
    } as any,
    { async read() { return { rosterCount: 2, coveredLearnerCount: 1, activityCount: 3 } } },
  )
  const triggered = await handler.trigger(query)
  const read = await handler.read(query)
  assert.deepEqual(read, triggered)
  assert.deepEqual(triggered, {
    reviewRef: triggered.reviewRef, classRef: 'class:5', className: '五年级一班', localStart: '2026-08-01', localEnd: '2026-08-02', timezone: 'Asia/Shanghai',
    status: 'completed', rosterCount: 2, coveredLearnerCount: 1, insufficientDataCount: 1, activityCount: 3, accessAuditRef: 'learning-access-audit:5',
  })
  assert.equal(JSON.stringify(triggered).includes('payload'), false)
  assert.equal(accessQueries.length, 2)
})

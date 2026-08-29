import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import {
  PeriodicSummaryParentNotificationReaderHandler,
  type PeriodicSummaryParentNotificationSource,
} from '../src/learning-core/periodic-summary/implementation/periodic-summary-parent-notification-reader'

const context = {
  requestId: 'request:parent-periodic-notification',
  correlationId: 'correlation:parent-periodic-notification',
  occurredAt: '2026-08-29T12:00:00.000Z',
}

test('parent periodic-summary notification reader keeps the latest revision as of the shared high-water mark and returns only safe metadata', async () => {
  const accessQueries: any[] = []
  const sourceQueries: any[] = []
  const source: PeriodicSummaryParentNotificationSource = {
    async listCandidates(input) {
      sourceQueries.push(input)
      return [
        candidate({ summaryRef: 'periodic-learning-summary:week-r1', revision: 1, generatedAt: '2026-08-29T08:00:00.000Z' }),
        candidate({ summaryRef: 'periodic-learning-summary:week-r2', revision: 2, generatedAt: '2026-08-29T10:00:00.000Z' }),
        candidate({ summaryRef: 'periodic-learning-summary:week-future', revision: 3, generatedAt: '2026-08-29T12:30:00.000Z' }),
        candidate({ summaryRef: 'periodic-learning-summary:month-r1', revision: 1, type: 'month', localStart: '2026-07-01', localEnd: '2026-07-31', generatedAt: '2026-08-01T02:00:00.000Z' }),
      ]
    },
  }
  const handler = new PeriodicSummaryParentNotificationReaderHandler({
    async authorize(query: any) {
      accessQueries.push(query)
      return {
        decision: 'allow', reason: 'guardian_binding', accessMode: 'guardian_binding',
        capability: 'periodic_learning_summary.read', parentRef: 'parent:12', learnerRef: 'student:8',
        projectionScope: 'guardian_summary', auditRef: 'audit:periodic-summary:1',
      }
    },
  } as any, source, 's'.repeat(32))

  const result = await handler.list({
    actor: { actorId: 'parent:12', role: 'parent' }, learnerRef: 'student:8',
    asOf: '2026-08-29T12:00:00.000Z', context,
  })

  assert.deepEqual(result, {
    items: [
      {
        sourceIdentity: 'periodic-report-range:8f7282ed2ba00a97a6faa36c3b980ce7',
        title: '自然周学习总结',
        range: { type: 'week', localStart: '2026-08-18', localEnd: '2026-08-24', timezone: 'Asia/Shanghai' },
        occurredAt: '2026-08-29T10:00:00.000Z',
        destination: { kind: 'parent_periodic_report', summaryRef: 'periodic-learning-summary:week-r2' },
      },
      {
        sourceIdentity: 'periodic-report-range:3ca7614b82e48aaac93a41675336d4bd',
        title: '自然月学习总结',
        range: { type: 'month', localStart: '2026-07-01', localEnd: '2026-07-31', timezone: 'Asia/Shanghai' },
        occurredAt: '2026-08-01T02:00:00.000Z',
        destination: { kind: 'parent_periodic_report', summaryRef: 'periodic-learning-summary:month-r1' },
      },
    ],
    nextCursor: null,
  })
  assert.deepEqual(accessQueries, [{
    actor: { actorId: 'parent:12', role: 'parent' }, capability: 'periodic_learning_summary.read',
    learnerRef: 'student:8', context,
  }])
  assert.deepEqual(sourceQueries, [{ learnerRef: 'student:8', asOf: '2026-08-29T12:00:00.000Z' }])
  assert.equal(JSON.stringify(result).includes('payload'), false)
  assert.equal(JSON.stringify(result).includes('evidence'), false)
  assert.equal(JSON.stringify(result).includes('http'), false)
})

test('parent periodic-summary notification reader stops before the immutable source after guardian access is revoked', async () => {
  let sourceCalls = 0
  const handler = new PeriodicSummaryParentNotificationReaderHandler({
    async authorize() {
      return { decision: 'deny', reason: 'not_authorized', capability: 'periodic_learning_summary.read', learnerRef: 'student:8', auditRef: 'audit:deny' }
    },
  } as any, { async listCandidates() { sourceCalls += 1; return [] } }, 's'.repeat(32))

  await assert.rejects(() => handler.list({
    actor: { actorId: 'parent:12', role: 'parent' }, learnerRef: 'student:8',
    asOf: '2026-08-29T12:00:00.000Z', context,
  }), (error: any) => error?.code === 'forbidden')
  assert.equal(sourceCalls, 0)
})

function candidate(overrides: Partial<{
  summaryRef: string
  revision: number
  type: 'stage' | 'week' | 'month'
  localStart: string
  localEnd: string
  timezone: string
  generatedAt: string
}> = {}) {
  return {
    summaryRef: 'periodic-learning-summary:week-r1',
    revision: 1,
    type: 'week' as const,
    localStart: '2026-08-18',
    localEnd: '2026-08-24',
    timezone: 'Asia/Shanghai',
    generatedAt: '2026-08-29T08:00:00.000Z',
    hasGuardianSnapshot: true,
    ...overrides,
  }
}

import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaPeriodicSummaryStore } from '../src/learning-core/periodic-summary/adapters/prisma-periodic-summary-store'
import { PrismaPeriodicLearningSummarySource } from '../src/learning-core/projection/adapters/prisma/prisma-periodic-learning-summary-source'

test('week history asks Prisma for week only and preserves the generated type', async () => {
  let query: any
  const source = new PrismaPeriodicLearningSummarySource({ periodicLearningSummary: {
    findMany: async (input: any) => {
      query = input
      return [{
        id: 9, summaryRef: 'periodic-learning-summary:week-1', type: 'week', revision: 1,
        generatedAt: new Date('2026-08-10T00:00:00.000Z'), localStart: '2026-08-03', localEnd: '2026-08-09', timezone: 'Asia/Shanghai',
        range: { latestRevision: 1 },
        snapshots: [{ audience: 'student', status: 'completed', payload: { status: 'completed', activityCount: 1, activeDateCount: 1, behaviorCounts: { practice_submitted: 1 }, contentRefs: [], knowledgePointRefs: [], activityByLocalDate: { '2026-08-03': 1 } } }],
      }]
    },
    findFirst: async () => null,
  } })

  const result = await source.history({ learnerRef: 'student:8', audience: 'student', type: 'week', limit: 20 })
  assert.equal(query.where.type, 'week')
  assert.deepEqual(result.items.map(item => item.type), ['week'])
})

test('finalization writes one summary, three role snapshots, completed job and outbox in one transaction', async () => {
  const calls: string[] = []
  const tx: any = {
    periodicLearningSummaryJob: {
      findUnique: async () => ({ jobRef: 'periodic-summary-job:1', status: 'processing', attempts: 1, correlationId: 'correlation-1' }),
      updateMany: async () => { calls.push('job.update'); return { count: 1 } },
    },
    periodicLearningSummaryRange: {
      upsert: async () => { calls.push('range.upsert'); return { id: 4 } },
      findUnique: async () => ({ id: 4, latestSummaryId: null, latestRevision: 0, latestSummary: null }),
      updateMany: async () => { calls.push('range.update'); return { count: 1 } },
    },
    periodicLearningSummary: {
      create: async (args: any) => { calls.push('summary.create'); assert.equal(args.data.snapshots.create.length, 3); return { id: 9, revision: 1 } },
    },
    learningEventOutbox: { createMany: async () => { calls.push('outbox.create') } },
  }
  const store = new PrismaPeriodicSummaryStore({ $transaction: async (run: any) => { calls.push('transaction'); return run(tx) } } as any, {
    read: async () => { calls.push('evidence.stream.lock'); return { sourceVersion: '8:1' } },
    isNewer: () => false,
  }, { listEligible: async () => ({ learnerRefs: [] }), isEligible: async () => true })

  await store.finalize('periodic-summary-job:1', {
    summaryRef: 'periodic-learning-summary:1', learnerRef: 'student:8', startDate: '2026-08-01', endDate: '2026-08-03', timezone: 'Asia/Shanghai', type: 'stage', correlationId: 'correlation-1',
    sourceVersion: '8:3', evidenceSetHash: 'a'.repeat(64), revision: 1, generatedAt: '2026-08-04T00:00:00.000Z',
    snapshots: [
      { audience: 'student', status: 'completed', payload: { view: 'student' } },
      { audience: 'guardian', status: 'completed', payload: { view: 'guardian' } },
      { audience: 'teacher', status: 'completed', payload: { view: 'teacher' } },
    ],
  }, {
    type: 'periodic-learning-summary.generated.v1', summaryRef: 'periodic-learning-summary:1', learnerRef: 'student:8', typeName: 'stage',
    periodStart: '2026-07-31T16:00:00.000Z', periodEnd: '2026-08-03T16:00:00.000Z', timezone: 'Asia/Shanghai', sourceVersion: '8:3', revision: 1, status: 'completed', correlationId: 'correlation-1',
  }, 1)

  assert.deepEqual(calls, ['transaction', 'evidence.stream.lock', 'range.upsert', 'summary.create', 'range.update', 'job.update', 'outbox.create'])
})

test('automatic cursor advances with its deduplicated job in one transaction', async () => {
  const calls: string[] = []
  const tx: any = {
    periodicSummaryAutomationCursor: {
      findUnique: async () => ({ id: 7, status: 'active', cursorAfter: new Date('2026-08-01T00:00:00.000Z'), leaseUntil: new Date('2026-08-01T00:00:30.000Z') }),
      update: async (args: any) => { calls.push(`cursor.update:${args.data.cursorAfter.toISOString()}:${args.data.nextLocalStart}:${args.data.nextLocalEnd}`) },
    },
    periodicLearningSummaryJob: {
      findUnique: async () => null,
      create: async () => { calls.push('job.create'); return jobRow() },
    },
  }
  const store = new PrismaPeriodicSummaryStore({ $transaction: async (run: any) => { calls.push('transaction'); return run(tx) } } as any, fence(), eligibility())
  const job = await store.createAutomaticPeriodJob({
    cursor: { learnerRef: 'student:8', type: 'week', timezone: 'Asia/Shanghai', cursorAfter: '2026-08-01T00:00:00.000Z', leaseUntil: '2026-08-01T00:00:30.000Z' },
    job: jobFor({ trigger: 'automatic_period', summaryType: 'week', businessKey: 'automatic:8' }),
  })
  assert.equal(job.jobRef, 'periodic-summary-job:8')
  assert.deepEqual(calls, ['transaction', 'job.create', 'cursor.update:2026-08-03T16:00:00.000Z:2026-08-01:2026-08-03'])
})

test('refresh claim reads canonical latest bounds and creates one generation job atomically', async () => {
  const calls: string[] = []
  const tx: any = {
    periodicSummaryRefreshIntent: {
      findMany: async () => [{ id: 5, rangeId: 4, requestedGeneration: 3, appliedGeneration: 2, range: { learnerId: 8, timezone: 'Asia/Shanghai', localStart: '2026-08-01', localEnd: '2026-08-03', latestSummary: { type: 'week', periodStart: new Date('2026-07-31T16:00:00.000Z'), periodEnd: new Date('2026-08-03T16:00:00.000Z') } } }],
      updateMany: async () => { calls.push('intent.claim'); return { count: 1 } },
    },
    periodicLearningSummaryJob: {
      findUnique: async () => null,
      create: async (args: any) => { calls.push(`job.create:${args.data.periodStart.toISOString()}:${args.data.periodEnd.toISOString()}:${args.data.localDayCount}`); return jobRow({ trigger: 'late_evidence', businessKey: 'periodic-summary-range:4:generation:3' }) },
    },
  }
  const store = new PrismaPeriodicSummaryStore({ $transaction: async (run: any) => { calls.push('transaction'); return run(tx) } } as any, fence(), eligibility())
  const claimed = await store.claimRefresh('2026-08-04T00:00:00.000Z', '2026-08-04T00:00:30.000Z', 'correlation:refresh')
  assert.equal(claimed?.intent.claimedGeneration, 3)
  assert.equal(claimed?.job.businessKey, 'periodic-summary-range:4:generation:3')
  assert.deepEqual(calls, ['transaction', 'intent.claim', 'job.create:2026-07-31T16:00:00.000Z:2026-08-03T16:00:00.000Z:3'])
})

test('late-evidence finalization advances only its claimed generation in the same transaction', async () => {
  const calls: string[] = []
  const tx: any = {
    periodicLearningSummaryJob: {
      findUnique: async () => ({ jobRef: 'periodic-summary-job:late', status: 'processing', attempts: 1, correlationId: 'correlation:late', trigger: 'late_evidence', businessKey: 'periodic-summary-range:4:generation:3' }),
      updateMany: async () => { calls.push('job.complete'); return { count: 1 } },
    },
    periodicLearningSummaryRange: {
      upsert: async () => ({ id: 4 }), findUnique: async () => ({ id: 4, latestRevision: 1, latestSummaryId: null, latestSummary: null }), updateMany: async () => { calls.push('range.latest'); return { count: 1 } },
    },
    periodicLearningSummary: { create: async () => ({ id: 9 }) },
    periodicSummaryRefreshIntent: { updateMany: async (args: any) => { calls.push(`intent.applied:${args.data.appliedGeneration}`); return { count: 1 } }, findUnique: async () => null },
    learningEventOutbox: { createMany: async () => { calls.push('outbox.create'); return { count: 1 } } },
  }
  const store = new PrismaPeriodicSummaryStore({ $transaction: async (run: any) => run(tx) } as any, {
    read: async () => ({ sourceVersion: '8:1' }), isNewer: () => false,
  }, eligibility())
  await store.finalize('periodic-summary-job:late', summary(), event(), 1)
  assert.deepEqual(calls, ['range.latest', 'job.complete', 'intent.applied:3', 'outbox.create'])
})

function fence() { return { read: async () => ({ sourceVersion: '8:1' }), isNewer: () => false } }
function eligibility() { return { listEligible: async () => ({ learnerRefs: [] }), isEligible: async () => true } }
function jobRow(overrides: Record<string, unknown> = {}) {
  return {
    jobRef: 'periodic-summary-job:8', learnerId: 8, idempotencyKey: 'job:8', requestFingerprint: 'f'.repeat(64),
    type: 'stage', periodStart: new Date('2026-07-31T16:00:00.000Z'), periodEnd: new Date('2026-08-03T16:00:00.000Z'), localStart: '2026-08-01', localEnd: '2026-08-03', localDayCount: 3, timezone: 'Asia/Shanghai', correlationId: 'correlation:8', status: 'pending', attempts: 0, ...overrides,
  }
}
function jobFor(overrides: Record<string, unknown> = {}) {
  return { ...jobRow(), learnerRef: 'student:8', summaryType: 'stage', fingerprint: 'f'.repeat(64), range: { timezone: 'Asia/Shanghai', localStart: '2026-08-01', localEnd: '2026-08-03', periodStart: '2026-07-31T16:00:00.000Z', periodEnd: '2026-08-03T16:00:00.000Z', localDayCount: 3 }, ...overrides } as any
}
function summary() {
  return { summaryRef: 'periodic-learning-summary:late', learnerRef: 'student:8', startDate: '2026-08-01', endDate: '2026-08-03', timezone: 'Asia/Shanghai', type: 'stage', correlationId: 'correlation:late', sourceVersion: '8:3', evidenceSetHash: 'a'.repeat(64), revision: 2, generatedAt: '2026-08-04T00:00:00.000Z', snapshots: [{ audience: 'student', status: 'completed', payload: {} }, { audience: 'guardian', status: 'completed', payload: {} }, { audience: 'teacher', status: 'completed', payload: {} }] } as any
}
function event() {
  return { type: 'periodic-learning-summary.generated.v1', summaryRef: 'periodic-learning-summary:late', learnerRef: 'student:8', typeName: 'stage', periodStart: '2026-07-31T16:00:00.000Z', periodEnd: '2026-08-03T16:00:00.000Z', timezone: 'Asia/Shanghai', sourceVersion: '8:3', revision: 2, status: 'completed', correlationId: 'correlation:late' } as const
}

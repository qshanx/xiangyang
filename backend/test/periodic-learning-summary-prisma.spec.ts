import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaPeriodicSummaryStore } from '../src/learning-core/periodic-summary/adapters/prisma-periodic-summary-store'

test('finalization writes one summary, three role snapshots, completed job and outbox in one transaction', async () => {
  const calls: string[] = []
  const tx: any = {
    periodicLearningSummaryJob: {
      findUnique: async () => ({ jobRef: 'periodic-summary-job:1', status: 'processing', correlationId: 'correlation-1' }),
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
  const store = new PrismaPeriodicSummaryStore({ $transaction: async (run: any) => { calls.push('transaction'); return run(tx) } } as any)

  await store.finalize('periodic-summary-job:1', {
    summaryRef: 'periodic-learning-summary:1', learnerRef: 'student:8', startDate: '2026-08-01', endDate: '2026-08-03', timezone: 'Asia/Shanghai',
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

  assert.deepEqual(calls, ['transaction', 'range.upsert', 'summary.create', 'range.update', 'job.update', 'outbox.create'])
})

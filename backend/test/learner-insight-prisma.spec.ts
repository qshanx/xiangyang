import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaLearnerInsightStore } from '../src/learning-core/insight/adapters/prisma/prisma-learner-insight-store'
import { emptyLearnerInsightState } from '../src/learning-core/insight/implementation/reduce-learner-insight'

test('the Prisma insight store applies one event once inside a learner-serialized transaction', async () => {
  const harness = createInsightStoreHarness()
  const store = new PrismaLearnerInsightStore(harness.store)

  const first = await store.apply('learning-evidence-recorded:1', 'student:8', current => ({
    ...(current || emptyLearnerInsightState('student:8')),
    sourceVersion: (current?.sourceVersion || 0) + 1,
  }))
  const duplicate = await store.apply(
    'learning-evidence-recorded:1',
    'student:8',
    () => { throw new Error('duplicate_must_not_reduce_again') },
  )

  assert.equal(first.status, 'applied')
  assert.equal(duplicate.status, 'duplicate')
  assert.equal(duplicate.state.sourceVersion, 1)
  assert.deepEqual(harness.state.receipts, [{
    eventId: 'learning-evidence-recorded:1',
    learnerId: 8,
  }])
  assert.equal(harness.state.locks, 2)
})

test('a failed snapshot write rolls back its processed-event receipt', async () => {
  const harness = createInsightStoreHarness()
  harness.state.failSnapshotWrite = true
  const store = new PrismaLearnerInsightStore(harness.store)

  await assert.rejects(
    () => store.apply('learning-evidence-recorded:2', 'student:8', () => (
      emptyLearnerInsightState('student:8')
    )),
    /snapshot_write_failed/,
  )

  assert.deepEqual(harness.state.receipts, [])
  assert.deepEqual(harness.state.snapshots, [])
})

test('replacing one learner keeps another learner receipt intact', async () => {
  const harness = createInsightStoreHarness()
  const store = new PrismaLearnerInsightStore(harness.store)
  await store.apply('learning-evidence-recorded:9', 'student:9', () => (
    emptyLearnerInsightState('student:9')
  ))

  await store.replace(
    'student:8',
    emptyLearnerInsightState('student:8'),
    ['learning-evidence-recorded:1'],
    0,
  )

  assert.deepEqual(harness.state.receipts, [
    { eventId: 'learning-evidence-recorded:9', learnerId: 9 },
    { eventId: 'learning-evidence-recorded:1', learnerId: 8 },
  ])
})

test('a rebuild version conflict leaves the live snapshot and receipt untouched', async () => {
  const harness = createInsightStoreHarness()
  const store = new PrismaLearnerInsightStore(harness.store)
  await store.apply('learning-evidence-recorded:8', 'student:8', current => ({
    ...(current || emptyLearnerInsightState('student:8')),
    sourceVersion: 1,
  }))

  const result = await store.replace(
    'student:8',
    emptyLearnerInsightState('student:8'),
    [],
    0,
  )

  assert.equal(result.status, 'conflict')
  assert.equal((await store.read('student:8'))?.sourceVersion, 1)
  assert.deepEqual(harness.state.receipts, [{
    eventId: 'learning-evidence-recorded:8',
    learnerId: 8,
  }])
})

function createInsightStoreHarness() {
  const state = {
    snapshots: [] as any[],
    receipts: [] as any[],
    locks: 0,
    failSnapshotWrite: false,
    snapshotWrites: 0,
  }
  const store: any = {
    $transaction: async (work: (transaction: any) => Promise<unknown>) => {
      const snapshotRows = structuredClone(state.snapshots)
      const receiptRows = structuredClone(state.receipts)
      try {
        return await work(store)
      } catch (error) {
        state.snapshots = snapshotRows
        state.receipts = receiptRows
        throw error
      }
    },
    $queryRaw: async () => {
      state.locks++
      return [{ pg_advisory_xact_lock: null }]
    },
    learnerInsightSnapshot: {
      findUnique: async ({ where }: any) => state.snapshots.find(row => (
        row.learnerId === where.learnerId
      )) || null,
      upsert: async ({ where, create, update }: any) => {
        state.snapshotWrites++
        if (state.failSnapshotWrite && state.snapshotWrites > 1) {
          throw new Error('snapshot_write_failed')
        }
        const index = state.snapshots.findIndex(row => row.learnerId === where.learnerId)
        const row = index === -1 ? create : { ...state.snapshots[index], ...update }
        if (index === -1) state.snapshots.push(row)
        else state.snapshots[index] = row
        return row
      },
    },
    learnerInsightProcessedEvent: {
      createMany: async ({ data }: any) => {
        const inserted = data.filter((candidate: any) => !state.receipts.some(row => (
          row.eventId === candidate.eventId
        )))
        state.receipts.push(...inserted)
        return { count: inserted.length }
      },
      findUnique: async ({ where }: any) => state.receipts.find(row => (
        row.eventId === where.eventId
      )) || null,
      deleteMany: async ({ where }: any) => {
        const before = state.receipts.length
        state.receipts = state.receipts.filter(row => row.learnerId !== where.learnerId)
        return { count: before - state.receipts.length }
      },
    },
  }
  return { state, store }
}

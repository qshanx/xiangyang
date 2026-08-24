import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import { PrismaLearningEvidenceAdapter } from '../src/learning-core/evidence/adapters/prisma-learning-evidence'
import type {
  LearningEvidenceFact,
  LearningEvidenceRecordContext,
} from '../src/learning-core/evidence/public/v1'

const context: LearningEvidenceRecordContext = {
  requestId: 'request-evidence-1',
  correlationId: 'cycle-evidence-1',
}

const fact: LearningEvidenceFact = {
  idempotencyKey: 'ask-evidence-1',
  learnerRef: 'student:8',
  behaviorType: 'tutor_answered',
  source: {
    type: 'learning_unit',
    ref: 'student-v2:41',
  },
  contentRefs: ['knowledge-base:3', 'document:9'],
  knowledgePointRefs: [],
  occurredAt: '2026-08-24T06:00:00.000Z',
  result: {
    status: 'completed',
    stateVersion: 2,
  },
}

test('a future Module can record and query typed learning evidence through the v1 Interface', async () => {
  const evidence = new InMemoryLearningEvidence()

  const receipt = await evidence.record([fact], context)
  const query = await evidence.query({ learnerRef: 'student:8' })

  assert.deepEqual(receipt, {
    results: [{
      status: 'recorded',
      idempotencyKey: 'ask-evidence-1',
      evidenceRef: 'learning-evidence:1',
    }],
  })
  assert.deepEqual(query, {
    records: [{
      evidenceRef: 'learning-evidence:1',
      correlationId: 'cycle-evidence-1',
      ...fact,
    }],
  })
})

test('the same idempotency key is duplicate for equal facts and conflict for different facts', async () => {
  const evidence = new InMemoryLearningEvidence()

  const first = await evidence.record([fact], context)
  const duplicate = await evidence.record([fact], context)
  const conflict = await evidence.record([{
    ...fact,
    result: { status: 'completed', stateVersion: 4 },
  }], context)
  const query = await evidence.query({ learnerRef: 'student:8' })

  assert.deepEqual(first.results[0], {
    status: 'recorded',
    idempotencyKey: 'ask-evidence-1',
    evidenceRef: 'learning-evidence:1',
  })
  assert.deepEqual(duplicate.results[0], {
    status: 'duplicate',
    idempotencyKey: 'ask-evidence-1',
    evidenceRef: 'learning-evidence:1',
  })
  assert.deepEqual(conflict.results[0], {
    status: 'conflict',
    idempotencyKey: 'ask-evidence-1',
    evidenceRef: 'learning-evidence:1',
  })
  assert.equal(query.records.length, 1)
})

test('the Prisma Adapter preserves the v1 record and query semantics', async () => {
  const rows: any[] = []
  const store: any = {
    learningEvidenceRecord: {
      findUnique: async ({ where }: any) => rows.find(row => (
        row.idempotencyKey === where.idempotencyKey
      )) || null,
      createMany: async ({ data }: any) => {
        if (rows.some(row => row.idempotencyKey === data[0].idempotencyKey)) return { count: 0 }
        rows.push({ id: rows.length + 1, ...data[0] })
        return { count: 1 }
      },
      findMany: async ({ where, take }: any) => rows
        .filter(row => row.learnerId === where.learnerId)
        .slice(0, take),
    },
  }
  const evidence = new PrismaLearningEvidenceAdapter(store)

  const first = await evidence.record([fact], context)
  const duplicate = await evidence.record([fact], context)
  const query = await evidence.query({ learnerRef: 'student:8' })

  assert.equal(first.results[0].status, 'recorded')
  assert.equal(duplicate.results[0].status, 'duplicate')
  assert.deepEqual(query.records, [{
    evidenceRef: 'learning-evidence:1',
    correlationId: 'cycle-evidence-1',
    ...fact,
  }])
})

test('the Prisma Adapter resolves a concurrent idempotency race without a second insert', async () => {
  const rows: any[] = []
  const seedStore: any = {
    learningEvidenceRecord: {
      findUnique: async ({ where }: any) => rows.find(row => (
        row.idempotencyKey === where.idempotencyKey
      )) || null,
      createMany: async ({ data }: any) => {
        rows.push({ id: 7, ...data[0] })
        return { count: 1 }
      },
      findMany: async () => rows,
    },
  }
  await new PrismaLearningEvidenceAdapter(seedStore).record([fact], context)
  const concurrentRow = rows[0]
  let lookupCount = 0
  const store: any = {
    learningEvidenceRecord: {
      findUnique: async () => {
        lookupCount++
        return lookupCount === 1 ? null : concurrentRow
      },
      createMany: async () => ({ count: 0 }),
      findMany: async () => [],
    },
  }
  const evidence = new PrismaLearningEvidenceAdapter(store)

  const receipt = await evidence.record([fact], context)

  assert.deepEqual(receipt.results[0], {
    status: 'duplicate',
    idempotencyKey: fact.idempotencyKey,
    evidenceRef: 'learning-evidence:7',
  })
})

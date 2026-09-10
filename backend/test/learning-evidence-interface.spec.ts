process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET ||= 'test-learning-evidence-source-version-secret'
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
  const evidence = new PrismaLearningEvidenceAdapter(withOutbox(store))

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
  await new PrismaLearningEvidenceAdapter(withOutbox(seedStore)).record([fact], context)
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
  const evidence = new PrismaLearningEvidenceAdapter(withOutbox(store))

  const receipt = await evidence.record([fact], context)

  assert.deepEqual(receipt.results[0], {
    status: 'duplicate',
    idempotencyKey: fact.idempotencyKey,
    evidenceRef: 'learning-evidence:7',
  })
})

test('trace identifiers do not turn the same business fact retry into an idempotency conflict', async () => {
  const evidence = new InMemoryLearningEvidence()

  await evidence.record([fact], context)
  const retry = await evidence.record([fact], {
    requestId: 'request-evidence-retry',
    correlationId: 'cycle-evidence-retry',
    causationId: 'retry-after-timeout',
  })

  assert.equal(retry.results[0].status, 'duplicate')
})

test('the Prisma Adapter records an evidence batch atomically', async () => {
  let rows: any[] = []
  let transactionCount = 0
  const store: any = {
    $transaction: async (work: (transaction: any) => Promise<unknown>) => {
      transactionCount++
      const snapshot = [...rows]
      try {
        return await work(store)
      } catch (error) {
        rows = snapshot
        throw error
      }
    },
    learningEvidenceRecord: {
      findUnique: async ({ where }: any) => rows.find(row => (
        row.idempotencyKey === where.idempotencyKey
      )) || null,
      createMany: async ({ data }: any) => {
        if (data[0].idempotencyKey === 'ask-evidence-2') throw new Error('database_write_failed')
        rows.push({ id: rows.length + 1, ...data[0] })
        return { count: 1 }
      },
      findMany: async () => rows,
    },
  }
  const evidence = new PrismaLearningEvidenceAdapter(withOutbox(store))

  await assert.rejects(() => evidence.record([
    fact,
    { ...fact, idempotencyKey: 'ask-evidence-2' },
  ], context), /database_write_failed/)

  assert.equal(transactionCount, 1)
  assert.equal(rows.length, 0)
})

test('an idempotency conflict rolls back every new fact in the same evidence batch', async () => {
  let rows: any[] = []
  const store: any = {
    $transaction: async (work: (transaction: any) => Promise<unknown>) => {
      const snapshot = [...rows]
      try {
        return await work(store)
      } catch (error) {
        rows = snapshot
        throw error
      }
    },
    learningEvidenceRecord: {
      findUnique: async ({ where }: any) => rows.find(row => (
        row.idempotencyKey === where.idempotencyKey
      )) || null,
      createMany: async ({ data }: any) => {
        rows.push({ id: rows.length + 1, ...data[0] })
        return { count: 1 }
      },
      findMany: async () => rows,
    },
  }
  const evidence = new PrismaLearningEvidenceAdapter(withOutbox(store))
  await evidence.record([fact], context)

  await assert.rejects(
    () => evidence.record([
      { ...fact, idempotencyKey: 'ask-evidence-new' },
      { ...fact, result: { status: 'completed', stateVersion: 9 } },
    ], context),
    (error: any) => error?.code === 'idempotency_conflict',
  )

  assert.deepEqual(rows.map(row => row.idempotencyKey), ['ask-evidence-1'])
})

test('evidence rejects behavior payloads that cannot be interpreted by future projections', async () => {
  const evidence = new InMemoryLearningEvidence()
  const invalidPractice = {
    ...fact,
    behaviorType: 'practice_submitted',
    source: { type: 'practice', ref: 'practice:41' },
    result: { status: 'completed' },
  }

  await assert.rejects(
    () => evidence.record([invalidPractice as any], context),
    /practice_submitted.*score.*correct/,
  )
})

test('assessment evidence permits ordinary micro-assessments but keeps spaced retests at three unique questions', async () => {
  const evidence = new InMemoryLearningEvidence()
  const assessment = {
    items: [
      { questionRef: 'question:1', correct: true },
      { questionRef: 'question:2', correct: true },
      { questionRef: 'question:3', correct: true },
    ],
  }
  const microAssessment: LearningEvidenceFact = {
    idempotencyKey: 'micro-assessment-evidence:41',
    learnerRef: 'student:8',
    behaviorType: 'practice_submitted',
    source: { type: 'practice', ref: 'micro-assessment:41-1' },
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    occurredAt: '2026-08-27T08:00:00.000Z',
    result: { status: 'completed', stateVersion: 1, score: 100, correct: true },
    evidence: { assessment },
  }

  await evidence.record([microAssessment], context)
  await evidence.record([{
    ...microAssessment,
    idempotencyKey: 'spaced-retest-evidence:74',
    behaviorType: 'retest_submitted',
    source: { type: 'task', ref: 'daily-task:74' },
  }], context)
  await assert.rejects(
    () => evidence.record([{
      ...microAssessment,
      idempotencyKey: 'invalid-spaced-retest-evidence:74',
      behaviorType: 'retest_submitted',
      source: { type: 'task', ref: 'daily-task:74' },
      evidence: {
        assessment: {
          items: [
            { questionRef: 'question:1', correct: true },
            { questionRef: 'question:1', correct: true },
            { questionRef: 'question:3', correct: true },
          ],
        },
      },
    }], context),
    /assessment evidence.*three unique questions/,
  )
})

test('a committed plan item is recorded as its own typed learning fact', async () => {
  const evidence = new InMemoryLearningEvidence()
  const committedPlanItem: LearningEvidenceFact = {
    idempotencyKey: 'plan-item-commit:41',
    learnerRef: 'student:8',
    behaviorType: 'plan_item_committed',
    source: { type: 'plan_item', ref: 'plan-item:41' },
    contentRefs: ['daily-task:77'],
    knowledgePointRefs: [],
    occurredAt: '2026-08-27T08:30:00.000Z',
    result: { status: 'observed', taskType: 'practice', taskRef: 'daily-task:77' },
  }

  await evidence.record([committedPlanItem], context)

  assert.deepEqual(await evidence.query({
    learnerRef: 'student:8',
    behaviorTypes: ['plan_item_committed'],
  }), {
    records: [{
      evidenceRef: 'learning-evidence:1',
      correlationId: 'cycle-evidence-1',
      ...committedPlanItem,
    }],
  })
})

test('evidence pagination follows occurredAt and id without skipping a late-recorded fact', async () => {
  const evidence = new InMemoryLearningEvidence()
  await evidence.record([
    { ...fact, idempotencyKey: 'page-1', occurredAt: '2026-08-24T10:00:00.000Z' },
    { ...fact, idempotencyKey: 'page-2', occurredAt: '2026-08-24T12:00:00.000Z' },
    { ...fact, idempotencyKey: 'page-3', occurredAt: '2026-08-24T09:00:00.000Z' },
  ], context)

  const first = await evidence.query({ learnerRef: 'student:8', limit: 2 })
  const second = await evidence.query({
    learnerRef: 'student:8',
    limit: 2,
    cursor: first.nextCursor,
  })

  assert.deepEqual(first.records.map(record => record.evidenceRef), [
    'learning-evidence:2',
    'learning-evidence:1',
  ])
  assert.equal(first.nextCursor, 'learning-evidence:1')
  assert.deepEqual(second.records.map(record => record.evidenceRef), ['learning-evidence:3'])
  assert.equal(second.nextCursor, undefined)
})

test('the Prisma Adapter uses the same composite evidence cursor as its ordering', async () => {
  const cursorOccurredAt = new Date('2026-08-24T10:00:00.000Z')
  const cursorRow = {
    id: 2,
    learnerId: 8,
    behaviorType: fact.behaviorType,
    sourceType: fact.source.type,
    sourceRef: fact.source.ref,
    contentRefs: fact.contentRefs,
    knowledgePointRefs: fact.knowledgePointRefs,
    occurredAt: cursorOccurredAt,
    result: fact.result,
    requestId: context.requestId,
    correlationId: context.correlationId,
    idempotencyKey: 'page-cursor',
    payloadHash: 'page-cursor-hash',
  }
  let queryArgs: any
  const store: any = {
    learningEvidenceRecord: {
      findUnique: async ({ where }: any) => where.id === 2 ? cursorRow : null,
      createMany: async () => ({ count: 0 }),
      findMany: async (args: any) => {
        queryArgs = args
        return []
      },
    },
  }
  const evidence = new PrismaLearningEvidenceAdapter(withOutbox(store))

  await evidence.query({
    learnerRef: 'student:8',
    cursor: 'learning-evidence:2',
    limit: 10,
  })

  assert.deepEqual(queryArgs.where, {
    learnerId: 8,
    OR: [
      { occurredAt: { lt: cursorOccurredAt } },
      { occurredAt: cursorOccurredAt, id: { lt: 2 } },
    ],
  })
  assert.deepEqual(queryArgs.orderBy, [{ occurredAt: 'desc' }, { id: 'desc' }])
})

test('the in-memory evidence order compares instants instead of timestamp text', async () => {
  const evidence = new InMemoryLearningEvidence()
  await evidence.record([
    { ...fact, idempotencyKey: 'offset-older', occurredAt: '2026-08-24T10:00:00.000+08:00' },
    { ...fact, idempotencyKey: 'utc-newer', occurredAt: '2026-08-24T03:00:00.000Z' },
  ], context)

  const result = await evidence.query({ learnerRef: 'student:8' })

  assert.deepEqual(result.records.map(record => record.idempotencyKey), [
    'utc-newer',
    'offset-older',
  ])
})

function withOutbox(store: any) {
  const rows: any[] = []
  store.learningEventOutbox = {
    createMany: async ({ data }: any) => {
      if (rows.some(row => row.eventId === data[0].eventId)) return { count: 0 }
      rows.push({ id: rows.length + 1, ...data[0] })
      return { count: 1 }
    },
  }
  if (!store.$transaction) {
    store.$transaction = async (work: (transaction: any) => Promise<unknown>) => work(store)
  }
  return store
}

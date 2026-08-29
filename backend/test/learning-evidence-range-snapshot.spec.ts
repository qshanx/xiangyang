import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import type { LearningEvidenceFact } from '../src/learning-core/evidence/public/v1'

process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET = process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET || "test-learning-evidence-source-version-secret"

const context = { requestId: 'range-request', correlationId: 'range-correlation' }

function fact(idempotencyKey: string, occurredAt: string): LearningEvidenceFact {
  return {
    idempotencyKey,
    learnerRef: 'student:8',
    behaviorType: 'tutor_answered',
    source: { type: 'learning_unit', ref: 'student-v2:41' },
    contentRefs: [],
    knowledgePointRefs: [],
    occurredAt,
    result: { status: 'completed' },
  }
}

test('a fixed learner source version keeps a half-open range stable across late evidence', async () => {
  const evidence = new InMemoryLearningEvidence()
  await evidence.record([
    fact('range-first', '2026-08-24T00:00:00.000Z'),
    fact('range-second', '2026-08-24T12:00:00.000Z'),
  ], context)

  const firstPage = await evidence.query({
    learnerRef: 'student:8',
    occurredFrom: '2026-08-24T00:00:00.000Z',
    occurredBefore: '2026-08-25T00:00:00.000Z',
    limit: 1,
  })
  await evidence.record([fact('range-late', '2026-08-24T06:00:00.000Z')], context)

  const stableRange = await evidence.query({
    learnerRef: 'student:8',
    occurredFrom: '2026-08-24T00:00:00.000Z',
    occurredBefore: '2026-08-25T00:00:00.000Z',
    throughSourceVersion: firstPage.sourceVersion!,
  })

  assert.deepEqual(stableRange.records.map(record => record.idempotencyKey), [
    'range-second',
    'range-first',
  ])
  assert.equal(stableRange.sourceVersion, firstPage.sourceVersion)
})

test('only the Evidence owner can compare a valid token for the same learner', async () => {
  const evidence = new InMemoryLearningEvidence()
  await evidence.record([fact('version-first', '2026-08-24T00:00:00.000Z')], context)
  const first = await evidence.query({
    learnerRef: 'student:8', occurredFrom: '2026-08-24T00:00:00.000Z',
  })
  await evidence.record([fact('version-second', '2026-08-24T01:00:00.000Z')], context)
  const second = await evidence.query({
    learnerRef: 'student:8', occurredFrom: '2026-08-24T00:00:00.000Z',
  })

  assert.equal(await evidence.compareSourceVersions({
    learnerRef: 'student:8', candidate: first.sourceVersion!, reference: second.sourceVersion!,
  }), 'older')
  await assert.rejects(() => evidence.compareSourceVersions({
    learnerRef: 'student:9', candidate: first.sourceVersion!, reference: second.sourceVersion!,
  }))
  await assert.rejects(() => evidence.compareSourceVersions({
    learnerRef: 'student:8', candidate: 'forged', reference: second.sourceVersion!,
  }))
})

test('a missing source-version HMAC secret fails closed', async () => {
  const previous = process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET
  delete process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET
  try {
    await assert.rejects(() => new InMemoryLearningEvidence().query({ learnerRef: 'student:8', occurredFrom: '2026-08-24T00:00:00.000Z' }), (error: any) => error?.code === 'dependency_unavailable')
  } finally {
    process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET = previous
  }
})

import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import { InMemoryLearnerInsightStore } from '../src/learning-core/insight/adapters/in-memory/in-memory-learner-insight-store'
import { LearnerInsightHandler } from '../src/learning-core/insight/implementation/learner-insight-handler'

process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET ||= 'test-learning-evidence-source-version-secret'

async function fixture() {
  const evidence = new InMemoryLearningEvidence()
  const event = recordedEvent('learning-evidence-recorded:1')
  event.payload.contentRefs = ['lesson:41', 'lesson:42']
  await evidence.record([{
    idempotencyKey: event.eventId,
    ...structuredClone(event.payload),
    occurredAt: event.occurredAt,
  }], { requestId: 'request:json-roundtrip', correlationId: event.correlationId })
  return { event, handler: new LearnerInsightHandler(new InMemoryLearnerInsightStore(), evidence) }
}

test('insight accepts JSON object key reordering after storage and still deduplicates', async () => {
  const { event, handler } = await fixture()
  event.payload.source = { ref: event.payload.source.ref, type: event.payload.source.type }
  event.payload.result = { correct: false, score: 67, stateVersion: 1, status: 'completed' }
  assert.equal((await handler.consume(event)).status, 'applied')
  assert.equal((await handler.consume(event)).status, 'duplicate')
  assert.equal((await handler.snapshot({ learnerRef: event.payload.learnerRef })).evidenceCount, 1)
})

for (const mismatch of ['source', 'result', 'extra-key', 'array-order'] as const) {
  test(`insight continues rejecting a ${mismatch} mismatch`, async () => {
    const { event, handler } = await fixture()
    if (mismatch === 'source') event.payload.source.ref = 'micro-assessment:other'
    if (mismatch === 'result') event.payload.result.score = 100
    if (mismatch === 'extra-key') Object.assign(event.payload.result, { unexpected: true })
    if (mismatch === 'array-order') event.payload.contentRefs.reverse()
    await assert.rejects(() => handler.consume(event), /学习画像无法重建提交的学习事实/)
    assert.equal((await handler.snapshot({ learnerRef: event.payload.learnerRef })).evidenceCount, 0)
  })
}

function recordedEvent(eventId: string) {
  const evidenceId = eventId.slice('learning-evidence-recorded:'.length)
  return {
    eventId,
    eventType: 'learning-evidence.recorded.v1' as const,
    aggregateRef: `learning-evidence:${evidenceId}`,
    stateVersion: 1,
    correlationId: 'cycle-insight-subscriber-1',
    occurredAt: '2026-08-24T16:00:00.000Z',
    payload: {
      evidenceRef: `learning-evidence:${evidenceId}`,
      learnerRef: 'student:8',
      behaviorType: 'practice_submitted' as const,
      source: { type: 'practice' as const, ref: 'micro-assessment:41-1' },
      contentRefs: ['lesson:41'],
      knowledgePointRefs: ['knowledge-point:12'],
      result: {
        status: 'completed' as const,
        stateVersion: 1,
        score: 67,
        correct: false,
      },
    },
  }
}

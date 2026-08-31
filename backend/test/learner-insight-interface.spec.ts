import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import { InMemoryLearnerInsightStore } from '../src/learning-core/insight/adapters/in-memory/in-memory-learner-insight-store'
import { LearnerInsightHandler } from '../src/learning-core/insight/implementation/learner-insight-handler'
import type { LearningEvidenceFact, LearningEvidenceRecord } from '../src/learning-core/evidence/public/v1'
import type { LearningEvidenceRecordedEvent } from '../src/learning-core/events/public/v1'

process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET = process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET || 'test-learning-evidence-source-version-secret'

test('TEST-INSIGHT-001: online consumption and rebuild produce the same evidence-fenced diagnostic', async () => {
  const evidence = new InMemoryLearningEvidence()
  const micro = await append(evidence, practiceFact(2))
  const handler = new LearnerInsightHandler(new InMemoryLearnerInsightStore(), evidence, 1)
  await handler.consume(eventFrom(micro))
  const online = await handler.snapshot({ learnerRef: 'student:8' })
  const rebuilt = await handler.rebuild({ learnerRef: 'student:8' })

  assert.deepEqual(rebuilt, online)
  assert.equal(online.masteryThroughSourceVersion !== undefined, true)
  assert.equal(online.masteryAlgorithmVersion, 1)
  assert.equal(online.knowledgePoints[0].masteryIndex, 50)
  assert.equal(online.knowledgePoints[0].masteryBand, 'needs_consolidation')
  assert.deepEqual(online.knowledgePoints[0].evidenceSummary, {
    hasCurrentAssessment: true,
    hasPassedTeachback: false,
    hasStableRetest: false,
  })
})

test('an outbox payload that does not exactly match its committed Evidence is rejected without a snapshot write', async () => {
  const evidence = new InMemoryLearningEvidence()
  const record = await append(evidence, practiceFact(3))
  const handler = new LearnerInsightHandler(new InMemoryLearnerInsightStore(), evidence)
  const event = eventFrom(record)
  event.payload = { ...event.payload, result: { ...event.payload.result, score: 67, correct: false } } as typeof event.payload

  await assert.rejects(() => handler.consume(event), /无法重建提交的学习事实/)
  assert.equal((await handler.snapshot({ learnerRef: 'student:8' })).status, 'insufficient_data')
})

function practiceFact(correctCount: number): LearningEvidenceFact {
  const items = [1, 2, 3].map(id => ({ questionRef: `question:${id}`, correct: id <= correctCount }))
  return {
    idempotencyKey: `micro:${correctCount}`,
    learnerRef: 'student:8',
    behaviorType: 'practice_submitted',
    source: { type: 'practice', ref: `micro-assessment:41-${correctCount}` },
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    occurredAt: `2026-08-24T0${correctCount}:00:00.000Z`,
    result: { status: 'completed', score: Math.round((correctCount / 3) * 100), correct: correctCount === 3 },
    evidence: { refs: ['question:1', 'question:2', 'question:3'], assessment: { items } },
  }
}

async function append(evidence: InMemoryLearningEvidence, fact: LearningEvidenceFact): Promise<LearningEvidenceRecord> {
  const receipt = await evidence.record([fact], { requestId: `request:${fact.idempotencyKey}`, correlationId: 'cycle:insight' })
  const page = await evidence.querySnapshot({ learnerRef: 'student:8', evidenceRefs: [receipt.results[0].evidenceRef] })
  return page.records[0]
}

function eventFrom(record: LearningEvidenceRecord): LearningEvidenceRecordedEvent {
  return {
    eventId: `learning-evidence-recorded:${record.evidenceRef.slice('learning-evidence:'.length)}`,
    eventType: 'learning-evidence.recorded.v1', aggregateRef: record.evidenceRef,
    stateVersion: record.result.stateVersion || 1, correlationId: record.correlationId,
    ...(record.causationId ? { causationId: record.causationId } : {}), occurredAt: record.occurredAt,
    payload: { evidenceRef: record.evidenceRef, learnerRef: record.learnerRef, behaviorType: record.behaviorType, source: record.source, contentRefs: record.contentRefs, knowledgePointRefs: record.knowledgePointRefs, result: record.result },
  } as LearningEvidenceRecordedEvent
}

import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import { InMemoryLearnerInsightStore } from '../src/learning-core/insight/adapters/in-memory/in-memory-learner-insight-store'
import { LearnerInsightHandler } from '../src/learning-core/insight/implementation/learner-insight-handler'
import type { LearningEvidenceFact, LearningEvidenceRecord } from '../src/learning-core/evidence/public/v1'
import type { LearningEvidenceRecordedEvent } from '../src/learning-core/events/public/v1'

process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET = process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET || 'test-learning-evidence-source-version-secret'

const context = { requestId: 'request:mastery', correlationId: 'cycle:mastery' }

test('a verified 3/3 micro-assessment, teachback, and delayed retest yields a stable 90 mastery index', async () => {
  const evidence = new InMemoryLearningEvidence()
  const micro = await record(evidence, {
    idempotencyKey: 'micro:1',
    learnerRef: 'student:8',
    behaviorType: 'practice_submitted',
    source: { type: 'practice', ref: 'micro-assessment:41-1' },
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    occurredAt: '2026-08-24T08:00:00.000Z',
    result: { status: 'completed', score: 100, correct: true },
    evidence: {
      refs: ['question:1', 'question:2', 'question:3'],
      assessment: { items: [
        { questionRef: 'question:1', correct: true },
        { questionRef: 'question:2', correct: true },
        { questionRef: 'question:3', correct: true },
      ] },
    },
  })
  const teachback = await record(evidence, {
    idempotencyKey: 'teachback:1',
    learnerRef: 'student:8',
    behaviorType: 'teachback_submitted',
    source: { type: 'teachback', ref: 'teachback:micro-assessment:41-1' },
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    occurredAt: '2026-08-24T09:00:00.000Z',
    result: { status: 'completed', score: 100, correct: true },
    evidence: { refs: ['micro-assessment:41-1'], teachback: { conceptCorrect: true, evidenceUsed: true, logicalSteps: true, followUpHandled: true, feedback: '通过' } },
  }, micro.evidenceRef)
  const schedule = await record(evidence, {
    idempotencyKey: 'schedule:1',
    learnerRef: 'student:8',
    behaviorType: 'retest_scheduled',
    source: { type: 'task', ref: 'daily-task:77' },
    contentRefs: ['lesson:41'],
    knowledgePointRefs: [],
    occurredAt: '2026-08-24T09:00:01.000Z',
    result: { status: 'completed', earliestAt: '2026-08-27T00:00:00.000Z', latestAt: '2026-08-31T23:59:59.999Z' },
    evidence: { refs: [teachback.evidenceRef] },
  }, teachback.evidenceRef)
  const retest = await record(evidence, {
    idempotencyKey: 'retest:1',
    learnerRef: 'student:8',
    behaviorType: 'retest_submitted',
    source: { type: 'task', ref: 'daily-task:77' },
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    occurredAt: '2026-08-27T09:00:00.000Z',
    result: { status: 'completed', score: 100, correct: true },
    evidence: { refs: ['question:1', 'question:2', 'question:3'], assessment: { items: [
      { questionRef: 'question:1', correct: true },
      { questionRef: 'question:2', correct: true },
      { questionRef: 'question:3', correct: true },
    ] } },
  }, schedule.evidenceRef)

  const insight = new LearnerInsightHandler(new InMemoryLearnerInsightStore(), evidence)
  await insight.consume(toRecordedEvent(retest))
  const point = (await insight.snapshot({ learnerRef: 'student:8' })).knowledgePoints[0] as unknown as { masteryIndex?: number; masteryBand?: string }

  assert.equal(point.masteryIndex, 90)
  assert.equal(point.masteryBand, 'stable_mastery')
})

async function record(evidence: InMemoryLearningEvidence, fact: LearningEvidenceFact, causationId?: string): Promise<LearningEvidenceRecord> {
  const receipt = await evidence.record([fact], { ...context, ...(causationId ? { causationId } : {}) })
  const evidenceRef = receipt.results[0].evidenceRef
  const snapshot = await evidence.querySnapshot({ learnerRef: 'student:8', evidenceRefs: [evidenceRef] })
  return snapshot.records[0]
}

function toRecordedEvent(record: LearningEvidenceRecord): LearningEvidenceRecordedEvent {
  return {
    eventId: `learning-evidence-recorded:${record.evidenceRef.slice('learning-evidence:'.length)}`,
    eventType: 'learning-evidence.recorded.v1' as const,
    aggregateRef: record.evidenceRef,
    stateVersion: record.result.stateVersion || 1,
    correlationId: record.correlationId,
    ...(record.causationId ? { causationId: record.causationId } : {}),
    occurredAt: record.occurredAt,
    payload: {
      evidenceRef: record.evidenceRef,
      learnerRef: record.learnerRef,
      behaviorType: record.behaviorType,
      source: record.source,
      contentRefs: record.contentRefs,
      knowledgePointRefs: record.knowledgePointRefs,
      result: record.result,
    },
  } as LearningEvidenceRecordedEvent
}

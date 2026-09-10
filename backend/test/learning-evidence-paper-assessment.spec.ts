import * as assert from 'node:assert/strict'
import { test } from 'node:test'
process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET ||= 'test-learning-evidence-source-version-secret'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import { learningEvidenceRecordedEvent } from '../src/learning-core/evidence/implementation/learning-evidence-recorded-event'
import type { LearningEvidenceFact } from '../src/learning-core/evidence/public/v1'
import { LearningCoreError } from '../src/learning-core/public/v1/errors'

const fact: LearningEvidenceFact = {
  idempotencyKey: 'reviewed-whole-paper-publication:11111111-1111-1111-1111-111111111111',
  learnerRef: 'student:8',
  behaviorType: 'paper_assessment_submitted',
  source: { type: 'reviewed_whole_paper', ref: 'reviewed-whole-paper:11111111-1111-1111-1111-111111111111' },
  contentRefs: [],
  knowledgePointRefs: ['knowledge-point:1', 'knowledge-point:2'],
  occurredAt: '2026-08-30T08:00:00.000Z',
  result: {
    status: 'completed', stateVersion: 4, itemCount: 2,
    totalMaxPointsCenti: 300, totalEarnedPointsCenti: 260, followUpItemCount: 1,
  },
}

const context = { requestId: 'request-whole-paper-1', correlationId: 'correlation-whole-paper-1' }

test('整卷提交复用既有 evidence recorder/outbox 事件形状，且仅带汇总与稳定 refs', async () => {
  const evidence = new InMemoryLearningEvidence()
  await evidence.record([fact], context)
  const records = await evidence.query({ learnerRef: 'student:8', behaviorTypes: ['paper_assessment_submitted'] })
  assert.deepEqual(records.records, [{ evidenceRef: 'learning-evidence:1', correlationId: context.correlationId, ...fact }])

  const event = learningEvidenceRecordedEvent(1, fact, context)
  assert.deepEqual(event.payload, {
    evidenceRef: 'learning-evidence:1', learnerRef: 'student:8', behaviorType: 'paper_assessment_submitted',
    source: fact.source, contentRefs: [], knowledgePointRefs: ['knowledge-point:1', 'knowledge-point:2'], result: fact.result,
  })
  assert.doesNotMatch(JSON.stringify(event), /ocr|answer|question|path|receipt|operation/i)
})

test('整卷 evidence 严格拒绝原文、题目、路径、receipt 与非白名单汇总字段', async () => {
  const evidence = new InMemoryLearningEvidence()
  const invalid = [
    { ...fact, evidence: { summary: 'OCR 原文' } },
    { ...fact, contentRefs: ['lesson:1'] },
    { ...fact, knowledgePointRefs: ['knowledge-point:2', 'knowledge-point:1'] },
    { ...fact, source: { type: 'reviewed_whole_paper', ref: 'reviewed-whole-paper:INVALID' } },
    { ...fact, behaviorType: 'practice_submitted', source: fact.source },
    { ...fact, result: { ...fact.result, ocrText: '原文' } },
    { ...fact, receiptRef: 'internal-receipt-row' },
  ]
  for (const candidate of invalid) {
    await assert.rejects(
      () => evidence.record([candidate as unknown as LearningEvidenceFact], context),
      error => error instanceof LearningCoreError && error.code === 'invalid_command',
    )
  }
})

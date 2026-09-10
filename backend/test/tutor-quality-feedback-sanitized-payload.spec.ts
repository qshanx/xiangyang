import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { createTutorQualityFeedbackSanitizedPayload } from '../src/learning-core/tutor-quality/implementation/tutor-quality-feedback-sanitized-payload'

test('canonical payload fingerprints the sanitizer output, not distinct raw Unicode/control representations', () => {
  const normalized = createTutorQualityFeedbackSanitizedPayload({
    rating: 'NOT_HELPFUL', questionText: 'é\n问题', answerText: '回答', hasAttachment: false,
    sources: [{ citationLabel: '来源', documentRef: 'document:1', contentRef: 'knowledge-base:2', fileHash: 'a'.repeat(64) }],
  })
  const equivalent = createTutorQualityFeedbackSanitizedPayload({
    rating: 'NOT_HELPFUL', questionText: 'e\u0301\n问题\u0000', answerText: '回答', hasAttachment: false,
    sources: [{ citationLabel: '来源', documentRef: 'document:1', contentRef: 'knowledge-base:2', fileHash: 'A'.repeat(64) }],
  })

  assert.equal(normalized.snapshotHash, equivalent.snapshotHash)
  assert.match(normalized.snapshotHash, /^[a-f0-9]{64}$/)
  assert.deepEqual(normalized.snapshot, equivalent.snapshot)
})

test('positive canonical payload has the same explicit zero snapshot as the shared sanitizer', () => {
  const payload = createTutorQualityFeedbackSanitizedPayload({
    rating: 'HELPFUL', questionText: '不得落库', answerText: '不得落库', hasAttachment: true,
    sources: [{ citationLabel: '不得落库', documentRef: 'document:1', contentRef: 'knowledge-base:1' }],
  })

  assert.deepEqual(payload.snapshot, {
    snapshotSchemaVersion: 1,
    sanitizerVersion: 'tutor-quality-feedback-sanitizer.v1',
    questionSnapshot: null,
    answerSnapshot: null,
    sourcesSnapshot: null,
    hasAttachment: false,
    questionTruncated: false,
    answerTruncated: false,
    sourcesTruncated: false,
  })
  assert.match(payload.snapshotHash, /^[a-f0-9]{64}$/)
})

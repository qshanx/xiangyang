import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  TUTOR_QUALITY_FEEDBACK_SANITIZER_VERSION,
  TUTOR_QUALITY_FEEDBACK_SNAPSHOT_SCHEMA_VERSION,
  sanitizeTutorQualityFeedbackSnapshot,
} from '../src/learning-core/tutor-quality/implementation/tutor-quality-feedback-snapshot-sanitizer'

test('negative feedback snapshots use NFC, preserve only tabs/newlines, truncate by Unicode code point, and allowlist sources', () => {
  const snapshot = sanitizeTutorQualityFeedbackSnapshot({
    rating: 'NOT_HELPFUL',
    questionText: `e\u0301\u0000\t${'q'.repeat(3_998)}🙂tail`,
    answerText: `a\u0007${'a'.repeat(7_999)}🙂tail`,
    hasAttachment: true,
    sources: [{
      citationLabel: '教材 A\u0000', documentRef: 'document:12', contentRef: 'knowledge-base:9', chapter: '第 2 章',
      pageStart: 11, pageEnd: 12, fileHash: 'A'.repeat(64), snippet: '不得持久化', fileName: '不得持久化.pdf',
      url: 'https://private.example', attachmentRef: 'asset:7', userId: 'student:9', hiddenChain: '不得持久化',
    }],
  })

  assert.equal(snapshot.snapshotSchemaVersion, TUTOR_QUALITY_FEEDBACK_SNAPSHOT_SCHEMA_VERSION)
  assert.equal(snapshot.sanitizerVersion, TUTOR_QUALITY_FEEDBACK_SANITIZER_VERSION)
  assert.equal(snapshot.questionTruncated, true)
  assert.equal(snapshot.answerTruncated, true)
  assert.equal(Array.from(snapshot.questionSnapshot!).length, 4_000)
  assert.equal(Array.from(snapshot.answerSnapshot!).length, 8_000)
  assert.match(snapshot.questionSnapshot!, /^é\t/)
  assert.equal(snapshot.hasAttachment, true)
  assert.deepEqual(snapshot.sourcesSnapshot, [{
    citationLabel: '教材 A', documentRef: 'document:12', contentRef: 'knowledge-base:9', chapter: '第 2 章',
    pageStart: 11, pageEnd: 12, fileHash: 'a'.repeat(64),
  }])
  assert.equal(snapshot.sourcesTruncated, false)
})

test('positive feedback never keeps raw context and source collection truncation is explicit', () => {
  const helpful = sanitizeTutorQualityFeedbackSnapshot({
    rating: 'HELPFUL', questionText: '不得保存', answerText: '不得保存', hasAttachment: true,
    sources: [{ citationLabel: '不得保存', documentRef: 'document:1', contentRef: 'knowledge-base:1' }],
  })
  assert.deepEqual(helpful, {
    snapshotSchemaVersion: 1,
    sanitizerVersion: TUTOR_QUALITY_FEEDBACK_SANITIZER_VERSION,
    questionSnapshot: null,
    answerSnapshot: null,
    sourcesSnapshot: null,
    hasAttachment: false,
    questionTruncated: false,
    answerTruncated: false,
    sourcesTruncated: false,
  })

  const sources = Array.from({ length: 21 }, (_, index) => ({
    citationLabel: `来源 ${index + 1}`, documentRef: `document:${index + 1}`, contentRef: 'knowledge-base:1',
  }))
  const negative = sanitizeTutorQualityFeedbackSnapshot({
    rating: 'NOT_HELPFUL', questionText: '问题', answerText: '回答', hasAttachment: false, sources,
  })
  assert.equal(negative.sourcesSnapshot!.length, 20)
  assert.equal(negative.sourcesTruncated, true)
})

test('malformed stable references and page ranges fail closed before any snapshot is returned', () => {
  assert.throws(() => sanitizeTutorQualityFeedbackSnapshot({
    rating: 'NOT_HELPFUL', questionText: '问题', answerText: '回答', hasAttachment: false,
    sources: [{ citationLabel: '来源', documentRef: 'https://private.example', contentRef: 'knowledge-base:1' }],
  }), /invalid_tutor_quality_feedback_snapshot_source/)
  assert.throws(() => sanitizeTutorQualityFeedbackSnapshot({
    rating: 'NOT_HELPFUL', questionText: '问题', answerText: '回答', hasAttachment: false,
    sources: [{ citationLabel: '来源', documentRef: 'document:1', contentRef: 'knowledge-base:1', pageStart: 2, pageEnd: 1 }],
  }), /invalid_tutor_quality_feedback_snapshot_source/)
  assert.throws(() => sanitizeTutorQualityFeedbackSnapshot({
    rating: 'NOT_HELPFUL', questionText: '问题', answerText: '回答', hasAttachment: false,
    sources: [{ citationLabel: '来源', documentRef: 'user:9', contentRef: 'knowledge-base:1' }],
  }), /invalid_tutor_quality_feedback_snapshot_source/)
})

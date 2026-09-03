import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { grade8MathLegacySourceIds, parseRequest } from '../scripts/grade8-math-legacy-backfill'

test('grade8 legacy backfill selects exactly one outlined legacy math textbook', () => {
  assert.deepEqual(grade8MathLegacySourceIds({
    grade: { name: '八年级' }, subject: { name: '数学' },
    documents: [
      { id: 467, totalChunks: 106, currentReadyVersionId: null, outlines: [{ id: 1 }] },
      { id: 483, totalChunks: 0, currentReadyVersionId: null, outlines: [] },
    ],
  }), [467])
})

test('grade8 legacy backfill refuses an ambiguous source set', () => {
  assert.throws(() => grade8MathLegacySourceIds({
    grade: { name: '八年级' }, subject: { name: '数学' },
    documents: [
      { id: 467, totalChunks: 1, currentReadyVersionId: null, outlines: [{ id: 1 }] },
      { id: 468, totalChunks: 1, currentReadyVersionId: null, outlines: [{ id: 2 }] },
    ],
  }), /SOURCE_SET_INVALID/)
})

test('grade8 legacy backfill request requires an explicit approved audit shape', () => {
  assert.equal(parseRequest({ schemaVersion: 1, requestRef: 'grade8-1', mode: 'dry-run', knowledgeBaseId: 56, approvedCandidateCount: 1, approvedFailureCount: 0 }).requestRef, 'grade8-1')
  assert.throws(() => parseRequest({ schemaVersion: 1, requestRef: 'bad ref', mode: 'dry-run', knowledgeBaseId: 56, approvedCandidateCount: 1, approvedFailureCount: 0 }), /REQUEST_INVALID/)
})

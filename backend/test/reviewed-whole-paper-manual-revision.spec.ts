import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { createReviewedWholePaperPageBlocks } from '../src/learning-core/implementation/reviewed-whole-paper-state'
import {
  createReviewedWholePaperManualRevision,
  createReviewedWholePaperManualSourceFromOcr,
  createReviewedWholePaperManualSourceFromRevision,
  decodeReviewedWholePaperManualRevision,
} from '../src/learning-core/implementation/reviewed-whole-paper-manual-revision'

const attemptRef = 'reviewed-whole-paper:11111111-1111-1111-1111-111111111111'
const assetRef = '22222222-2222-2222-2222-222222222222'
const assetContentHash = 'a'.repeat(64)

function source() {
  return createReviewedWholePaperManualSourceFromOcr({
    attemptRef, assetRef, assetContentHash, attemptVersion: 3,
    blocks: createReviewedWholePaperPageBlocks({
      assetContentHash, ocrGeneration: 1,
      pages: [{ pageNumber: 1, text: '甲乙丙丁' }, { pageNumber: 2, text: '' }],
    }),
  })
}

test('人工复核 revision 对 OCR source 做 split/edit/insert/remove，并固定 input/output/source/version', () => {
  const initial = source()
  const first = initial.pages[0].segmentRefs[0]
  const revision = createReviewedWholePaperManualRevision({
    source: initial,
    operations: [
      { kind: 'split', segmentRef: first, offset: 2 },
      { kind: 'edit', segmentRef: initial.pages[1].segmentRefs[0], text: '第二页' },
      { kind: 'insert', pageNumber: 1, position: 1, text: '中间' },
    ],
  })
  assert.equal(revision.sourceRevision, 0)
  assert.equal(revision.revision, 1)
  assert.equal(revision.sourceAttemptVersion, 3)
  assert.equal(revision.attemptVersion, 4)
  assert.equal(revision.inputHash, initial.inputHash)
  assert.notEqual(revision.outputHash, revision.inputHash)
  assert.equal(revision.pages[0].segmentRefs.length, 3)
  assert.equal(revision.pages[1].segmentRefs.length, 1)
  const next = createReviewedWholePaperManualSourceFromRevision(decodeReviewedWholePaperManualRevision(revision))
  assert.deepEqual(next.inputHash, revision.outputHash)
  const merged = createReviewedWholePaperManualRevision({
    source: next,
    operations: [{ kind: 'merge', segmentRefs: next.pages[0].segmentRefs.slice(0, 2) }],
  })
  assert.equal(merged.pages[0].segmentRefs.length, 2)
  const removed = createReviewedWholePaperManualRevision({
    source: initial,
    operations: [{ kind: 'remove', segmentRef: initial.pages[1].segmentRefs[0] }],
  })
  assert.deepEqual(removed.pages[1].segmentRefs, [])
})

test('人工复核拒绝 hash 漂移、非连续 merge 和超过 25 次操作', () => {
  const initial = source()
  assert.throws(() => createReviewedWholePaperManualRevision({ source: { ...initial, inputHash: 'b'.repeat(64) }, operations: [] }), /manual_revision_invalid/)
  assert.throws(() => createReviewedWholePaperManualRevision({
    source: initial,
    operations: [{ kind: 'merge', segmentRefs: [initial.pages[0].segmentRefs[0], initial.pages[1].segmentRefs[0]] }],
  }), /manual_revision_invalid/)
  assert.throws(() => createReviewedWholePaperManualRevision({
    source: initial,
    operations: Array.from({ length: 26 }, () => ({ kind: 'remove' as const, segmentRef: initial.pages[0].segmentRefs[0] })),
  }), /manual_revision_invalid/)
})

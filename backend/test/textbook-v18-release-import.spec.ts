import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { checkPinnedBytes, checkV18Readback, GRADE7_V18_REQUEST } from '../src/knowledge-admin/grade7-math-v18-release-import.cli'

test('V18 release operation is pinned to one textbook and three exact input files', () => {
  assert.equal(GRADE7_V18_REQUEST.knowledgeBaseId, 63)
  assert.equal(GRADE7_V18_REQUEST.sourceSha256, '6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea')
  assert.equal(Object.keys(GRADE7_V18_REQUEST.files).length, 3)
  const bytes = Buffer.from('synthetic content fixture')
  const descriptor = { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }
  checkPinnedBytes(bytes, descriptor)
  assert.throws(() => checkPinnedBytes(Buffer.from('modified'), descriptor), /INPUT_HASH_MISMATCH/)
  assert.throws(() => checkPinnedBytes(bytes, { ...descriptor, sha256: 'a'.repeat(64) }), /INPUT_HASH_MISMATCH/)
})
test('V18 server readback compares full contents and graph metadata, allowing JSONB key order only', () => {
  const expected: any = { contents: [{ type: 'TEXTBOOK_QUESTION_CARD', content: '原题', pageNumber: 3, metadata: { textbookBlockKey: 'q:1', questionCard: { questionRef: 'q:1', figureRefs: ['f:1'], parts: [{ text: '子问' }] } } }], artifactMetadata: { structuredTextbook: { schemaVersion: 'v3', figures: [{ figureRef: 'f:1', imageDataUrl: 'verified-image' }] } } }
  const rows: any[] = [{ contentType: 'TEXTBOOK_QUESTION_CARD', content: '原题', pageNumber: 3, metadata: { questionCard: { parts: [{ text: '子问' }], figureRefs: ['f:1'], questionRef: 'q:1' }, textbookBlockKey: 'q:1' } }, { contentType: 'TEXTBOOK_SOURCE_PAGE', content: '原书对照' }]
  checkV18Readback(expected, rows, expected.artifactMetadata)
  assert.throws(() => checkV18Readback(expected, [{ ...rows[0], content: '缺失子问' }], expected.artifactMetadata), /CONTENT_READBACK_MISMATCH/)
  assert.throws(() => checkV18Readback(expected, [], expected.artifactMetadata), /CONTENT_SET_MISMATCH/)
  assert.throws(() => checkV18Readback(expected, [rows[0], rows[0]], expected.artifactMetadata), /CONTENT_SET_MISMATCH/)
  assert.throws(() => checkV18Readback(expected, rows, { structuredTextbook: { figures: [] } }), /MANIFEST_READBACK_MISMATCH/)
})

test('V18 readback accepts the Prisma JSON coordinate roundtrip but rejects changed geometry, hashes and counts', () => {
  const expected: any = { contents: [{ type: 'TEXTBOOK_SOURCE_BLOCK', content: '合成正文', metadata: { textbookBlockKey: 'source:1' } }], artifactMetadata: { structuredTextbook: { counts: { figures: 1 }, figures: [{ figureRef: 'figure:1', normalizedLTRB: [.1, .1, .5, .34500000000000003], imageDataUrl: 'verified-image', deliveryImageSha256: 'a'.repeat(64) }] } } }
  const rows = [{ contentType: 'TEXTBOOK_SOURCE_BLOCK', content: '合成正文', metadata: { textbookBlockKey: 'source:1' } }]
  const original = JSON.stringify(expected)
  const manifest = JSON.parse(JSON.stringify(expected.artifactMetadata))
  manifest.structuredTextbook.figures[0].normalizedLTRB[3] = .345
  assert.doesNotThrow(() => checkV18Readback(expected, rows, manifest))
  assert.equal(JSON.stringify(expected), original, 'readback must not mutate the verified package')
  const changedGeometry = structuredClone(manifest)
  changedGeometry.structuredTextbook.figures[0].normalizedLTRB[3] += 1e-8
  assert.throws(() => checkV18Readback(expected, rows, changedGeometry), /MANIFEST_READBACK_MISMATCH/)
  const changedHash = structuredClone(manifest)
  changedHash.structuredTextbook.figures[0].deliveryImageSha256 = 'b'.repeat(64)
  assert.throws(() => checkV18Readback(expected, rows, changedHash), /MANIFEST_READBACK_MISMATCH/)
  const changedCount = structuredClone(manifest)
  changedCount.structuredTextbook.counts.figures = 2
  assert.throws(() => checkV18Readback(expected, rows, changedCount), /MANIFEST_READBACK_MISMATCH/)
})

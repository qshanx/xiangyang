import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import {
  DocumentVersionBackfillApplier,
  LegacyDocumentSnapshot,
  legacyArtifactDigests,
} from '../src/knowledge-admin/document-version-backfill-applier'
import { assertDocumentVersionBackfillApplyGate } from '../scripts/apply-document-version-backfill'

const hash = (value: string) => createHash('sha256').update(value).digest('hex')

function snapshot(): LegacyDocumentSnapshot {
  const content = '勾股定理正文'
  const normalizedContent = '勾股定理正文'
  const chunk = '勾股定理正文'
  return {
    document: {
      id: 467, uploadedById: 7, fileName: 'grade-8-upper.pdf', fileType: 'application/pdf', filePath: 'uploads/grade-8-upper.pdf',
      fileHash: hash('source'), fileSizeBytes: 6, chunkStatus: 2, totalChunks: 1, totalPages: 10, totalSheets: 0, totalRows: 0,
      failureReason: null, qualityStatus: 1, qualityCheckedAt: new Date('2026-08-01T00:00:00.000Z'),
    },
    contents: [{ id: 1, knowledgeBaseId: 80, contentType: 'PAGE', pageNumber: 1, sheetName: null, rowIndex: null, sectionIndex: null, title: null, content, charCount: content.length, sortOrder: 0, metadata: null }],
    blocks: [{ id: 2, knowledgeBaseId: 80, blockIndex: 0, blockType: 'TEXT', content, normalizedContent, isPreviewVisible: true, isRagEligible: true, qualityLevel: 'PASS', issueReasons: null, stats: null, source: { pageNumber: 1 } }],
    chunks: [{ id: 3, chunkIndex: 0, content: chunk, contentHash: hash(chunk), tokenCount: 6, blockIdRange: { blockIndices: [0] }, metadata: { pageNumber: 1 } }],
    outlines: [{ id: 4, chapterNo: 1, chapterLabel: '第一章', chapterTitle: '勾股定理', chunkStartIndex: 0, chunkEndIndex: 0, pageStart: 1, pageEnd: 10, sourceText: '第一章 勾股定理', confidence: 'high', sortOrder: 0,
      sections: [{ id: 5, sectionNo: '1', sectionTitle: '探索勾股定理', pageNumber: 1, sortOrder: 0 }] }],
    embeddings: [],
  }
}

function harness(input = snapshot(), replayBuilding = false) {
  let copied = 0
  let cleaned = 0
  const state: any = { status: 'none', artifacts: null }
  const versioning: any = {
    begin: async () => replayBuilding
      ? ({ versionRef: 'document-version:467:1', generation: 1, stateVersion: 2, status: 'building' })
      : ({ versionRef: 'document-version:467:1', generation: 1, stateVersion: 1, attemptToken: 'attempt', status: 'building' }),
    inspectBuild: async () => ({ versionRef: 'document-version:467:1', status: 'building', stateVersion: 2, structureContentHash: null }),
    resumeBuilding: async () => ({ versionRef: 'document-version:467:1', generation: 1, stateVersion: 3, attemptToken: 'resumed-attempt', status: 'building' }),
    writeArtifacts: async (artifacts: any) => { state.artifacts = artifacts; state.status = 'building'; return { stateVersion: 2 } },
    promoteDocument: async () => { state.status = 'ready'; return { versionRef: 'document-version:467:1', status: 'ready' } },
  }
  const storage: any = {
    copyLegacyToStaging: async () => { copied += 1; return { storageObjectRef: 'staging/backfill-467/source', sha256: hash('source'), sizeBytes: 6 } },
    authorizeStagingCleanup: async (storageObjectRef: string) => ({ storageObjectRef, authorizationRef: 'cleanup' }),
    cleanupStaging: async () => { cleaned += 1 },
  }
  const applier = new DocumentVersionBackfillApplier({ read: async () => input }, versioning, storage)
  return { applier, state, copied: () => copied, cleaned: () => cleaned }
}

function candidate(input = snapshot()) {
  return {
    documentId: 467, candidateRef: 'document-version:467:1', idempotencyKey: 'backfill:generation1:467', policyRef: hash('policy'),
    policySnapshot: { documentKind: 'textbook' as const, retrievalMode: 'lexical' as const, retrievalModelAlias: null, retrievalDimension: null },
    sourceHash: hash('source'), artifactDigests: legacyArtifactDigests(input), inputFingerprint: hash('input'), status: 'candidate' as const,
  }
}

test('an audited legacy textbook becomes one ready immutable generation while the legacy source stays outside lifecycle mutation', async () => {
  const f = harness()
  const result = await f.applier.apply(candidate())

  assert.deepEqual(result, { versionRef: 'document-version:467:1', status: 'ready' })
  assert.equal(f.state.status, 'ready')
  assert.equal(f.state.artifacts.contents[0].contentRef, 'document-content-version:document-version:467:1:0')
  assert.equal(f.state.artifacts.outlines[0].outlineRef, 'document-outline-version:document-version:467:1:1')
  assert.equal(f.state.artifacts.sections[0].sectionRef, 'document-section-version:document-outline-version:document-version:467:1:1:1')
  assert.equal(f.copied(), 1)
  assert.equal(f.cleaned(), 1)
})

test('artifact drift after the approved audit fails before source staging or version allocation', async () => {
  const changed = snapshot()
  changed.contents[0].content = '已漂移正文'
  changed.contents[0].charCount = changed.contents[0].content.length
  const f = harness(changed)

  await assert.rejects(f.applier.apply(candidate()), { message: 'BACKFILL_ARTIFACT_DIGEST_DRIFT' })
  assert.equal(f.copied(), 0)
  assert.equal(f.state.status, 'none')
})

test('the legacy backfill cannot publish a vector candidate even when the source and artifacts are audited', async () => {
  const f = harness()
  const audited = candidate()
  await assert.rejects(f.applier.apply({
    ...audited,
    policySnapshot: { ...audited.policySnapshot, retrievalMode: 'vector', retrievalModelAlias: 'synthetic', retrievalDimension: 2 },
  }), { message: 'BACKFILL_CANDIDATE_UNSUPPORTED' })
  assert.equal(f.copied(), 0)
  assert.equal(f.state.status, 'none')
})

test('a replay resumes an interrupted building generation instead of allocating generation two', async () => {
  const f = harness(snapshot(), true)
  const result = await f.applier.apply(candidate())
  assert.deepEqual(result, { versionRef: 'document-version:467:1', status: 'ready' })
  assert.equal(f.state.status, 'ready')
  assert.equal(f.state.artifacts.expectedStateVersion, 3)
})

test('backfill deterministically excludes hidden non-RAG failed noise and derives the new root quality from retained blocks', async () => {
  const input = snapshot()
  input.document.qualityStatus = 2
  input.blocks.push({ id: 9, knowledgeBaseId: 80, blockIndex: 1, blockType: 'noise', content: '页眉噪声', normalizedContent: '页眉噪声', isPreviewVisible: false, isRagEligible: false, qualityLevel: 'FAILED', issueReasons: ['noise'], stats: null, source: { pageNumber: 1 } })
  const f = harness(input)
  await f.applier.apply(candidate(input))
  assert.equal(f.state.artifacts.blocks.length, 1)
  assert.equal(f.state.artifacts.rootProjection.qualityStatus, 1)
  assert.equal(f.state.artifacts.manifest.blocks, 1)
})

test('a failed block that is visible or RAG-eligible cannot be normalized into a ready generation', async () => {
  const input = snapshot()
  input.blocks[0].qualityLevel = 'FAILED'
  const f = harness(input)
  await assert.rejects(f.applier.apply(candidate(input)), { message: 'BACKFILL_FAILED_BLOCK_UNSAFE' })
  assert.equal(f.copied(), 0)
})

test('apply entrypoint stays default-off and requires an explicit audit report, backup, and approved counts', () => {
  const input = {
    auditRunRef: 'grade8-backfill-20260831', policyFile: '/tmp/policy.json', reportFile: '/tmp/report.json',
    backupRef: 'backup:grade8-20260831', approvedCandidateCount: '2', approvedFailureCount: '0',
  }
  assert.throws(() => assertDocumentVersionBackfillApplyGate(input, {}), { message: 'DOCUMENT_VERSIONING_CUTOVER_DISABLED' })
  assert.throws(() => assertDocumentVersionBackfillApplyGate({ ...input, backupRef: '' }, { DOCUMENT_VERSIONING_CUTOVER_ENABLED: 'true' }), { message: 'BACKFILL_APPLY_ARGUMENT_REQUIRED' })
  assert.doesNotThrow(() => assertDocumentVersionBackfillApplyGate(input, { DOCUMENT_VERSIONING_CUTOVER_ENABLED: 'true' }))
})

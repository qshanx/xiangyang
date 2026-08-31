import * as assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, symlinkSync, writeFileSync } from 'node:fs'
import { test } from 'node:test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  auditDocumentVersionBackfill,
  assertB1ApplyDisabled,
  BackfillAuditReadStore,
  LegacyBackfillDocument,
  LocalSourceHashReader,
  PrismaDocumentVersionBackfillReadStore,
  SourceHashReader,
  validateBackfillApplyApproval,
} from '../scripts/audit-document-version-backfill'

const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex')

function document(id: number, textbookId: number | null = 9): LegacyBackfillDocument {
  return {
    id,
    uploadedById: 71,
    filePath: `/private-source/${id}.pdf`,
    fileHash: hash(`source-${id}`),
    fileSizeBytes: Buffer.byteLength(`source-${id}`),
    knowledgeBase: { textbookId },
    artifactCounts: { content: 2, block: 2, chunk: 2, outline: 1, section: 2 },
    artifactDigests: {
      content: hash(`content-artifacts-${id}`),
      block: hash(`block-artifacts-${id}`),
      chunk: hash(`chunk-artifacts-${id}`),
      outline: hash(`outline-artifacts-${id}`),
      section: hash(`section-artifacts-${id}`),
      retrieval: hash(`retrieval-artifacts-${id}`),
    },
    chunks: [
      { id: id * 10 + 1, contentHash: hash(`chunk-${id}-1`) },
      { id: id * 10 + 2, contentHash: hash(`chunk-${id}-2`) },
    ],
    embeddings: [
      { chunkId: id * 10 + 1, embeddingModel: 'bge-m3', dimension: 1024, inputContentHash: hash(`chunk-${id}-1`) },
      { chunkId: id * 10 + 2, embeddingModel: 'bge-m3', dimension: 1024, inputContentHash: hash(`chunk-${id}-2`) },
    ],
  }
}

function store(documents: LegacyBackfillDocument[], pageSizes: number[] = []): BackfillAuditReadStore {
  return {
    async listDocumentsAfter(afterId, take) {
      pageSizes.push(take)
      return documents.filter(item => item.id > afterId).sort((a, b) => a.id - b.id).slice(0, take)
    },
  }
}

function sourceReader(): SourceHashReader {
  return {
    async read(document) {
      const value = `source-${document.id}`
      return { sha256: hash(value), sizeBytes: Buffer.byteLength(value) }
    },
  }
}

function policy(entries: unknown[]): Buffer {
  return Buffer.from(JSON.stringify({ schemaVersion: 1, documents: entries }))
}

test('dry-run uses stable document-id keyset pages, records generation-one candidates, and is deterministic without leaking source names', async () => {
  const pageSizes: number[] = []
  const input = policy([
    { documentId: 8, documentKind: 'textbook', retrievalMode: 'vector', retrievalModelAlias: 'bge-m3', retrievalDimension: 1024 },
    { documentId: 3, documentKind: 'textbook', retrievalMode: 'lexical' },
  ])
  const documents = [document(8), document(3)]

  const first = await auditDocumentVersionBackfill({ policyBytes: input, store: store(documents, pageSizes), sourceReader: sourceReader(), pageSize: 1 })
  const second = await auditDocumentVersionBackfill({ policyBytes: input, store: store(documents), sourceReader: sourceReader(), pageSize: 1 })

  assert.deepEqual(first.items.map(item => item.documentId), [3, 8])
  assert.deepEqual(pageSizes, [1, 1, 1])
  assert.equal(first.items[0].candidateRef, 'document-version:3:1')
  assert.equal(first.items[0].idempotencyKey, 'backfill:generation1:3')
  assert.equal(first.items[0].status, 'candidate')
  assert.equal(first.items[0].artifactManifest.retrieval.status, 'not_required')
  assert.equal(first.items[1].artifactManifest.retrieval.status, 'complete')
  assert.equal(first.items[1].nextCursor, 8)
  assert.equal(first.policyRef, hash(input))
  assert.equal(first.reportHash, second.reportHash)
  assert.deepEqual(first, second)
  assert.equal(JSON.stringify(first).includes('/private-source/'), false)
  assert.equal(JSON.stringify(first).includes('.pdf'), false)
})

test('missing policy, unknown policy values, textbook relation conflicts, and incomplete vector inputs fail closed with stable codes', async () => {
  const textbook = document(1)
  const genericAgainstTextbook = document(2)
  const badVector = document(4)
  const unknownPolicy = document(5)
  const unknownMode = document(6)
  badVector.embeddings[1].dimension = 768
  const report = await auditDocumentVersionBackfill({
    policyBytes: policy([
      { documentId: 2, documentKind: 'generic', retrievalMode: 'lexical' },
      { documentId: 4, documentKind: 'textbook', retrievalMode: 'vector', retrievalModelAlias: 'bge-m3', retrievalDimension: 1024 },
      { documentId: 5, documentKind: 'unknown', retrievalMode: 'lexical' },
      { documentId: 6, documentKind: 'textbook', retrievalMode: 'hybrid' },
    ]),
    store: store([textbook, genericAgainstTextbook, badVector, unknownPolicy, unknownMode]),
    sourceReader: sourceReader(),
  })

  assert.deepEqual(report.items.map(item => [item.documentId, item.status, item.failureCodes]), [
    [1, 'failed', ['POLICY_ENTRY_MISSING']],
    [2, 'failed', ['DOCUMENT_KIND_TEXTBOOK_CONFLICT']],
    [4, 'failed', ['VECTOR_DIMENSION_MISMATCH']],
    [5, 'failed', ['POLICY_DOCUMENT_KIND_INVALID']],
    [6, 'failed', ['POLICY_RETRIEVAL_MODE_INVALID']],
  ])
})

test('candidate fingerprint changes when full legacy artifact content drifts without count changes', async () => {
  const input = policy([{ documentId: 21, documentKind: 'textbook', retrievalMode: 'lexical' }])
  const before = document(21)
  const after = document(21)
  after.artifactDigests = { ...after.artifactDigests, content: hash('changed-content-with-the-same-row-count') }

  const first = await auditDocumentVersionBackfill({ policyBytes: input, store: store([before]), sourceReader: sourceReader() })
  const second = await auditDocumentVersionBackfill({ policyBytes: input, store: store([after]), sourceReader: sourceReader() })

  assert.equal(first.items[0].artifactManifest.content, 'present')
  assert.equal(second.items[0].artifactManifest.content, 'present')
  assert.notEqual(first.items[0].inputFingerprint, second.items[0].inputFingerprint)
  assert.equal(first.items[0].artifactDigests.content, before.artifactDigests.content)
})

test('local source reader stays inside an explicit trusted root and rejects symlinks and size drift', async () => {
  const root = mkdtempSync(join(tmpdir(), 'issue106-source-root-'))
  const outside = mkdtempSync(join(tmpdir(), 'issue106-source-outside-'))
  writeFileSync(join(root, 'safe.pdf'), 'source-31')
  writeFileSync(join(outside, 'secret.pdf'), 'secret')
  symlinkSync(join(outside, 'secret.pdf'), join(root, 'link.pdf'))
  const reader = new LocalSourceHashReader(root, 1024)

  assert.deepEqual(await reader.read({ id: 31, filePath: 'safe.pdf', fileSizeBytes: 9 }), { sha256: hash('source-31'), sizeBytes: 9 })
  await assert.rejects(() => reader.read({ id: 31, filePath: join(outside, 'secret.pdf'), fileSizeBytes: 6 }), { message: 'SOURCE_PATH_UNSAFE' })
  await assert.rejects(() => reader.read({ id: 31, filePath: 'link.pdf', fileSizeBytes: 6 }), { message: 'SOURCE_PATH_UNSAFE' })
  await assert.rejects(() => reader.read({ id: 31, filePath: 'safe.pdf', fileSizeBytes: 8 }), { message: 'SOURCE_SIZE_UNSAFE' })
  await assert.rejects(() => new LocalSourceHashReader(undefined).read({ id: 31, filePath: 'safe.pdf', fileSizeBytes: 9 }), { message: 'SOURCE_ROOT_REQUIRED' })
})

test('source and legacy artifacts are checked without object-store/database writes', async () => {
  const incomplete = document(10, null)
  incomplete.artifactCounts = { content: 0, block: 0, chunk: 0, outline: 7, section: 9 }
  incomplete.fileHash = hash('another-file')
  const report = await auditDocumentVersionBackfill({
    policyBytes: policy([{ documentId: 10, documentKind: 'generic', retrievalMode: 'lexical' }]),
    store: store([incomplete]),
    sourceReader: sourceReader(),
  })

  assert.deepEqual(report.items[0].failureCodes, [
    'ARTIFACT_BLOCK_MISSING',
    'ARTIFACT_CHUNK_MISSING',
    'ARTIFACT_CONTENT_MISSING',
    'SOURCE_HASH_MISMATCH',
  ])
  assert.deepEqual(report.items[0].artifactManifest, {
    source: 'present', content: 'missing', block: 'missing', chunk: 'missing', outline: 'not_applicable', section: 'not_applicable', retrieval: { status: 'not_required' },
  })
})

test('apply is deliberately rejected by the default-off B1 cutover gate even with complete approval arguments', () => {
  assert.throws(
    () => assertB1ApplyDisabled({
      apply: true,
      auditRunRef: 'audit:106', reportFile: '/tmp/report.json', policyFile: '/tmp/policy.json', backupRef: 'backup:106',
      approvedCandidateCount: '2', approvedFailureCount: '1',
    }, {}),
    { message: 'DOCUMENT_VERSIONING_CUTOVER_DISABLED' },
  )
})

test('CLI accepts the specified separated apply arguments and stops at the default-off gate before reading any policy path', () => {
  const result = spawnSync(process.execPath, [
    '--require', 'ts-node/register', 'scripts/audit-document-version-backfill.ts',
    '--apply', '--policy-file', '/does-not-exist/policy.json', '--audit-run-ref', 'audit:106', '--report-file', '/tmp/report.json',
    '--backup-ref', 'backup:106', '--approved-candidate-count', '0', '--approved-failure-count', '0',
  ], { cwd: `${__dirname}/..`, encoding: 'utf8' })

  assert.equal(result.status, 1)
  assert.equal(result.stderr, 'DOCUMENT_VERSIONING_CUTOVER_DISABLED\n')
})

test('approval validation closes on policy bytes, report hash, counts, or current input fingerprint drift without invoking apply', async () => {
  const input = policy([{ documentId: 12, documentKind: 'textbook', retrievalMode: 'lexical' }])
  const report = await auditDocumentVersionBackfill({ policyBytes: input, store: store([document(12)]), sourceReader: sourceReader() })
  const current = new Map([[12, report.items[0].inputFingerprint]])

  assert.doesNotThrow(() => validateBackfillApplyApproval({
    policyBytes: input, report, approvedCandidateCount: '1', approvedFailureCount: '0', currentInputFingerprints: current,
  }))
  assert.throws(() => validateBackfillApplyApproval({
    policyBytes: Buffer.from(`${input}\n`), report, approvedCandidateCount: '1', approvedFailureCount: '0', currentInputFingerprints: current,
  }), { message: 'POLICY_REF_MISMATCH' })
  assert.throws(() => validateBackfillApplyApproval({
    policyBytes: input, report: { ...report, reportHash: '0'.repeat(64) }, approvedCandidateCount: '1', approvedFailureCount: '0', currentInputFingerprints: current,
  }), { message: 'REPORT_HASH_MISMATCH' })
  assert.throws(() => validateBackfillApplyApproval({
    policyBytes: input, report, approvedCandidateCount: '2', approvedFailureCount: '0', currentInputFingerprints: current,
  }), { message: 'APPROVED_CANDIDATE_COUNT_MISMATCH' })
  assert.throws(() => validateBackfillApplyApproval({
    policyBytes: input, report, approvedCandidateCount: '1', approvedFailureCount: '0', currentInputFingerprints: new Map([[12, 'changed']]),
  }), { message: 'INPUT_FINGERPRINT_DRIFT' })
})

test('targeted audit store scopes keyset reads to the explicitly approved document ids', async () => {
  let where: unknown
  const prisma: any = {
    knowledgeDocument: {
      findMany: async (input: any) => { where = input.where; return [] },
    },
  }
  const result = await new PrismaDocumentVersionBackfillReadStore(prisma, [467, 483]).listDocumentsAfter(100, 20)
  assert.deepEqual(result, [])
  assert.deepEqual(where, { id: { gt: 100, in: [467, 483] } })
})

import { createHash } from 'node:crypto'
import { createReadStream, readFileSync, writeFileSync } from 'node:fs'
import { lstat, realpath } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { legacyArtifactDigests } from '../src/knowledge-admin/document-version-backfill-applier'

type DocumentKind = 'textbook' | 'generic'
type RetrievalMode = 'lexical' | 'vector'

type PolicyEntry = {
  documentId: number
  documentKind: unknown
  retrievalMode: unknown
  retrievalModelAlias?: unknown
  retrievalDimension?: unknown
}

type BackfillPolicy = { schemaVersion: 1; documents: PolicyEntry[] }

export type LegacyBackfillDocument = {
  id: number
  uploadedById: number
  filePath: string
  fileHash: string
  fileSizeBytes: number
  knowledgeBase: { textbookId: number | null }
  artifactCounts: { content: number; block: number; chunk: number; outline: number; section: number }
  artifactDigests: { content: string; block: string; chunk: string; outline: string; section: string; retrieval: string }
  chunks: Array<{ id: number; contentHash: string }>
  embeddings: Array<{ chunkId: number; embeddingModel: string; dimension: number; inputContentHash?: string | null }>
}

export interface BackfillAuditReadStore {
  listDocumentsAfter(afterId: number, take: number): Promise<LegacyBackfillDocument[]>
}

export interface SourceHashReader {
  read(document: Pick<LegacyBackfillDocument, 'id' | 'filePath' | 'fileSizeBytes'>): Promise<{ sha256: string; sizeBytes: number }>
}

type ArtifactManifest = {
  source: 'present' | 'missing'
  content: 'present' | 'missing'
  block: 'present' | 'missing'
  chunk: 'present' | 'missing'
  outline: 'present' | 'missing' | 'not_applicable'
  section: 'present' | 'missing' | 'not_applicable'
  retrieval: { status: 'not_required' | 'complete' | 'incomplete' }
}

export type BackfillAuditItem = {
  documentId: number
  candidateRef: string
  idempotencyKey: string
  policyRef: string
  policySnapshot: { documentKind: DocumentKind | null; retrievalMode: RetrievalMode | null; retrievalModelAlias: string | null; retrievalDimension: number | null }
  sourceHash: string | null
  artifactManifest: ArtifactManifest
  artifactDigests: LegacyBackfillDocument['artifactDigests']
  inputFingerprint: string | null
  status: 'candidate' | 'failed'
  failureCodes: string[]
  nextCursor: number
}

export type BackfillAuditReport = {
  schemaVersion: 1
  mode: 'dry_run'
  policyRef: string
  nextCursor: number | null
  summary: { total: number; candidates: number; failures: number }
  items: BackfillAuditItem[]
  reportHash: string
}

export class BackfillAuditError extends Error {
  constructor(readonly code: string) {
    super(code)
  }
}

const sha256 = (value: string | Uint8Array) => createHash('sha256').update(value).digest('hex')

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  const object = value as Record<string, unknown>
  return `{${Object.keys(object).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(object[key])}`).join(',')}}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function parseDocumentVersionBackfillPolicy(policyBytes: Uint8Array): { policy: BackfillPolicy; policyRef: string } {
  let parsed: unknown
  try {
    parsed = JSON.parse(Buffer.from(policyBytes).toString('utf8'))
  } catch {
    throw new BackfillAuditError('POLICY_JSON_INVALID')
  }
  if (!isRecord(parsed) || parsed.schemaVersion !== 1 || !Array.isArray(parsed.documents)) {
    throw new BackfillAuditError('POLICY_SHAPE_INVALID')
  }
  if (!parsed.documents.every(isRecord)) throw new BackfillAuditError('POLICY_ENTRY_INVALID')
  return { policy: parsed as BackfillPolicy, policyRef: sha256(policyBytes) }
}

function validDocumentKind(value: unknown): value is DocumentKind {
  return value === 'textbook' || value === 'generic'
}

function validRetrievalMode(value: unknown): value is RetrievalMode {
  return value === 'lexical' || value === 'vector'
}

function policyProblems(entry: PolicyEntry | undefined, document: LegacyBackfillDocument): string[] {
  if (!entry) return ['POLICY_ENTRY_MISSING']
  const problems: string[] = []
  if (!Number.isSafeInteger(entry.documentId) || entry.documentId !== document.id) problems.push('POLICY_DOCUMENT_ID_INVALID')
  if (!validDocumentKind(entry.documentKind)) problems.push('POLICY_DOCUMENT_KIND_INVALID')
  if (!validRetrievalMode(entry.retrievalMode)) problems.push('POLICY_RETRIEVAL_MODE_INVALID')
  if (entry.retrievalMode === 'vector') {
    if (typeof entry.retrievalModelAlias !== 'string' || entry.retrievalModelAlias.trim().length === 0) problems.push('VECTOR_MODEL_ALIAS_MISSING')
    if (!Number.isInteger(entry.retrievalDimension) || Number(entry.retrievalDimension) <= 0) problems.push('VECTOR_DIMENSION_INVALID')
  } else if (entry.retrievalModelAlias !== undefined || entry.retrievalDimension !== undefined) {
    problems.push('LEXICAL_POLICY_HAS_VECTOR_FIELDS')
  }
  if (validDocumentKind(entry.documentKind)) {
    if (entry.documentKind === 'textbook' && document.knowledgeBase.textbookId === null) problems.push('DOCUMENT_KIND_TEXTBOOK_CONFLICT')
    if (entry.documentKind === 'generic' && document.knowledgeBase.textbookId !== null) problems.push('DOCUMENT_KIND_TEXTBOOK_CONFLICT')
  }
  return problems
}

function artifactManifest(document: LegacyBackfillDocument, policy: PolicyEntry | undefined, sourcePresent: boolean): ArtifactManifest {
  const textbook = policy?.documentKind === 'textbook'
  const vector = policy?.retrievalMode === 'vector'
  return {
    source: sourcePresent ? 'present' : 'missing',
    content: document.artifactCounts.content > 0 ? 'present' : 'missing',
    block: document.artifactCounts.block > 0 ? 'present' : 'missing',
    chunk: document.artifactCounts.chunk > 0 ? 'present' : 'missing',
    outline: textbook ? (document.artifactCounts.outline > 0 ? 'present' : 'missing') : 'not_applicable',
    section: textbook ? (document.artifactCounts.section > 0 ? 'present' : 'missing') : 'not_applicable',
    retrieval: { status: vector ? 'incomplete' : 'not_required' },
  }
}

function artifactProblems(manifest: ArtifactManifest): string[] {
  const failures: string[] = []
  if (manifest.source === 'missing') failures.push('SOURCE_READ_FAILED')
  if (manifest.content === 'missing') failures.push('ARTIFACT_CONTENT_MISSING')
  if (manifest.block === 'missing') failures.push('ARTIFACT_BLOCK_MISSING')
  if (manifest.chunk === 'missing') failures.push('ARTIFACT_CHUNK_MISSING')
  if (manifest.outline === 'missing') failures.push('ARTIFACT_OUTLINE_MISSING')
  if (manifest.section === 'missing') failures.push('ARTIFACT_SECTION_MISSING')
  return failures
}

function vectorProblems(document: LegacyBackfillDocument, policy: PolicyEntry | undefined): string[] {
  if (policy?.retrievalMode !== 'vector') return []
  const failures: string[] = []
  const expected = new Map(document.chunks.map(chunk => [chunk.id, chunk]))
  const embeddings = document.embeddings.filter(embedding => expected.has(embedding.chunkId))
  if (expected.size === 0 || embeddings.length !== expected.size || new Set(embeddings.map(item => item.chunkId)).size !== expected.size) {
    failures.push('VECTOR_COVERAGE_INCOMPLETE')
  }
  if (embeddings.some(item => item.embeddingModel !== policy.retrievalModelAlias)) failures.push('VECTOR_MODEL_MISMATCH')
  if (embeddings.some(item => item.dimension !== policy.retrievalDimension)) failures.push('VECTOR_DIMENSION_MISMATCH')
  if (embeddings.some(item => item.inputContentHash !== expected.get(item.chunkId)?.contentHash)) failures.push('VECTOR_INPUT_HASH_MISMATCH')
  return failures
}

function completeRetrievalManifest(manifest: ArtifactManifest, failures: string[]): ArtifactManifest {
  if (manifest.retrieval.status === 'not_required') return manifest
  return { ...manifest, retrieval: { status: failures.some(code => code.startsWith('VECTOR_')) ? 'incomplete' : 'complete' } }
}

export async function auditDocumentVersionBackfill(input: {
  policyBytes: Uint8Array
  store: BackfillAuditReadStore
  sourceReader: SourceHashReader
  pageSize?: number
}): Promise<BackfillAuditReport> {
  const { policy, policyRef } = parseDocumentVersionBackfillPolicy(input.policyBytes)
  const pageSize = input.pageSize ?? 20
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) throw new BackfillAuditError('PAGE_SIZE_INVALID')
  const policyByDocument = new Map<number, PolicyEntry>()
  const duplicatePolicyDocuments = new Set<number>()
  for (const entry of policy.documents) {
    if (!Number.isSafeInteger(entry.documentId)) continue
    if (policyByDocument.has(entry.documentId)) duplicatePolicyDocuments.add(entry.documentId)
    policyByDocument.set(entry.documentId, entry)
  }

  const items: BackfillAuditItem[] = []
  let cursor = 0
  while (true) {
    const page = await input.store.listDocumentsAfter(cursor, pageSize)
    if (page.length === 0) break
    const ordered = [...page].sort((left, right) => left.id - right.id)
    if (ordered.some(item => item.id <= cursor)) throw new BackfillAuditError('DOCUMENT_PAGE_ORDER_INVALID')
    for (const document of ordered) {
      const entry = policyByDocument.get(document.id)
      const failures = policyProblems(entry, document)
      if (duplicatePolicyDocuments.has(document.id)) failures.push('POLICY_ENTRY_DUPLICATE')
      let source: { sha256: string; sizeBytes: number } | null = null
      try {
        source = await input.sourceReader.read(document)
      } catch {
        failures.push('SOURCE_READ_FAILED')
      }
      const manifest = artifactManifest(document, entry, source !== null)
      failures.push(...artifactProblems(manifest).filter(code => !failures.includes(code)))
      if (source) {
        if (!/^[a-f0-9]{64}$/i.test(document.fileHash)) failures.push('SOURCE_LEGACY_HASH_INVALID')
        else if (source.sha256.toLowerCase() !== document.fileHash.toLowerCase()) failures.push('SOURCE_HASH_MISMATCH')
        if (!Number.isSafeInteger(document.fileSizeBytes) || source.sizeBytes !== document.fileSizeBytes) failures.push('SOURCE_SIZE_MISMATCH')
      }
      const vectorFailures = vectorProblems(document, entry)
      failures.push(...vectorFailures)
      const completeManifest = completeRetrievalManifest(manifest, vectorFailures)
      const snapshot = {
        documentKind: validDocumentKind(entry?.documentKind) ? entry.documentKind : null,
        retrievalMode: validRetrievalMode(entry?.retrievalMode) ? entry.retrievalMode : null,
        retrievalModelAlias: typeof entry?.retrievalModelAlias === 'string' ? entry.retrievalModelAlias : null,
        retrievalDimension: Number.isInteger(entry?.retrievalDimension) ? Number(entry?.retrievalDimension) : null,
      }
      const candidateRef = `document-version:${document.id}:1`
      const inputFingerprint = source === null ? null : sha256(canonicalJson({
        documentId: document.id,
        createdById: document.uploadedById,
        candidateRef,
        idempotencyKey: `backfill:generation1:${document.id}`,
        policyRef,
        policySnapshot: snapshot,
        source: { sha256: source.sha256, sizeBytes: source.sizeBytes },
        artifactManifest: completeManifest,
        artifactDigests: document.artifactDigests,
        chunks: document.chunks.map(chunk => ({ id: chunk.id, contentHash: chunk.contentHash })),
        embeddings: document.embeddings.map(item => ({ chunkId: item.chunkId, embeddingModel: item.embeddingModel, dimension: item.dimension, inputContentHash: item.inputContentHash ?? null })),
      }))
      items.push({
        documentId: document.id,
        candidateRef,
        idempotencyKey: `backfill:generation1:${document.id}`,
        policyRef,
        policySnapshot: snapshot,
        sourceHash: source?.sha256 ?? null,
        artifactManifest: completeManifest,
        artifactDigests: document.artifactDigests,
        inputFingerprint,
        status: failures.length === 0 ? 'candidate' : 'failed',
        failureCodes: [...new Set(failures)].sort(),
        nextCursor: document.id,
      })
      cursor = document.id
    }
    if (page.length < pageSize) break
  }
  const core = {
    schemaVersion: 1 as const,
    mode: 'dry_run' as const,
    policyRef,
    nextCursor: items.length === 0 ? null : cursor,
    summary: { total: items.length, candidates: items.filter(item => item.status === 'candidate').length, failures: items.filter(item => item.status === 'failed').length },
    items,
  }
  return { ...core, reportHash: sha256(canonicalJson(core)) }
}

export class PrismaDocumentVersionBackfillReadStore implements BackfillAuditReadStore {
  constructor(private readonly prisma: PrismaClient, private readonly documentIds?: number[]) {}

  async listDocumentsAfter(afterId: number, take: number): Promise<LegacyBackfillDocument[]> {
    const prisma = this.prisma as any
    const documents = await prisma.knowledgeDocument.findMany({
      where: { id: { gt: afterId, ...(this.documentIds ? { in: this.documentIds } : {}) } }, orderBy: { id: 'asc' }, take,
      select: { id: true, uploadedById: true, filePath: true, fileHash: true, fileSizeBytes: true, knowledgeBase: { select: { textbookId: true } } },
    })
    const result: LegacyBackfillDocument[] = []
    for (const document of documents) {
      const [contents, blocks, chunks, outlines, embeddings] = await Promise.all([
        prisma.documentContent.findMany({
          where: { documentId: document.id }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
          select: { id: true, knowledgeBaseId: true, contentType: true, pageNumber: true, sheetName: true, rowIndex: true, sectionIndex: true, title: true, content: true, charCount: true, sortOrder: true, metadata: true },
        }),
        prisma.documentBlock.findMany({
          where: { documentId: document.id }, orderBy: [{ blockIndex: 'asc' }, { id: 'asc' }],
          select: { id: true, knowledgeBaseId: true, blockIndex: true, blockType: true, content: true, normalizedContent: true, isPreviewVisible: true, isRagEligible: true, qualityLevel: true, issueReasons: true, stats: true, source: true },
        }),
        prisma.knowledgeChunk.findMany({
          where: { documentId: document.id }, orderBy: [{ chunkIndex: 'asc' }, { id: 'asc' }],
          select: { id: true, chunkIndex: true, content: true, contentHash: true, tokenCount: true, blockIdRange: true, metadata: true },
        }),
        prisma.documentOutline.findMany({
          where: { documentId: document.id }, orderBy: [{ chapterNo: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
          select: {
            id: true, chapterNo: true, chapterLabel: true, chapterTitle: true, chunkStartIndex: true, chunkEndIndex: true, pageStart: true, pageEnd: true, sourceText: true, confidence: true, sortOrder: true,
            sections: { orderBy: [{ sortOrder: 'asc' }, { sectionNo: 'asc' }, { id: 'asc' }], select: { id: true, sectionNo: true, sectionTitle: true, pageNumber: true, sortOrder: true } },
          },
        }),
        prisma.knowledgeEmbedding.findMany({
          where: { chunk: { documentId: document.id } }, orderBy: [{ chunkId: 'asc' }, { id: 'asc' }],
          select: { id: true, chunkId: true, vectorId: true, embeddingModel: true, dimension: true, metadata: true },
        }),
      ])
      const sections = outlines.flatMap((outline: any) => outline.sections.map((section: any) => ({ outlineId: outline.id, ...section })))
      result.push({
        ...document,
        artifactCounts: { content: contents.length, block: blocks.length, chunk: chunks.length, outline: outlines.length, section: sections.length },
        artifactDigests: legacyArtifactDigests({ contents, blocks, chunks, outlines, embeddings }),
        chunks: chunks.map((chunk: any) => ({ id: chunk.id, contentHash: chunk.contentHash })),
        embeddings: embeddings.map((embedding: any) => ({
          chunkId: embedding.chunkId,
          embeddingModel: embedding.embeddingModel,
          dimension: embedding.dimension,
          inputContentHash: isRecord(embedding.metadata) && typeof embedding.metadata.contentHash === 'string' ? embedding.metadata.contentHash : null,
        })),
      })
    }
    return result
  }
}

export class LocalSourceHashReader implements SourceHashReader {
  constructor(
    private readonly trustedRoot: string | undefined,
    // Textbook PDFs are materially larger than ordinary attachments. Keep a
    // bounded trusted-root reader while allowing the approved 36 MB textbook.
    private readonly maxFileSizeBytes = 64 * 1024 * 1024,
  ) {}

  async read(document: Pick<LegacyBackfillDocument, 'id' | 'filePath' | 'fileSizeBytes'>): Promise<{ sha256: string; sizeBytes: number }> {
    if (!this.trustedRoot) throw new BackfillAuditError('SOURCE_ROOT_REQUIRED')
    if (!Number.isSafeInteger(document.fileSizeBytes) || document.fileSizeBytes < 0 || document.fileSizeBytes > this.maxFileSizeBytes) {
      throw new BackfillAuditError('SOURCE_SIZE_UNSAFE')
    }
    const root = await realpath(this.trustedRoot)
    const candidate = resolve(root, document.filePath)
    const candidateStat = await lstat(candidate)
    if (candidateStat.isSymbolicLink() || !candidateStat.isFile()) throw new BackfillAuditError('SOURCE_PATH_UNSAFE')
    const filePath = await realpath(candidate)
    if (filePath !== root && !filePath.startsWith(`${root}${sep}`)) throw new BackfillAuditError('SOURCE_PATH_UNSAFE')
    if (candidateStat.size !== document.fileSizeBytes || candidateStat.size > this.maxFileSizeBytes) throw new BackfillAuditError('SOURCE_SIZE_UNSAFE')
    const hash = createHash('sha256')
    let sizeBytes = 0
    for await (const part of createReadStream(filePath)) {
      const bytes = Buffer.isBuffer(part) ? part : Buffer.from(part)
      hash.update(bytes)
      sizeBytes += bytes.length
      if (sizeBytes > document.fileSizeBytes || sizeBytes > this.maxFileSizeBytes) throw new BackfillAuditError('SOURCE_SIZE_UNSAFE')
    }
    if (sizeBytes !== document.fileSizeBytes) throw new BackfillAuditError('SOURCE_SIZE_UNSAFE')
    return { sha256: hash.digest('hex'), sizeBytes }
  }
}

export type ApplyArguments = {
  apply: boolean
  auditRunRef?: string
  reportFile?: string
  policyFile?: string
  backupRef?: string
  approvedCandidateCount?: string
  approvedFailureCount?: string
}

export function assertB1ApplyDisabled(arguments_: ApplyArguments, environment: Record<string, string | undefined> = process.env): void {
  if (!arguments_.apply) return
  const required = [arguments_.auditRunRef, arguments_.reportFile, arguments_.policyFile, arguments_.backupRef, arguments_.approvedCandidateCount, arguments_.approvedFailureCount]
  if (required.some(value => typeof value !== 'string' || value.length === 0)) throw new BackfillAuditError('APPLY_ARGUMENT_REQUIRED')
  if (environment.DOCUMENT_VERSIONING_CUTOVER_ENABLED !== 'true') throw new BackfillAuditError('DOCUMENT_VERSIONING_CUTOVER_DISABLED')
  throw new BackfillAuditError('DOCUMENT_VERSIONING_APPLY_UNAVAILABLE_B1')
}

export function validateBackfillApplyApproval(input: {
  policyBytes: Uint8Array
  report: BackfillAuditReport
  approvedCandidateCount: string
  approvedFailureCount: string
  currentInputFingerprints: ReadonlyMap<number, string | null | undefined>
}): void {
  const policyRef = sha256(input.policyBytes)
  if (policyRef !== input.report.policyRef) throw new BackfillAuditError('POLICY_REF_MISMATCH')
  const { reportHash, ...core } = input.report
  if (sha256(canonicalJson(core)) !== reportHash) throw new BackfillAuditError('REPORT_HASH_MISMATCH')
  const candidates = Number(input.approvedCandidateCount)
  const failures = Number(input.approvedFailureCount)
  if (!Number.isSafeInteger(candidates) || candidates < 0 || candidates !== input.report.summary.candidates) {
    throw new BackfillAuditError('APPROVED_CANDIDATE_COUNT_MISMATCH')
  }
  if (!Number.isSafeInteger(failures) || failures < 0 || failures !== input.report.summary.failures) {
    throw new BackfillAuditError('APPROVED_FAILURE_COUNT_MISMATCH')
  }
  for (const item of input.report.items) {
    if (item.status !== 'candidate' || input.currentInputFingerprints.get(item.documentId) === item.inputFingerprint) continue
    throw new BackfillAuditError('INPUT_FINGERPRINT_DRIFT')
  }
}

function argument(name: string): string | undefined {
  const prefix = `--${name}=`
  const values = process.argv.slice(2)
  const inline = values.find(value => value.startsWith(prefix))
  if (inline) return inline.slice(prefix.length)
  const position = values.indexOf(`--${name}`)
  const separated = position === -1 ? undefined : values[position + 1]
  return separated && !separated.startsWith('--') ? separated : undefined
}

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply')
  const policyFile = argument('policy-file')
  if (!policyFile) throw new BackfillAuditError('POLICY_FILE_REQUIRED')
  assertB1ApplyDisabled({
    apply, policyFile, auditRunRef: argument('audit-run-ref'), reportFile: argument('report-file'), backupRef: argument('backup-ref'),
    approvedCandidateCount: argument('approved-candidate-count'), approvedFailureCount: argument('approved-failure-count'),
  })
  if (process.argv.includes('--dry-run') || !apply) {
    const prisma = new PrismaClient()
    try {
      const policyBytes = readFileSync(resolve(policyFile))
      const scopedIds = process.argv.includes('--policy-documents-only')
        ? parseDocumentVersionBackfillPolicy(policyBytes).policy.documents.map(entry => entry.documentId).filter((id): id is number => Number.isSafeInteger(id))
        : undefined
      const report = await auditDocumentVersionBackfill({
        policyBytes, store: new PrismaDocumentVersionBackfillReadStore(prisma, scopedIds), sourceReader: new LocalSourceHashReader(process.env.DOCUMENT_VERSION_BACKFILL_SOURCE_ROOT),
      })
      const outputFile = argument('output-file')
      if (outputFile) writeFileSync(resolve(outputFile), `${JSON.stringify(report)}\n`, { flag: 'wx', mode: 0o600 })
      else process.stdout.write(`${JSON.stringify(report)}\n`)
    } finally {
      await prisma.$disconnect()
    }
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof BackfillAuditError ? error.code : 'BACKFILL_AUDIT_FAILED'}\n`)
    process.exitCode = 1
  })
}

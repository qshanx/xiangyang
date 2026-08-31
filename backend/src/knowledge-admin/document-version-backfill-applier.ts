import { createHash } from 'node:crypto'
import type { DocumentVersionSourceStorage } from './document-versioning.ports'
import type {
  BeginDocumentVersionInput,
  DocumentVersioningService,
  PromoteDocumentVersionInput,
  VersionAttempt,
  WriteArtifactsInput,
} from './document-versioning.service'

type Json = unknown
type LegacyDocument = {
  id: number; uploadedById: number; fileName: string; fileType: string; filePath: string; fileHash: string; fileSizeBytes: number
  chunkStatus: number; totalChunks: number; totalPages: number; totalSheets: number; totalRows: number; failureReason: string | null
  qualityStatus: number; qualityCheckedAt: Date | null
}
type LegacyContent = { id: number; knowledgeBaseId: number; contentType: string; pageNumber: number | null; sheetName: string | null; rowIndex: number | null; sectionIndex: number | null; title: string | null; content: string; charCount: number; sortOrder: number; metadata: Json }
type LegacyBlock = { id: number; knowledgeBaseId: number; blockIndex: number; blockType: string; content: string; normalizedContent: string; isPreviewVisible: boolean; isRagEligible: boolean; qualityLevel: string; issueReasons: Json; stats: Json; source: Json }
type LegacyChunk = { id: number; chunkIndex: number; content: string; contentHash: string; tokenCount: number; blockIdRange: Json; metadata: Json }
type LegacySection = { id: number; sectionNo: string; sectionTitle: string; pageNumber: number | null; sortOrder: number }
type LegacyOutline = { id: number; chapterNo: number; chapterLabel: string; chapterTitle: string; chunkStartIndex: number | null; chunkEndIndex: number | null; pageStart: number | null; pageEnd: number | null; sourceText: string | null; confidence: string; sortOrder: number; sections: LegacySection[] }
type LegacyEmbedding = { id?: number; chunkId: number; vectorId?: string; embeddingModel: string; dimension: number; metadata?: Json }

export type LegacyDocumentSnapshot = {
  document: LegacyDocument
  contents: LegacyContent[]
  blocks: LegacyBlock[]
  chunks: LegacyChunk[]
  outlines: LegacyOutline[]
  embeddings: LegacyEmbedding[]
}

export interface LegacyDocumentSnapshotReader {
  read(documentId: number): Promise<LegacyDocumentSnapshot>
}

export class PrismaLegacyDocumentSnapshotReader implements LegacyDocumentSnapshotReader {
  constructor(private readonly prisma: { $transaction: (...arguments_: any[]) => Promise<any> }) {}

  async read(documentId: number): Promise<LegacyDocumentSnapshot> {
    return (this.prisma as any).$transaction(async (tx: any) => {
      const document = await tx.knowledgeDocument.findUnique({
        where: { id: documentId },
        select: {
          id: true, uploadedById: true, fileName: true, fileType: true, filePath: true, fileHash: true, fileSizeBytes: true,
          chunkStatus: true, totalChunks: true, totalPages: true, totalSheets: true, totalRows: true,
          failureReason: true, qualityStatus: true, qualityCheckedAt: true,
        },
      })
      if (!document) throw new Error('BACKFILL_DOCUMENT_NOT_FOUND')
      const [contents, blocks, chunks, outlines, embeddings] = await Promise.all([
        tx.documentContent.findMany({
          where: { documentId }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
          select: { id: true, knowledgeBaseId: true, contentType: true, pageNumber: true, sheetName: true, rowIndex: true, sectionIndex: true, title: true, content: true, charCount: true, sortOrder: true, metadata: true },
        }),
        tx.documentBlock.findMany({
          where: { documentId }, orderBy: [{ blockIndex: 'asc' }, { id: 'asc' }],
          select: { id: true, knowledgeBaseId: true, blockIndex: true, blockType: true, content: true, normalizedContent: true, isPreviewVisible: true, isRagEligible: true, qualityLevel: true, issueReasons: true, stats: true, source: true },
        }),
        tx.knowledgeChunk.findMany({
          where: { documentId }, orderBy: [{ chunkIndex: 'asc' }, { id: 'asc' }],
          select: { id: true, chunkIndex: true, content: true, contentHash: true, tokenCount: true, blockIdRange: true, metadata: true },
        }),
        tx.documentOutline.findMany({
          where: { documentId }, orderBy: [{ chapterNo: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
          select: {
            id: true, chapterNo: true, chapterLabel: true, chapterTitle: true, chunkStartIndex: true, chunkEndIndex: true,
            pageStart: true, pageEnd: true, sourceText: true, confidence: true, sortOrder: true,
            sections: { orderBy: [{ sortOrder: 'asc' }, { sectionNo: 'asc' }, { id: 'asc' }], select: { id: true, sectionNo: true, sectionTitle: true, pageNumber: true, sortOrder: true } },
          },
        }),
        tx.knowledgeEmbedding.findMany({
          where: { chunk: { documentId } }, orderBy: [{ chunkId: 'asc' }, { id: 'asc' }],
          select: { id: true, chunkId: true, vectorId: true, embeddingModel: true, dimension: true, metadata: true },
        }),
      ])
      return { document, contents, blocks, chunks, outlines, embeddings }
    }, { isolationLevel: 'RepeatableRead' })
  }
}

type ArtifactDigests = { content: string; block: string; chunk: string; outline: string; section: string; retrieval: string }
type Candidate = {
  documentId: number
  candidateRef: string
  idempotencyKey: string
  policyRef: string
  policySnapshot: { documentKind: 'textbook' | 'generic' | null; retrievalMode: 'lexical' | 'vector' | null; retrievalModelAlias: string | null; retrievalDimension: number | null }
  sourceHash: string | null
  artifactDigests: ArtifactDigests
  inputFingerprint: string | null
  status: 'candidate' | 'failed'
}

type VersioningTarget = Pick<DocumentVersioningService, 'begin' | 'inspectBuild' | 'resumeBuilding' | 'writeArtifacts' | 'promoteDocument'>

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')
const canonicalJson = (value: unknown): string => {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  const object = value as Record<string, unknown>
  return `{${Object.keys(object).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(object[key])}`).join(',')}}`
}
const digest = (value: unknown) => sha256(canonicalJson(value))

export function legacyArtifactDigests(snapshot: Pick<LegacyDocumentSnapshot, 'contents' | 'blocks' | 'chunks' | 'outlines' | 'embeddings'>): ArtifactDigests {
  const sections = snapshot.outlines.flatMap(outline => outline.sections.map(section => ({ outlineId: outline.id, ...section })))
  const outlines = snapshot.outlines.map(({ sections: _sections, ...outline }) => outline)
  return {
    content: digest(snapshot.contents),
    block: digest(snapshot.blocks),
    chunk: digest(snapshot.chunks),
    outline: digest(outlines),
    section: digest(sections),
    retrieval: digest(snapshot.embeddings),
  }
}

export class DocumentVersionBackfillApplier {
  constructor(
    private readonly snapshots: LegacyDocumentSnapshotReader,
    private readonly versioning: VersioningTarget,
    private readonly sourceStorage: DocumentVersionSourceStorage,
  ) {}

  async apply(candidate: Candidate): Promise<{ versionRef: string; status: 'ready' }> {
    this.assertCandidate(candidate)
    const snapshot = await this.snapshots.read(candidate.documentId)
    this.assertSnapshot(candidate, snapshot)
    if (!this.sourceStorage.copyLegacyToStaging) throw new Error('BACKFILL_SOURCE_COPY_CAPABILITY_REQUIRED')
    const staged = await this.sourceStorage.copyLegacyToStaging({
      legacyPath: snapshot.document.filePath,
      receiptScope: `backfill-${candidate.documentId}`,
      sha256: snapshot.document.fileHash,
      sizeBytes: snapshot.document.fileSizeBytes,
    })
    try {
      const begin = await this.versioning.begin(this.beginInput(candidate, snapshot, staged.storageObjectRef))
      if (begin.status === 'ready') return { versionRef: begin.versionRef, status: 'ready' }
      if (begin.status !== 'building') throw new Error('BACKFILL_VERSION_ATTEMPT_UNAVAILABLE')
      let persistedStructureHash: string | null = null
      let attempt = begin
      if (!attempt.attemptToken) {
        const inspected = await this.versioning.inspectBuild(begin.versionRef)
        if (inspected.status !== 'building' || inspected.stateVersion !== begin.stateVersion) throw new Error('BACKFILL_VERSION_ATTEMPT_DRIFT')
        persistedStructureHash = inspected.structureContentHash
        attempt = await this.versioning.resumeBuilding(begin.versionRef, inspected.stateVersion)
      }
      if (!attempt.attemptToken) throw new Error('BACKFILL_VERSION_ATTEMPT_UNAVAILABLE')
      const artifacts = this.artifacts(attempt, snapshot)
      if (persistedStructureHash !== null && persistedStructureHash !== artifacts.structureContentHash) throw new Error('BACKFILL_PERSISTED_ARTIFACT_DRIFT')
      const stateVersion = persistedStructureHash === null
        ? (await this.versioning.writeArtifacts(artifacts)).stateVersion
        : attempt.stateVersion
      return await this.versioning.promoteDocument({
        versionRef: attempt.versionRef,
        attemptToken: attempt.attemptToken,
        expectedStateVersion: stateVersion,
        expectedCurrentVersionRef: null,
      } satisfies PromoteDocumentVersionInput)
    } finally {
      const authorization = await this.sourceStorage.authorizeStagingCleanup(staged.storageObjectRef)
      await this.sourceStorage.cleanupStaging({ storageObjectRef: staged.storageObjectRef, authorization })
    }
  }

  private assertCandidate(candidate: Candidate) {
    if (candidate.status !== 'candidate' || candidate.policySnapshot.documentKind !== 'textbook' || candidate.policySnapshot.retrievalMode !== 'lexical') {
      throw new Error('BACKFILL_CANDIDATE_UNSUPPORTED')
    }
    if (candidate.candidateRef !== `document-version:${candidate.documentId}:1` || candidate.idempotencyKey !== `backfill:generation1:${candidate.documentId}`) {
      throw new Error('BACKFILL_CANDIDATE_REF_INVALID')
    }
    if (!candidate.sourceHash || !/^[a-f0-9]{64}$/.test(candidate.sourceHash) || !/^[a-f0-9]{64}$/.test(candidate.policyRef) || !candidate.inputFingerprint) {
      throw new Error('BACKFILL_CANDIDATE_INCOMPLETE')
    }
  }

  private assertSnapshot(candidate: Candidate, snapshot: LegacyDocumentSnapshot) {
    if (snapshot.document.id !== candidate.documentId || snapshot.document.fileHash !== candidate.sourceHash || snapshot.document.qualityCheckedAt === null) {
      throw new Error('BACKFILL_SOURCE_OR_PROJECTION_DRIFT')
    }
    if (canonicalJson(legacyArtifactDigests(snapshot)) !== canonicalJson(candidate.artifactDigests)) {
      throw new Error('BACKFILL_ARTIFACT_DIGEST_DRIFT')
    }
    this.normalizedBlocks(snapshot)
  }

  private beginInput(candidate: Candidate, snapshot: LegacyDocumentSnapshot, storageObjectRef: string): BeginDocumentVersionInput {
    return {
      documentId: candidate.documentId,
      createdById: snapshot.document.uploadedById,
      idempotencyKey: candidate.idempotencyKey,
      documentKind: 'textbook',
      retrievalMode: 'lexical',
      parserVersion: 'legacy-backfill/v1',
      displayTitleSnapshot: snapshot.document.fileName,
      policyFingerprint: candidate.policyRef,
      source: {
        storageObjectRef,
        fileName: snapshot.document.fileName,
        mediaType: snapshot.document.fileType,
        sizeBytes: snapshot.document.fileSizeBytes,
        sha256: snapshot.document.fileHash,
      },
    }
  }

  private artifacts(begin: VersionAttempt, snapshot: LegacyDocumentSnapshot): WriteArtifactsInput {
    const versionRef = begin.versionRef
    const contents = snapshot.contents.map(row => ({
      contentRef: `document-content-version:${versionRef}:${row.sortOrder}`,
      contentType: row.contentType, pageNumber: row.pageNumber, sheetName: row.sheetName, rowIndex: row.rowIndex, sectionIndex: row.sectionIndex,
      title: row.title, content: row.content, charCount: row.content.length, sortOrder: row.sortOrder, metadata: row.metadata, contentHash: sha256(row.content),
    }))
    const blocks = this.normalizedBlocks(snapshot).map(row => ({
      blockRef: `document-block-version:${versionRef}:${row.blockIndex}`,
      blockIndex: row.blockIndex, blockType: row.blockType, content: row.content, normalizedContent: row.normalizedContent,
      isPreviewVisible: row.isPreviewVisible, isRagEligible: row.isRagEligible, qualityLevel: row.qualityLevel,
      issueReasons: row.issueReasons, stats: row.stats, source: row.source, contentHash: sha256(row.normalizedContent),
    }))
    const chunks = snapshot.chunks.map(row => ({
      chunkRef: `document-chunk-version:${versionRef}:${row.chunkIndex}`,
      chunkIndex: row.chunkIndex, content: row.content, contentHash: sha256(row.content), tokenCount: row.tokenCount,
      blockIdRange: row.blockIdRange, metadata: row.metadata,
    }))
    const outlines = snapshot.outlines.map(row => ({
      outlineRef: `document-outline-version:${versionRef}:${row.chapterNo}`,
      chapterNo: row.chapterNo, chapterLabel: row.chapterLabel, chapterTitle: row.chapterTitle,
      chunkStartIndex: row.chunkStartIndex, chunkEndIndex: row.chunkEndIndex, pageStart: row.pageStart, pageEnd: row.pageEnd,
      sortOrder: row.sortOrder, sourceText: row.sourceText, confidence: row.confidence,
      contentHash: sha256(row.sourceText || `${row.chapterLabel}\n${row.chapterTitle}`),
    }))
    const outlineRefs = new Map(outlines.map(row => [row.chapterNo, row.outlineRef]))
    const sections = snapshot.outlines.flatMap(outline => outline.sections.map(row => {
      const outlineRef = outlineRefs.get(outline.chapterNo)!
      return {
        sectionRef: `document-section-version:${outlineRef}:${row.sectionNo}`,
        outlineRef, sectionNo: row.sectionNo, sectionTitle: row.sectionTitle, pageNumber: row.pageNumber,
        sortOrder: row.sortOrder, contentHash: sha256(row.sectionTitle),
      }
    }))
    const manifest = {
      schemaVersion: 'document-version-backfill/v1', contents: contents.length, blocks: blocks.length, chunks: chunks.length,
      outlines: outlines.length, sections: sections.length, parserVersion: 'legacy-backfill/v1', outline: outlines.length, section: sections.length,
    }
    return {
      versionRef,
      attemptToken: begin.attemptToken!,
      expectedStateVersion: begin.stateVersion,
      contents, blocks, chunks, outlines, sections, manifest,
      structureContentHash: this.structureContentHash(contents, blocks, chunks, outlines, sections),
      rootProjection: {
        fileName: snapshot.document.fileName, fileType: snapshot.document.fileType, fileSizeBytes: snapshot.document.fileSizeBytes,
        filePath: snapshot.document.filePath, fileHash: snapshot.document.fileHash, chunkStatus: 2, totalChunks: chunks.length,
        totalPages: snapshot.document.totalPages, totalSheets: snapshot.document.totalSheets, totalRows: snapshot.document.totalRows,
        failureReason: null,
        qualityStatus: blocks.some(block => block.qualityLevel === 'WARNING') ? 2 : 1,
        qualityCheckedAt: snapshot.document.qualityCheckedAt,
      },
    }
  }

  private normalizedBlocks(snapshot: LegacyDocumentSnapshot): LegacyBlock[] {
    const removable = snapshot.blocks.filter(block => block.qualityLevel === 'FAILED' && block.blockType === 'noise' && !block.isPreviewVisible && !block.isRagEligible)
    if (snapshot.blocks.some(block => block.qualityLevel === 'FAILED' && !removable.includes(block))) throw new Error('BACKFILL_FAILED_BLOCK_UNSAFE')
    const removedIndices = new Set(removable.map(block => block.blockIndex))
    const referencesRemoved = snapshot.chunks.some(chunk => {
      if (!chunk.blockIdRange || typeof chunk.blockIdRange !== 'object' || Array.isArray(chunk.blockIdRange)) return false
      const indices = (chunk.blockIdRange as Record<string, unknown>).blockIndices
      return Array.isArray(indices) && indices.some(index => typeof index === 'number' && removedIndices.has(index))
    })
    if (referencesRemoved) throw new Error('BACKFILL_FAILED_NOISE_BLOCK_REFERENCED')
    return snapshot.blocks.filter(block => !removedIndices.has(block.blockIndex))
  }

  private structureContentHash(contents: Array<any>, blocks: Array<any>, chunks: Array<any>, outlines: Array<any>, sections: Array<any>) {
    const by = (rows: Array<any>, index: string) => rows.slice().sort((left, right) => left[index] - right[index]).map(row => ({ index: row[index], hash: row.contentHash }))
    const outlineKey = (row: any) => {
      const parts = String(row.outlineRef).split(':')
      return `outline:${parts[parts.length - 1]}`
    }
    return digest({
      contents: by(contents, 'sortOrder'), blocks: by(blocks, 'blockIndex'), chunks: by(chunks, 'chunkIndex'), outlines: by(outlines, 'chapterNo'),
      sections: sections.slice().sort((left, right) => outlineKey(left).localeCompare(outlineKey(right)) || left.sortOrder - right.sortOrder || String(left.sectionNo).localeCompare(String(right.sectionNo))).map(row => ({ outlineKey: outlineKey(row), sectionNo: row.sectionNo, sortOrder: row.sortOrder, hash: row.contentHash })),
    })
  }
}

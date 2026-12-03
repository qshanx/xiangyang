import { createHash } from 'node:crypto'
import { DocumentParserService, type PdfParseResult } from '../document-parser/document-parser.service'
import { pdfOutlines, samplePhysicalPages, TEXTBOOK_PDF_PARSER, validatePdfToc, type PdfTocEntry } from './textbook-pdf-pages'
import { BlockifyService } from '../blockify/blockify.service'
import { readTextbookBlockSourceMetadata, readBlockSourcePages, readSemanticTextbookBlockType } from '../blockify/blockify.types'
import { OutlineService, type OutlineEntry } from '../outline/outline.service'
import { OcrService } from '../ocr/ocr.service'

export type DocumentVersionArtifactDocumentKind = 'textbook' | 'generic'

export type ParsedDocumentContentCandidate = {
  type: string
  pageNumber?: number
  sheetName?: string
  rowIndex?: number
  sectionIndex?: number
  title?: string
  content: string
  metadata?: Record<string, unknown>
}

/** Pure parser output. The compiler never accepts a Prisma document or a legacy row. */
export type ParsedDocumentCandidate = {
  fullText: string
  contents: ParsedDocumentContentCandidate[]
  pageCount?: number
  sheetCount?: number
  rowCount?: number
  documentType?: string
  parserVersion?: string
  /**
   * A page-level reviewed textbook manifest may provide its deterministic
   * chapter tree. Generic uploads still use OutlineService's extractor.
   */
  reviewedOutline?: OutlineEntry[]
  /**
   * Server-generated, namespaced facts about a structured textbook package.
   * They are persisted with the immutable version manifest; upload clients
   * still cannot supply arbitrary artifact metadata.
   */
  artifactMetadata?: {
    structuredTextbook?: Record<string, unknown>
    /** Immutable curriculum archive that supplied the retained source PDF. */
    sourceBundle?: Record<string, unknown>
    /** Receipt revision identity injected only by the verified-textbook ingress. */
    verifiedTextbook?: Record<string, unknown>
  }
}

export type DocumentVersionArtifactCompileInput = {
  documentId: number
  documentKind: DocumentVersionArtifactDocumentKind
  source: {
    /** Trusted staging file path, read-only during the pure pre-begin pass. */
    filePath: string
    storageObjectRef: string
    fileName: string
    mediaType: string
    sizeBytes: number
    sha256: string
  }
  /** Lets the private orchestrator supply a precomputed pure parse candidate. */
  parsed?: ParsedDocumentCandidate
}

export type DocumentVersionArtifactCandidate = {
  contents: Array<{
    contentKey: string; contentType: string; pageNumber?: number; sheetName?: string; rowIndex?: number; sectionIndex?: number; title?: string
    content: string; charCount: number; sortOrder: number; metadata?: Record<string, unknown>; contentHash: string
  }>
  blocks: Array<{
    blockKey: string; blockIndex: number; blockType: string; content: string; normalizedContent: string; isPreviewVisible: boolean; isRagEligible: boolean
    qualityLevel: 'PASS' | 'WARNING' | 'FAILED'; issueReasons: string[]; stats: Record<string, unknown>; source: Record<string, unknown>; contentHash: string
  }>
  chunks: Array<{
    chunkKey: string; chunkIndex: number; content: string; contentHash: string; tokenCount: number; blockIdRange: { blockIndices: number[] }; metadata: Record<string, unknown>
  }>
  outlines: Array<{
    outlineKey: string; chapterNo: number; chapterLabel: string; chapterTitle: string; chunkStartIndex?: number; chunkEndIndex?: number; pageStart?: number; pageEnd?: number
    sortOrder: number; sourceText?: string; confidence: 'high' | 'medium' | 'low'; contentHash: string
  }>
  sections: Array<{
    sectionKey: string; outlineKey: string; sectionNo: string; sectionTitle: string; pageNumber?: number; sortOrder: number; contentHash: string
  }>
  manifest: Record<string, unknown>
  structureContentHash: string
  rootCompatibilityProjection: {
    fileName: string; fileType: string; fileSizeBytes: number; filePath: string; fileHash: string; chunkStatus: number
    totalChunks: number; totalPages: number; totalSheets: number; totalRows: number; failureReason: null; qualityStatus: number; qualityCheckedAt: Date
  }
}

export type DocumentVersionArtifactCompilerFailureCode = 'PARSE_FAILED' | 'OCR_FAILED' | 'NO_USABLE_CHUNKS' | 'OUTLINE_INCOMPLETE' | 'QUALITY_GATE_FAILED'

export type DocumentVersionArtifactCompileResult =
  | { ok: true; candidate: DocumentVersionArtifactCandidate }
  | { ok: false; failureCode: DocumentVersionArtifactCompilerFailureCode }

type ParseResult = { kind: 'parsed'; candidate: ParsedDocumentCandidate } | { kind: 'ocr_required' } | { kind: 'failed'; failureCode: string }
type BlockCandidate = {
  blockIndex: number; blockType: string; content: string; normalizedContent: string; isPreviewVisible: boolean; isRagEligible: boolean
  qualityLevel: 'PASS' | 'WARNING' | 'FAILED'; issueReasons: string[]; stats: Record<string, unknown>; source: Record<string, unknown>
}
type ChunkCandidate = { content: string; metadata: Record<string, unknown>; blockIdRange: { blockIndices: number[] } }
type OutlineCandidate = {
  chapterNo: number; chapterLabel: string; chapterTitle: string; pageStart?: number; pageEnd?: number; sourceText?: string; confidence: 'high' | 'medium' | 'low'
  sections: Array<{ sectionNo: string; sectionCode?: string; sectionTitle: string; pageNumber?: number }>
}
type ParseOutcome = { ok: true; candidate: ParsedDocumentCandidate } | { ok: false; failureCode: DocumentVersionArtifactCompilerFailureCode }

/** Narrow pure capabilities; production adapters remain private to Knowledge Ingestion. */
export type DocumentVersionArtifactCompilerDependencies = {
  parser: { parse(input: DocumentVersionArtifactCompileInput): Promise<ParseResult> }
  ocr?: { recognize(input: DocumentVersionArtifactCompileInput): Promise<ParseResult> }
  blockify: {
    blockify(result: ParsedDocumentCandidate, options: { docType: string; fileName: string; parser: string; parseVersion: string; pageCount?: number }): Promise<BlockCandidate[]>
    buildChunksFromBlocks(blocks: BlockCandidate[], options: { docType?: string }): ChunkCandidate[]
  }
  outline: { extractOutlineFromPages(pages: Array<{ pageNumber?: number; content: string; pageType?: string }>): OutlineCandidate[] }
  now?: () => Date
}

/** KnowledgeAdminModule owns the concrete private capability assembly. */
export const DOCUMENT_VERSION_ARTIFACT_COMPILER = Symbol('DOCUMENT_VERSION_ARTIFACT_COMPILER')

/**
 * The KnowledgeAdminModule factory calls this with its existing services. The
 * parser and OCR methods invoked here are pure candidate methods: no legacy
 * artifact, root, or Prisma mutation is part of compilation.
 */
export function createDocumentVersionArtifactCompiler(
  parser: DocumentParserService,
  ocr: OcrService,
  blockify: BlockifyService,
  outline: OutlineService,
): DocumentVersionArtifactCompiler {
  return new DocumentVersionArtifactCompiler({
    parser: { parse: input => parser.parseArtifactCandidate(input.source.filePath, input.source.fileName) },
    ocr: { recognize: input => ocr.recognizeArtifactCandidate(input.source.filePath, input.source.fileName) },
    blockify: {
      blockify: async (result, options) => (await blockify.blockify(result, options)) as unknown as BlockCandidate[],
      buildChunksFromBlocks: (blocks, options) => blockify.buildChunksFromBlocks(blocks as never, options),
    },
    outline: { extractOutlineFromPages: pages => outline.extractOutlineFromPages(pages) },
  })
}

const hash = (value: string) => createHash('sha256').update(value).digest('hex')

const stableJson = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>
    return `{${Object.keys(object).sort().map(key => `${JSON.stringify(key)}:${stableJson(object[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

/**
 * Module-private compiler for version-private artifacts. It deliberately has no
 * Prisma, storage, legacy import, or pointer dependency; callers decide whether
 * a successful candidate is subsequently handed to DocumentVersioning. Its
 * keys are candidate-local because compile intentionally happens before begin
 * allocates a version generation.
 */
export class DocumentVersionArtifactCompiler {
  constructor(private readonly dependencies: DocumentVersionArtifactCompilerDependencies) {}

  compilePhysicalPdf(input: DocumentVersionArtifactCompileInput, pdf: PdfParseResult, toc: PdfTocEntry[]) {
    if (!this.isValidInput(input) || input.documentKind !== 'textbook' || pdf.pdfPageFailures.length
      || pdf.contents.length !== pdf.pageCount || pdf.contents.some((page, index) => page.pageNumber !== index + 1)) {
      throw new Error('PDF_PAGE_PROVENANCE_INVALID')
    }
    const outlines = pdfOutlines(validatePdfToc(toc, pdf.pageCount), pdf.pageCount)
    const blocks: BlockCandidate[] = []
    const chunks: ChunkCandidate[] = []
    const indexedPages: number[] = []
    for (const page of pdf.contents) {
      if (page.metadata.pdfTextStatus === 'blank' && !page.content) continue
      if (!['ocr', 'text_layer'].includes(page.metadata.pdfTextStatus) || !page.content.trim()) throw new Error('PDF_PAGE_PROVENANCE_INVALID')
      indexedPages.push(page.pageNumber)
      // Slices partition the original page text. A surrogate pair must stay together.
      for (let start = 0; start < page.content.length;) {
        let end = Math.min(start + 1200, page.content.length)
        if (end < page.content.length && /[\uD800-\uDBFF]/.test(page.content[end - 1])) end--
        const content = page.content.slice(start, end)
        const blockIndex = blocks.length
        blocks.push({ blockIndex, blockType: 'body', content, normalizedContent: content, isPreviewVisible: true,
          isRagEligible: true, qualityLevel: 'PASS', issueReasons: [], stats: {},
          source: { pageNumber: page.pageNumber, sourcePages: [page.pageNumber], sourceHash: input.source.sha256,
            charStart: start, charEnd: end, contentRole: 'textbook_source', ragEligible: true } })
        chunks.push({ content, metadata: { sourceHash: input.source.sha256 }, blockIdRange: { blockIndices: [blockIndex] } })
        start = end
      }
    }
    if (!chunks.length) throw new Error('NO_USABLE_CHUNKS')
    const candidate = this.toCandidate(input, pdf, blocks, chunks, outlines, TEXTBOOK_PDF_PARSER)
    candidate.manifest.physicalPdf = { parserVersion: TEXTBOOK_PDF_PARSER, sourceHash: input.source.sha256,
      pageCount: pdf.pageCount, checkPages: samplePhysicalPages(indexedPages) }
    return candidate
  }

  async compile(input: DocumentVersionArtifactCompileInput): Promise<DocumentVersionArtifactCompileResult> {
    if (!this.isValidInput(input)) return { ok: false, failureCode: 'PARSE_FAILED' }
    const parsed = await this.parse(input)
    if (!parsed.ok) return parsed

    try {
      const parserVersion = parsed.candidate.parserVersion || 'unknown'
      const extractedBlocks = await this.dependencies.blockify.blockify(parsed.candidate, {
        docType: parsed.candidate.documentType || input.documentKind,
        fileName: input.source.fileName,
        parser: parserVersion,
        parseVersion: parserVersion,
        pageCount: parsed.candidate.pageCount,
      })
      // Cover pages and other deliberately non-retrievable blocks preserve
      // source provenance but must not fail an otherwise usable textbook.
      const trustedBlocks = extractedBlocks.map(block => this.withTrustedTextbookSource(block))
      const blocks = trustedBlocks
        .filter(block => block.isRagEligible && block.source.sourceOnly !== true && block.source.ragEligible !== false)
      if (blocks.some(block => block.qualityLevel === 'FAILED')) return { ok: false, failureCode: 'QUALITY_GATE_FAILED' }
      const chunks = this.dependencies.blockify.buildChunksFromBlocks(blocks, { docType: parsed.candidate.documentType || input.documentKind })
      if (parsed.candidate.contents.length === 0 || blocks.length === 0 || chunks.length === 0) return { ok: false, failureCode: 'NO_USABLE_CHUNKS' }
      const contributed = new Set(chunks.flatMap(chunk => chunk.blockIdRange.blockIndices))
      // Pending AI knowledge-point candidates are persisted for review with
      // `ragEligible:false`.  This narrowly excludes that derived record
      // type from the source-text contribution gate; all other semantic
      // textbook blocks remain protected against silent retrieval loss.
      const pendingKnowledgePoint = (block: BlockCandidate) => block.source.structuredKind === 'knowledge_point' && block.source.ragEligible === false
      if (trustedBlocks.some(block => !pendingKnowledgePoint(block) && readSemanticTextbookBlockType(block.source) && !contributed.has(block.blockIndex))) {
        return { ok: false, failureCode: 'QUALITY_GATE_FAILED' }
      }

      const outlines = input.documentKind === 'textbook'
        ? parsed.candidate.reviewedOutline || this.dependencies.outline.extractOutlineFromPages(parsed.candidate.contents.map(content => ({ pageNumber: content.pageNumber, content: content.content, pageType: typeof content.metadata?.pageType === 'string' ? content.metadata.pageType : undefined })))
        : []
      if (input.documentKind === 'textbook' && (outlines.length === 0 || outlines.some(outline => outline.sections.length === 0))) return { ok: false, failureCode: 'OUTLINE_INCOMPLETE' }

      const candidate = this.toCandidate(input, parsed.candidate, blocks, chunks, outlines, parserVersion)
      return { ok: true, candidate }
    } catch {
      return { ok: false, failureCode: 'PARSE_FAILED' }
    }
  }

  private async parse(input: DocumentVersionArtifactCompileInput): Promise<ParseOutcome> {
    let result: ParseResult
    try {
      result = input.parsed ? { kind: 'parsed', candidate: input.parsed } : await this.dependencies.parser.parse(input)
    } catch {
      return { ok: false, failureCode: 'PARSE_FAILED' }
    }
    if (result.kind === 'parsed') return { ok: true, candidate: result.candidate }
    if (result.kind === 'failed') return { ok: false, failureCode: 'PARSE_FAILED' }
    if (!this.dependencies.ocr) return { ok: false, failureCode: 'OCR_FAILED' }
    try {
      const ocr = await this.dependencies.ocr.recognize(input)
      return ocr.kind === 'parsed'
        ? { ok: true, candidate: ocr.candidate }
        : { ok: false, failureCode: 'OCR_FAILED' }
    } catch {
      return { ok: false, failureCode: 'OCR_FAILED' }
    }
  }

  private toCandidate(input: DocumentVersionArtifactCompileInput, parsed: ParsedDocumentCandidate, blocks: BlockCandidate[], chunks: ChunkCandidate[], outlines: OutlineCandidate[], parserVersion: string): DocumentVersionArtifactCandidate {
    const contents = parsed.contents.map((content, sortOrder) => ({
      contentKey: `content:${sortOrder}`, contentType: content.type, pageNumber: content.pageNumber,
      sheetName: content.sheetName, rowIndex: content.rowIndex, sectionIndex: content.sectionIndex, title: content.title, content: content.content,
      charCount: content.content.length, sortOrder, metadata: content.metadata, contentHash: hash(content.content),
    }))
    const versionBlocks = blocks.map(block => ({ ...block, blockKey: `block:${block.blockIndex}`, contentHash: hash(block.normalizedContent) }))
    const structuredChunks = this.withChunkStructure(chunks, versionBlocks, outlines)
    const versionChunks = structuredChunks.map((chunk, chunkIndex) => ({
      chunkKey: `chunk:${chunkIndex}`, chunkIndex, content: chunk.content, contentHash: hash(chunk.content),
      tokenCount: Math.ceil(chunk.content.length / 1.5), blockIdRange: chunk.blockIdRange, metadata: chunk.metadata,
    }))
    const versionOutlines = outlines.map((outline, sortOrder) => {
      const outlineKey = `outline:${outline.chapterNo}`
      const range = this.chunkRangeForPages(versionChunks, versionBlocks, outline.pageStart, outline.pageEnd)
      return { outlineKey, chapterNo: outline.chapterNo, chapterLabel: outline.chapterLabel, chapterTitle: outline.chapterTitle, ...range,
        pageStart: outline.pageStart, pageEnd: outline.pageEnd, sortOrder, sourceText: outline.sourceText, confidence: outline.confidence, contentHash: hash(outline.sourceText || `${outline.chapterLabel}\n${outline.chapterTitle}`) }
    })
    const sections = outlines.flatMap((outline, outlineIndex) => outline.sections.map((section, sectionIndex) => {
      const outlineKey = versionOutlines[outlineIndex].outlineKey
      return { sectionKey: `section:${outlineKey}:${section.sectionNo}`, outlineKey, sectionNo: section.sectionNo, sectionTitle: section.sectionTitle,
        pageNumber: section.pageNumber, sortOrder: sectionIndex, contentHash: hash(section.sectionTitle) }
    }))
    const baseManifest = input.documentKind === 'textbook'
      ? { schemaVersion: 'document-version-artifact-compiler/v1', contents: contents.length, blocks: versionBlocks.length, chunks: versionChunks.length, outlines: versionOutlines.length, sections: sections.length, parserVersion, outline: versionOutlines.length, section: sections.length }
      : { schemaVersion: 'document-version-artifact-compiler/v1', contents: contents.length, blocks: versionBlocks.length, chunks: versionChunks.length, outlines: 0, sections: 0, parserVersion, outline: 'not_applicable', section: 'not_applicable' }
    const manifest = {
      ...baseManifest,
      ...(parsed.artifactMetadata?.structuredTextbook
        ? { structuredTextbook: parsed.artifactMetadata.structuredTextbook }
        : {}),
      ...(parsed.artifactMetadata?.sourceBundle
        ? { sourceBundle: parsed.artifactMetadata.sourceBundle }
        : {}),
      ...(parsed.artifactMetadata?.verifiedTextbook
        ? { verifiedTextbook: parsed.artifactMetadata.verifiedTextbook }
        : {}),
    }
    const qualityStatus = versionBlocks.some(block => block.qualityLevel === 'WARNING') ? 2 : 1
    return {
      contents, blocks: versionBlocks, chunks: versionChunks, outlines: versionOutlines, sections, manifest,
      structureContentHash: this.structureContentHash(contents, versionBlocks, versionChunks, versionOutlines, sections),
      rootCompatibilityProjection: {
        fileName: input.source.fileName, fileType: input.source.mediaType, fileSizeBytes: input.source.sizeBytes, filePath: `sha256/${input.source.sha256.slice(0, 2)}/${input.source.sha256}`, fileHash: input.source.sha256,
        chunkStatus: 2, totalChunks: versionChunks.length, totalPages: parsed.pageCount || 0, totalSheets: parsed.sheetCount || 0, totalRows: parsed.rowCount || 0,
        failureReason: null, qualityStatus, qualityCheckedAt: (this.dependencies.now || (() => new Date()))(),
      },
    }
  }

  private chunkRangeForPages(chunks: Array<{ chunkIndex: number; blockIdRange: { blockIndices: number[] } }>, blocks: Array<{ blockIndex: number; source: Record<string, unknown> }>, pageStart?: number, pageEnd?: number) {
    if (!Number.isInteger(pageStart) && !Number.isInteger(pageEnd)) return {}
    const byIndex = new Map(blocks.map(block => [block.blockIndex, block]))
    const matched = chunks.filter(chunk => chunk.blockIdRange.blockIndices.some(index => {
      return readBlockSourcePages(byIndex.get(index)?.source)
        .some(page => page >= (pageStart ?? page) && page <= (pageEnd ?? page))
    }))
    return matched.length ? { chunkStartIndex: matched[0].chunkIndex, chunkEndIndex: matched[matched.length - 1].chunkIndex } : {}
  }

  private withChunkStructure(chunks: ChunkCandidate[], blocks: Array<{ blockIndex: number; source: Record<string, unknown> }>, outlines: OutlineCandidate[]) {
    const blocksByIndex = new Map(blocks.map(block => [block.blockIndex, block]))
    return chunks.map(chunk => {
      const chunkMetadata = this.withoutClientTextbookMetadata(chunk.metadata)
      const textbookMetadata = this.textbookMetadataForChunk(chunk.blockIdRange.blockIndices, blocksByIndex)
      const pages = chunk.blockIdRange.blockIndices
        .flatMap(index => readBlockSourcePages(blocksByIndex.get(index)?.source))
      if (pages.length === 0) return { ...chunk, metadata: { ...chunkMetadata, ...textbookMetadata } }
      const pageStart = Math.min(...pages)
      const pageEnd = Math.max(...pages)
      const sectionSources = chunk.blockIdRange.blockIndices
        .map(index => blocksByIndex.get(index)?.source)
        .filter((source): source is Record<string, unknown> => Boolean(source && typeof source.sectionCode === 'string' && source.sectionCode.trim()))
      const sectionCodes = [...new Set(sectionSources.map(source => String(source.sectionCode).trim()))]
      const sectionSource = sectionCodes.length === 1 ? sectionSources[0] : undefined
      const outline = outlines.find(item => item.pageStart !== undefined && item.pageEnd !== undefined
        && pageStart <= item.pageEnd && pageEnd >= item.pageStart)
      const section = outline?.sections
        .filter(item => item.pageNumber === undefined || item.pageNumber <= pageEnd)
        .sort((left, right) => (right.pageNumber || 0) - (left.pageNumber || 0))[0]
      const outlineHeading = outline && (outline.chapterLabel === outline.chapterTitle ? outline.chapterLabel
        : `${outline.chapterLabel} ${outline.chapterTitle}`.trim())
      return {
        ...chunk,
        metadata: {
          ...chunkMetadata,
          ...textbookMetadata,
          pageStart,
          pageEnd,
          ...(chunk.blockIdRange.blockIndices.some(index => readTextbookBlockSourceMetadata(blocksByIndex.get(index)?.source).sourcePages)
            ? { sourcePages: [...new Set(pages)].sort((a, b) => a - b) } : {}),
          ...(sectionSource && typeof sectionSource.chapterPath === 'string' ? { chapterPath: sectionSource.chapterPath } : outlineHeading ? { chapterPath: outlineHeading } : {}),
          ...(sectionSource && typeof sectionSource.sectionPath === 'string'
            ? { sectionPath: sectionSource.sectionPath, sectionCode: sectionCodes[0] }
            : section ? { sectionPath: section.sectionTitle, sectionCode: section.sectionCode || section.sectionNo } : {}),
        },
      }
    })
  }

  private withTrustedTextbookSource(block: BlockCandidate): BlockCandidate {
    const source = block.source && typeof block.source === 'object' && !Array.isArray(block.source)
      ? block.source
      : {}
    const { textbookBlockKey: _textbookBlockKey, knowledgePointKeys: _knowledgePointKeys,
      contentRole: _contentRole, sourceOnly: _sourceOnly, sourcePages: _sourcePages,
      sourceBlockRefs: _sourceBlockRefs, figureRefs: _figureRefs, structuredKind: _structuredKind,
      questionRef: _questionRef, ragEligible: _ragEligible, ...baseSource } = source
    return { ...block, source: { ...baseSource, ...readTextbookBlockSourceMetadata(source) } }
  }

  private withoutClientTextbookMetadata(value: unknown): Record<string, unknown> {
    const metadata = value && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, unknown>
      : {}
    const { textbookBlockKeys: _textbookBlockKeys, textbookBlockKey: _textbookBlockKey, knowledgePointKeys: _knowledgePointKeys,
      contentRoles: _contentRoles, contentRole: _contentRole, sourceOnly: _sourceOnly, sourcePages: _sourcePages,
      sourceBlockRefs: _sourceBlockRefs, figureRefs: _figureRefs, structuredKinds: _structuredKinds,
      structuredKind: _structuredKind, questionRefs: _questionRefs, questionRef: _questionRef,
      ragEligible: _ragEligible, ...rest } = metadata
    return rest
  }

  private textbookMetadataForChunk(
    blockIndices: number[],
    blocksByIndex: Map<number, { blockIndex: number; source: Record<string, unknown> }>,
  ): Record<string, unknown> {
    const contributors = blockIndices
      .map(index => blocksByIndex.get(index))
      .filter((block): block is { blockIndex: number; source: Record<string, unknown> } => Boolean(block))
      .map(block => readTextbookBlockSourceMetadata(block.source))
    const unique = (values: Array<string | undefined>) => [...new Set(values.filter((value): value is string => Boolean(value)))]
    const textbookBlockKeys = unique(contributors.map(source => source.textbookBlockKey))
    const knowledgePointKeys = unique(contributors.flatMap(source => source.knowledgePointKeys || []))
    const contentRoles = unique(contributors.map(source => source.contentRole))
    const sourceBlockRefs = unique(contributors.flatMap(source => source.sourceBlockRefs || []))
    const figureRefs = unique(contributors.flatMap(source => source.figureRefs || []))
    const structuredKinds = unique(contributors.map(source => source.structuredKind))
    const questionRefs = unique(contributors.map(source => source.questionRef))
    return {
      ...(textbookBlockKeys.length > 0 ? { textbookBlockKeys } : {}),
      ...(knowledgePointKeys.length > 0 ? { knowledgePointKeys } : {}),
      ...(contentRoles.length > 0 ? { contentRoles } : {}),
      ...(sourceBlockRefs.length > 0 ? { sourceBlockRefs } : {}),
      ...(figureRefs.length > 0 ? { figureRefs } : {}),
      ...(structuredKinds.length > 0 ? { structuredKinds } : {}),
      ...(questionRefs.length > 0 ? { questionRefs } : {}),
    }
  }

  private structureContentHash(contents: Array<{ sortOrder: number; contentHash: string }>, blocks: Array<{ blockIndex: number; contentHash: string }>, chunks: Array<{ chunkIndex: number; contentHash: string }>, outlines: Array<{ chapterNo: number; contentHash: string }>, sections: Array<{ outlineKey: string; sectionNo: string; sortOrder: number; contentHash: string }>) {
    const rows = (value: Array<any>, index: string) => value.slice().sort((left, right) => left[index] - right[index]).map(row => ({ index: row[index], hash: row.contentHash }))
    return hash(stableJson({
      contents: rows(contents, 'sortOrder'), blocks: rows(blocks, 'blockIndex'), chunks: rows(chunks, 'chunkIndex'), outlines: rows(outlines, 'chapterNo'),
      sections: sections.slice().sort((left, right) => left.outlineKey.localeCompare(right.outlineKey) || left.sortOrder - right.sortOrder || left.sectionNo.localeCompare(right.sectionNo)).map(section => ({ outlineKey: section.outlineKey, sectionNo: section.sectionNo, sortOrder: section.sortOrder, hash: section.contentHash })),
    }))
  }

  private isValidInput(input: DocumentVersionArtifactCompileInput) {
    return Number.isInteger(input.documentId) && input.documentId > 0
      && /^[a-f0-9]{64}$/.test(input.source.sha256)
      && Number.isInteger(input.source.sizeBytes) && input.source.sizeBytes >= 0
      && Boolean(input.source.filePath && input.source.storageObjectRef && input.source.fileName && input.source.mediaType)
  }
}

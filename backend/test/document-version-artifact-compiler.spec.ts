import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { DocumentParserService } from '../src/document-parser/document-parser.service'
import {
  DocumentVersionArtifactCompiler,
  type ParsedDocumentCandidate,
} from '../src/knowledge-admin/document-version-artifact-compiler'
import { OcrService } from '../src/ocr/ocr.service'

const hash = (value: string) => createHash('sha256').update(value).digest('hex')

const parsed = (): ParsedDocumentCandidate => ({
  fullText: '第一章 有理数\n1 正数和负数\n正文内容。',
  contents: [
    { type: 'PAGE', pageNumber: 1, sectionIndex: 0, title: '第一章', content: '第一章 有理数\n1 正数和负数', metadata: { pageType: 'body' } },
    { type: 'PAGE', pageNumber: 2, sectionIndex: 1, content: '正文内容。', metadata: { pageType: 'body' } },
  ],
  pageCount: 2,
  parserVersion: 'parser-v1',
  documentType: 'textbook',
})

function compiler(overrides: Record<string, unknown> = {}) {
  return new DocumentVersionArtifactCompiler({
    parser: { parse: async () => ({ kind: 'parsed', candidate: parsed() }) },
    blockify: {
      blockify: async () => [{
        blockIndex: 0, blockType: 'body', content: '正文内容。', normalizedContent: '正文内容。',
        isPreviewVisible: true, isRagEligible: true, qualityLevel: 'WARNING', issueReasons: ['short'],
        stats: { charCount: 5 }, source: { parser: 'parser-v1', parseVersion: 'v1', pageNumber: 2, rawStartOffset: 0, rawEndOffset: 5 },
      }],
      buildChunksFromBlocks: () => [{ content: '正文内容。', metadata: { contentType: 'body' }, blockIdRange: { blockIndices: [0] } }],
    },
    outline: {
      extractOutlineFromPages: () => [{
        chapterNo: 1, chapterLabel: '第一章', chapterTitle: '有理数', pageStart: 1, pageEnd: 2,
        sourceText: '第一章 有理数', confidence: 'high', sections: [{ sectionNo: '1', sectionTitle: '正数和负数', pageNumber: 1 }],
      }],
    },
    now: () => new Date('2026-08-28T00:00:00.000Z'),
    ...overrides,
  })
}

const input = {
  documentId: 9,
  documentKind: 'textbook' as const,
  source: {
    filePath: '/staging/math.pdf', storageObjectRef: 'sha256/aa/' + 'a'.repeat(64), fileName: 'math.pdf', mediaType: 'application/pdf',
    sizeBytes: 12, sha256: 'a'.repeat(64),
  },
}

test('compiler refuses a silently dropped semantic support block even when other chunks remain usable', async () => {
  for (const eligible of [false, true]) {
    const result = await compiler({ blockify: {
      blockify: async () => [
        { blockIndex: 0, blockType: 'body', content: '其他正文', normalizedContent: '其他正文', isPreviewVisible: true, isRagEligible: true, qualityLevel: 'PASS', issueReasons: [], stats: { charCount: 4 }, source: { pageNumber: 2 } },
        { blockIndex: 1, blockType: eligible ? 'body' : 'figure_caption', content: '图2-22中，仰角是视线与水平线所成的角。', normalizedContent: '图2-22中，仰角是视线与水平线所成的角。',
          isPreviewVisible: true, isRagEligible: eligible, qualityLevel: 'PASS', issueReasons: [], stats: { charCount: 22 },
          source: { pageNumber: 2, textbookBlockKey: '2-5:block:definition', knowledgePointKeys: ['2-5:kp:elevation'], contentRole: 'explanation' } },
      ],
      buildChunksFromBlocks: () => [{ content: '其他正文', metadata: {}, blockIdRange: { blockIndices: [0] } }],
    } }).compile(input)
    assert.deepEqual(result, { ok: false, failureCode: 'QUALITY_GATE_FAILED' })
  }
})

test('compiler preserves but does not require a pending AI knowledge-point candidate to enter retrieval', async () => {
  const result = await compiler({ blockify: {
    blockify: async () => [
      { blockIndex: 0, blockType: 'body', content: '经过来源校验的教材正文。', normalizedContent: '经过来源校验的教材正文。', isPreviewVisible: true, isRagEligible: true, qualityLevel: 'PASS', issueReasons: [], stats: { charCount: 12 }, source: { pageNumber: 2, textbookBlockKey: 'source:1', contentRole: 'explanation' } },
      { blockIndex: 1, blockType: 'body', content: '待复核的 AI 整理。', normalizedContent: '待复核的 AI 整理。', isPreviewVisible: true, isRagEligible: false, qualityLevel: 'PASS', issueReasons: [], stats: { charCount: 9 }, source: { pageNumber: 2, textbookBlockKey: 'knowledge:1', contentRole: 'knowledge_point_ai_summary', structuredKind: 'knowledge_point', ragEligible: false } },
    ],
    buildChunksFromBlocks: () => [{ content: '经过来源校验的教材正文。', metadata: {}, blockIdRange: { blockIndices: [0] } }],
  } }).compile(input)
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.deepEqual(result.candidate.blocks.map(block => block.blockIndex), [0])
  assert.equal(result.candidate.contents.length, 2)
})

test('compiler produces lossless private artifact candidates, manifest, stable structure hash, and root projection without persistence', async () => {
  const result = await compiler().compile(input)
  assert.equal(result.ok, true)
  if (!result.ok) return

  const candidate = result.candidate
  assert.deepEqual(candidate.contents[0], {
    contentKey: 'content:0', contentType: 'PAGE', pageNumber: 1,
    sheetName: undefined, rowIndex: undefined, sectionIndex: 0, title: '第一章', content: '第一章 有理数\n1 正数和负数',
    charCount: 15, sortOrder: 0, metadata: { pageType: 'body' }, contentHash: hash('第一章 有理数\n1 正数和负数'),
  })
  assert.deepEqual(candidate.blocks[0], {
    blockKey: 'block:0', blockIndex: 0, blockType: 'body', content: '正文内容。',
    normalizedContent: '正文内容。', isPreviewVisible: true, isRagEligible: true, qualityLevel: 'WARNING', issueReasons: ['short'],
    stats: { charCount: 5 }, source: { parser: 'parser-v1', parseVersion: 'v1', pageNumber: 2, rawStartOffset: 0, rawEndOffset: 5 }, contentHash: hash('正文内容。'),
  })
  assert.deepEqual(candidate.chunks[0], {
    chunkKey: 'chunk:0', chunkIndex: 0, content: '正文内容。', contentHash: hash('正文内容。'),
    tokenCount: 4, blockIdRange: { blockIndices: [0] }, metadata: {
      contentType: 'body', pageStart: 2, pageEnd: 2, chapterPath: '第一章 有理数', sectionPath: '正数和负数', sectionCode: '1',
    },
  })
  assert.deepEqual(candidate.outlines[0], {
    outlineKey: 'outline:1', chapterNo: 1, chapterLabel: '第一章', chapterTitle: '有理数',
    chunkStartIndex: 0, chunkEndIndex: 0, pageStart: 1, pageEnd: 2, sortOrder: 0, sourceText: '第一章 有理数', confidence: 'high',
    contentHash: hash('第一章 有理数'),
  })
  assert.deepEqual(candidate.sections[0], {
    sectionKey: 'section:outline:1:1', outlineKey: 'outline:1',
    sectionNo: '1', sectionTitle: '正数和负数', pageNumber: 1, sortOrder: 0, contentHash: hash('正数和负数'),
  })
  assert.deepEqual(candidate.manifest, {
    schemaVersion: 'document-version-artifact-compiler/v1', contents: 2, blocks: 1, chunks: 1, outlines: 1, sections: 1,
    parserVersion: 'parser-v1', outline: 1, section: 1,
  })
  assert.deepEqual(candidate.rootCompatibilityProjection, {
    fileName: 'math.pdf', fileType: 'application/pdf', fileSizeBytes: 12, filePath: 'sha256/aa/' + 'a'.repeat(64), fileHash: 'a'.repeat(64),
    chunkStatus: 2, totalChunks: 1, totalPages: 2, totalSheets: 0, totalRows: 0, failureReason: null,
    qualityStatus: 2, qualityCheckedAt: new Date('2026-08-28T00:00:00.000Z'),
  })
  assert.match(candidate.structureContentHash, /^[a-f0-9]{64}$/)
})

test('generic candidate marks outline and section not applicable', async () => {
  const result = await compiler({ outline: { extractOutlineFromPages: () => [] } }).compile({ ...input, documentKind: 'generic' })
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.candidate.manifest.outline, 'not_applicable')
  assert.equal(result.candidate.manifest.section, 'not_applicable')
  assert.deepEqual(result.candidate.outlines, [])
  assert.deepEqual(result.candidate.sections, [])
})

test('parser and OCR failures are controlled and leave no persistence capability to invoke', async () => {
  const parserFailed = await compiler({ parser: { parse: async () => ({ kind: 'failed', failureCode: 'PDF_PARSE_ERROR' }) } }).compile(input)
  assert.deepEqual(parserFailed, { ok: false, failureCode: 'PARSE_FAILED' })

  const ocrFailed = await compiler({
    parser: { parse: async () => ({ kind: 'ocr_required' }) },
    ocr: { recognize: async () => { throw new Error('downstream unavailable') } },
  }).compile(input)
  assert.deepEqual(ocrFailed, { ok: false, failureCode: 'OCR_FAILED' })
})

test('textbook candidates fail closed when parser output, chunks, or required outline is incomplete', async () => {
  const noChunks = await compiler({
    blockify: { blockify: async () => [], buildChunksFromBlocks: () => [] },
  }).compile(input)
  assert.deepEqual(noChunks, { ok: false, failureCode: 'NO_USABLE_CHUNKS' })

  const noOutline = await compiler({ outline: { extractOutlineFromPages: () => [] } }).compile(input)
  assert.deepEqual(noOutline, { ok: false, failureCode: 'OUTLINE_INCOMPLETE' })
})

test('reviewed textbook manifests retain page provenance while excluding known non-retrievable blocks', async () => {
  let chunkInput: unknown[] = []
  const result = await compiler({
    parser: { parse: async () => ({ kind: 'parsed', candidate: { ...parsed(), parserVersion: 'codex-verified-textbook/v2' } }) },
    blockify: {
      blockify: async () => [
        { blockIndex: 0, blockType: 'noise', content: '封面', normalizedContent: '封面', isPreviewVisible: false, isRagEligible: false, qualityLevel: 'FAILED', issueReasons: ['short'], stats: {}, source: { pageNumber: 1 } },
        { blockIndex: 1, blockType: 'body', content: '可检索正文。', normalizedContent: '可检索正文。', isPreviewVisible: true, isRagEligible: true, qualityLevel: 'PASS', issueReasons: [], stats: {}, source: { pageNumber: 2 } },
      ],
      buildChunksFromBlocks: blocks => {
        chunkInput = blocks
        return [{ content: '可检索正文。', metadata: {}, blockIdRange: { blockIndices: [1] } }]
      },
    },
  }).compile(input)
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.candidate.contents.length, 2)
  assert.equal(result.candidate.blocks.length, 1)
  assert.deepEqual((chunkInput as Array<{ blockIndex: number }>).map(block => block.blockIndex), [1])
})

test('compiler derives textbook semantic chunk metadata from trusted RAG contributors only', async () => {
  let chunkInput: unknown[] = []
  const result = await compiler({
    blockify: {
      blockify: async () => [
        { blockIndex: 0, blockType: 'body', content: '原始页对照。', normalizedContent: '原始页对照。', isPreviewVisible: true, isRagEligible: true, qualityLevel: 'FAILED', issueReasons: [], stats: {}, source: { pageNumber: 2, textbookBlockKey: 'raw-page:2', knowledgePointKeys: ['kp:triangle'], contentRole: 'source_page', sourceOnly: true } },
        { blockIndex: 1, blockType: 'body', content: '定义。', normalizedContent: '定义。', isPreviewVisible: true, isRagEligible: true, qualityLevel: 'PASS', issueReasons: [], stats: {}, source: { pageNumber: 2, textbookBlockKey: 'block:definition', knowledgePointKeys: ['kp:triangle', 'kp:angle'], contentRole: 'definition' } },
        { blockIndex: 2, blockType: 'body', content: '例题。', normalizedContent: '例题。', isPreviewVisible: true, isRagEligible: true, qualityLevel: 'PASS', issueReasons: [], stats: {}, source: { pageNumber: 2, textbookBlockKey: 'block:example', knowledgePointKeys: ['kp:angle', 'kp:example'], contentRole: 'example' } },
      ],
      buildChunksFromBlocks: blocks => {
        chunkInput = blocks
        return [{
          content: '定义。\n例题。',
          metadata: {
            contentType: 'body',
            textbookBlockKeys: ['client-forged'],
            textbookBlockKey: 'client-forged-singular',
            knowledgePointKeys: ['client-forged'],
            contentRoles: ['client-forged'],
            contentRole: 'client-forged-singular',
            sourceOnly: true,
          },
          blockIdRange: { blockIndices: [1, 2] },
        }]
      },
    },
  }).compile(input)

  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.deepEqual((chunkInput as Array<{ blockIndex: number }>).map(block => block.blockIndex), [1, 2])
  assert.deepEqual(result.candidate.blocks.map(block => block.blockIndex), [1, 2])
  assert.deepEqual(result.candidate.chunks[0].metadata.textbookBlockKeys, ['block:definition', 'block:example'])
  assert.deepEqual(result.candidate.chunks[0].metadata.knowledgePointKeys, ['kp:triangle', 'kp:angle', 'kp:example'])
  assert.deepEqual(result.candidate.chunks[0].metadata.contentRoles, ['definition', 'example'])
  assert.equal(result.candidate.chunks[0].metadata.sourceOnly, undefined)
  assert.equal(result.candidate.chunks[0].metadata.textbookBlockKey, undefined)
  assert.equal(result.candidate.chunks[0].metadata.contentRole, undefined)
})

test('parser and OCR expose production-assemblable read-only candidate seams', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'issue107-compiler-'))
  const filePath = join(folder, 'material.txt')
  writeFileSync(filePath, '第一章 有理数\n\n这是足够长的正文，用于验证版本化编译候选不会写入旧表。')
  const legacyPrisma = new Proxy({}, { get: () => () => { throw new Error('legacy persistence must not run') } })
  try {
    const parser = new DocumentParserService(legacyPrisma as any, {} as any, {} as any, {} as any)
    const parsedCandidate = await parser.parseArtifactCandidate(filePath, 'material.txt')
    assert.equal(parsedCandidate.kind, 'parsed')
    if (parsedCandidate.kind === 'parsed') assert.equal(parsedCandidate.candidate.contents.length, 2)

    const ocr = new OcrService(legacyPrisma as any, {} as any, {} as any, {} as any)
    ;(ocr as any).OCR_SERVICE_URL = 'http://ocr.example/ocr'
    ;(ocr as any).callOcrService = async () => ({ success: true, pages: 1, text: '识别正文'.repeat(40) })
    const ocrCandidate = await ocr.recognizeArtifactCandidate(filePath, 'material.pdf')
    assert.equal(ocrCandidate.kind, 'parsed')
    if (ocrCandidate.kind === 'parsed') assert.equal(ocrCandidate.candidate.contents[0].metadata?.source, 'ocr')
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

test('reviewed same-page section metadata wins over page-level outline fallback', async () => {
  const reviewedOutline = [{
    chapterNo: 1, chapterLabel: '第一章', chapterTitle: '三角形', pageStart: 46, pageEnd: 46, sourceText: '第一章 三角形', confidence: 'high' as const,
    sections: [
      { sectionNo: '回顾', sectionCode: '1-6', sectionTitle: '回顾与思考', pageNumber: 46 },
      { sectionNo: '复习题', sectionCode: '1-7', sectionTitle: '复习题', pageNumber: 46 },
    ],
  }]
  const result = await compiler({
    parser: { parse: async () => ({ kind: 'parsed', candidate: { ...parsed(), reviewedOutline } }) },
    blockify: {
      blockify: async () => [
        { blockIndex: 0, blockType: 'body', content: '回顾与思考', normalizedContent: '回顾与思考', isPreviewVisible: true, isRagEligible: true, qualityLevel: 'PASS', issueReasons: [], stats: {}, source: { pageNumber: 46, sectionCode: '1-6', chapterPath: '第一章 三角形', sectionPath: '第一章 三角形 / 回顾与思考' } },
        { blockIndex: 1, blockType: 'body', content: '复习题', normalizedContent: '复习题', isPreviewVisible: true, isRagEligible: true, qualityLevel: 'PASS', issueReasons: [], stats: {}, source: { pageNumber: 46, sectionCode: '1-7', chapterPath: '第一章 三角形', sectionPath: '第一章 三角形 / 复习题' } },
      ],
      buildChunksFromBlocks: () => [
        { content: '回顾与思考', metadata: {}, blockIdRange: { blockIndices: [0] } },
        { content: '复习题', metadata: {}, blockIdRange: { blockIndices: [1] } },
      ],
    },
  }).compile(input)
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.deepEqual(result.candidate.chunks.map(chunk => ({ sectionCode: chunk.metadata.sectionCode, sectionPath: chunk.metadata.sectionPath, pageStart: chunk.metadata.pageStart })), [
    { sectionCode: '1-6', sectionPath: '第一章 三角形 / 回顾与思考', pageStart: 46 },
    { sectionCode: '1-7', sectionPath: '第一章 三角形 / 复习题', pageStart: 46 },
  ])
})

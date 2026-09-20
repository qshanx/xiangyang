#!/usr/bin/env node

/**
 * 教材目录上线前门禁。
 *
 * 默认从 DATABASE_URL 对应的数据库读取文档；也可以用
 *   node scripts/textbook-outline-audit.js --input fixture.json --format json
 * 审计失败时返回退出码 1，脚本/数据库错误返回 2。
 */

const fs = require('node:fs/promises')
const path = require('node:path')

const CHINESE_DIGITS = {
  '零': 0,
  '〇': 0,
  '一': 1,
  '二': 2,
  '两': 2,
  '三': 3,
  '四': 4,
  '五': 5,
  '六': 6,
  '七': 7,
  '八': 8,
  '九': 9,
}

function chineseNumberToInteger(value) {
  const compact = String(value || '').replace(/\s+/g, '')
  if (/^\d+$/.test(compact)) return Number(compact)
  if (compact === '十') return 10

  const tenIndex = compact.indexOf('十')
  if (tenIndex >= 0) {
    const tens = tenIndex === 0 ? 1 : CHINESE_DIGITS[compact[tenIndex - 1]]
    const units = tenIndex === compact.length - 1 ? 0 : CHINESE_DIGITS[compact[tenIndex + 1]]
    if (tens !== undefined && units !== undefined) return tens * 10 + units
    return null
  }

  if (compact.length === 1 && CHINESE_DIGITS[compact] !== undefined) {
    return CHINESE_DIGITS[compact]
  }
  return null
}

function extractUnitNumber(outline) {
  const text = `${outline.chapterLabel || ''} ${outline.chapterTitle || ''}`
  const english = text.match(/\bUnit\s*[-.:]?\s*(\d+)\b/i)
  if (english) return Number(english[1])

  const chinese = text.match(/第\s*([0-9零〇一二两三四五六七八九十]+)\s*单\s*元/)
  return chinese ? chineseNumberToInteger(chinese[1]) : null
}

function isTextbookPdf(document) {
  return String(document.fileName || '').startsWith('【教材】')
    && /\.pdf$/i.test(String(document.fileName || ''))
}

function hasValidOutlineLabel(value) {
  const label = String(value || '').trim()
  return /\bUnit\s*[-.:]?\s*\d+\b/i.test(label)
    || /第\s*[0-9零〇一二两三四五六七八九十]+\s*(?:单\s*元|章)/.test(label)
}

function isSupplementLeafOutline(outline) {
  const sections = Array.isArray(outline?.sections) ? outline.sections : []
  const label = String(outline?.chapterLabel || '').trim()
  const title = String(outline?.chapterTitle || '').trim()
  return sections.length === 0
    && !hasValidOutlineLabel(label)
    && Boolean(label || title)
}

function isStandaloneOutlineLabel(value) {
  return /^(?:综合与实践|课题学习|数学活动|回顾与思考|总复习|总复习题)$/
    .test(String(value || '').replace(/\s+/g, ''))
}

function hasCompleteSections(sections, totalPages) {
  return sections.length > 0 && sections.every((section) => {
    return String(section.sectionNo || '').trim()
      && String(section.sectionTitle || '').trim()
      && inPdfRange(section.pageNumber, totalPages)
  })
}

function suspiciousTitleReason(value) {
  const title = String(value || '').trim()
  if (!title) return '标题为空'
  if (/[ɐ-ʯᴀ-ᵿ]/u.test(title) || /^[/[].+[/\]]$/.test(title)) {
    return '标题疑似音标'
  }
  if (/^(?:[A-Za-z]\s*){1,2}$/.test(title) || /^[一-鿿]$/.test(title)) {
    return '标题过短，疑似 OCR 噪声'
  }
  if (/(?:单词|词汇)表|\bword\s*list\b/i.test(title)) {
    return '标题疑似单词表'
  }
  const delimitedTokens = title.split(/[,;|/] ?/).filter(Boolean)
  if (delimitedTokens.length >= 5 && title.length <= 120) {
    return '标题疑似词汇列表'
  }
  if (title.length >= 36 && /[。！？.!?] ?$/.test(title)) {
    return '标题疑似正文句子'
  }
  return null
}

function makeIssue(code, document, details = {}) {
  return {
    severity: 'ERROR',
    code,
    documentId: document.id,
    knowledgeBaseId: document.knowledgeBaseId,
    fileName: document.fileName,
    ...details,
  }
}

function inPdfRange(value, totalPages) {
  return Number.isInteger(value) && value >= 1 && value <= totalPages
}

function canonicalOutlineStructure(document) {
  const outlines = Array.isArray(document.outlines) ? document.outlines : []
  return outlines
    .map((outline) => ({
      chapterNo: outline.chapterNo,
      chapterLabel: String(outline.chapterLabel || '').trim(),
      chapterTitle: String(outline.chapterTitle || '').trim(),
      pageStart: outline.pageStart ?? null,
      pageEnd: outline.pageEnd ?? null,
      sortOrder: outline.sortOrder ?? null,
      sections: (Array.isArray(outline.sections) ? outline.sections : [])
        .map((section) => ({
          sectionNo: String(section.sectionNo || '').trim(),
          sectionTitle: String(section.sectionTitle || '').trim(),
          pageNumber: section.pageNumber ?? null,
          sortOrder: section.sortOrder ?? null,
        })),
    }))
}

function auditSortOrderSequence(items, document, options) {
  const observedSortOrders = items.map((item) => item.sortOrder)
  const integerOrders = observedSortOrders.filter(Number.isInteger)
  const counts = new Map()
  for (const value of integerOrders) counts.set(value, (counts.get(value) || 0) + 1)
  const duplicateSortOrders = [...counts.entries()]
    .filter(([, count]) => count > 1)
    .map(([value]) => value)
    .sort((a, b) => a - b)
  const details = options.details || {}
  const issues = []

  if (duplicateSortOrders.length > 0) {
    issues.push(makeIssue(options.duplicateCode, document, {
      ...details,
      message: `${options.label} sortOrder 重复: ${duplicateSortOrders.join(', ')}`,
      observedSortOrders,
      duplicateSortOrders,
    }))
  }

  const expectedSortOrders = items.map((_, index) => index)
  if (observedSortOrders.some((value, index) => value !== expectedSortOrders[index])) {
    issues.push(makeIssue(options.notContiguousCode, document, {
      ...details,
      message: `${options.label} sortOrder 必须按目录原序为 0..${Math.max(0, items.length - 1)} 连续排列`,
      observedSortOrders,
      expectedSortOrders,
    }))
  }

  return issues
}

const BODY_ANCHOR_FIELDS = ['bodyAnchor', 'bodyEvidence', 'sourceText']

function declaresBodyAnchorEvidence(item) {
  return BODY_ANCHOR_FIELDS.some((field) => Object.prototype.hasOwnProperty.call(item || {}, field))
}

function hasBodyAnchorEvidence(item) {
  return BODY_ANCHOR_FIELDS.some((field) => {
    const value = item?.[field]
    if (typeof value === 'string') return value.trim().length > 0
    if (Array.isArray(value)) return value.length > 0
    return value != null && typeof value === 'object' && Object.keys(value).length > 0
  })
}

function isNonBodyChunk(chunk) {
  if (chunk?.isRagEligible === false) return true
  const metadata = chunk?.metadata && typeof chunk.metadata === 'object' ? chunk.metadata : {}
  const contentType = String(chunk?.contentType || metadata.contentType || chunk?.pageType || metadata.pageType || '')
    .trim()
    .toLowerCase()
  return ['cover', 'copyright', 'toc', 'index', 'appendix', 'reference', 'noise'].includes(contentType)
}

function hasStructurePath(chunk, field) {
  const metadata = chunk?.metadata && typeof chunk.metadata === 'object' ? chunk.metadata : {}
  const value = chunk?.[field] ?? metadata[field]
  if (typeof value === 'string') return value.trim().length > 0
  return Array.isArray(value) && value.length > 0
}

function auditChunkStructurePaths(document) {
  if (!Array.isArray(document.chunks)) return []

  const issues = []
  for (const [arrayIndex, chunk] of document.chunks.entries()) {
    if (isNonBodyChunk(chunk)) continue
    const missingFields = ['chapterPath', 'sectionPath']
      .filter((field) => !hasStructurePath(chunk, field))
    if (missingFields.length === 0) continue
    const chunkIndex = Number.isInteger(chunk?.chunkIndex) ? chunk.chunkIndex : arrayIndex
    issues.push(makeIssue('CHUNK_STRUCTURE_PATH_MISSING', document, {
      chunkIndex,
      missingFields,
      message: `正文 chunk ${chunkIndex} 缺少章节路径: ${missingFields.join(', ')}`,
    }))
  }
  return issues
}

function auditDocument(document) {
  const issues = []
  const outlines = Array.isArray(document.outlines) ? document.outlines : []
  const totalPages = Number(document.totalPages)

  if (!Number.isInteger(totalPages) || totalPages < 1) {
    issues.push(makeIssue('DOCUMENT_TOTAL_PAGES_INVALID', document, {
      message: `PDF 总页数无效: ${document.totalPages ?? 'null'}`,
    }))
  }

  if (Number.isInteger(document.parsedPageCount) && Number.isInteger(totalPages) && totalPages > 0) {
    const coverage = document.parsedPageCount / totalPages
    if (coverage < 0.95) {
      issues.push(makeIssue('PAGE_COVERAGE_LOW', document, {
        message: `解析页覆盖率 ${(coverage * 100).toFixed(1)}% 低于 95%`,
        parsedPageCount: document.parsedPageCount,
        totalPages,
        firstParsedPage: document.firstParsedPage ?? null,
        lastParsedPage: document.lastParsedPage ?? null,
      }))
    }
  }

  if (Number.isInteger(document.firstParsedPage) && document.firstParsedPage > 3) {
    issues.push(makeIssue('FIRST_PARSED_PAGE_TOO_LATE', document, {
      message: `首个解析页为第 ${document.firstParsedPage} 页，疑似只解析了尾页`,
      firstParsedPage: document.firstParsedPage,
    }))
  }

  if (document.embeddingMode === 'lexical'
    && Number.isInteger(document.embeddingCount)
    && document.embeddingCount !== 0) {
    issues.push(makeIssue('LEXICAL_MODE_LEGACY_EMBEDDINGS_PRESENT', document, {
      message: `文本检索模式仍残留 ${document.embeddingCount} 条旧向量，存在混用风险`,
      embeddingCount: document.embeddingCount,
    }))
  } else if (document.embeddingMode !== 'lexical'
    && Number.isInteger(document.totalChunks)
    && Number.isInteger(document.embeddingCount)
    && document.totalChunks !== document.embeddingCount) {
    issues.push(makeIssue('CHUNK_EMBEDDING_COUNT_MISMATCH', document, {
      message: `chunk=${document.totalChunks}，embedding=${document.embeddingCount}，数量不一致`,
      totalChunks: document.totalChunks,
      embeddingCount: document.embeddingCount,
    }))
  }

  issues.push(...auditChunkStructurePaths(document))

  if (outlines.length === 0) {
    issues.push(makeIssue('DOCUMENT_OUTLINES_MISSING', document, {
      message: '文档没有可用的结构化目录',
    }))
    return issues
  }

  const unitNumbers = [...new Set(outlines.map(extractUnitNumber).filter(Number.isInteger))].sort((a, b) => a - b)
  if (unitNumbers.length > 0) {
    const missing = []
    for (let expected = unitNumbers[0]; expected <= unitNumbers[unitNumbers.length - 1]; expected += 1) {
      if (!unitNumbers.includes(expected)) missing.push(expected)
    }
    if (missing.length > 0) {
      issues.push(makeIssue('UNIT_SEQUENCE_GAP', document, {
        message: `Unit/单元缺号: ${missing.join(', ')}`,
        observedUnitNumbers: unitNumbers,
        missingUnitNumbers: missing,
      }))
    }
  }

  issues.push(...auditSortOrderSequence(outlines, document, {
    label: '章',
    duplicateCode: 'OUTLINE_SORT_ORDER_DUPLICATE',
    notContiguousCode: 'OUTLINE_SORT_ORDER_NOT_CONTIGUOUS',
  }))
  const outlineBodyAnchorRequired = outlines.some(declaresBodyAnchorEvidence)

  for (const outline of outlines) {
    const outlineRef = `${outline.chapterLabel || ''} ${outline.chapterTitle || ''}`.trim()
    const sections = Array.isArray(outline.sections) ? outline.sections : []
    issues.push(...auditSortOrderSequence(sections, document, {
      label: '节',
      duplicateCode: 'SECTION_SORT_ORDER_DUPLICATE',
      notContiguousCode: 'SECTION_SORT_ORDER_NOT_CONTIGUOUS',
      details: { outline: outlineRef },
    }))
    if (outlineBodyAnchorRequired && !hasBodyAnchorEvidence(outline)) {
      issues.push(makeIssue('OUTLINE_BODY_ANCHOR_MISSING', document, {
        outline: outlineRef,
        message: '目录项缺少可核验的正文标题或正文起始锚点',
      }))
    }
    const sectionBodyAnchorRequired = sections.some(declaresBodyAnchorEvidence)
    const titleIsValid = isSupplementLeafOutline(outline)
      || (hasValidOutlineLabel(outline.chapterLabel) && hasCompleteSections(sections, totalPages))
      || (!String(outline.chapterTitle || '').trim() && isStandaloneOutlineLabel(outline.chapterLabel))
    const titleReason = titleIsValid ? null : suspiciousTitleReason(outline.chapterTitle)
    if (titleReason) {
      issues.push(makeIssue('OUTLINE_TITLE_SUSPICIOUS', document, {
        outline: outlineRef,
        message: `${titleReason}: ${outline.chapterTitle || '(空)'}`,
      }))
    }

    if (outline.pageStart == null || outline.pageEnd == null) {
      issues.push(makeIssue('OUTLINE_PAGE_MISSING', document, {
        outline: outlineRef,
        message: '目录项缺少 pageStart 或 pageEnd',
      }))
    }
    if (outline.pageStart != null && outline.pageEnd != null && outline.pageStart > outline.pageEnd) {
      issues.push(makeIssue('OUTLINE_PAGE_ORDER_INVALID', document, {
        outline: outlineRef,
        message: `pageStart(${outline.pageStart}) > pageEnd(${outline.pageEnd})`,
      }))
    }
    for (const [field, value] of [['pageStart', outline.pageStart], ['pageEnd', outline.pageEnd]]) {
      if (value != null && Number.isInteger(totalPages) && totalPages > 0 && !inPdfRange(value, totalPages)) {
        issues.push(makeIssue('OUTLINE_PAGE_OUT_OF_RANGE', document, {
          outline: outlineRef,
          message: `${field}=${value} 超出 PDF 1-${totalPages} 页范围`,
        }))
      }
    }

    if (sections.length === 0 && !isSupplementLeafOutline(outline)) {
      issues.push(makeIssue('OUTLINE_SECTIONS_MISSING', document, {
        outline: outlineRef,
        message: '目录项没有 sections',
      }))
    }

    for (const section of sections) {
      const sectionRef = `${outlineRef} / ${section.sectionNo || ''} ${section.sectionTitle || ''}`.trim()
      if (sectionBodyAnchorRequired && !hasBodyAnchorEvidence(section)) {
        issues.push(makeIssue('SECTION_BODY_ANCHOR_MISSING', document, {
          outline: outlineRef,
          section: sectionRef,
          message: '小节缺少可核验的正文标题或正文起始锚点',
        }))
      }
      const sectionTitle = String(section.sectionTitle || '').trim()
      const validShortCurriculumTitle = /^[一-鿿]$/.test(sectionTitle)
        && /(?:\d|习作)/.test(String(section.sectionNo || ''))
      const validEnglishCurriculumTitle = /[A-Za-z]/.test(sectionTitle)
      const sectionReason = validShortCurriculumTitle || validEnglishCurriculumTitle
        ? null
        : suspiciousTitleReason(section.sectionTitle)
      if (sectionReason) {
        issues.push(makeIssue('SECTION_TITLE_SUSPICIOUS', document, {
          outline: outlineRef,
          section: sectionRef,
          message: `${sectionReason}: ${section.sectionTitle || '(空)'}`,
        }))
      }
      if (section.pageNumber == null) {
        issues.push(makeIssue('SECTION_PAGE_MISSING', document, {
          outline: outlineRef,
          section: sectionRef,
          message: '小节缺少 pageNumber',
        }))
      } else if (Number.isInteger(totalPages) && totalPages > 0 && !inPdfRange(section.pageNumber, totalPages)) {
        issues.push(makeIssue('SECTION_PAGE_OUT_OF_RANGE', document, {
          outline: outlineRef,
          section: sectionRef,
          message: `pageNumber=${section.pageNumber} 超出 PDF 1-${totalPages} 页范围`,
        }))
      }
    }
  }

  return issues
}

function auditDuplicateHashes(documents) {
  const byHash = new Map()
  for (const document of documents) {
    const hash = String(document.fileHash || '').trim()
    if (!hash) continue
    const group = byHash.get(hash) || []
    group.push(document)
    byHash.set(hash, group)
  }

  const issues = []
  for (const [fileHash, group] of byHash.entries()) {
    if (group.length < 2) continue
    const signatures = group.map((document) => JSON.stringify(canonicalOutlineStructure(document)))
    if (new Set(signatures).size === 1) continue
    issues.push({
      severity: 'ERROR',
      code: 'DUPLICATE_HASH_STRUCTURE_MISMATCH',
      documentId: group[0].id,
      documentIds: group.map((document) => document.id).sort((a, b) => a - b),
      knowledgeBaseId: group[0].knowledgeBaseId,
      fileName: group.map((document) => document.fileName).join(' / '),
      fileHash,
      message: '相同 fileHash 的文档目录结构不一致',
    })
  }
  return issues
}

function auditDocuments(input) {
  const documents = (Array.isArray(input) ? input : []).filter(isTextbookPdf)
  const issues = documents.flatMap(auditDocument).concat(auditDuplicateHashes(documents))
  return {
    ok: issues.length === 0,
    documentCount: documents.length,
    failedDocumentCount: new Set(issues.flatMap((issue) => issue.documentIds || [issue.documentId])).size,
    issueCount: issues.length,
    checkedAt: new Date().toISOString(),
    documentSummaries: documents.map((document) => ({
      documentId: document.id,
      knowledgeBaseId: document.knowledgeBaseId,
      fileName: document.fileName,
      totalPages: document.totalPages ?? null,
      parsedPageCount: document.parsedPageCount ?? null,
      firstParsedPage: document.firstParsedPage ?? null,
      lastParsedPage: document.lastParsedPage ?? null,
      totalChunks: document.totalChunks ?? null,
      embeddingCount: document.embeddingCount ?? null,
      embeddingMode: document.embeddingMode ?? null,
      outlineCount: Array.isArray(document.outlines) ? document.outlines.length : 0,
      sectionCount: Array.isArray(document.outlines)
        ? document.outlines.reduce((sum, outline) => sum + (outline.sections?.length || 0), 0)
        : 0,
    })),
    issues,
  }
}

function formatJsonReport(report) {
  return JSON.stringify(report, null, 2)
}

function truncate(value, length) {
  const text = String(value || '')
  return text.length <= length ? text : `${text.slice(0, length - 1)}…`
}

function formatTableReport(report) {
  const lines = []
  lines.push(`教材目录审计${report.ok ? '通过' : '失败'}: ${report.documentCount} 份文档，${report.issueCount} 个问题`)
  if (report.issues.length === 0) return lines.join('\n')

  const header = ['CODE'.padEnd(36), 'DOC'.padEnd(7), 'FILE'.padEnd(28), 'MESSAGE']
  lines.push(header.join(' | '))
  lines.push('-'.repeat(118))
  for (const issue of report.issues) {
    lines.push([
      truncate(issue.code, 36).padEnd(36),
      String(issue.documentId ?? '-').padEnd(7),
      truncate(issue.fileName, 28).padEnd(28),
      issue.message,
    ].join(' | '))
  }
  return lines.join('\n')
}

function parseArguments(argv) {
  const result = { input: null, output: null, format: 'table', knowledgeBaseId: null, help: false }
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]
    if (argument === '--input') result.input = argv[++index]
    else if (argument === '--output') result.output = argv[++index]
    else if (argument === '--format') result.format = argv[++index]
    else if (argument === '--knowledge-base-id') result.knowledgeBaseId = Number(argv[++index])
    else if (argument === '--help' || argument === '-h') result.help = true
    else throw new Error(`未知参数: ${argument}`)
  }
  if (!['json', 'table'].includes(result.format)) {
    throw new Error('--format 只能是 json 或 table')
  }
  if (result.knowledgeBaseId != null && !Number.isInteger(result.knowledgeBaseId)) {
    throw new Error('--knowledge-base-id 必须是整数')
  }
  return result
}

async function loadInputFile(filePath) {
  const content = JSON.parse(await fs.readFile(path.resolve(filePath), 'utf8'))
  const documents = Array.isArray(content) ? content : content.documents
  if (!Array.isArray(documents)) {
    throw new Error('输入 JSON 必须是文档数组，或包含 documents 数组')
  }
  return documents
}

async function loadDatabaseDocuments(knowledgeBaseId) {
  const { Prisma, PrismaClient } = require('@prisma/client')
  const prisma = new PrismaClient()
  try {
    const documents = await prisma.knowledgeDocument.findMany({
      where: {
        fileType: { equals: 'pdf', mode: 'insensitive' },
        fileName: { startsWith: '【教材】' },
        ...(knowledgeBaseId == null ? {} : { knowledgeBaseId }),
      },
      select: {
        id: true,
        knowledgeBaseId: true,
        fileName: true,
        fileHash: true,
        totalPages: true,
        totalChunks: true,
        outlines: {
          orderBy: { sortOrder: 'asc' },
          select: {
            chapterNo: true,
            chapterLabel: true,
            chapterTitle: true,
            pageStart: true,
            pageEnd: true,
            sourceText: true,
            sortOrder: true,
            sections: {
              orderBy: { sortOrder: 'asc' },
              select: {
                sectionNo: true,
                sectionTitle: true,
                pageNumber: true,
                sortOrder: true,
              },
            },
          },
        },
        chunks: {
          orderBy: { chunkIndex: 'asc' },
          select: {
            chunkIndex: true,
            metadata: true,
          },
        },
      },
      orderBy: { id: 'asc' },
    })

    if (documents.length === 0) return []
    const ids = documents.map((document) => document.id)
    const metrics = await prisma.$queryRaw(Prisma.sql`
      SELECT
        d.id AS document_id,
        COUNT(DISTINCT dc.page_number) FILTER (WHERE dc.page_number IS NOT NULL) AS parsed_page_count,
        MIN(dc.page_number) AS first_parsed_page,
        MAX(dc.page_number) AS last_parsed_page,
        COUNT(DISTINCT e.id) AS embedding_count
      FROM rag.knowledge_documents d
      LEFT JOIN rag.document_contents dc ON dc.document_id = d.id
      LEFT JOIN rag.knowledge_chunks c ON c.document_id = d.id
      LEFT JOIN rag.knowledge_embeddings e ON e.chunk_id = c.id
      WHERE d.id IN (${Prisma.join(ids)})
      GROUP BY d.id
    `)
    const metricsByDocument = new Map(metrics.map((row) => [Number(row.document_id), row]))

    return documents.map((document) => {
      const metric = metricsByDocument.get(document.id)
      return {
        ...document,
        parsedPageCount: Number(metric?.parsed_page_count || 0),
        firstParsedPage: metric?.first_parsed_page == null ? null : Number(metric.first_parsed_page),
        lastParsedPage: metric?.last_parsed_page == null ? null : Number(metric.last_parsed_page),
        embeddingCount: Number(metric?.embedding_count || 0),
        embeddingMode: process.env.EMBEDDING_PROVIDER || 'dashscope',
      }
    })
  } finally {
    await prisma.$disconnect()
  }
}

async function main(argv = process.argv.slice(2)) {
  const options = parseArguments(argv)
  if (options.help) {
    process.stdout.write([
      '用法: node scripts/textbook-outline-audit.js [--input report.json] [--output report.json] [--format table|json] [--knowledge-base-id ID]',
      '默认从 DATABASE_URL 读取全部 PDF 文档。有任一结构问题时退出码为 1。',
    ].join('\n') + '\n')
    return 0
  }

  const documents = options.input
    ? await loadInputFile(options.input)
    : await loadDatabaseDocuments(options.knowledgeBaseId)
  const report = auditDocuments(documents)
  const rendered = options.format === 'json' ? formatJsonReport(report) : formatTableReport(report)
  if (options.output) {
    const outputPath = path.resolve(options.output)
    await fs.mkdir(path.dirname(outputPath), { recursive: true })
    await fs.writeFile(outputPath, `${formatJsonReport(report)}\n`, 'utf8')
  }
  process.stdout.write(rendered + '\n')
  return report.ok ? 0 : 1
}

if (require.main === module) {
  main()
    .then((exitCode) => {
      process.exitCode = exitCode
    })
    .catch((error) => {
      process.stderr.write(`教材目录审计执行失败: ${error.message}\n`)
      process.exitCode = 2
    })
}

module.exports = {
  auditDocuments,
  extractUnitNumber,
  formatJsonReport,
  formatTableReport,
  main,
  isTextbookPdf,
  suspiciousTitleReason,
}

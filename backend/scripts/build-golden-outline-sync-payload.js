#!/usr/bin/env node

const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

const sha256 = value => crypto.createHash('sha256').update(value).digest('hex')
const readArgument = name => {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}

function chineseNumber(value) {
  const digits = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10 }
  return digits[value]
}

function chapterNumber(label, index) {
  const arabic = String(label).match(/\d+/)?.[0]
  if (arabic) return Number(arabic)
  const chinese = String(label).match(/第([一二三四五六七八九十])章/)?.[1]
  if (chinese) return chineseNumber(chinese)
  return 1000 + index + 1
}

function chapterCode(chapter, index) {
  const sectionCode = String(chapter.sections?.[0]?.sectionCode || '')
  if (sectionCode.includes('-')) return sectionCode.split('-').slice(0, -1).join('-')
  return chapterNumber(chapter.chapterLabel, index) >= 1000 ? `R${index + 1}` : String(chapterNumber(chapter.chapterLabel, index))
}

function buildPayload(basePayload, goldenReport, documentId) {
  if (basePayload.schemaVersion !== 1 || basePayload.exportType !== 'TEXTBOOK_OUTLINE_AND_CHUNK_BINDINGS') {
    throw new Error('基础数据包类型不正确')
  }
  if (basePayload.payloadHash && sha256(JSON.stringify(basePayload.books)) !== basePayload.payloadHash) {
    throw new Error('基础数据包哈希不一致')
  }
  const baseBook = basePayload.books.find(book => book.document.id === documentId)
  const goldenMatches = goldenReport.results.filter(result => result.documentId === documentId)
  if (!baseBook || goldenMatches.length !== 1) throw new Error(`文档 ${documentId} 基础数据或金标准不唯一`)
  const golden = goldenMatches[0]
  if (golden.status !== 'GOLDEN_READY') throw new Error(`文档 ${documentId} 金标准未就绪`)
  if (golden.fileHash !== baseBook.document.fileHash || golden.totalPages !== baseBook.document.totalPages) {
    throw new Error(`文档 ${documentId} 原 PDF 身份不一致`)
  }
  if (sha256(JSON.stringify(golden.outline)) !== golden.goldenOutlineHash) {
    throw new Error(`文档 ${documentId} 金标准哈希不一致`)
  }

  const outlines = golden.outline.map((chapter, index) => {
    const chunks = baseBook.chunks.filter(chunk => (
      Number(chunk.binding.pageStart) >= chapter.pageStart
      && Number(chunk.binding.pageStart) <= chapter.pageEnd
    ))
    if (chunks.length === 0) throw new Error(`${chapter.chapterLabel} 没有物理页 chunk`)
    return {
      chapterNo: chapterNumber(chapter.chapterLabel, index),
      chapterLabel: chapter.chapterLabel,
      chapterTitle: chapter.chapterTitle,
      chunkStartIndex: Math.min(...chunks.map(chunk => chunk.chunkIndex)),
      chunkEndIndex: Math.max(...chunks.map(chunk => chunk.chunkIndex)),
      pageStart: chapter.pageStart,
      pageEnd: chapter.pageEnd,
      sourceText: '目录布局 + 正文标题锚点金标准',
      confidence: 'high',
      sortOrder: index,
      sections: chapter.sections.map((section, sectionIndex) => ({
        sectionNo: section.sectionNo,
        sectionTitle: section.sectionTitle,
        pageNumber: section.pageNumber,
        sortOrder: sectionIndex,
      })),
    }
  })

  const chunks = baseBook.chunks.map(chunk => {
    const pageStart = Number(chunk.binding.pageStart)
    const chapterIndex = golden.outline.findIndex(chapter => pageStart >= chapter.pageStart && pageStart <= chapter.pageEnd)
    if (chapterIndex < 0) return chunk
    const chapter = golden.outline[chapterIndex]
    const section = [...chapter.sections].reverse().find(item => item.pageNumber <= pageStart)
    const parentPath = `${chapter.chapterLabel} ${chapter.chapterTitle}`.trim()
    const code = section?.sectionCode || chapterCode(chapter, chapterIndex)
    const sectionPath = section
      ? `${parentPath} / ${section.sectionNo} ${section.sectionTitle}`.trim()
      : parentPath
    return {
      ...chunk,
      binding: {
        ...chunk.binding,
        chapterPath: parentPath,
        sectionPath,
        sectionCode: code,
        pageStart,
        pageEnd: Number(chunk.binding.pageEnd),
        fileHash: baseBook.document.fileHash,
        sourceUrl: `/api/student/sources/${documentId}/file?fileHash=${baseBook.document.fileHash}#page=${pageStart}`,
      },
    }
  })

  const books = [{ document: baseBook.document, outlines, chunks }]
  return {
    schemaVersion: 1,
    exportType: 'TEXTBOOK_OUTLINE_AND_CHUNK_BINDINGS',
    exportedAt: new Date().toISOString(),
    sourcePayloadHash: basePayload.payloadHash,
    goldenOutlineHash: golden.goldenOutlineHash,
    books,
    payloadHash: sha256(JSON.stringify(books)),
  }
}

function main() {
  const basePath = readArgument('--base')
  const goldenPath = readArgument('--golden')
  const outputPath = readArgument('--output')
  const documentId = Number(readArgument('--document-id'))
  if (!basePath || !goldenPath || !outputPath || !Number.isInteger(documentId)) {
    throw new Error('必须传入 --base --golden --document-id --output')
  }
  const payload = buildPayload(
    JSON.parse(fs.readFileSync(path.resolve(basePath), 'utf8')),
    JSON.parse(fs.readFileSync(path.resolve(goldenPath), 'utf8')),
    documentId,
  )
  const resolvedOutput = path.resolve(outputPath)
  fs.mkdirSync(path.dirname(resolvedOutput), { recursive: true })
  fs.writeFileSync(resolvedOutput, `${JSON.stringify(payload, null, 2)}\n`)
  process.stdout.write(`${JSON.stringify({
    outputPath: resolvedOutput,
    documentId,
    outlines: payload.books[0].outlines.length,
    sections: payload.books[0].outlines.reduce((total, outline) => total + outline.sections.length, 0),
    chunks: payload.books[0].chunks.length,
    payloadHash: payload.payloadHash,
  }, null, 2)}\n`)
}

if (require.main === module) {
  try {
    main()
  } catch (error) {
    console.error(error.stack || error.message)
    process.exitCode = 1
  }
}

module.exports = { buildPayload }

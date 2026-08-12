import 'reflect-metadata'
import { PrismaClient } from '@prisma/client'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

function argument(name: string): string | undefined {
  const prefix = `--${name}=`
  return process.argv.find(value => value.startsWith(prefix))?.slice(prefix.length)
}

function parseDocumentIds(value: string): number[] {
  const ids = value.split(',').map(item => Number(item.trim()))
  if (ids.some(id => !Number.isInteger(id) || id < 1)) {
    throw new Error('--document-ids 必须是逗号分隔的正整数')
  }
  return [...new Set(ids)]
}

function comparableGolden(parent: any) {
  return {
    chapterLabel: String(parent.chapterLabel || '').trim(),
    chapterTitle: String(parent.chapterTitle || '').trim(),
    pageStart: Number(parent.pageStart),
    pageEnd: Number(parent.pageEnd),
    sections: (Array.isArray(parent.sections) ? parent.sections : []).map((section: any) => ({
      sectionNo: String(section.sectionNo || '').trim(),
      sectionTitle: String(section.sectionTitle || '').trim(),
      pageNumber: Number(section.pageNumber),
    })),
  }
}

async function main() {
  const goldenPath = argument('golden-report')
  if (!goldenPath) throw new Error('必须传入 --golden-report=<文件>')
  const goldenReport = JSON.parse(readFileSync(resolve(goldenPath), 'utf8'))
  const documentIds = argument('document-ids')
    ? parseDocumentIds(argument('document-ids')!)
    : (Array.isArray(goldenReport.results) ? goldenReport.results : [])
      .filter((record: any) => record.status === 'GOLDEN_READY')
      .map((record: any) => Number(record.documentId))
  if (documentIds.length === 0) throw new Error('没有可校验的 GOLDEN_READY 文档')
  const goldenById = new Map<number, any>(
    (Array.isArray(goldenReport.results) ? goldenReport.results : [])
      .map((record: any) => [Number(record.documentId), record]),
  )

  const prisma = new PrismaClient()
  try {
    const documents = await prisma.knowledgeDocument.findMany({
      where: { id: { in: documentIds } },
      select: {
        id: true,
        fileName: true,
        fileHash: true,
        totalPages: true,
        outlines: {
          orderBy: { sortOrder: 'asc' },
          select: {
            chapterLabel: true,
            chapterTitle: true,
            pageStart: true,
            pageEnd: true,
            sections: {
              orderBy: { sortOrder: 'asc' },
              select: { sectionNo: true, sectionTitle: true, pageNumber: true },
            },
          },
        },
      },
      orderBy: { id: 'asc' },
    })

    const found = new Set(documents.map(document => document.id))
    const results = documentIds.map(documentId => {
      const document = documents.find(item => item.id === documentId)
      const golden = goldenById.get(documentId)
      const issues: string[] = []
      if (!document) issues.push('DOCUMENT_NOT_FOUND')
      if (!golden) issues.push('GOLDEN_NOT_FOUND')
      if (document && golden) {
        if (golden.status !== 'GOLDEN_READY') issues.push(`GOLDEN_STATUS_${golden.status}`)
        if (document.fileHash !== golden.fileHash) issues.push('FILE_HASH_MISMATCH')
        if (document.totalPages !== golden.totalPages) issues.push('TOTAL_PAGES_MISMATCH')
        const actual = document.outlines.map(comparableGolden)
        const expected = (Array.isArray(golden.outline) ? golden.outline : []).map(comparableGolden)
        if (JSON.stringify(actual) !== JSON.stringify(expected)) issues.push('OUTLINE_EXACT_MISMATCH')
      }
      return {
        documentId,
        fileName: document?.fileName,
        status: issues.length === 0 ? 'EXACT_MATCH' : 'REJECTED',
        outlineCount: document?.outlines.length || 0,
        sectionCount: document?.outlines.reduce((total, item) => total + item.sections.length, 0) || 0,
        issues,
      }
    })

    const missing = documentIds.filter(id => !found.has(id))
    const summary = {
      total: results.length,
      exactMatch: results.filter(result => result.status === 'EXACT_MATCH').length,
      rejected: results.filter(result => result.status === 'REJECTED').length,
      missing,
    }
    const report = { generatedAt: new Date().toISOString(), summary, results }
    const outputPath = argument('output') ? resolve(argument('output')!) : undefined
    if (outputPath) {
      mkdirSync(dirname(outputPath), { recursive: true })
      writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`)
    }
    console.log(JSON.stringify({ ...(outputPath ? { outputPath } : {}), ...report }, null, 2))
    if (summary.rejected > 0) process.exitCode = 1
  } finally {
    await prisma.$disconnect()
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})

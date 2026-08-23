import 'reflect-metadata'
import { PrismaClient } from '@prisma/client'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { resolveGoldenOutlineCandidate } from '../src/outline/golden-outline-candidate'
import { OutlinePageContent, OutlineService } from '../src/outline/outline.service'

// eslint-disable-next-line @typescript-eslint/no-var-requires
const pdfjs = require('pdfjs-dist/build/pdf.js')

function argument(name: string): string | undefined {
  const prefix = `--${name}=`
  return process.argv.find(value => value.startsWith(prefix))?.slice(prefix.length)
}

async function extractPdfPages(filePath: string): Promise<{ totalPages: number; pages: OutlinePageContent[] }> {
  const bytes = readFileSync(filePath)
  const document = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise
  const pages: OutlinePageContent[] = []
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
    const page = await document.getPage(pageNumber)
    const text = await page.getTextContent()
    pages.push({
      pageNumber,
      pageType: 'body',
      content: text.items.map((item: any) => item.str || '').join(' '),
    })
  }
  return { totalPages: document.numPages, pages }
}

async function main() {
  const documentId = Number(argument('document-id'))
  const activate = process.argv.includes('--activate')
  const expectedCandidateHash = argument('expected-candidate-hash')
  const expectedGoldenOutlineHash = argument('expected-golden-outline-hash')
  const goldenReportPath = argument('golden-report')
  if (!Number.isInteger(documentId) || documentId < 1) {
    throw new Error('必须传入 --document-id=<正整数>')
  }
  if (activate && !expectedCandidateHash) {
    throw new Error('激活模式必须传入已审批的 --expected-candidate-hash')
  }
  if (activate && (!goldenReportPath || !expectedGoldenOutlineHash)) {
    throw new Error('激活模式必须传入 --golden-report 和 --expected-golden-outline-hash')
  }

  const prisma = new PrismaClient()
  try {
    const document = await prisma.knowledgeDocument.findUnique({
      where: { id: documentId },
      select: {
        id: true,
        fileName: true,
        fileType: true,
        filePath: true,
        fileHash: true,
        totalPages: true,
        outlines: {
          orderBy: { sortOrder: 'asc' },
          include: { sections: { orderBy: { sortOrder: 'asc' } } },
        },
        chunks: {
          orderBy: { chunkIndex: 'asc' },
          select: { id: true, chunkIndex: true, metadata: true },
        },
      },
    })
    if (!document) throw new Error(`文档 ${documentId} 不存在`)
    if (document.fileType.toLowerCase() !== 'pdf') throw new Error('当前重建器仅处理 PDF')

    let sourceFilePath = document.filePath
    if (!existsSync(sourceFilePath)) {
      const sameHashDocuments = await prisma.knowledgeDocument.findMany({
        where: { fileHash: document.fileHash, id: { not: document.id } },
        select: { filePath: true },
        orderBy: { id: 'desc' },
      })
      const localCopy = sameHashDocuments.find(candidate => existsSync(candidate.filePath))
      if (!localCopy) throw new Error(`原文件不存在，且未找到同哈希本地副本: ${document.filePath}`)
      sourceFilePath = localCopy.filePath
    }

    const bytes = readFileSync(sourceFilePath)
    const actualHash = createHash('sha256').update(bytes).digest('hex')
    if (actualHash !== document.fileHash) {
      throw new Error(`原文件哈希不匹配: db=${document.fileHash} actual=${actualHash}`)
    }

    const { totalPages, pages } = await extractPdfPages(sourceFilePath)
    if (totalPages !== document.totalPages) {
      throw new Error(`PDF 物理页与数据库不一致: db=${document.totalPages} actual=${totalPages}`)
    }
    const service = new OutlineService(prisma)
    const goldenCandidate = goldenReportPath
      ? resolveGoldenOutlineCandidate(
        JSON.parse(readFileSync(resolve(goldenReportPath), 'utf8')),
        { id: document.id, fileHash: document.fileHash, totalPages },
      )
      : null
    const entries = goldenCandidate?.entries || service.extractOutlineFromPages(pages)
    const candidateHash = createHash('sha256').update(JSON.stringify(entries)).digest('hex')
    if (goldenCandidate && candidateHash !== goldenCandidate.candidateHash) {
      throw new Error('金标准候选哈希内部校验失败')
    }
    if (expectedCandidateHash && candidateHash !== expectedCandidateHash) {
      throw new Error(`候选章节树与审批报告不一致: expected=${expectedCandidateHash} actual=${candidateHash}`)
    }
    if (expectedGoldenOutlineHash
      && goldenCandidate?.record.goldenOutlineHash !== expectedGoldenOutlineHash) {
      throw new Error(
        `金标准章节树与审批报告不一致: expected=${expectedGoldenOutlineHash} actual=${goldenCandidate?.record.goldenOutlineHash || ''}`,
      )
    }

    // 无论是否激活，都先跑与生产激活完全相同的门禁。
    await service.saveOutline(documentId, entries, {
      dryRun: true,
      requireCompleteTextbook: true,
    })

    let backupPath: string | undefined
    if (activate) {
      const backupDir = resolve(argument('backup-dir') || 'backups/outline-rebuild')
      mkdirSync(backupDir, { recursive: true })
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
      backupPath = resolve(backupDir, `document-${documentId}-${timestamp}.json`)
      writeFileSync(backupPath, JSON.stringify({
        schemaVersion: 1,
        createdAt: new Date().toISOString(),
        document: {
          id: document.id,
          fileName: document.fileName,
          fileHash: document.fileHash,
          totalPages: document.totalPages,
        },
        outlines: document.outlines,
        chunkMetadata: document.chunks,
      }, null, 2))
      await service.saveOutline(documentId, entries, { requireCompleteTextbook: true })
    }

    console.log(JSON.stringify({
      status: activate ? 'ACTIVATED' : 'DRY_RUN_PASSED',
      documentId,
      fileName: document.fileName,
      fileHash: document.fileHash,
      sourceFilePath,
      candidateHash,
      goldenOutlineHash: goldenCandidate?.record.goldenOutlineHash,
      totalPages,
      outlineCount: entries.length,
      sectionCount: entries.reduce((total, entry) => total + entry.sections.length, 0),
      numberedSectionCount: entries.reduce(
        (total, entry) => total + entry.sections.filter(section => /^\d+\*?$/.test(section.sectionNo)).length,
        0,
      ),
      outlineSummary: entries.map((entry, outlineIndex) => ({
        order: outlineIndex + 1,
        chapterNo: entry.chapterNo,
        chapterLabel: entry.chapterLabel,
        chapterTitle: entry.chapterTitle,
        pageStart: entry.pageStart,
        pageEnd: entry.pageEnd,
        sections: entry.sections.map((section, sectionIndex) => {
          const chapterCode = entry.chapterCode || (entry.chapterNo >= 101 && entry.chapterNo <= 199
            ? String(entry.chapterNo - 100)
            : entry.chapterNo >= 1 && entry.chapterNo <= 99
              ? String(entry.chapterNo)
              : String(outlineIndex + 1))
          return {
            order: sectionIndex + 1,
            sectionNo: section.sectionNo,
            sectionTitle: section.sectionTitle,
            sectionCode: section.sectionCode || `${chapterCode}-${sectionIndex + 1}`,
            pageNumber: section.pageNumber,
          }
        }),
      })),
      chunkBindingCount: document.chunks.length,
      backupPath,
    }, null, 2))
  } finally {
    await prisma.$disconnect()
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})

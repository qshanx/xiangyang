import 'dotenv/config'

import { PrismaClient } from '@prisma/client'
import { NestFactory } from '@nestjs/core'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { AppModule } from '../src/app.module'
import { OcrService } from '../src/ocr/ocr.service'
import { splitOcrPages } from '../src/ocr/ocr-pages.util'

function argument(name: string): string | undefined {
  const prefix = `--${name}=`
  return process.argv.find(value => value.startsWith(prefix))?.slice(prefix.length)
}

function documentIds(value: string | undefined): number[] {
  if (!value) throw new Error('必须传入 --document-ids=逗号分隔ID')
  const ids = value.split(',').map(item => Number(item.trim()))
  if (ids.some(id => !Number.isInteger(id) || id < 1)) throw new Error('document-ids 必须是正整数')
  return [...new Set(ids)]
}

function sha256(value: unknown): string {
  const input = typeof value === 'string' || Buffer.isBuffer(value)
    ? value
    : JSON.stringify(value)
  return createHash('sha256').update(input).digest('hex')
}

function normalizeEvidence(value: unknown): string {
  return String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{Script=Han}a-z0-9]+/gu, '')
}

function physicalPageMarkers(text: string): number[] {
  return [...String(text || '').matchAll(/^---\s*第\s*(\d+)\s*页\s*---\s*$/gm)]
    .map(match => Number(match[1]))
}

async function databaseSnapshot(prisma: PrismaClient, id: number): Promise<string> {
  const [document, contents, blocks, chunks, outlines, embeddingCount] = await Promise.all([
    prisma.knowledgeDocument.findUnique({
      where: { id },
      select: {
        id: true, fileHash: true, totalPages: true, totalChunks: true,
        chunkStatus: true, qualityStatus: true, failureReason: true,
      },
    }),
    prisma.documentContent.findMany({ where: { documentId: id }, orderBy: { id: 'asc' } }),
    prisma.documentBlock.findMany({ where: { documentId: id }, orderBy: { id: 'asc' } }),
    prisma.knowledgeChunk.findMany({ where: { documentId: id }, orderBy: { id: 'asc' } }),
    prisma.documentOutline.findMany({
      where: { documentId: id },
      orderBy: { id: 'asc' },
      include: { sections: { orderBy: { id: 'asc' } } },
    }),
    prisma.knowledgeEmbedding.count({ where: { chunk: { documentId: id } } }),
  ])
  return sha256({ document, contents, blocks, chunks, outlines, embeddingCount })
}

async function main() {
  const ids = documentIds(argument('document-ids'))
  const goldenPath = resolve(argument('golden-report') || '')
  const outputDir = resolve(argument('output-dir') || '')
  if (!existsSync(goldenPath)) throw new Error('golden-report 不存在')
  if (!outputDir) throw new Error('必须传入 --output-dir=候选产物目录')
  if (!process.env.OCR_SERVICE_URL) throw new Error('OCR_SERVICE_URL 未配置')

  const golden = JSON.parse(readFileSync(goldenPath, 'utf8'))
  const goldenById = new Map(golden.results.map((item: any) => [item.documentId, item]))
  const prisma = new PrismaClient()
  if (argument('mode') === 'verify-database-unchanged') {
    let failed = false
    for (const id of ids) {
      const candidatePath = resolve(outputDir, `doc-${id}.json`)
      if (!existsSync(candidatePath)) throw new Error(`doc${id} 候选文件不存在`)
      const candidate = JSON.parse(readFileSync(candidatePath, 'utf8'))
      const currentDatabaseHash = await databaseSnapshot(prisma, id)
      const unchanged = currentDatabaseHash === candidate.beforeDatabaseHash
      process.stdout.write(`${JSON.stringify({ documentId: id, unchanged, currentDatabaseHash })}\n`)
      if (!unchanged) failed = true
    }
    await prisma.$disconnect()
    if (failed) process.exitCode = 1
    return
  }
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn', 'log'] })
  const ocr = app.get(OcrService)
  const results: any[] = []
  mkdirSync(outputDir, { recursive: true })

  try {
    for (const id of ids) {
      const startedAt = new Date().toISOString()
      const expected: any = goldenById.get(id)
      const document = await prisma.knowledgeDocument.findUnique({
        where: { id },
        select: { id: true, fileName: true, filePath: true, fileHash: true, totalPages: true },
      })
      if (!document || !expected || expected.status !== 'GOLDEN_READY') {
        throw new Error(`doc${id} 文档或金标准未就绪`)
      }
      if (document.fileHash !== expected.fileHash || document.totalPages !== expected.totalPages) {
        throw new Error(`doc${id} PDF 身份与金标准不一致`)
      }
      if (sha256(expected.outline) !== expected.goldenOutlineHash) {
        throw new Error(`doc${id} 金标准哈希不一致`)
      }

      const beforeDatabaseHash = await databaseSnapshot(prisma, id)
      let candidate: any
      try {
        const ocrResult = await (ocr as any).callOcrService(document.filePath)
        const cleanedText = (ocr as any).cleanText(ocrResult.text || '')
        const pages = splitOcrPages(cleanedText, ocrResult.pages)
        const markerPages = physicalPageMarkers(ocrResult.text || '')
        const expectedMarkerPages = Array.from({ length: document.totalPages }, (_, index) => index + 1)
        const exactPhysicalPageSet = markerPages.length === expectedMarkerPages.length
          && markerPages.every((page, index) => page === expectedMarkerPages[index])
        const bodyAnchors = Array.isArray(expected.bodyAnchors) ? expected.bodyAnchors : []
        const bodyAnchorChecks = bodyAnchors.map((anchor: any) => {
          const physicalPage = Number(anchor.physicalPage)
          const nearbyText = pages
            .filter(page => page.pageNumber !== undefined && Math.abs(page.pageNumber - physicalPage) <= 1)
            .map(page => page.content)
            .join('\n')
          const normalizedTitle = normalizeEvidence(anchor.title)
          return {
            title: anchor.title,
            physicalPage,
            matched: normalizedTitle.length > 0 && normalizeEvidence(nearbyText).includes(normalizedTitle),
          }
        })
        const metrics = {
          reportedPages: ocrResult.pages,
          physicalPageMarkerCount: markerPages.length,
          exactPhysicalPageSet,
          parsedNonEmptyPageCount: pages.filter(page => page.pageNumber !== undefined).length,
          pagesWithSubstantialText: pages.filter(page => page.content.length >= 20).length,
          totalCharacters: pages.reduce((sum, page) => sum + page.content.length, 0),
          goldenBodyAnchorsExpected: bodyAnchorChecks.length,
          goldenBodyAnchorsMatched: bodyAnchorChecks.filter((item: any) => item.matched).length,
          bodyAnchorChecks,
        }
        const passed = ocrResult.success
          && ocrResult.pages === document.totalPages
          && exactPhysicalPageSet
          && metrics.parsedNonEmptyPageCount >= Math.ceil(document.totalPages * 0.95)
          && metrics.pagesWithSubstantialText >= Math.ceil(document.totalPages * 0.75)
          && metrics.goldenBodyAnchorsExpected >= 3
          && metrics.goldenBodyAnchorsMatched === metrics.goldenBodyAnchorsExpected
        candidate = {
          schemaVersion: 1,
          reportType: 'TEXTBOOK_OCR_CANDIDATE',
          status: passed ? 'OCR_CANDIDATE_ACCEPTED' : 'OCR_CANDIDATE_REJECTED',
          documentId: id,
          fileName: document.fileName,
          fileHash: document.fileHash,
          totalPages: document.totalPages,
          goldenOutlineHash: expected.goldenOutlineHash,
          beforeDatabaseHash,
          startedAt,
          finishedAt: new Date().toISOString(),
          metrics,
          ocr: ocrResult,
          ocrTextHash: sha256(ocrResult.text || ''),
        }
      } catch (error: any) {
        candidate = {
          schemaVersion: 1,
          reportType: 'TEXTBOOK_OCR_CANDIDATE',
          status: 'OCR_CANDIDATE_ERROR',
          documentId: id,
          fileName: document.fileName,
          fileHash: document.fileHash,
          totalPages: document.totalPages,
          goldenOutlineHash: expected.goldenOutlineHash,
          beforeDatabaseHash,
          startedAt,
          finishedAt: new Date().toISOString(),
          error: error.message,
        }
      }

      const afterDatabaseHash = await databaseSnapshot(prisma, id)
      candidate.afterDatabaseHash = afterDatabaseHash
      candidate.databaseUnchanged = beforeDatabaseHash === afterDatabaseHash
      if (!candidate.databaseUnchanged) candidate.status = 'OCR_CANDIDATE_REJECTED_DATABASE_CHANGED'
      const outputPath = resolve(outputDir, `doc-${id}.json`)
      writeFileSync(outputPath, `${JSON.stringify(candidate, null, 2)}\n`)
      results.push({
        documentId: id,
        fileName: document.fileName,
        status: candidate.status,
        outputPath,
        metrics: candidate.metrics,
        databaseUnchanged: candidate.databaseUnchanged,
        error: candidate.error,
      })
      process.stdout.write(`${JSON.stringify(results.at(-1))}\n`)
    }
  } finally {
    await app.close()
    await prisma.$disconnect()
  }

  const rejected = results.filter(item => item.status !== 'OCR_CANDIDATE_ACCEPTED')
  const summary = {
    schemaVersion: 1,
    reportType: 'TEXTBOOK_OCR_CANDIDATE_BATCH',
    generatedAt: new Date().toISOString(),
    summary: { total: results.length, accepted: results.length - rejected.length, rejected: rejected.length },
    results,
  }
  writeFileSync(resolve(outputDir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`)
  if (rejected.length > 0) process.exitCode = 1
}

main().catch(error => {
  process.stderr.write(`${error.stack || error.message}\n`)
  process.exitCode = 1
})

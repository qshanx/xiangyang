import 'dotenv/config'

import { PrismaClient } from '@prisma/client'
import { NestFactory } from '@nestjs/core'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { AppModule } from '../src/app.module'
import { OcrService } from '../src/ocr/ocr.service'

function argument(name: string): string | undefined {
  const prefix = `--${name}=`
  return process.argv.find(value => value.startsWith(prefix))?.slice(prefix.length)
}

function parseDocumentIds(value: string | undefined): number[] {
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

async function main() {
  const documentIds = parseDocumentIds(argument('document-ids'))
  const goldenPath = resolve(argument('golden-report') || '')
  const backupPath = resolve(argument('database-backup') || '')
  const candidateDir = resolve(argument('candidate-dir') || '')
  const outputPath = resolve(argument('output') || '')
  if (argument('confirm') !== 'REBUILD_SCANNED_TEXTBOOKS') {
    throw new Error('写库必须传入 --confirm=REBUILD_SCANNED_TEXTBOOKS')
  }
  if (process.env.EMBEDDING_PROVIDER !== 'lexical') {
    throw new Error('本批次必须显式使用 EMBEDDING_PROVIDER=lexical，禁止生成或混用 Ollama/旧向量')
  }
  for (const [label, filePath] of [
    ['golden-report', goldenPath],
    ['database-backup', backupPath],
    ['candidate-dir', candidateDir],
  ]) {
    if (!filePath || !existsSync(filePath)) throw new Error(`${label} 文件不存在`)
  }
  if (!outputPath) throw new Error('必须传入 --output=报告路径')

  const golden = JSON.parse(readFileSync(goldenPath, 'utf8'))
  const goldenById = new Map(golden.results.map((item: any) => [item.documentId, item]))
  const prisma = new PrismaClient()
  const documents = await prisma.knowledgeDocument.findMany({
    where: { id: { in: documentIds } },
    select: { id: true, fileName: true, fileHash: true, totalPages: true },
    orderBy: { id: 'asc' },
  })
  if (documents.length !== documentIds.length) throw new Error('指定教材文档不完整')
  for (const document of documents) {
    const expected: any = goldenById.get(document.id)
    if (!expected || expected.status !== 'GOLDEN_READY') throw new Error(`doc${document.id} 金标准未就绪`)
    if (expected.fileHash !== document.fileHash || expected.totalPages !== document.totalPages) {
      throw new Error(`doc${document.id} 原 PDF 身份与金标准不一致`)
    }
    if (expected.goldenOutlineHash !== sha256(expected.outline)) {
      throw new Error(`doc${document.id} 金标准哈希不一致`)
    }
  }

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn', 'log'] })
  const ocr = app.get(OcrService)
  const results: any[] = []
  try {
    for (const document of documents) {
      const startedAt = new Date().toISOString()
      try {
        const expected: any = goldenById.get(document.id)
        const candidatePath = resolve(candidateDir, `doc-${document.id}.json`)
        if (!existsSync(candidatePath)) throw new Error(`doc${document.id} OCR 候选文件不存在`)
        const candidate = JSON.parse(readFileSync(candidatePath, 'utf8'))
        if (candidate.status !== 'OCR_CANDIDATE_ACCEPTED' || candidate.databaseUnchanged !== true) {
          throw new Error(`doc${document.id} OCR 候选未通过只读验收`)
        }
        if (candidate.documentId !== document.id
          || candidate.fileHash !== document.fileHash
          || candidate.totalPages !== document.totalPages
          || candidate.goldenOutlineHash !== expected.goldenOutlineHash) {
          throw new Error(`doc${document.id} OCR 候选身份与 PDF/金标准不一致`)
        }
        if (!candidate.ocr?.text || sha256(candidate.ocr.text) !== candidate.ocrTextHash) {
          throw new Error(`doc${document.id} OCR 候选文本哈希不一致`)
        }
        const result = await ocr.ocrDocument(document.id, candidate.ocr)
        const [contents, chunkCount, embeddingCount] = await Promise.all([
          prisma.documentContent.findMany({
            where: { documentId: document.id, pageNumber: { not: null } },
            orderBy: { pageNumber: 'asc' },
            select: { pageNumber: true, charCount: true, content: true },
          }),
          prisma.knowledgeChunk.count({ where: { documentId: document.id } }),
          prisma.knowledgeEmbedding.count({ where: { chunk: { documentId: document.id } } }),
        ])
        const pages = contents.map(item => item.pageNumber as number)
        const bodyAnchors = Array.isArray(expected.bodyAnchors) ? expected.bodyAnchors : []
        const bodyAnchorChecks = bodyAnchors.map((anchor: any) => {
          const physicalPage = Number(anchor.physicalPage)
          const nearbyText = contents
            .filter(item => item.pageNumber !== null && Math.abs(item.pageNumber - physicalPage) <= 1)
            .map(item => item.content)
            .join('\n')
          const normalizedTitle = normalizeEvidence(anchor.title)
          return {
            title: anchor.title,
            physicalPage,
            matched: normalizedTitle.length > 0 && normalizeEvidence(nearbyText).includes(normalizedTitle),
          }
        })
        const metrics = {
          parsedPageCount: new Set(pages).size,
          firstParsedPage: pages[0] || null,
          lastParsedPage: pages.at(-1) || null,
          pagesWithSubstantialText: contents.filter(item => item.charCount >= 20).length,
          totalCharacters: contents.reduce((sum, item) => sum + item.charCount, 0),
          chunkCount,
          embeddingCount,
          goldenBodyAnchorsExpected: bodyAnchorChecks.length,
          goldenBodyAnchorsMatched: bodyAnchorChecks.filter((item: any) => item.matched).length,
          bodyAnchorChecks,
        }
        const passed = result.success
          && metrics.parsedPageCount >= Math.ceil(document.totalPages * 0.95)
          && (metrics.firstParsedPage || 99) <= 3
          && (metrics.lastParsedPage || 0) >= document.totalPages - 2
          && metrics.pagesWithSubstantialText >= Math.ceil(document.totalPages * 0.75)
          && metrics.chunkCount > 0
          && metrics.embeddingCount === 0
          && metrics.goldenBodyAnchorsExpected >= 3
          && metrics.goldenBodyAnchorsMatched === metrics.goldenBodyAnchorsExpected
        results.push({
          documentId: document.id,
          fileName: document.fileName,
          status: passed ? 'OCR_READY_FOR_GOLDEN_REACTIVATION' : 'OCR_REJECTED',
          startedAt,
          finishedAt: new Date().toISOString(),
          ocr: result,
          candidatePath,
          candidateTextHash: candidate.ocrTextHash,
          metrics,
        })
      } catch (error: any) {
        results.push({
          documentId: document.id,
          fileName: document.fileName,
          status: 'OCR_ERROR',
          startedAt,
          finishedAt: new Date().toISOString(),
          error: error.message,
        })
      }
      mkdirSync(dirname(outputPath), { recursive: true })
      writeFileSync(outputPath, `${JSON.stringify({
        schemaVersion: 1,
        reportType: 'SCANNED_TEXTBOOK_OCR_REBUILD',
        databaseBackup: backupPath,
        generatedAt: new Date().toISOString(),
        results,
      }, null, 2)}\n`)
    }
  } finally {
    await app.close()
    await prisma.$disconnect()
  }

  const rejected = results.filter(item => item.status !== 'OCR_READY_FOR_GOLDEN_REACTIVATION')
  const report = {
    schemaVersion: 1,
    reportType: 'SCANNED_TEXTBOOK_OCR_REBUILD',
    databaseBackup: backupPath,
    generatedAt: new Date().toISOString(),
    summary: { total: results.length, accepted: results.length - rejected.length, rejected: rejected.length },
    results,
  }
  mkdirSync(dirname(outputPath), { recursive: true })
  writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`)
  process.stdout.write(`${JSON.stringify(report.summary, null, 2)}\n`)
  if (rejected.length > 0) process.exitCode = 1
}

main().catch(error => {
  process.stderr.write(`${error.stack || error.message}\n`)
  process.exitCode = 1
})

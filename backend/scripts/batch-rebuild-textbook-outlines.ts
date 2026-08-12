import { PrismaClient } from '@prisma/client'
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

type BatchMode = 'dry-run' | 'activate'

function argument(name: string): string | undefined {
  const prefix = `--${name}=`
  return process.argv.find(value => value.startsWith(prefix))?.slice(prefix.length)
}

function parsePositiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback
}

function parseDocumentIds(value: string | undefined): number[] | null {
  if (!value) return null
  const ids = value.split(',').map(item => Number(item.trim()))
  if (ids.some(id => !Number.isInteger(id) || id < 1)) {
    throw new Error('--document-ids 必须是逗号分隔的正整数')
  }
  return [...new Set(ids)]
}

function extractResult(stdout: string): any {
  const start = stdout.lastIndexOf('\n{')
  const jsonText = (start >= 0 ? stdout.slice(start + 1) : stdout).trim()
  return JSON.parse(jsonText)
}

async function main() {
  const mode = (argument('mode') || 'dry-run') as BatchMode
  if (!['dry-run', 'activate'].includes(mode)) {
    throw new Error('--mode 仅支持 dry-run 或 activate')
  }

  const concurrency = Math.min(parsePositiveInteger(argument('concurrency'), 2), 4)
  const limit = parsePositiveInteger(argument('limit'), Number.MAX_SAFE_INTEGER)
  const selectedIds = parseDocumentIds(argument('document-ids'))
  if (mode === 'activate' && !selectedIds) {
    throw new Error('激活模式必须显式传入 --document-ids，禁止无筛选批量写库')
  }
  const approvedReportPath = argument('approved-report')
  const goldenReportPath = argument('golden-report')
  if (mode === 'activate' && (!approvedReportPath || !existsSync(resolve(approvedReportPath)))) {
    throw new Error('激活模式必须传入存在的 --approved-report')
  }
  if (goldenReportPath && !existsSync(resolve(goldenReportPath))) {
    throw new Error('--golden-report 文件不存在')
  }
  const approvedReport = approvedReportPath
    ? JSON.parse(readFileSync(resolve(approvedReportPath), 'utf8'))
    : null
  if (mode === 'activate' && approvedReport?.approvalType !== 'GOLDEN_OUTLINE_EXACT_MATCH') {
    throw new Error('激活审批报告必须是 GOLDEN_OUTLINE_EXACT_MATCH，dry-run 自校验报告不能用于激活')
  }
  if (mode === 'activate' && !goldenReportPath) {
    throw new Error('激活模式必须传入 --golden-report')
  }
  const approvedResults = approvedReport
    ? new Map(
      approvedReport.results
        .filter((result: any) => result.status === 'ACCEPTED'
          && result.candidateHash
          && result.goldenOutlineHash
          && result.bodyAnchorCount >= 3
          && result.fileHash)
        .map((result: any) => [result.documentId, result]),
    )
    : new Map<number, any>()
  if (mode === 'activate') {
    const unapprovedIds = selectedIds!.filter(id => !approvedResults.has(id))
    if (unapprovedIds.length > 0) {
      throw new Error(`以下文档不在审批报告的 ACCEPTED 列表中: ${unapprovedIds.join(', ')}`)
    }
  }

  const prisma = new PrismaClient()
  try {
    const documents = await prisma.knowledgeDocument.findMany({
      where: {
        ...(selectedIds ? { id: { in: selectedIds } } : {}),
        fileName: { startsWith: '【教材】' },
        fileType: { equals: 'pdf', mode: 'insensitive' },
        qualityStatus: { not: 3 },
      },
      select: {
        id: true,
        fileName: true,
        fileHash: true,
        totalPages: true,
        knowledgeBaseId: true,
        knowledgeBase: { select: { name: true } },
      },
      orderBy: { id: 'asc' },
      take: limit,
    })

    if (selectedIds && documents.length !== selectedIds.length) {
      const found = new Set(documents.map(document => document.id))
      const missing = selectedIds.filter(id => !found.has(id))
      throw new Error(`指定文档不存在或不是可用教材 PDF: ${missing.join(', ')}`)
    }
    if (mode === 'activate') {
      const hashMismatches = documents.filter(document =>
        approvedResults.get(document.id)?.fileHash !== document.fileHash,
      )
      if (hashMismatches.length > 0) {
        throw new Error(`审批报告与当前原 PDF 哈希不一致: ${hashMismatches.map(document => document.id).join(', ')}`)
      }
    }

    const results: any[] = new Array(documents.length)
    let cursor = 0
    let completed = 0

    async function worker() {
      while (true) {
        const index = cursor++
        if (index >= documents.length) return
        const document = documents[index]
        const args = [
          '--require',
          'ts-node/register',
          'scripts/rebuild-textbook-outline.ts',
          `--document-id=${document.id}`,
        ]
        if (goldenReportPath) args.push(`--golden-report=${resolve(goldenReportPath)}`)
        if (mode === 'activate') {
          args.push('--activate')
          args.push(`--expected-candidate-hash=${approvedResults.get(document.id).candidateHash}`)
          args.push(`--expected-golden-outline-hash=${approvedResults.get(document.id).goldenOutlineHash}`)
        }

        const startedAt = Date.now()
        try {
          const { stdout } = await execFileAsync(process.execPath, args, {
            cwd: resolve(__dirname, '..'),
            maxBuffer: 20 * 1024 * 1024,
            timeout: 10 * 60 * 1000,
          })
          const detail = extractResult(stdout)
          results[index] = {
            durationMs: Date.now() - startedAt,
            knowledgeBaseId: document.knowledgeBaseId,
            knowledgeBaseName: document.knowledgeBase.name,
            ...detail,
            status: mode === 'activate' ? 'ACTIVATED' : 'ACCEPTED',
          }
        } catch (error: any) {
          const message = [error?.stderr, error?.stdout, error?.message]
            .filter(Boolean)
            .join('\n')
            .trim()
          results[index] = {
            status: 'REJECTED',
            durationMs: Date.now() - startedAt,
            documentId: document.id,
            fileName: document.fileName,
            fileHash: document.fileHash,
            totalPages: document.totalPages,
            knowledgeBaseId: document.knowledgeBaseId,
            knowledgeBaseName: document.knowledgeBase.name,
            reason: message.slice(-5000),
          }
        }

        completed++
        const result = results[index]
        console.log(`[${completed}/${documents.length}] ${result.status} doc=${document.id} ${document.fileName}`)
      }
    }

    await Promise.all(Array.from({ length: Math.min(concurrency, documents.length || 1) }, () => worker()))

    const summary = {
      total: results.length,
      accepted: results.filter(result => result.status === 'ACCEPTED').length,
      activated: results.filter(result => result.status === 'ACTIVATED').length,
      rejected: results.filter(result => result.status === 'REJECTED').length,
    }
    const report = {
      schemaVersion: 1,
      approvalType: mode === 'dry-run' ? 'CANDIDATE_SELF_VALIDATION_ONLY' : approvedReport?.approvalType,
      generatedAt: new Date().toISOString(),
      mode,
      concurrency,
      approvedReportPath: approvedReportPath ? resolve(approvedReportPath) : undefined,
      goldenReportPath: goldenReportPath ? resolve(goldenReportPath) : undefined,
      summary,
      results,
    }
    const reportDir = resolve(argument('report-dir') || 'reports/textbook-outline-batch')
    mkdirSync(reportDir, { recursive: true })
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const reportPath = resolve(reportDir, `${mode}-${timestamp}.json`)
    writeFileSync(reportPath, JSON.stringify(report, null, 2))

    console.log(JSON.stringify({ status: 'BATCH_FINISHED', reportPath, summary }, null, 2))
  } finally {
    await prisma.$disconnect()
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})

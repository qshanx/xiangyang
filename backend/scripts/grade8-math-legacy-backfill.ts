import 'dotenv/config'

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PrismaClient } from '@prisma/client'
import {
  auditDocumentVersionBackfill,
  LocalSourceHashReader,
  PrismaDocumentVersionBackfillReadStore,
} from './audit-document-version-backfill'
import { applyDocumentVersionBackfill } from './apply-document-version-backfill'

type Request = {
  schemaVersion: 1
  requestRef: string
  mode: 'dry-run' | 'apply'
  knowledgeBaseId: number
  approvedCandidateCount: number
  approvedFailureCount: number
}

type KnowledgeBaseSnapshot = {
  grade?: { name?: string | null } | null
  subject?: { name?: string | null } | null
  documents?: Array<{ id: number, totalChunks: number, currentReadyVersionId: number | null, outlines?: Array<unknown> }>
}

const REF = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/

export function parseRequest(value: unknown): Request {
  const input = value as Partial<Request>
  const { requestRef, mode, knowledgeBaseId, approvedCandidateCount, approvedFailureCount } = input
  if (input?.schemaVersion !== 1 || typeof requestRef !== 'string' || !REF.test(requestRef)
    || (mode !== 'dry-run' && mode !== 'apply')
    || typeof knowledgeBaseId !== 'number' || !Number.isSafeInteger(knowledgeBaseId) || knowledgeBaseId < 1
    || typeof approvedCandidateCount !== 'number' || !Number.isSafeInteger(approvedCandidateCount) || approvedCandidateCount < 0
    || typeof approvedFailureCount !== 'number' || !Number.isSafeInteger(approvedFailureCount) || approvedFailureCount < 0) {
    throw new Error('GRADE8_MATH_BACKFILL_REQUEST_INVALID')
  }
  return { schemaVersion: 1, requestRef, mode, knowledgeBaseId, approvedCandidateCount, approvedFailureCount }
}

export function grade8MathLegacySourceIds(snapshot: KnowledgeBaseSnapshot): number[] {
  if (snapshot.grade?.name !== '八年级' || snapshot.subject?.name !== '数学') throw new Error('GRADE8_MATH_BACKFILL_KNOWLEDGE_BASE_INVALID')
  const ids = (snapshot.documents || [])
    .filter(document => document.currentReadyVersionId === null && document.totalChunks > 0 && document.outlines?.length)
    .map(document => document.id)
  if (ids.length !== 1) throw new Error('GRADE8_MATH_BACKFILL_SOURCE_SET_INVALID')
  return ids
}

function argument(name: string): string | undefined {
  const prefix = `--${name}=`
  const inline = process.argv.find(value => value.startsWith(prefix))
  if (inline) return inline.slice(prefix.length)
  const index = process.argv.indexOf(`--${name}`)
  const value = index === -1 ? undefined : process.argv[index + 1]
  return value && !value.startsWith('--') ? value : undefined
}

async function main() {
  const requestPath = argument('request-file')
  const workspace = argument('workspace')
  const backupRef = argument('backup-ref')
  if (!requestPath || !workspace || !backupRef) throw new Error('GRADE8_MATH_BACKFILL_ARGUMENT_REQUIRED')
  const request = parseRequest(JSON.parse(readFileSync(resolve(requestPath), 'utf8')))
  const outputDir = resolve(workspace)
  if (existsSync(outputDir)) throw new Error('GRADE8_MATH_BACKFILL_WORKSPACE_EXISTS')
  mkdirSync(outputDir, { recursive: true, mode: 0o700 })

  const prisma = new PrismaClient()
  try {
    const source = await (prisma as any).knowledgeBase.findUnique({
      where: { id: request.knowledgeBaseId },
      select: {
        grade: { select: { name: true } }, subject: { select: { name: true } },
        documents: { select: { id: true, totalChunks: true, currentReadyVersionId: true, outlines: { select: { id: true }, take: 1 } } },
      },
    }) as KnowledgeBaseSnapshot | null
    if (!source) throw new Error('GRADE8_MATH_BACKFILL_KNOWLEDGE_BASE_NOT_FOUND')
    const documentIds = grade8MathLegacySourceIds(source)
    const policyPath = resolve(outputDir, 'policy.json')
    const reportPath = resolve(outputDir, 'audit-report.json')
    const policy = Buffer.from(`${JSON.stringify({ schemaVersion: 1, documents: documentIds.map(documentId => ({ documentId, documentKind: 'textbook', retrievalMode: 'lexical' })) })}\n`)
    writeFileSync(policyPath, policy, { flag: 'wx', mode: 0o600 })
    const report = await auditDocumentVersionBackfill({
      policyBytes: policy,
      store: new PrismaDocumentVersionBackfillReadStore(prisma, documentIds),
      sourceReader: new LocalSourceHashReader(process.env.DOCUMENT_VERSION_BACKFILL_SOURCE_ROOT),
    })
    writeFileSync(reportPath, `${JSON.stringify(report)}\n`, { flag: 'wx', mode: 0o600 })
    if (report.summary.candidates !== request.approvedCandidateCount || report.summary.failures !== request.approvedFailureCount) {
      throw new Error('GRADE8_MATH_BACKFILL_AUDIT_COUNT_MISMATCH')
    }
    if (request.mode === 'apply') {
      await applyDocumentVersionBackfill({
        auditRunRef: request.requestRef, policyFile: policyPath, reportFile: reportPath, backupRef,
        approvedCandidateCount: String(request.approvedCandidateCount), approvedFailureCount: String(request.approvedFailureCount),
      })
    }
    process.stdout.write(`${JSON.stringify({ requestRef: request.requestRef, mode: request.mode, documentIds, summary: report.summary, reportHash: report.reportHash })}\n`)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : 'GRADE8_MATH_BACKFILL_FAILED'}\n`)
    process.exitCode = 1
  })
}

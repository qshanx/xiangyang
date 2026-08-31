import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PrismaClient } from '@prisma/client'
import {
  auditDocumentVersionBackfill,
  BackfillAuditReport,
  LocalSourceHashReader,
  PrismaDocumentVersionBackfillReadStore,
  validateBackfillApplyApproval,
} from './audit-document-version-backfill'
import {
  DocumentVersionBackfillApplier,
  PrismaLegacyDocumentSnapshotReader,
} from '../src/knowledge-admin/document-version-backfill-applier'
import { LocalDocumentVersionSourceStorage } from '../src/knowledge-admin/local-document-version-source-storage'
import { DocumentVersioningService } from '../src/knowledge-admin/document-versioning.service'

type ApplyInput = {
  auditRunRef?: string
  policyFile?: string
  reportFile?: string
  backupRef?: string
  approvedCandidateCount?: string
  approvedFailureCount?: string
}

export function assertDocumentVersionBackfillApplyGate(input: ApplyInput, environment: Record<string, string | undefined> = process.env) {
  if (environment.DOCUMENT_VERSIONING_CUTOVER_ENABLED !== 'true') throw new Error('DOCUMENT_VERSIONING_CUTOVER_DISABLED')
  const required = [input.auditRunRef, input.policyFile, input.reportFile, input.backupRef, input.approvedCandidateCount, input.approvedFailureCount]
  if (required.some(value => typeof value !== 'string' || value.trim().length === 0)) throw new Error('BACKFILL_APPLY_ARGUMENT_REQUIRED')
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(input.auditRunRef!) || !/^backup:[A-Za-z0-9][A-Za-z0-9._:-]{0,151}$/.test(input.backupRef!)) {
    throw new Error('BACKFILL_APPLY_REFERENCE_INVALID')
  }
}

function argument(name: string): string | undefined {
  const values = process.argv.slice(2)
  const prefix = `--${name}=`
  const inline = values.find(value => value.startsWith(prefix))
  if (inline) return inline.slice(prefix.length)
  const index = values.indexOf(`--${name}`)
  const separated = index === -1 ? undefined : values[index + 1]
  return separated && !separated.startsWith('--') ? separated : undefined
}

async function prepareAuditRun(prisma: PrismaClient, input: Required<ApplyInput>, report: BackfillAuditReport) {
  const db = prisma as any
  return db.$transaction(async (tx: any) => {
    const existing = await tx.documentVersionBackfillAuditRun.findUnique({ where: { auditRunRef: input.auditRunRef }, include: { items: true } })
    if (existing) {
      if (existing.policyRef !== report.policyRef || existing.reportHash !== report.reportHash || existing.mode !== 'apply') throw new Error('BACKFILL_AUDIT_RUN_CONFLICT')
      return existing
    }
    return tx.documentVersionBackfillAuditRun.create({
      data: {
        auditRunRef: input.auditRunRef,
        policyRef: report.policyRef,
        reportHash: report.reportHash,
        mode: 'apply',
        items: { create: report.items.map(item => ({
          documentId: item.documentId,
          candidateRef: item.candidateRef,
          inputFingerprint: item.inputFingerprint,
          status: item.status === 'candidate' ? 'approved' : 'rejected',
          failureCode: item.failureCodes[0] ?? null,
          manifest: { artifactManifest: item.artifactManifest, artifactDigests: item.artifactDigests, backupRef: input.backupRef },
        })) },
      },
      include: { items: true },
    })
  })
}

export async function applyDocumentVersionBackfill(input: Required<ApplyInput>, environment: Record<string, string | undefined> = process.env) {
  assertDocumentVersionBackfillApplyGate(input, environment)
  const policyBytes = readFileSync(resolve(input.policyFile))
  const report = JSON.parse(readFileSync(resolve(input.reportFile), 'utf8')) as BackfillAuditReport
  const prisma = new PrismaClient()
  try {
    const current = await auditDocumentVersionBackfill({
      policyBytes,
      store: new PrismaDocumentVersionBackfillReadStore(prisma, report.items.map(item => item.documentId)),
      sourceReader: new LocalSourceHashReader(environment.DOCUMENT_VERSION_BACKFILL_SOURCE_ROOT),
    })
    validateBackfillApplyApproval({
      policyBytes,
      report,
      approvedCandidateCount: input.approvedCandidateCount,
      approvedFailureCount: input.approvedFailureCount,
      currentInputFingerprints: new Map(current.items.map(item => [item.documentId, item.inputFingerprint])),
    })
    const run = await prepareAuditRun(prisma, input, report)
    const sourceStorage = new LocalDocumentVersionSourceStorage()
    const applier = new DocumentVersionBackfillApplier(
      new PrismaLegacyDocumentSnapshotReader(prisma),
      new DocumentVersioningService(prisma, sourceStorage),
      sourceStorage,
    )
    const results: Array<{ documentId: number; versionRef: string; status: 'ready' }> = []
    for (const candidate of report.items.filter(item => item.status === 'candidate')) {
      const auditItem = run.items.find((item: any) => item.documentId === candidate.documentId)
      if (!auditItem) throw new Error('BACKFILL_AUDIT_ITEM_MISSING')
      if (auditItem.status === 'ready' && auditItem.documentVersionId) {
        const version = await (prisma as any).knowledgeDocumentVersion.findUnique({ where: { id: auditItem.documentVersionId }, select: { versionRef: true, status: true } })
        if (!version || version.status !== 'ready') throw new Error('BACKFILL_AUDIT_READY_DRIFT')
        results.push({ documentId: candidate.documentId, versionRef: version.versionRef, status: 'ready' })
        continue
      }
      try {
        const result = await applier.apply(candidate)
        const version = await (prisma as any).knowledgeDocumentVersion.findUnique({ where: { versionRef: result.versionRef }, select: { id: true } })
        if (!version) throw new Error('BACKFILL_READY_VERSION_MISSING')
        await (prisma as any).documentVersionBackfillAuditItem.update({ where: { id: auditItem.id }, data: { status: 'ready', failureCode: null, documentVersionId: version.id } })
        results.push({ documentId: candidate.documentId, ...result })
      } catch (error) {
        await (prisma as any).documentVersionBackfillAuditItem.update({ where: { id: auditItem.id }, data: { status: 'failed', failureCode: error instanceof Error ? error.message.slice(0, 100) : 'BACKFILL_APPLY_FAILED' } })
        throw error
      }
    }
    return results
  } finally {
    await prisma.$disconnect()
  }
}

async function main() {
  const input = {
    auditRunRef: argument('audit-run-ref'), policyFile: argument('policy-file'), reportFile: argument('report-file'), backupRef: argument('backup-ref'),
    approvedCandidateCount: argument('approved-candidate-count'), approvedFailureCount: argument('approved-failure-count'),
  }
  assertDocumentVersionBackfillApplyGate(input)
  const results = await applyDocumentVersionBackfill(input as Required<ApplyInput>)
  process.stdout.write(`${JSON.stringify({ results })}\n`)
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : 'BACKFILL_APPLY_FAILED'}\n`)
    process.exitCode = 1
  })
}

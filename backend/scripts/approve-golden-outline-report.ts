import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import {
  GoldenOutlineEntry,
  GoldenOutlineValidationIssue,
  validateOutlineAgainstGolden,
} from '../src/outline/golden-outline-validation'

export const GOLDEN_OUTLINE_APPROVAL_TYPE = 'GOLDEN_OUTLINE_EXACT_MATCH' as const

type ApprovalStatus = 'ACCEPTED' | 'REJECTED'

export interface GoldenOutlineApprovalIssue {
  code: string
  message: string
  parentIndex?: number
  sectionIndex?: number
  expected?: unknown
  actual?: unknown
}

export interface GoldenOutlineApprovalResult {
  status: ApprovalStatus
  documentId: number
  candidateHash: string
  goldenOutlineHash: string
  bodyAnchorCount: number
  fileHash: string
  totalPages: number
  issues: GoldenOutlineApprovalIssue[]
}

export interface GoldenOutlineApprovalReport {
  schemaVersion: 2
  approvalType: typeof GOLDEN_OUTLINE_APPROVAL_TYPE
  generatedAt: string
  summary: {
    total: number
    accepted: number
    rejected: number
  }
  results: GoldenOutlineApprovalResult[]
}

function argument(name: string): string | undefined {
  const prefix = `--${name}=`
  return process.argv.find(value => value.startsWith(prefix))?.slice(prefix.length)
}

function text(value: unknown): string {
  return String(value ?? '').trim()
}

function positiveOrder(value: unknown, fallback: number): number {
  return Number.isInteger(value) && Number(value) > 0 ? Number(value) : fallback
}

function candidateOutline(value: unknown): GoldenOutlineEntry[] {
  if (!Array.isArray(value)) return []
  return value.map((parent: any, parentIndex) => {
    const parentOrder = positiveOrder(parent?.order, parentIndex + 1)
    const sections = Array.isArray(parent?.sections) ? parent.sections : []
    return {
      chapterLabel: text(parent?.chapterLabel),
      chapterTitle: text(parent?.chapterTitle),
      pageStart: parent?.pageStart,
      pageEnd: parent?.pageEnd,
      sections: sections.map((section: any, sectionIndex: number) => ({
        sectionNo: text(section?.sectionNo),
        sectionTitle: text(section?.sectionTitle),
        sectionCode: text(section?.sectionCode)
          || `${parentOrder}-${positiveOrder(section?.order, sectionIndex + 1)}`,
        pageNumber: section?.pageNumber,
      })),
    }
  })
}

function goldenOutline(value: unknown): GoldenOutlineEntry[] {
  if (!Array.isArray(value)) return []
  return value.map((parent: any) => ({
    chapterLabel: text(parent?.chapterLabel),
    chapterTitle: text(parent?.chapterTitle),
    pageStart: parent?.pageStart,
    pageEnd: parent?.pageEnd,
    sections: (Array.isArray(parent?.sections) ? parent.sections : []).map((section: any) => ({
      sectionNo: text(section?.sectionNo),
      sectionTitle: text(section?.sectionTitle),
      sectionCode: text(section?.sectionCode),
      pageNumber: section?.pageNumber,
    })),
  }))
}

function approvalIssue(
  code: string,
  message: string,
  expected?: unknown,
  actual?: unknown,
): GoldenOutlineApprovalIssue {
  return { code, message, expected, actual }
}

function asApprovalIssue(issue: GoldenOutlineValidationIssue): GoldenOutlineApprovalIssue {
  return { ...issue }
}

export function approveGoldenOutlineReport(
  candidateReport: any,
  goldenReport: any,
): GoldenOutlineApprovalReport {
  const candidates = Array.isArray(candidateReport?.results) ? candidateReport.results : []
  const goldenResults = Array.isArray(goldenReport?.results) ? goldenReport.results : []
  const goldenByDocumentId = new Map<number, any[]>()
  for (const item of goldenResults) {
    const documentId = Number(item?.documentId)
    if (!Number.isInteger(documentId) || documentId < 1) continue
    const group = goldenByDocumentId.get(documentId) || []
    group.push(item)
    goldenByDocumentId.set(documentId, group)
  }

  const results: GoldenOutlineApprovalResult[] = candidates.map((candidate: any) => {
    const documentId = Number(candidate?.documentId)
    const candidateHash = text(candidate?.candidateHash)
    const candidateFileHash = text(candidate?.fileHash)
    const candidateTotalPages = Number(candidate?.totalPages)
    const goldenGroup = goldenByDocumentId.get(documentId) || []
    const golden = goldenGroup[0]
    const goldenOutlineHash = text(golden?.goldenOutlineHash)
    const bodyAnchorCount = Number(golden?.bodyAnchorCount) || 0
    const issues: GoldenOutlineApprovalIssue[] = []

    if (goldenGroup.length === 0) {
      issues.push(approvalIssue(
        'GOLDEN_RECORD_MISSING',
        `文档 ${documentId} 缺少金标准记录`,
      ))
    } else if (goldenGroup.length > 1) {
      issues.push(approvalIssue(
        'GOLDEN_RECORD_DUPLICATE',
        `文档 ${documentId} 存在 ${goldenGroup.length} 条金标准记录`,
        1,
        goldenGroup.length,
      ))
    }

    if (!candidateHash) {
      issues.push(approvalIssue('CANDIDATE_HASH_MISSING', `文档 ${documentId} 缺少 candidateHash`))
    }
    if (!candidateFileHash) {
      issues.push(approvalIssue('CANDIDATE_FILE_HASH_MISSING', `文档 ${documentId} 缺少 fileHash`))
    }

    if (golden) {
      const goldenFileHash = text(golden.fileHash)
      const candidateTree = candidateOutline(candidate.outlineSummary)
      const goldenTree = goldenOutline(golden.outline)
      if (golden.status !== 'GOLDEN_READY') {
        issues.push(approvalIssue(
          'GOLDEN_STATUS_NOT_READY',
          `文档 ${documentId} 金标准状态不是 GOLDEN_READY`,
          'GOLDEN_READY',
          golden.status,
        ))
      }
      if (!goldenOutlineHash) {
        issues.push(approvalIssue('GOLDEN_OUTLINE_HASH_MISSING', `文档 ${documentId} 缺少 goldenOutlineHash`))
      }
      if (!goldenFileHash) {
        issues.push(approvalIssue('GOLDEN_FILE_HASH_MISSING', `文档 ${documentId} 的金标准缺少 fileHash`))
      } else if (candidateFileHash && candidateFileHash !== goldenFileHash) {
        issues.push(approvalIssue(
          'GOLDEN_FILE_HASH_MISMATCH',
          `文档 ${documentId} 的 fileHash 与金标准不一致`,
          goldenFileHash,
          candidateFileHash,
        ))
      }
      if (candidateTree.length === 0) {
        issues.push(approvalIssue('CANDIDATE_OUTLINE_MISSING', `文档 ${documentId} 的候选 outlineSummary 为空`))
      }
      if (goldenTree.length === 0) {
        issues.push(approvalIssue('GOLDEN_OUTLINE_MISSING', `文档 ${documentId} 的金标准 outline 为空`))
      }
      if (candidateTotalPages !== Number(golden.totalPages)) {
        issues.push(approvalIssue(
          'GOLDEN_TOTAL_PAGES_MISMATCH',
          `文档 ${documentId} 的 PDF 物理页数与金标准不一致`,
          Number(golden.totalPages),
          candidateTotalPages,
        ))
      }
      if (!Number.isInteger(golden.bodyAnchorCount) || golden.bodyAnchorCount < 3) {
        issues.push(approvalIssue(
          'GOLDEN_BODY_ANCHOR_INSUFFICIENT',
          `文档 ${documentId} 的正文锚点数量少于 3`,
          3,
          golden.bodyAnchorCount,
        ))
      }

      const validation = validateOutlineAgainstGolden(
        candidateTree,
        goldenTree,
      )
      issues.push(...validation.issues.map(asApprovalIssue))
    }

    return {
      status: issues.length === 0 ? 'ACCEPTED' : 'REJECTED',
      documentId,
      candidateHash,
      goldenOutlineHash,
      bodyAnchorCount,
      fileHash: candidateFileHash,
      totalPages: candidateTotalPages,
      issues,
    }
  })

  return {
    schemaVersion: 2,
    approvalType: GOLDEN_OUTLINE_APPROVAL_TYPE,
    generatedAt: new Date().toISOString(),
    summary: {
      total: results.length,
      accepted: results.filter(result => result.status === 'ACCEPTED').length,
      rejected: results.filter(result => result.status === 'REJECTED').length,
    },
    results,
  }
}

async function main(): Promise<void> {
  const candidatePath = argument('candidate-report')
  const goldenPath = argument('golden-report')
  if (!candidatePath || !goldenPath) {
    throw new Error('必须传入 --candidate-report=<path> 和 --golden-report=<path>')
  }

  const candidateReport = JSON.parse(readFileSync(resolve(candidatePath), 'utf8'))
  const goldenReport = JSON.parse(readFileSync(resolve(goldenPath), 'utf8'))
  const report = approveGoldenOutlineReport(candidateReport, goldenReport)
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const outputPath = resolve(
    argument('output') || `reports/golden-outline-approval/approval-${timestamp}.json`,
  )
  mkdirSync(dirname(outputPath), { recursive: true })
  writeFileSync(outputPath, JSON.stringify(report, null, 2))

  console.log(JSON.stringify({
    approvalType: report.approvalType,
    schemaVersion: report.schemaVersion,
    reportPath: outputPath,
    summary: report.summary,
  }, null, 2))
}

if (require.main === module) {
  main().catch(error => {
    console.error(error)
    process.exitCode = 1
  })
}

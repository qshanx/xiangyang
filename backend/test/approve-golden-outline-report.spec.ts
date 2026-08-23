import * as assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { approveGoldenOutlineReport } from '../scripts/approve-golden-outline-report'

function candidateResult() {
  return {
    status: 'ACCEPTED',
    documentId: 479,
    fileHash: 'pdf-hash-479',
    totalPages: 158,
    candidateHash: 'candidate-hash-479',
    outlineSummary: [
      {
        order: 1,
        chapterNo: 101,
        chapterLabel: '第一单元',
        chapterTitle: '阅读',
        pageStart: 8,
        pageEnd: 23,
        sections: [
          { order: 1, sectionNo: '1', sectionTitle: '祖国啊，我亲爱的祖国', sectionCode: '1-1', pageNumber: 9 },
          { order: 2, sectionNo: '2*', sectionTitle: '梅岭三章', sectionCode: '1-2', pageNumber: 12 },
          { order: 3, sectionNo: '写作', sectionTitle: '学习扩写', sectionCode: '1-3', pageNumber: 22 },
        ],
      },
      {
        order: 2,
        chapterNo: 102,
        chapterLabel: '第二单元',
        chapterTitle: '阅读',
        pageStart: 24,
        pageEnd: 53,
        sections: [
          { order: 1, sectionNo: '5', sectionTitle: '孔乙己', sectionCode: '2-1', pageNumber: 25 },
        ],
      },
    ],
  }
}

function goldenResult() {
  return {
    status: 'GOLDEN_READY',
    documentId: 479,
    fileHash: 'pdf-hash-479',
    totalPages: 158,
    bodyAnchorCount: 4,
    goldenOutlineHash: 'golden-hash-479',
    outline: [
      {
        chapterLabel: '第一单元',
        chapterTitle: '阅读',
        pageStart: 8,
        pageEnd: 23,
        sections: [
          { sectionNo: '1', sectionTitle: '祖国啊，我亲爱的祖国', sectionCode: '1-1', pageNumber: 9 },
          { sectionNo: '2*', sectionTitle: '梅岭三章', sectionCode: '1-2', pageNumber: 12 },
          { sectionNo: '写作', sectionTitle: '学习扩写', sectionCode: '1-3', pageNumber: 22 },
        ],
      },
      {
        chapterLabel: '第二单元',
        chapterTitle: '阅读',
        pageStart: 24,
        pageEnd: 53,
        sections: [
          { sectionNo: '5', sectionTitle: '孔乙己', sectionCode: '2-1', pageNumber: 25 },
        ],
      },
    ],
  }
}

test('金标准和候选精确一致时生成 schemaVersion 2 的可激活审批项', () => {
  const report = approveGoldenOutlineReport(
    { results: [candidateResult()] },
    { results: [goldenResult()] },
  )

  assert.equal(report.schemaVersion, 2)
  assert.equal(report.approvalType, 'GOLDEN_OUTLINE_EXACT_MATCH')
  assert.deepEqual(report.summary, { total: 1, accepted: 1, rejected: 0 })
  assert.deepEqual(report.results[0], {
    status: 'ACCEPTED',
    documentId: 479,
    candidateHash: 'candidate-hash-479',
    goldenOutlineHash: 'golden-hash-479',
    bodyAnchorCount: 4,
    fileHash: 'pdf-hash-479',
    totalPages: 158,
    issues: [],
  })
})

test('下册从第六章开始时必须使用显式 sectionCode，不能按报告顺序误算为 1-1', () => {
  const candidate = candidateResult()
  const golden = goldenResult()
  candidate.documentId = 450
  golden.documentId = 450
  candidate.outlineSummary = [{
    order: 1,
    chapterNo: 6,
    chapterLabel: '第六章',
    chapterTitle: '一元一次方程',
    pageStart: 8,
    pageEnd: 30,
    sections: [{
      order: 1,
      sectionNo: '1',
      sectionTitle: '从算式到方程',
      sectionCode: '6-1',
      pageNumber: 9,
    }],
  }]
  golden.outline = [{
    chapterLabel: '第六章',
    chapterTitle: '一元一次方程',
    pageStart: 8,
    pageEnd: 30,
    sections: [{
      sectionNo: '1',
      sectionTitle: '从算式到方程',
      sectionCode: '6-1',
      pageNumber: 9,
    }],
  }]

  const report = approveGoldenOutlineReport(
    { results: [candidate] },
    { results: [golden] },
  )

  assert.equal(report.results[0].status, 'ACCEPTED')
})

test('候选缺少后半册时保留金标准比对的稳定 issue code', () => {
  const candidate = candidateResult()
  candidate.outlineSummary = candidate.outlineSummary.slice(0, 1)

  const report = approveGoldenOutlineReport(
    { results: [candidate] },
    { results: [goldenResult()] },
  )

  assert.equal(report.results[0].status, 'REJECTED')
  assert.deepEqual(report.results[0].issues.map(issue => issue.code), [
    'GOLDEN_PARENT_COUNT_MISMATCH',
  ])
})

test('金标准未就绪、文件哈希、PDF 页数或正文锚点不合格时拒绝', () => {
  const candidate = candidateResult()
  const golden = goldenResult()
  golden.status = 'DRAFT'
  golden.fileHash = 'another-pdf'
  golden.totalPages = 157
  golden.bodyAnchorCount = 2

  const report = approveGoldenOutlineReport(
    { results: [candidate] },
    { results: [golden] },
  )

  assert.deepEqual(report.results[0].issues.map(issue => issue.code), [
    'GOLDEN_STATUS_NOT_READY',
    'GOLDEN_FILE_HASH_MISMATCH',
    'GOLDEN_TOTAL_PAGES_MISMATCH',
    'GOLDEN_BODY_ANCHOR_INSUFFICIENT',
  ])
})

test('缺少金标准、candidateHash 或 goldenOutlineHash 时均不得通过', () => {
  const missingGolden = approveGoldenOutlineReport(
    { results: [candidateResult()] },
    { results: [] },
  )
  assert.deepEqual(missingGolden.results[0].issues.map(issue => issue.code), [
    'GOLDEN_RECORD_MISSING',
  ])

  const candidate = candidateResult()
  const golden = goldenResult()
  candidate.candidateHash = ''
  golden.goldenOutlineHash = ''
  const missingHashes = approveGoldenOutlineReport(
    { results: [candidate] },
    { results: [golden] },
  )
  assert.deepEqual(missingHashes.results[0].issues.map(issue => issue.code), [
    'CANDIDATE_HASH_MISSING',
    'GOLDEN_OUTLINE_HASH_MISSING',
  ])
})

test('文件哈希或目录数组为空时不能伪造“空等于空”的通过结果', () => {
  const candidate = candidateResult()
  const golden = goldenResult()
  candidate.fileHash = ''
  golden.fileHash = ''
  candidate.outlineSummary = []
  golden.outline = []

  const report = approveGoldenOutlineReport(
    { results: [candidate] },
    { results: [golden] },
  )

  assert.deepEqual(report.results[0].issues.map(issue => issue.code), [
    'CANDIDATE_FILE_HASH_MISSING',
    'GOLDEN_FILE_HASH_MISSING',
    'CANDIDATE_OUTLINE_MISSING',
    'GOLDEN_OUTLINE_MISSING',
  ])
})

test('命令行只读取两份 JSON 并写出金标准审批报告', () => {
  const directory = mkdtempSync(join(tmpdir(), 'golden-outline-approval-'))
  const candidatePath = join(directory, 'candidate.json')
  const goldenPath = join(directory, 'golden.json')
  const outputPath = join(directory, 'approval.json')
  writeFileSync(candidatePath, JSON.stringify({ results: [candidateResult()] }))
  writeFileSync(goldenPath, JSON.stringify({ results: [goldenResult()] }))

  try {
    const result = spawnSync(process.execPath, [
      '--require',
      'ts-node/register',
      'scripts/approve-golden-outline-report.ts',
      `--candidate-report=${candidatePath}`,
      `--golden-report=${goldenPath}`,
      `--output=${outputPath}`,
    ], {
      cwd: join(__dirname, '..'),
      encoding: 'utf8',
    })
    const approval = JSON.parse(readFileSync(outputPath, 'utf8'))

    assert.equal(result.status, 0, result.stderr)
    assert.equal(approval.results[0].status, 'ACCEPTED')
    assert.match(result.stdout, /GOLDEN_OUTLINE_EXACT_MATCH/)
    assert.match(result.stdout, /approval\.json/)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

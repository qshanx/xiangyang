import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from 'node:test'

const { buildGoldenMirrorReport } = require('../scripts/prepare-golden-outline-mirrors.js')
const backendRoot = resolve(__dirname, '..')
const golden = JSON.parse(readFileSync(resolve(backendRoot, 'reports/mineru-staging/golden-outline-prototype.json'), 'utf8'))
const manifest = JSON.parse(readFileSync(resolve(backendRoot, 'reports/mineru-staging/full-toc-manifest.json'), 'utf8'))

test('只为同 PDF 哈希的 6 份合并库副本生成金标准映射', () => {
  const report = buildGoldenMirrorReport(golden, manifest)
  assert.equal(report.reportType, 'SAME_FILE_HASH_GOLDEN_OUTLINE_MIRRORS')
  assert.deepEqual(report.summary, { total: 6, ready: 6 })
  assert.deepEqual(
    report.results.map((item: any) => [item.documentId, item.mirrorOfDocumentId, item.mirrorKnowledgeBaseId]),
    [
      [458, 382, 74],
      [457, 383, 74],
      [460, 385, 76],
      [461, 386, 76],
      [462, 389, 77],
      [463, 390, 77],
    ],
  )
})

test('副本完整保留原 PDF 哈希、物理页和金标准树', () => {
  const report = buildGoldenMirrorReport(golden, manifest)
  for (const mirror of report.results) {
    const canonical = golden.results.find((item: any) => item.documentId === mirror.mirrorOfDocumentId)
    assert.ok(canonical)
    assert.equal(mirror.fileHash, canonical.fileHash)
    assert.equal(mirror.totalPages, canonical.totalPages)
    assert.equal(mirror.goldenOutlineHash, canonical.goldenOutlineHash)
    assert.deepEqual(mirror.outline, canonical.outline)
    assert.ok(mirror.bodyAnchorCount >= 3)
  }
})

import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  entriesFromGoldenRecord,
  goldenOutlineHash,
  resolveGoldenOutlineCandidate,
} from '../src/outline/golden-outline-candidate'

function goldenRecord() {
  const outline = [{
    chapterLabel: '第四单元 / 第一章',
    chapterTitle: '生物圈中的人 / 人的由来',
    pageStart: 8,
    pageEnd: 20,
    sections: [{
      sectionNo: '第一节',
      sectionTitle: '人类的起源和发展',
      sectionCode: '4-1-1',
      pageNumber: 9,
    }],
  }]
  return {
    documentId: 385,
    status: 'GOLDEN_READY',
    fileHash: 'pdf-385',
    totalPages: 130,
    bodyAnchorCount: 4,
    goldenOutlineHash: goldenOutlineHash(outline),
    outline,
  }
}

test('金标准转生产候选时保留三层 sectionCode 和物理页', () => {
  const entries = entriesFromGoldenRecord(goldenRecord())
  assert.equal(entries[0].chapterCode, '4-1')
  assert.equal(entries[0].sections[0].sectionCode, '4-1-1')
  assert.equal(entries[0].sections[0].pageNumber, 9)
})

test('只有唯一、已就绪且哈希/页数/锚点一致的金标准才能生成候选', () => {
  const record = goldenRecord()
  const result = resolveGoldenOutlineCandidate(
    { results: [record] },
    { id: 385, fileHash: 'pdf-385', totalPages: 130 },
  )
  assert.equal(result.record.goldenOutlineHash, record.goldenOutlineHash)
  assert.match(result.candidateHash, /^[a-f0-9]{64}$/)

  assert.throws(() => resolveGoldenOutlineCandidate(
    { results: [{ ...record, bodyAnchorCount: 2 }] },
    { id: 385, fileHash: 'pdf-385', totalPages: 130 },
  ), /锚点少于 3/)
  assert.throws(() => resolveGoldenOutlineCandidate(
    { results: [{ ...record, goldenOutlineHash: 'tampered' }] },
    { id: 385, fileHash: 'pdf-385', totalPages: 130 },
  ), /goldenOutlineHash 不一致/)
})

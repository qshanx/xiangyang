import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { prepareGrade9UpperMathPrivateReviewCandidate } from '../scripts/prepare-grade9-upper-math-private-review-candidate'

const policy = JSON.parse(readFileSync(resolve(__dirname, '../scripts/policies/grade9-upper-math-private-review.json'), 'utf8'))
const manifest = {
  source: {
    sha256: policy.source.pdfSha256,
    pageCount: policy.source.physicalPageCount,
    grade: policy.scope.grade,
    subject: policy.scope.subject,
    volume: policy.scope.volume,
    edition: policy.scope.edition,
  },
  outline: policy.chapters.map((chapter: any) => ({
    chapterNo: chapter.chapterNo,
    chapterTitle: chapter.title,
    pageStart: chapter.pageStart,
    pageEnd: chapter.pageEnd,
    sections: chapter.sections.map((section: any) => ({ sectionCode: section.code, sectionTitle: section.title, pageNumber: section.page })),
  })),
  review: { status: 'pending', checkedPageNumbers: [9, 94, 154], failedPageNumbers: [], notes: '待人工逐页复核。' },
}

test('九上数学待复核包锁定原书目录，待复核不阻断教材读取', () => {
  const candidate = prepareGrade9UpperMathPrivateReviewCandidate(policy, manifest, { ...manifest.review, checkedPageNumbers: [9, 94, 154] })
  assert.equal(candidate.status, 'ready_for_pending_review_import')
  assert.equal(candidate.structure.chapterCount, 5)
  assert.equal(candidate.structure.sectionCount, 30)
  assert.deepEqual(candidate.sourceReview.checkedPhysicalPages, [9, 94, 154])
  assert.deepEqual(candidate.structure.chapters[0].sections[0], {
    sectionCode: '1-1', title: '反比例函数', physicalPage: 9, candidateState: 'pending_human_review',
  })
  assert.equal(candidate.writes.questionBank, 0)
  assert.equal(candidate.publicationBoundary.teacherPrivateOnly, true)
  assert.equal(candidate.publicationBoundary.studentVisible, false)
  assert.equal(candidate.publicationBoundary.rag, false)
  assert.equal(candidate.publicationBoundary.aiCoach, false)
  assert.equal(candidate.publicationBoundary.questionBank, false)
  assert.equal(candidate.publicationBoundary.requiresHumanReview, true)
  assert.match(candidate.packageHash, /^[a-f0-9]{64}$/)
})

test('九上数学私有复核包拒绝目录或原书身份漂移', () => {
  assert.throws(() => prepareGrade9UpperMathPrivateReviewCandidate(policy, { ...manifest, source: { ...manifest.source, pageCount: 156 } }), /GRADE9_SOURCE_IDENTITY_MISMATCH/)
  const changedOutline = structuredClone(manifest)
  changedOutline.outline[2].sections[3].sectionTitle = '错误标题'
  assert.throws(() => prepareGrade9UpperMathPrivateReviewCandidate(policy, changedOutline), /GRADE9_OUTLINE_SECTION_MISMATCH:3-4/)
  assert.throws(() => prepareGrade9UpperMathPrivateReviewCandidate(policy, { ...manifest, review: { ...manifest.review, status: 'pass' } }), /GRADE9_REVIEW_STATE_MUST_REMAIN_PENDING/)
})

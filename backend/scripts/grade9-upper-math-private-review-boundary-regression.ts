import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const implementation = resolve(process.argv[2] || 'scripts/prepare-grade9-upper-math-private-review-candidate.ts')
const policy = JSON.parse(readFileSync(resolve(__dirname, 'policies/grade9-upper-math-private-review.json'), 'utf8'))
const manifest = {
  source: { sha256: policy.source.pdfSha256, pageCount: policy.source.physicalPageCount, grade: policy.scope.grade, subject: policy.scope.subject, volume: policy.scope.volume, edition: policy.scope.edition },
  outline: policy.chapters.map((chapter: any) => ({
    chapterNo: chapter.chapterNo, chapterTitle: chapter.title, pageStart: chapter.pageStart, pageEnd: chapter.pageEnd,
    sections: chapter.sections.map((section: any) => ({ sectionCode: section.code, sectionTitle: section.title, pageNumber: section.page })),
  })),
  review: { status: 'pending', checkedPageNumbers: [9, 94, 154], failedPageNumbers: [], notes: 'fixed regression input' },
}

const candidate = require(implementation).prepareGrade9UpperMathPrivateReviewCandidate(policy, manifest, manifest.review)
assert.deepEqual(candidate.publicationBoundary, {
  teacherPrivateOnly: true,
  studentVisible: false,
  rag: false,
  questionBank: false,
  aiCoach: false,
  requiresHumanReview: true,
})
assert.equal(candidate.structure.chapterCount, 5)
assert.equal(candidate.structure.sectionCount, 30)
process.stdout.write(`${JSON.stringify({ status: 'passed', implementation, packageHash: candidate.packageHash, chapterCount: candidate.structure.chapterCount, sectionCount: candidate.structure.sectionCount })}\n`)

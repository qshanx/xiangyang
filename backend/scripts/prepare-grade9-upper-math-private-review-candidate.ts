import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

type Section = { code: string; title: string; page: number }
type Chapter = { chapterNo: number; title: string; pageStart: number; pageEnd: number; sections: Section[] }
type Policy = {
  schemaVersion: number
  scope: { grade: number; subject: string; volume: string; edition: string }
  source: { pdfSha256: string; physicalPageCount: number }
  target: { courseId: number; knowledgeBaseId: number; documentId: number; courseName: string }
  chapters: Chapter[]
  publicationBoundary: Record<string, boolean>
}
type SourceManifest = {
  source?: { sha256?: string; pageCount?: number; grade?: number; subject?: string; volume?: string; edition?: string }
  outline?: Array<{ chapterNo?: number; chapterTitle?: string; pageStart?: number; pageEnd?: number; sections?: Array<{ sectionCode?: string; sectionTitle?: string; pageNumber?: number }> }>
  review?: { status?: string; checkedPageNumbers?: unknown; failedPageNumbers?: unknown; notes?: string }
}
const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex')
const requireRecord = (value: unknown, error: string): Record<string, any> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(error)
  return value as Record<string, any>
}

export function prepareGrade9UpperMathPrivateReviewCandidate(policyInput: unknown, manifestInput: unknown, reviewInput: unknown = (manifestInput as SourceManifest).review) {
  const policy = requireRecord(policyInput, 'GRADE9_POLICY_INVALID') as Policy
  const manifest = requireRecord(manifestInput, 'GRADE9_MANIFEST_INVALID') as SourceManifest
  if (policy.schemaVersion !== 1 || policy.scope.grade !== 9 || policy.scope.subject !== 'math' || policy.scope.volume !== 'upper') throw new Error('GRADE9_POLICY_SCOPE_INVALID')
  const source = requireRecord(manifest.source, 'GRADE9_SOURCE_IDENTITY_MISSING')
  if (source.sha256 !== policy.source.pdfSha256 || source.pageCount !== policy.source.physicalPageCount
    || source.grade !== policy.scope.grade || source.subject !== policy.scope.subject || source.volume !== policy.scope.volume || source.edition !== policy.scope.edition) throw new Error('GRADE9_SOURCE_IDENTITY_MISMATCH')
  if (!Array.isArray(manifest.outline) || manifest.outline.length !== policy.chapters.length) throw new Error('GRADE9_OUTLINE_CHAPTER_COUNT_MISMATCH')
  const chapters = manifest.outline.map((chapter, chapterIndex) => {
    const expected = policy.chapters[chapterIndex]
    if (!chapter || chapter.chapterNo !== expected.chapterNo || chapter.chapterTitle !== expected.title || chapter.pageStart !== expected.pageStart || chapter.pageEnd !== expected.pageEnd || !Array.isArray(chapter.sections) || chapter.sections.length !== expected.sections.length) throw new Error(`GRADE9_OUTLINE_CHAPTER_MISMATCH:${expected.chapterNo}`)
    const sections = chapter.sections.map((section, sectionIndex) => {
      const expectedSection = expected.sections[sectionIndex]
      if (!section || section.sectionCode !== expectedSection.code || section.sectionTitle !== expectedSection.title || section.pageNumber !== expectedSection.page) throw new Error(`GRADE9_OUTLINE_SECTION_MISMATCH:${expectedSection.code}`)
      return { sectionCode: expectedSection.code, title: expectedSection.title, physicalPage: expectedSection.page, candidateState: 'pending_human_review' as const }
    })
    return { chapterNo: expected.chapterNo, title: expected.title, physicalPageRange: [expected.pageStart, expected.pageEnd], sections }
  })
  const review = requireRecord(reviewInput, 'GRADE9_REVIEW_MISSING') as NonNullable<SourceManifest['review']>
  if (review.status !== 'pending') throw new Error('GRADE9_REVIEW_STATE_MUST_REMAIN_PENDING')
  const failedPages = Array.isArray(review.failedPageNumbers) ? review.failedPageNumbers : []
  if (failedPages.length) throw new Error('GRADE9_SOURCE_REVIEW_HAS_FAILED_PAGES')
  const checkedPages = Array.isArray(review.checkedPageNumbers) ? review.checkedPageNumbers.filter(Number.isInteger) : []
  const packageWithoutHash = {
    schemaVersion: 1,
    kind: 'teacher-private-review-import-package',
    status: 'ready_for_pending_review_import' as const,
    source: { pdfSha256: policy.source.pdfSha256, physicalPageCount: policy.source.physicalPageCount, scope: policy.scope },
    target: policy.target,
    structure: { chapterCount: chapters.length, sectionCount: chapters.flatMap(chapter => chapter.sections).length, chapters },
    sourceReview: { status: 'pending_human_review' as const, checkedPhysicalPages: checkedPages, note: review.notes || null },
    importGate: {
      importRule: '待人工复核仅表示可纠错状态，不阻断教师复核页或 AI 教练读取当前教材来源。',
      requiredBeforeUse: ['同哈希 PDF 登记到知识库 70', '创建并就绪不可变 document version', '按课程 78 的课时建立唯一 active section binding', '复读 PDF 来源、绑定、RAG 和待复核状态'],
    },
    // Keep the policy boundary intact until every page has been reviewed.
    // A pending candidate may be imported for teacher review, but must not
    // become student-visible, searchable in RAG, or available to the coach.
    publicationBoundary: {
      teacherPrivateOnly: policy.publicationBoundary.teacherPrivateOnly,
      studentVisible: policy.publicationBoundary.studentVisible,
      rag: policy.publicationBoundary.rag,
      questionBank: false,
      aiCoach: policy.publicationBoundary.aiCoach,
      requiresHumanReview: true,
    },
    writes: { database: 'pending_review_import_required', student: 'source_read_only', rag: 'pending_review_import_required', questionBank: 0, aiCoach: 'current_source_after_import' },
  }
  return { ...packageWithoutHash, packageHash: hash(JSON.stringify(packageWithoutHash)) }
}

function flag(name: string) {
  const index = process.argv.indexOf(`--${name}`)
  return index < 0 ? undefined : process.argv[index + 1]
}

if (require.main === module) {
  const batchRoot = flag('batch-root')
  const output = flag('output')
  if (!batchRoot || !output) throw new Error('USAGE: --batch-root <grade9-batch> --output <package.json>')
  const policy = JSON.parse(readFileSync(resolve(__dirname, 'policies/grade9-upper-math-private-review.json'), 'utf8'))
  const manifest = JSON.parse(readFileSync(resolve(batchRoot, 'manifest-candidate.json'), 'utf8'))
  const review = JSON.parse(readFileSync(resolve(batchRoot, 'review.json'), 'utf8'))
  const candidate = prepareGrade9UpperMathPrivateReviewCandidate(policy, manifest, review)
  mkdirSync(dirname(resolve(output)), { recursive: true })
  writeFileSync(resolve(output), JSON.stringify(candidate, null, 2), { flag: 'wx', mode: 0o600 })
  console.log(JSON.stringify({ status: candidate.status, packageHash: candidate.packageHash, chapterCount: candidate.structure.chapterCount, sectionCount: candidate.structure.sectionCount, databaseWrites: candidate.writes.database }))
}

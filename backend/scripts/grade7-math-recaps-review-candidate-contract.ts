import { createHash } from 'node:crypto'

export const GRADE7_MATH_RECAPS_COMMIT_MARKER_FILENAME = 'offline-1-6-2-5-3-4-5-4.commit.json'

/**
 * Fixed, teacher-only package for the four Grade 7 upper-math recap sections.
 * Candidate bodies live outside Git in the release ingress. This file contains
 * only immutable identity and shape metadata; no target environment IDs.
 */
export const GRADE7_MATH_RECAPS_REVIEW_CONTRACT = Object.freeze({
  packageRef: 'grade7-upper-math-recaps-review-candidate-v1',
  commitMarkerFilename: GRADE7_MATH_RECAPS_COMMIT_MARKER_FILENAME,
  ingressRoot: '/home/xiangyang-deploy/.xiangyang-textbook-ingress/20261006-grade7-upper-math-recaps-review-candidate-v1',
  files: Object.freeze({ recaps: 'recaps.json', pdf: 'source.pdf', manifest: 'manifest.json' }),
  recapsSha256: '79118e5929a489e4ac6d888e8cb0044a9594aeb7c892dbe650cd4456d80ca5f6',
  pdfSha256: '6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea',
  manifestSha256: 'f6292a9131afe9c84ea77a278048607157c9768a6c67e8ca2066a7084494b29f',
  manifest: Object.freeze({ grade: 7, subject: 'math', volume: 'upper', edition: '鲁教版（五·四学制）', pageCount: 210 }),
  course: Object.freeze({
    knowledgeBaseName: '【教材】七年级上册数学鲁教版（五·四学制）(OCR)',
    courseName: '七年级上册数学·鲁教版（五·四学制）',
    gradeName: '七年级',
    subjectName: '数学',
  }),
  anchor: Object.freeze({ sectionCode: '1-1', lessonTitle: '认识三角形' }),
  sections: Object.freeze([
    Object.freeze({ code: '1-6', page: 46, batchId: 'math-structure:f6292a9131afe9c8:semantic-v1:bbf72fe085043dbb', blocks: 7, figures: 0, knowledgePoints: 0, questions: 7, pagePreviews: 1, reviewReferences: 29 }),
    Object.freeze({ code: '2-5', page: 75, batchId: 'math-structure:f6292a9131afe9c8:semantic-v1:ad46c3bf48e35c3f', blocks: 5, figures: 0, knowledgePoints: 0, questions: 5, pagePreviews: 1, reviewReferences: 16 }),
    Object.freeze({ code: '3-4', page: 97, batchId: 'math-structure:f6292a9131afe9c8:semantic-v1:e4320485c0c75011', blocks: 5, figures: 0, knowledgePoints: 0, questions: 5, pagePreviews: 1, reviewReferences: 6 }),
    Object.freeze({ code: '5-4', page: 158, batchId: 'math-structure:f6292a9131afe9c8:semantic-v1:f05a2a2a9d0d531c', blocks: 5, figures: 0, knowledgePoints: 0, questions: 5, pagePreviews: 1, reviewReferences: 9 }),
  ] as const),
})

export type RecapCandidateTarget = {
  courseId: number
  knowledgeBaseId: number
  anchorLessonId: number
  pdfDocumentId: number
  contentDocumentVersionId: number
  contentDocumentVersionRef: string
  bindingDocumentVersionId: number
  bindingSectionVersionId: number
  bindingDocumentVersionRef: string
  bindingSectionVersionRef: string
  sourceMode: 'manifest' | 'registered_pdf'
}

type RecordValue = Record<string, any>

const fail = (code: string): never => { throw new Error(code) }
const record = (value: unknown, code: string): RecordValue => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(code)
  return value as RecordValue
}
const exact = (actual: unknown, expected: unknown, code: string) => {
  if (actual !== expected) fail(code)
}
const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex')
const sameKeys = (value: RecordValue, expected: readonly string[], code: string) => {
  const actual = Object.keys(value).sort()
  if (actual.length !== expected.length || actual.some((key, index) => key !== [...expected].sort()[index])) fail(code)
}

export function sha256(value: string | Buffer) {
  return hash(value)
}

export function parseRecapsCandidate(bytes: Buffer): RecordValue[] {
  if (hash(bytes) !== GRADE7_MATH_RECAPS_REVIEW_CONTRACT.recapsSha256) fail('GRADE7_MATH_RECAPS_FILE_HASH_MISMATCH')
  let parsed: unknown
  try { parsed = JSON.parse(bytes.toString('utf8')) } catch { fail('GRADE7_MATH_RECAPS_FILE_JSON_INVALID') }
  return assertRecapsCandidateContract(parsed)
}

export function parseRecapsManifest(bytes: Buffer) {
  if (hash(bytes) !== GRADE7_MATH_RECAPS_REVIEW_CONTRACT.manifestSha256) fail('GRADE7_MATH_RECAPS_MANIFEST_HASH_MISMATCH')
  let manifest: unknown
  try { manifest = JSON.parse(bytes.toString('utf8')) } catch { fail('GRADE7_MATH_RECAPS_MANIFEST_JSON_INVALID') }
  const source = record(record(manifest, 'GRADE7_MATH_RECAPS_MANIFEST_INVALID').source, 'GRADE7_MATH_RECAPS_MANIFEST_SOURCE_INVALID')
  const expected = GRADE7_MATH_RECAPS_REVIEW_CONTRACT.manifest
  exact(source.sha256, GRADE7_MATH_RECAPS_REVIEW_CONTRACT.pdfSha256, 'GRADE7_MATH_RECAPS_MANIFEST_SOURCE_HASH_MISMATCH')
  exact(source.grade, expected.grade, 'GRADE7_MATH_RECAPS_MANIFEST_GRADE_MISMATCH')
  exact(source.subject, expected.subject, 'GRADE7_MATH_RECAPS_MANIFEST_SUBJECT_MISMATCH')
  exact(source.volume, expected.volume, 'GRADE7_MATH_RECAPS_MANIFEST_VOLUME_MISMATCH')
  exact(source.edition, expected.edition, 'GRADE7_MATH_RECAPS_MANIFEST_EDITION_MISMATCH')
  exact(source.pageCount, expected.pageCount, 'GRADE7_MATH_RECAPS_MANIFEST_PAGE_COUNT_MISMATCH')
  return manifest
}

/** The ingress contains no target IDs. All document and binding identity is rebound at runtime. */
export function assertRecapsCandidateContract(value: unknown): RecordValue[] {
  const packageValue = record(value, 'GRADE7_MATH_RECAPS_FILE_INVALID')
  const contract = GRADE7_MATH_RECAPS_REVIEW_CONTRACT
  sameKeys(packageValue, ['schemaVersion', 'packageRef', 'source', 'sections'], 'GRADE7_MATH_RECAPS_FILE_LAYOUT_INVALID')
  exact(packageValue.schemaVersion, 1, 'GRADE7_MATH_RECAPS_FILE_SCHEMA_INVALID')
  exact(packageValue.packageRef, contract.packageRef, 'GRADE7_MATH_RECAPS_FILE_PACKAGE_MISMATCH')
  const packageSource = record(packageValue.source, 'GRADE7_MATH_RECAPS_FILE_SOURCE_INVALID')
  sameKeys(packageSource, ['pdfSha256', 'manifestSha256'], 'GRADE7_MATH_RECAPS_FILE_SOURCE_LAYOUT_INVALID')
  exact(packageSource.pdfSha256, contract.pdfSha256, 'GRADE7_MATH_RECAPS_FILE_PDF_HASH_MISMATCH')
  exact(packageSource.manifestSha256, contract.manifestSha256, 'GRADE7_MATH_RECAPS_FILE_MANIFEST_HASH_MISMATCH')
  if (!Array.isArray(packageValue.sections) || packageValue.sections.length !== contract.sections.length) fail('GRADE7_MATH_RECAPS_SECTION_COUNT_MISMATCH')

  return packageValue.sections.map((sectionValue: unknown, index: number) => assertRecapSectionContract(sectionValue, contract.sections[index], true))
}

function assertRecapSectionContract(sectionValue: unknown, expected: typeof GRADE7_MATH_RECAPS_REVIEW_CONTRACT.sections[number], ordered: boolean) {
  const section = record(sectionValue, 'GRADE7_MATH_RECAPS_SECTION_INVALID')
  sameKeys(section, ['schemaVersion', 'batchId', 'sectionCode', 'title', 'status', 'source', 'blocks', 'figures', 'knowledgePoints', 'questions', 'issues', 'pagePreviews', 'reviewReferences'], 'GRADE7_MATH_RECAPS_SECTION_LAYOUT_INVALID')
  exact(section.schemaVersion, 1, 'GRADE7_MATH_RECAPS_SECTION_SCHEMA_INVALID')
  exact(section.sectionCode, expected.code, ordered ? 'GRADE7_MATH_RECAPS_SECTION_ORDER_MISMATCH' : 'GRADE7_MATH_RECAPS_SECTION_CODE_MISMATCH')
  exact(section.title, '回顾与思考', 'GRADE7_MATH_RECAPS_SECTION_TITLE_MISMATCH')
  exact(section.batchId, expected.batchId, 'GRADE7_MATH_RECAPS_SECTION_BATCH_MISMATCH')
  exact(section.status, 'pending_human_review', 'GRADE7_MATH_RECAPS_SECTION_STATUS_INVALID')
  for (const forbidden of ['courseId', 'knowledgeBaseId', 'lessonId', 'anchorLessonId']) if (forbidden in section) fail('GRADE7_MATH_RECAPS_ENVIRONMENT_IDENTITY_FORBIDDEN')
  const source = record(section.source, 'GRADE7_MATH_RECAPS_SECTION_SOURCE_INVALID')
  sameKeys(source, ['pdfHash', 'manifestHash', 'bindingScope'], 'GRADE7_MATH_RECAPS_SECTION_SOURCE_LAYOUT_INVALID')
  exact(source.pdfHash, GRADE7_MATH_RECAPS_REVIEW_CONTRACT.pdfSha256, 'GRADE7_MATH_RECAPS_SECTION_PDF_HASH_MISMATCH')
  exact(source.manifestHash, GRADE7_MATH_RECAPS_REVIEW_CONTRACT.manifestSha256, 'GRADE7_MATH_RECAPS_SECTION_MANIFEST_HASH_MISMATCH')
  exact(source.bindingScope, 'course_source_anchor', 'GRADE7_MATH_RECAPS_SECTION_BINDING_SCOPE_INVALID')
  for (const field of ['blocks', 'figures', 'knowledgePoints', 'questions', 'pagePreviews', 'reviewReferences'] as const) {
    if (!Array.isArray(section[field]) || section[field].length !== expected[field]) fail(`GRADE7_MATH_RECAPS_SECTION_${field.toUpperCase()}_COUNT_MISMATCH`)
  }
  if (!Array.isArray(section.issues) || section.issues.some(issue => typeof issue !== 'string')) fail('GRADE7_MATH_RECAPS_SECTION_ISSUES_INVALID')
  const prefix = `${expected.code}:p${expected.page}:`
  const blockKeys = new Set<string>()
  for (const blockValue of section.blocks) {
    const block = record(blockValue, 'GRADE7_MATH_RECAPS_BLOCK_INVALID')
    if (typeof block.key !== 'string' || !block.key.startsWith(prefix) || block.pageNumber !== expected.page || blockKeys.has(block.key)) fail('GRADE7_MATH_RECAPS_BLOCK_SOURCE_PAGE_INVALID')
    blockKeys.add(block.key)
  }
  if (section.pagePreviews.some((pageValue: unknown) => {
    const page = record(pageValue, 'GRADE7_MATH_RECAPS_PAGE_PREVIEW_INVALID')
    return page.pageNumber !== expected.page
  })) fail('GRADE7_MATH_RECAPS_PAGE_PREVIEW_SOURCE_PAGE_INVALID')
  for (const questionValue of section.questions) {
    const question = record(questionValue, 'GRADE7_MATH_RECAPS_QUESTION_INVALID')
    if (question.scoreable !== false) fail('GRADE7_MATH_RECAPS_SCOREABLE_QUESTION_FORBIDDEN')
    if (typeof question.key !== 'string' || !question.key.startsWith(prefix) || !Array.isArray(question.blockKeys) || !question.blockKeys.length || question.blockKeys.some((key: unknown) => typeof key !== 'string' || !blockKeys.has(key))) {
      fail('GRADE7_MATH_RECAPS_QUESTION_BLOCK_REFERENCE_INVALID')
    }
    if (question.sourcePages !== undefined && (!Array.isArray(question.sourcePages) || question.sourcePages.some((page: unknown) => page !== expected.page))) fail('GRADE7_MATH_RECAPS_QUESTION_SOURCE_PAGE_INVALID')
  }
  return section
}

export function rebindRecapCandidate(value: unknown, target: RecapCandidateTarget): RecordValue {
  const candidateRecord = record(value, 'GRADE7_MATH_RECAPS_SECTION_INVALID')
  const expected = GRADE7_MATH_RECAPS_REVIEW_CONTRACT.sections.find(section => section.code === candidateRecord.sectionCode)
  if (!expected) fail('GRADE7_MATH_RECAPS_SECTION_UNKNOWN')
  const candidate = assertRecapSectionContract(candidateRecord, expected!, false)
  for (const [name, id] of [
    ['courseId', target.courseId], ['knowledgeBaseId', target.knowledgeBaseId], ['anchorLessonId', target.anchorLessonId], ['pdfDocumentId', target.pdfDocumentId],
    ['contentDocumentVersionId', target.contentDocumentVersionId], ['bindingDocumentVersionId', target.bindingDocumentVersionId], ['bindingSectionVersionId', target.bindingSectionVersionId],
  ] as const) {
    if (!Number.isSafeInteger(id) || id < 1) fail(`GRADE7_MATH_RECAPS_TARGET_${name.toUpperCase()}_INVALID`)
  }
  if (!target.contentDocumentVersionRef || !target.bindingDocumentVersionRef || !target.bindingSectionVersionRef) fail('GRADE7_MATH_RECAPS_TARGET_REFERENCE_INVALID')
  if (target.sourceMode !== 'manifest' && target.sourceMode !== 'registered_pdf') fail('GRADE7_MATH_RECAPS_TARGET_SOURCE_MODE_INVALID')
  if (target.sourceMode === 'registered_pdf' && target.bindingDocumentVersionRef !== target.contentDocumentVersionRef) fail('GRADE7_MATH_RECAPS_TARGET_REGISTERED_PDF_BINDING_INVALID')
  const rebound = JSON.parse(JSON.stringify(candidate)) as RecordValue
  rebound.lessonId = null
  rebound.source = {
    pdfHash: GRADE7_MATH_RECAPS_REVIEW_CONTRACT.pdfSha256,
    pdfDocumentId: target.pdfDocumentId,
    manifestHash: GRADE7_MATH_RECAPS_REVIEW_CONTRACT.manifestSha256,
    contentDocumentVersionRef: target.contentDocumentVersionRef,
    bindingDocumentVersionRef: target.bindingDocumentVersionRef,
    bindingSectionVersionRef: target.bindingSectionVersionRef,
    bindingScope: 'course_source_anchor',
    ...(target.sourceMode === 'registered_pdf' ? { sourceMode: 'registered_pdf' } : {}),
  }
  return rebound
}

export function recapEnvelope(target: RecapCandidateTarget, candidate: RecordValue) {
  return {
    schemaVersion: 1 as const,
    courseId: target.courseId,
    lessonId: null,
    sectionCode: candidate.sectionCode,
    anchorLessonId: target.anchorLessonId,
    payloadHash: hash(JSON.stringify(candidate)),
    payload: candidate,
  }
}

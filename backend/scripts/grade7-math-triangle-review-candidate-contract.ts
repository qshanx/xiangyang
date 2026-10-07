import { createHash } from 'node:crypto'

/**
 * Fixed, teacher-only package for the single 1-1 triangle review sample.
 * This contract intentionally contains identifiers and hashes only; the OCR
 * candidate, PDF and manifest are staged outside Git in the release ingress.
 */
export const GRADE7_MATH_TRIANGLE_REVIEW_CONTRACT = Object.freeze({
  packageRef: 'grade7-upper-math-1-1-triangle-review-candidate-v1',
  ingressRoot: '/home/xiangyang-deploy/.xiangyang-textbook-ingress/20261006-grade7-upper-math-1-1-triangle-review-candidate-v1',
  files: Object.freeze({ candidate: 'candidate.json', pdf: 'source.pdf', manifest: 'manifest.json' }),
  candidateSha256: '2e4db3fcdfe4f268b7a4cc043eed2fa7342657ded854e4735c1fcef1650ed2c4',
  pdfSha256: '6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea',
  manifestSha256: 'f6292a9131afe9c84ea77a278048607157c9768a6c67e8ca2066a7084494b29f',
  manifest: Object.freeze({ grade: 7, subject: 'math', volume: 'upper', edition: '鲁教版（五·四学制）', pageCount: 210 }),
  course: Object.freeze({
    knowledgeBaseName: '【教材】七年级上册数学鲁教版（五·四学制）(OCR)',
    courseName: '七年级上册数学·鲁教版（五·四学制）',
    gradeName: '七年级',
    subjectName: '数学',
  }),
  batchId: 'math-structure:f6292a9131afe9c8:wholebook-v1:8dd179f815bd6169',
  section: Object.freeze({ code: '1-1', title: '认识三角形', blocks: 76, figures: 39, pagePreviews: 14, questions: 34 }),
  knowledgePoints: Object.freeze([
    ['1-1:kp:triangle-definition-elements', '三角形的定义与组成'],
    ['1-1:kp:triangle-notation-opposite-sides', '三角形的符号表示与顶点对边'],
    ['1-1:kp:triangle-interior-angle-sum', '三角形内角和'],
    ['1-1:kp:triangle-angle-classification', '三角形按内角大小分类'],
    ['1-1:kp:right-triangle-legs-hypotenuse', '直角三角形的直角边与斜边'],
    ['1-1:kp:right-triangle-complementary-acute-angles', '直角三角形的锐角互余与判定'],
    ['1-1:kp:isosceles-triangle-definition', '等腰三角形的定义与组成'],
    ['1-1:kp:equilateral-triangle-definition', '等边三角形的定义'],
    ['1-1:kp:isosceles-right-triangle-definition', '等腰直角三角形的定义'],
    ['1-1:kp:triangle-side-inequalities', '三角形三边关系与第三边的范围'],
    ['1-1:kp:triangle-median-definition', '三角形中线的定义'],
    ['1-1:kp:triangle-altitude-definition', '三角形高的定义与画法'],
    ['1-1:kp:triangle-angle-bisector-definition', '三角形角平分线的定义'],
    ['1-1:kp:triangle-medians-centroid', '三角形的三条中线与重心'],
    ['1-1:kp:triangle-angle-bisectors-concurrency', '三角形三条角平分线的位置关系'],
    ['1-1:kp:triangle-altitude-lines-concurrency', '三角形三条高所在直线的位置关系'],
    ['1-1:kp:triangle-median-equal-areas', '中线分成的两个三角形面积相等'],
    ['1-1:kp:triangle-area-base-height', '三角形底、高与面积计算'],
  ] as const),
  teachingThemes: Object.freeze([
    ['1-1:theme:basic-concepts', 1, '三角形的基本概念', 0, 2],
    ['1-1:theme:angles-classification-right-triangles', 2, '角、分类与直角三角形', 2, 6],
    ['1-1:theme:side-classification-inequalities', 3, '按边分类与三边关系', 6, 10],
    ['1-1:theme:important-lines-concurrency', 4, '三角形的重要线及其关系', 10, 17],
    ['1-1:theme:area', 5, '底、高与面积', 17, 18],
  ] as const),
})

export type TriangleCandidateTarget = {
  courseId: number
  knowledgeBaseId: number
  lessonId: number
  pdfDocumentId: number
  contentDocumentVersionId: number
  contentDocumentVersionRef: string
  bindingDocumentVersionId: number
  bindingSectionVersionId: number
  bindingDocumentVersionRef: string
  bindingSectionVersionRef: string
  /** A current ready version may be built from the verified manifest or from the registered PDF itself. */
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

export function sha256(value: string | Buffer) {
  return hash(value)
}

export function parseTriangleCandidate(bytes: Buffer): RecordValue {
  if (hash(bytes) !== GRADE7_MATH_TRIANGLE_REVIEW_CONTRACT.candidateSha256) fail('GRADE7_MATH_TRIANGLE_CANDIDATE_HASH_MISMATCH')
  let candidate: unknown
  try { candidate = JSON.parse(bytes.toString('utf8')) } catch { fail('GRADE7_MATH_TRIANGLE_CANDIDATE_JSON_INVALID') }
  assertTriangleCandidateContract(candidate)
  return candidate as RecordValue
}

export function parseTriangleManifest(bytes: Buffer) {
  if (hash(bytes) !== GRADE7_MATH_TRIANGLE_REVIEW_CONTRACT.manifestSha256) fail('GRADE7_MATH_TRIANGLE_MANIFEST_HASH_MISMATCH')
  let manifest: unknown
  try { manifest = JSON.parse(bytes.toString('utf8')) } catch { fail('GRADE7_MATH_TRIANGLE_MANIFEST_JSON_INVALID') }
  const source = record(record(manifest, 'GRADE7_MATH_TRIANGLE_MANIFEST_INVALID').source, 'GRADE7_MATH_TRIANGLE_MANIFEST_SOURCE_INVALID')
  const expected = GRADE7_MATH_TRIANGLE_REVIEW_CONTRACT.manifest
  exact(source.sha256, GRADE7_MATH_TRIANGLE_REVIEW_CONTRACT.pdfSha256, 'GRADE7_MATH_TRIANGLE_MANIFEST_SOURCE_HASH_MISMATCH')
  exact(source.grade, expected.grade, 'GRADE7_MATH_TRIANGLE_MANIFEST_GRADE_MISMATCH')
  exact(source.subject, expected.subject, 'GRADE7_MATH_TRIANGLE_MANIFEST_SUBJECT_MISMATCH')
  exact(source.volume, expected.volume, 'GRADE7_MATH_TRIANGLE_MANIFEST_VOLUME_MISMATCH')
  exact(source.edition, expected.edition, 'GRADE7_MATH_TRIANGLE_MANIFEST_EDITION_MISMATCH')
  exact(source.pageCount, expected.pageCount, 'GRADE7_MATH_TRIANGLE_MANIFEST_PAGE_COUNT_MISMATCH')
  return manifest
}

/** The sidecar itself carries no production identity. Runtime rebinding replaces every source ID/ref. */
export function assertTriangleCandidateContract(value: unknown): asserts value is RecordValue {
  const candidate = record(value, 'GRADE7_MATH_TRIANGLE_CANDIDATE_INVALID')
  const contract = GRADE7_MATH_TRIANGLE_REVIEW_CONTRACT
  exact(candidate.schemaVersion, 1, 'GRADE7_MATH_TRIANGLE_CANDIDATE_SCHEMA_INVALID')
  exact(candidate.batchId, contract.batchId, 'GRADE7_MATH_TRIANGLE_CANDIDATE_BATCH_MISMATCH')
  exact(candidate.sectionCode, contract.section.code, 'GRADE7_MATH_TRIANGLE_CANDIDATE_SECTION_MISMATCH')
  exact(candidate.title, contract.section.title, 'GRADE7_MATH_TRIANGLE_CANDIDATE_TITLE_MISMATCH')
  exact(candidate.status, 'pending_human_review', 'GRADE7_MATH_TRIANGLE_CANDIDATE_STATUS_INVALID')
  for (const field of ['courseId', 'lessonId', 'knowledgeBaseId', 'anchorLessonId']) if (field in candidate) fail('GRADE7_MATH_TRIANGLE_CANDIDATE_ENVIRONMENT_IDENTITY_FORBIDDEN')

  const source = record(candidate.source, 'GRADE7_MATH_TRIANGLE_CANDIDATE_SOURCE_INVALID')
  exact(source.pdfHash, contract.pdfSha256, 'GRADE7_MATH_TRIANGLE_CANDIDATE_PDF_HASH_MISMATCH')
  exact(source.manifestHash, contract.manifestSha256, 'GRADE7_MATH_TRIANGLE_CANDIDATE_MANIFEST_HASH_MISMATCH')
  if (!Number.isSafeInteger(source.pdfDocumentId) || source.pdfDocumentId < 1 || typeof source.contentDocumentVersionRef !== 'string' || !source.contentDocumentVersionRef) {
    fail('GRADE7_MATH_TRIANGLE_CANDIDATE_LEGACY_SOURCE_INVALID')
  }
  exact(source.bindingDocumentVersionRef, '', 'GRADE7_MATH_TRIANGLE_CANDIDATE_PREBOUND_VERSION_FORBIDDEN')
  exact(source.bindingSectionVersionRef, '', 'GRADE7_MATH_TRIANGLE_CANDIDATE_PREBOUND_SECTION_FORBIDDEN')
  if (source.bindingScope !== undefined || source.sourceMode !== undefined) fail('GRADE7_MATH_TRIANGLE_CANDIDATE_SOURCE_MODE_INVALID')

  const counts = contract.section
  for (const [field, expected] of [['blocks', counts.blocks], ['figures', counts.figures], ['knowledgePoints', contract.knowledgePoints.length], ['questions', counts.questions], ['pagePreviews', counts.pagePreviews]] as const) {
    if (!Array.isArray(candidate[field]) || candidate[field].length !== expected) fail(`GRADE7_MATH_TRIANGLE_CANDIDATE_${field.toUpperCase()}_COUNT_MISMATCH`)
  }
  if (candidate.reviewReferences !== undefined && (!Array.isArray(candidate.reviewReferences) || candidate.reviewReferences.length !== 0)) fail('GRADE7_MATH_TRIANGLE_CANDIDATE_CROSS_SECTION_REFERENCE_FORBIDDEN')

  const actualPoints = candidate.knowledgePoints as unknown[]
  for (const [index, [key, name]] of contract.knowledgePoints.entries()) {
    const point = record(actualPoints[index], 'GRADE7_MATH_TRIANGLE_CANDIDATE_POINT_INVALID')
    exact(point.key, key, 'GRADE7_MATH_TRIANGLE_CANDIDATE_POINT_ORDER_MISMATCH')
    exact(point.name, name, 'GRADE7_MATH_TRIANGLE_CANDIDATE_POINT_NAME_MISMATCH')
    exact(point.state, 'pending', 'GRADE7_MATH_TRIANGLE_CANDIDATE_POINT_STATE_INVALID')
  }
  const questionKeys = new Set<string>()
  for (const questionValue of candidate.questions as unknown[]) {
    const question = record(questionValue, 'GRADE7_MATH_TRIANGLE_CANDIDATE_QUESTION_INVALID')
    if (typeof question.key !== 'string' || !question.key || questionKeys.has(question.key)) fail('GRADE7_MATH_TRIANGLE_CANDIDATE_QUESTION_KEY_INVALID')
    questionKeys.add(question.key)
    exact(question.scoreable, false, 'GRADE7_MATH_TRIANGLE_CANDIDATE_QUESTION_SCOREABLE_FORBIDDEN')
  }

  if (!Array.isArray(candidate.teachingThemes) || candidate.teachingThemes.length !== contract.teachingThemes.length) fail('GRADE7_MATH_TRIANGLE_CANDIDATE_THEME_COUNT_MISMATCH')
  for (const [index, [key, order, name, start, end]] of contract.teachingThemes.entries()) {
    const theme = record(candidate.teachingThemes[index], 'GRADE7_MATH_TRIANGLE_CANDIDATE_THEME_INVALID')
    exact(theme.key, key, 'GRADE7_MATH_TRIANGLE_CANDIDATE_THEME_KEY_MISMATCH')
    exact(theme.order, order, 'GRADE7_MATH_TRIANGLE_CANDIDATE_THEME_ORDER_MISMATCH')
    exact(theme.name, name, 'GRADE7_MATH_TRIANGLE_CANDIDATE_THEME_NAME_MISMATCH')
    exact(theme.state, 'pending_human_review', 'GRADE7_MATH_TRIANGLE_CANDIDATE_THEME_STATE_INVALID')
    const expectedPointKeys = contract.knowledgePoints.slice(start, end).map(point => point[0])
    if (!Array.isArray(theme.knowledgePointKeys) || theme.knowledgePointKeys.length !== expectedPointKeys.length
      || theme.knowledgePointKeys.some((value: unknown, pointIndex: number) => value !== expectedPointKeys[pointIndex])) {
      fail('GRADE7_MATH_TRIANGLE_CANDIDATE_THEME_POINTS_MISMATCH')
    }
  }
}

export function rebindTriangleCandidate(value: unknown, target: TriangleCandidateTarget): RecordValue {
  assertTriangleCandidateContract(value)
  for (const [name, id] of [
    ['courseId', target.courseId], ['knowledgeBaseId', target.knowledgeBaseId], ['lessonId', target.lessonId], ['pdfDocumentId', target.pdfDocumentId],
    ['contentDocumentVersionId', target.contentDocumentVersionId], ['bindingDocumentVersionId', target.bindingDocumentVersionId], ['bindingSectionVersionId', target.bindingSectionVersionId],
  ] as const) {
    if (!Number.isSafeInteger(id) || id < 1) fail(`GRADE7_MATH_TRIANGLE_TARGET_${name.toUpperCase()}_INVALID`)
  }
  if (!target.contentDocumentVersionRef || !target.bindingDocumentVersionRef || !target.bindingSectionVersionRef) fail('GRADE7_MATH_TRIANGLE_TARGET_REFERENCE_INVALID')
  if (target.sourceMode !== 'manifest' && target.sourceMode !== 'registered_pdf') fail('GRADE7_MATH_TRIANGLE_TARGET_SOURCE_MODE_INVALID')
  if (target.sourceMode === 'registered_pdf' && target.bindingDocumentVersionRef !== target.contentDocumentVersionRef) fail('GRADE7_MATH_TRIANGLE_TARGET_REGISTERED_PDF_BINDING_INVALID')
  const candidate = JSON.parse(JSON.stringify(value)) as RecordValue
  candidate.source = {
    pdfHash: GRADE7_MATH_TRIANGLE_REVIEW_CONTRACT.pdfSha256,
    pdfDocumentId: target.pdfDocumentId,
    manifestHash: GRADE7_MATH_TRIANGLE_REVIEW_CONTRACT.manifestSha256,
    contentDocumentVersionRef: target.contentDocumentVersionRef,
    bindingDocumentVersionRef: target.bindingDocumentVersionRef,
    bindingSectionVersionRef: target.bindingSectionVersionRef,
    ...(target.sourceMode === 'registered_pdf' ? { sourceMode: 'registered_pdf' } : {}),
  }
  return candidate
}

export function triangleEnvelope(target: TriangleCandidateTarget, candidate: RecordValue) {
  return {
    schemaVersion: 1 as const,
    courseId: target.courseId,
    lessonId: target.lessonId,
    payloadHash: hash(JSON.stringify(candidate)),
    payload: candidate,
  }
}

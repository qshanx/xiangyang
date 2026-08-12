const { createHash } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')

const defaultEvidencePath = resolve(
  __dirname,
  'golden-reviewed-ocr-evidence.json',
)

function loadReviewedOcrEvidence(evidencePath = defaultEvidencePath) {
  const resolvedPath = resolve(evidencePath)
  const evidence = JSON.parse(readFileSync(resolvedPath, 'utf8'))
  return {
    evidencePath: resolvedPath,
    records: new Map(evidence.records.map(record => [record.documentId, record])),
  }
}

function validateReviewedRecord(record, source) {
  const issues = []
  if (!source || source.status !== 'READY') issues.push('SOURCE_MISSING')
  if (source && record.fileHash !== source.fileHash) issues.push('FILE_HASH_MISMATCH')
  if (!Array.isArray(record.bodyAnchors) || record.bodyAnchors.length < 3) {
    issues.push('BODY_ANCHOR_EVIDENCE_INSUFFICIENT')
  }
  const offsets = new Set((record.bodyAnchors || []).map(anchor => (
    anchor.physicalPage - anchor.printedPage
  )))
  if (offsets.size !== 1 || !offsets.has(record.physicalPageOffset)) {
    issues.push('PHYSICAL_PAGE_OFFSET_MIXED')
  }
  if (!Array.isArray(record.outline) || record.outline.length === 0) {
    issues.push('GOLDEN_OUTLINE_EMPTY')
  }
  const codes = []
  for (const chapter of record.outline || []) {
    if (!chapter.chapterTitle || !Number.isInteger(chapter.pageStart)
      || !Number.isInteger(chapter.pageEnd) || chapter.pageStart > chapter.pageEnd) {
      issues.push('GOLDEN_PARENT_INVALID')
      continue
    }
    if (!Array.isArray(chapter.sections) || chapter.sections.length === 0) {
      issues.push('GOLDEN_CHILDREN_EMPTY')
      continue
    }
    for (const section of chapter.sections) {
      codes.push(section.sectionCode)
      if (!section.sectionTitle || !section.sectionCode
        || !Number.isInteger(section.pageNumber)
        || section.pageNumber < chapter.pageStart
        || section.pageNumber > chapter.pageEnd) {
        issues.push('GOLDEN_CHILD_INVALID')
      }
    }
  }
  if (new Set(codes).size !== codes.length) issues.push('SECTION_CODE_DUPLICATE')
  if (source && record.outline?.some(chapter => chapter.pageEnd > source.totalPages)) {
    issues.push('GOLDEN_PAGE_OUT_OF_RANGE')
  }
  return [...new Set(issues)]
}

function buildReviewedOcrRecord({ documentId, source, evidencePath = defaultEvidencePath }) {
  const evidence = loadReviewedOcrEvidence(evidencePath)
  const reviewed = evidence.records.get(documentId)
  if (!reviewed) return null

  const issues = validateReviewedRecord(reviewed, source)
  const outline = [
    ...(reviewed.outline || []),
    ...(reviewed.supplements || []).map(supplement => ({
      chapterLabel: supplement.title,
      chapterTitle: '',
      pageStart: supplement.physicalPage,
      pageEnd: null,
      coreSectionCount: 0,
      supportSectionCount: 0,
      sections: [],
    })),
  ]
    .map((entry, sourceOrder) => ({ ...entry, sourceOrder }))
    .sort((left, right) => left.pageStart - right.pageStart || left.sourceOrder - right.sourceOrder)
    .map(({ sourceOrder, ...entry }) => entry)
  for (let index = 0; index < outline.length; index += 1) {
    outline[index].pageEnd = Number.isInteger(outline[index + 1]?.pageStart)
      ? Math.max(outline[index].pageStart, outline[index + 1].pageStart - 1)
      : (source?.totalPages || outline[index].pageEnd)
  }
  const fileName = source
    ? (source.fileNames[source.documentIds.indexOf(documentId)] || source.fileNames[0])
    : null
  return {
    documentId,
    fileHash: source?.fileHash || reviewed.fileHash,
    totalPages: source?.totalPages || null,
    status: issues.length === 0 ? 'GOLDEN_READY' : 'REJECTED',
    goldenOutlineHash: createHash('sha256').update(JSON.stringify(outline)).digest('hex'),
    outline,
    bodyAnchors: (reviewed.bodyAnchors || []).map(anchor => ({
      ...anchor,
      offset: anchor.physicalPage - anchor.printedPage,
      sourceVerified: true,
    })),
    bodyAnchorCount: reviewed.bodyAnchors?.length || 0,
    bookSupplementCount: reviewed.supplements?.length || 0,
    issues,
    parserEvidence: {
      fileName,
      subject: reviewed.subject,
      adapterFamily: reviewed.adapterFamily,
      sourceFilePath: source?.sourceFilePath || null,
      tocPhysicalPages: reviewed.tocPhysicalPages,
      physicalPageOffset: reviewed.physicalPageOffset,
      supplements: reviewed.supplements || [],
      evidenceRoute: 'reviewed-ocr-golden',
      evidencePath: evidence.evidencePath,
      review: reviewed.review,
    },
  }
}

module.exports = {
  buildReviewedOcrRecord,
  loadReviewedOcrEvidence,
  validateReviewedRecord,
}

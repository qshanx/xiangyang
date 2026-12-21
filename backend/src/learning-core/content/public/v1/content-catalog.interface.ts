export type LearnerMaterialReadiness = {
  isTextbook: boolean
  isPublished: boolean
  studentUsable: boolean
  indexMode: 'versioned_vector' | 'versioned_lexical' | 'legacy' | 'mixed' | 'preparing'
  documentStats: { total: number; pass: number; warn: number; fail: number; unassessed: number }
  chunkStats: { total: number }
}

export type AvailableLearningMaterial = LearnerMaterialReadiness & {
  contentRef: string
  title: string
  description: string | null
  subject: string
  grade: string | null
  textbook: string | null
  version: string | null
  availableDocumentCount: number
}

export type ContentCatalogQuery = {
  requesterRef: string
  subject: string
  includePreparing?: boolean
}

/**
 * The student-facing catalogue is deliberately separate from the legacy
 * subject-name lookup: callers receive stable references and never need to
 * infer access from an administrative subject id.
 */
export type LearnerMaterialCatalogQuery = {
  requesterRef: string
  includePreparing?: boolean
  /** Restrict the same visibility and readiness checks to one known material. */
  contentRef?: string
  /** Optional, server-resolved enrollment filter for the first ordinary question. */
  gradeRef?: string
}

export type LearnerMaterialCatalog = {
  subjects: Array<{
    subjectRef: string
    name: string
  }>
  materials: Array<AvailableLearningMaterial & {
    subjectRef: string
  }>
}

export type LearnerKnowledgeScopeQuery = {
  requesterRef: string
  contentRef: string
}

export type LearnerKnowledgeScope = {
  courseRef: string
  courseTitle: string
  lessonRef: string
  lessonTitle: string
  knowledgePointRef: string
  displayName: string
}

export type ContentOutlineQuery = {
  requesterRef: string
  contentRef: string
}

export type LearningMaterialOutline = {
  documentRef: string
  revisionRef: string
  title: string
  chapters: Array<{
    chapterRef: string
    label: string
    title: string
    pageStart: number | null
    pageEnd: number | null
    sections: Array<{
      sectionRef: string
      label: string
      title: string
      page: number | null
    }>
  }>
}

/**
 * The original-source byte stream remains unavailable until its storage and
 * public-route retirement are safe. Parsed chunk preview is a separate,
 * version-bound operation below.
 */
export type LearningSourceAvailabilityQuery = {
  requesterRef: string
  documentRef: string
}

export type LearningSourceAvailability = {
  documentRef: string
  revisionRef: string
  documentName: string
  fileType: 'pdf' | 'doc' | 'docx' | 'txt' | 'md' | 'xls' | 'xlsx' | 'csv' | 'unknown'
  bodyAvailability: 'available' | 'unavailable'
}

/** A bounded, parsed source excerpt. Original-file bytes remain unavailable. */
export type LearningSourcePreviewQuery = {
  requesterRef: string
  documentRef: string
  documentVersionId?: number
  /**
   * An optional stable parsed chunk reference. Without one, ContentCatalog
   * selects the document's first parsed chunk deterministically.
   */
  chunkRef?: string
  revisionRef: string
}

export type LearningSourcePreview = {
  documentRef: string
  chunkRef: string
  revisionRef: string
  documentName: string
  fileType: LearningSourceAvailability['fileType']
  pageStart?: number
  pageEnd?: number
  content: string
  truncated: boolean
}

/** Parsed by the HTTP adapter; normalized against the opened file by ContentCatalog. */
export type LearningSourceByteRange =
  | { kind: 'full' }
  | { kind: 'absolute'; start: number; endInclusive?: number }
  | { kind: 'suffix'; length: number }

export type ContentSourceFileQuery = {
  requesterRef: string
  documentRef: string
  documentVersionId?: number
  revisionRef: string
  range: LearningSourceByteRange
}

/** Safe metadata and a single-use byte body; storage paths never leave ContentCatalog. */
export type LearningSourceFile = {
  documentRef: string
  revisionRef: string
  documentName: string
  fileType: Exclude<LearningSourceAvailability['fileType'], 'unknown'>
  mediaType: string
  sizeBytes: number
  rangeStart: number
  rangeEndInclusive: number | null
  contentLength: number
  partial: boolean
  bytes: AsyncIterable<Uint8Array>
}

export type CursorPage<T> = { items: readonly T[]; nextCursor?: string }

export type TeacherAssignableScopeQuery = {
  actor: { actorId: string; role: 'teacher' }
  classRef: string
  cursor?: string
  limit?: number
  query?: string
  context: { requestId: string; correlationId: string; occurredAt: string }
}

export type TeacherAssignableScope = {
  bindingRef: string
  bindingVersion: number
  contentRef: string
  contentTitle: string
  courseRef: string
  courseTitle: string
  lessonRef: string
  lessonTitle: string
  documentRef: string
  documentVersionRef: string
  documentVersionGeneration: number
  documentTitle: string
  outlineVersionRef?: string
  outlineTitle?: string
  sectionVersionRef?: string
  sectionTitle?: string
  subject: string
  grade: string | null
  textbook: string | null
  knowledgePoints: Array<{ knowledgePointRef: string; displayName: string }>
}

export type TeacherTaskContentSelection =
  | { kind: 'legacy'; documentRef: string; outlineRef?: string; sectionRef?: string }
  | { kind: 'versioned'; documentVersionRef: string; outlineVersionRef?: string; sectionVersionRef?: string }

export type ResolveTeacherTaskScopeCommand = {
  actor: { actorId: string; role: 'teacher' }
  classRef: string
  contentSelection?: TeacherTaskContentSelection
  targets: Array<{ knowledgePointRef: string; bindingRef: string }>
  idempotencyKey: string
  /** Input-only v2 fingerprint calculated by the trusted Intervention caller. */
  requestFingerprintV2: string
  context: { requestId: string; correlationId: string; occurredAt: string }
}

export type ResolvedTeacherTaskScope = {
  resolutionRef: string
  kind: 'content_only' | 'knowledge_targets'
  classRef: string
  contentSnapshot: {
    documentRef: string
    documentVersionRef: string
    outlineVersionRef?: string
    sectionVersionRef?: string
    displayTitleSnapshot: string
  }
  targets: Array<{
    knowledgePointRef: string
    knowledgePointDisplayNameSnapshot: string
    lessonRef: string
    lessonDisplayNameSnapshot: string
    bindingRef: string
    bindingVersion: number
  }>
  resolvedAt: string
  expiresAt: string
  contentHash: string
}

export type ClaimTeacherTaskScopeResolutionCommand = {
  resolutionRef: string
  idempotencyKey: string
  requestFingerprintV2: string
}

/** Server-resolved teaching scope for a single teacher-collected paper intake. */
export type ResolveTeacherPaperScopeQuery = {
  actor: { actorId: string; role: 'teacher' }
  classRef: string
  learnerRef: string
  lessonRef: string
  context: { requestId: string; correlationId: string; occurredAt: string }
}

export type ResolvedTeacherPaperScope = {
  classRef: string
  learnerRef: string
  lessonRef: string
  teachingScopeRef: string
  teachingScopeVersion: number
}

export interface ContentCatalog {
  listAvailableForLearner(query: LearnerMaterialCatalogQuery): Promise<LearnerMaterialCatalog>
  listLearnerKnowledgeScopes(query: LearnerKnowledgeScopeQuery): Promise<LearnerKnowledgeScope[]>
  listAvailable(query: ContentCatalogQuery): Promise<AvailableLearningMaterial[]>
  readOutline(query: ContentOutlineQuery): Promise<LearningMaterialOutline[]>
  readSourceAvailability(query: LearningSourceAvailabilityQuery): Promise<LearningSourceAvailability>
  readSourcePreview(query: LearningSourcePreviewQuery): Promise<LearningSourcePreview>
  openSourceFile(query: ContentSourceFileQuery): Promise<LearningSourceFile>
  listTeacherAssignableScopes(query: TeacherAssignableScopeQuery): Promise<CursorPage<TeacherAssignableScope>>
  resolveTeacherTaskScope(command: ResolveTeacherTaskScopeCommand): Promise<ResolvedTeacherTaskScope>
  claimTeacherTaskScopeResolution(command: ClaimTeacherTaskScopeResolutionCommand): Promise<ResolvedTeacherTaskScope>
  resolveTeacherPaperScope(query: ResolveTeacherPaperScopeQuery): Promise<ResolvedTeacherPaperScope>
}

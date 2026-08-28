export type AvailableLearningMaterial = {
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
}

export type ContentOutlineQuery = {
  requesterRef: string
  contentRef: string
}

export type LearningMaterialOutline = {
  documentRef: string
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

export interface ContentCatalog {
  listAvailable(query: ContentCatalogQuery): Promise<AvailableLearningMaterial[]>
  readOutline(query: ContentOutlineQuery): Promise<LearningMaterialOutline[]>
  listTeacherAssignableScopes(query: TeacherAssignableScopeQuery): Promise<CursorPage<TeacherAssignableScope>>
}

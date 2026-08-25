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

export interface ContentCatalog {
  listAvailable(query: ContentCatalogQuery): Promise<AvailableLearningMaterial[]>
  readOutline(query: ContentOutlineQuery): Promise<LearningMaterialOutline[]>
}

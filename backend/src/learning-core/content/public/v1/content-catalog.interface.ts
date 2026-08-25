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

export interface ContentCatalog {
  listAvailable(query: ContentCatalogQuery): Promise<AvailableLearningMaterial[]>
}

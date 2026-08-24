export type ContentSupplyRetrievalMode = 'semantic' | 'outline' | 'section_location'

export type ContentSourceIdentity = {
  sourceRef: string
  contentRef: string
  contentTitle: string
  documentRef: string
  revisionRef: string
  title: string
  mediaType: string
  citationLabel: string
  chapter?: string
  section?: string
  sectionCode?: string
  pageStart?: number
  pageEnd?: number
  snippet: string
}

export type ContentExcerpt = {
  excerptRef: string
  contentRef: string
  documentRef: string
  title: string
  text: string
  chapter?: string
  section?: string
  sectionCode?: string
  pageStart?: number
  pageEnd?: number
}

export type ContentSupplyRequest = {
  requesterRef: string
  contentRef: string
  query: string
  sourceRefs?: string[]
  limit?: number
}

export type ContentSupplyReady = {
  status: 'ready'
  contentRef: string
  retrievalMode: ContentSupplyRetrievalMode
  sources: ContentSourceIdentity[]
  excerpts: ContentExcerpt[]
}

export type ContentSupplyUnavailable = {
  status: 'not_ready' | 'not_accessible' | 'failed'
  contentRef: string
  code:
    | 'CONTENT_INDEX_NOT_READY'
    | 'CONTENT_ACCESS_DENIED'
    | 'CONTENT_PROCESSING_FAILED'
}

export type ContentSupplyResolution = ContentSupplyReady | ContentSupplyUnavailable

export interface ContentSupply {
  resolve(request: ContentSupplyRequest): Promise<ContentSupplyResolution>
}

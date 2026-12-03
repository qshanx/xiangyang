export type ContentSupplyRetrievalMode = 'semantic' | 'outline' | 'section_location'

export type ContentSourceIdentity = {
  sourceRef: string
  contentRef: string
  contentTitle: string
  documentRef: string
  documentVersionId?: number
  documentVersionRef?: string
  revisionRef: string
  title: string
  mediaType: string
  citationLabel: string
  chapter?: string
  section?: string
  sectionCode?: string
  pageStart?: number
  pageEnd?: number
  verifiedPdfPage?: true
  snippet: string
}

export type ContentExcerpt = {
  excerptRef: string
  contentRef: string
  documentRef: string
  documentVersionId?: number
  title: string
  text: string
  /** The retriever's ranking value. Deterministic locations can use their own scale. */
  score: number
  retrievalKind?: 'section_location' | 'figure_location' | 'article_excerpt' | 'page_evidence' | 'physical_page'
  /** Revision observed when the retriever read an original page. */
  evidenceRevisionRef?: string
  chapter?: string
  section?: string
  sectionCode?: string
  pageStart?: number
  pageEnd?: number
}

/**
 * 学习者主动选择的教材范围。
 *
 * 调用方只提供稳定引用；章节与页码、分块范围以及归属校验均由 ContentSupply
 * 在内部完成，避免各端重复理解教材存储结构。
 */
export type ContentScope = {
  documentRef: string
  chapterRef?: string
  sectionRef?: string
}

export type ContentSupplyRequest = {
  requesterRef: string
  contentRef: string
  query: string
  sourceRefs?: string[]
  scope?: ContentScope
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
    | 'CONTENT_SCOPE_INVALID'
    | 'CONTENT_PROCESSING_FAILED'
}

export type ContentSupplyResolution = ContentSupplyReady | ContentSupplyUnavailable

export interface ContentSupply {
  resolve(request: ContentSupplyRequest): Promise<ContentSupplyResolution>
}

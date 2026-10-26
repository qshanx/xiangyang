export type VersionCompletenessDto = {
  source: boolean
  contents: number
  blocks: number
  chunks: number
  outlines: number
  sections: number
}

export type VersionSummaryDto = {
  versionRef: string
  generation: number
  status: 'building' | 'ready' | 'failed'
  title: string | null
  fileName: string
  mediaType: string
  sizeBytes: number
  sourceHashSummary: string
  structureHashSummary: string | null
  createdAt: string
  readyAt: string | null
  completeness: VersionCompletenessDto
  failureCode?: string | null
  qualityReview?: {
    status: string
    modelAlias: string
    policyVersion: string
    failureCode: string | null
    lowConfidence: boolean
    reasons: string[]
  }
  retrieval?: {
    mode: 'lexical' | 'vector'
    modelAlias: string | null
    dimension: number | null
    generationRef: string | null
    generationStatus: string | null
    generationModelAlias: string | null
    generationDimension: number | null
    vectorCount: number
    chunkCount: number
  }
}

export type VersionPageDto = { items: VersionSummaryDto[]; nextCursor: string | null }

export type VersionSectionSummaryDto = {
  sectionRef: string
  title: string
  pageNumber: number | null
  sortOrder: number
  contentHashSummary: string
}

export type VersionOutlineSummaryDto = {
  outlineRef: string
  title: string
  chapterNo: number
  pageStart: number | null
  pageEnd: number | null
  sortOrder: number
  contentHashSummary: string
  completeness: { sections: number }
  sections: VersionSectionSummaryDto[]
}

export type VersionOutlinePageDto = { items: VersionOutlineSummaryDto[]; nextCursor: string | null }

export type ReadyVersionDiffDto = {
  left: { versionRef: string; title: string | null; generation: number; summary: VersionCompletenessDto & { pageStart: number | null; pageEnd: number | null; sortOrderStart: number | null; sortOrderEnd: number | null; structureHashSummary: string } }
  right: { versionRef: string; title: string | null; generation: number; summary: VersionCompletenessDto & { pageStart: number | null; pageEnd: number | null; sortOrderStart: number | null; sortOrderEnd: number | null; structureHashSummary: string } }
  changes: { title: boolean; pages: boolean; sortOrder: boolean; structureHash: boolean; completeness: boolean }
}

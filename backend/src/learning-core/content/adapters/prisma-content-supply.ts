import type { ChunkResult, RetrievalSnapshot } from '../../../rag/retrieval.service'
import type { SourceCitation } from '../../../rag/source-citation.service'
import type {
  ContentSupply,
  ContentSupplyReady,
  ContentSupplyRequest,
  ContentSupplyRetrievalMode,
  ContentScope,
} from '../public/v1'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import {
  isCanonicalContentRequesterRef,
  stableRetrievalRef,
} from '../implementation/canonical-content-supply'

const chunkSectionSelect = {
  id: true,
  documentId: true,
  chunkStartIndex: true,
  chunkEndIndex: true,
  pageStart: true,
  pageEnd: true,
  sections: { select: { id: true, pageNumber: true, sortOrder: true }, orderBy: { sortOrder: 'asc' } },
} as const

type ContentStore = {
  knowledgeBase: {
    findUnique(args: unknown): Promise<{
      id: number
      isActive: number
      parseStatus: number
      embeddingStatus: number
    } | null>
  }
  knowledgeDocument: {
    findMany(args: unknown): Promise<Array<{ id: number }>>
  }
  documentOutline?: {
    findUnique(args: unknown): Promise<ContentOutline | null>
  }
  documentSection?: {
    findUnique(args: unknown): Promise<ContentSection | null>
  }
}

type ContentOutline = {
  id: number
  documentId: number
  chunkStartIndex: number | null
  chunkEndIndex: number | null
  pageStart: number | null
  pageEnd: number | null
  sections: Array<{ id: number; pageNumber: number | null; sortOrder: number }>
}

type ContentSection = {
  id: number
  outline: ContentOutline
}

type ContentRetrievalScope = {
  documentId: number
  chunkStartIndex?: number
  chunkEndIndex?: number
  pageStart?: number
  pageEnd?: number
}

type ContentRetrieval = {
  captureReadSnapshot?(kbIds: number[], documentIds: number[]): Promise<RetrievalSnapshot | undefined>
  isDeterministicOutlineRequest?(query: string): boolean
  isDeterministicSectionLocationRequest?(query: string): boolean
  retrieve(
    query: string,
    contentIds: number[],
    limit: number,
    documentIds: number[],
    scope?: ContentRetrievalScope,
    snapshot?: RetrievalSnapshot,
  ): Promise<ChunkResult[]>
}

type ContentSupplyDependencies = {
  store: ContentStore
  canRead(requesterRef: string, contentId: number): Promise<boolean>
  isReady(contentIds: number[], snapshot?: RetrievalSnapshot): Promise<boolean>
  retrieval: ContentRetrieval
  citations: { resolve(chunks: ChunkResult[]): Promise<SourceCitation[]> }
}

export class PrismaContentSupplyAdapter implements ContentSupply {
  constructor(private readonly dependencies: ContentSupplyDependencies) {}

  async resolve(request: ContentSupplyRequest) {
    const contentId = readCanonicalNumericLearningRef(request.contentRef, 'knowledge-base')
    if (!contentId || !isCanonicalContentRequesterRef(request.requesterRef)) {
      return this.notAccessible(request.contentRef)
    }

    try {
      const content = await this.dependencies.store.knowledgeBase.findUnique({
        where: { id: contentId },
        select: { id: true, isActive: true, parseStatus: true, embeddingStatus: true },
      })
      if (!content || content.isActive !== 1) return this.notAccessible(request.contentRef)
      if (!(await this.dependencies.canRead(request.requesterRef, contentId))) {
        return this.notAccessible(request.contentRef)
      }
      if (content.parseStatus === 3 || content.embeddingStatus === 3) {
        return {
          status: 'failed' as const,
          contentRef: request.contentRef,
          code: 'CONTENT_PROCESSING_FAILED' as const,
        }
      }

      const retrievalMode = this.readRetrievalMode(request.query)
      const scope = await this.resolveScope(request.scope)
      if (request.scope && !scope) return this.invalidScope(request.contentRef)
      const requestedDocumentIds = (request.sourceRefs || [])
        .map(ref => readCanonicalNumericLearningRef(ref, 'document'))
        .filter((id): id is number => Boolean(id))
      const documentIdsInScope = scope ? [scope.documentId] : requestedDocumentIds
      const hasRequestedScope = Boolean(request.sourceRefs?.length) || Boolean(scope)
      const documents = await this.dependencies.store.knowledgeDocument.findMany({
        where: {
          knowledgeBaseId: contentId,
          qualityStatus: { not: 3 },
          ...(hasRequestedScope ? { id: { in: documentIdsInScope } } : {}),
        },
        select: { id: true },
      })
      const documentIds = documents.map(document => document.id)
      if (scope && documentIds.length === 0) return this.invalidScope(request.contentRef)
      const snapshot = documentIds.length ? await this.dependencies.retrieval.captureReadSnapshot?.([contentId], documentIds) : undefined
      if (retrievalMode === 'semantic' && !(await this.dependencies.isReady([contentId], snapshot))) {
        return { status: 'not_ready' as const, contentRef: request.contentRef, code: 'CONTENT_INDEX_NOT_READY' as const }
      }
      const chunks = documentIds.length === 0
        ? []
        : snapshot ? await this.dependencies.retrieval.retrieve(request.query, [contentId], request.limit ?? 8, documentIds, scope ?? undefined, snapshot)
        : scope
          ? await this.dependencies.retrieval.retrieve(
              request.query,
              [contentId],
              request.limit ?? 8,
              documentIds,
              scope,
            )
          : await this.dependencies.retrieval.retrieve(
              request.query,
              [contentId],
              request.limit ?? 8,
              documentIds,
            )
      const citations = await this.dependencies.citations.resolve(chunks)
      return this.toReady(request.contentRef, retrievalMode, chunks, citations)
    } catch {
      return {
        status: 'failed' as const,
        contentRef: request.contentRef,
        code: 'CONTENT_PROCESSING_FAILED' as const,
      }
    }
  }

  private toReady(
    contentRef: string,
    retrievalMode: ContentSupplyRetrievalMode,
    chunks: ChunkResult[],
    citations: SourceCitation[],
  ): ContentSupplyReady {
    const sourceRefs = citations.map(citation => (
      stableRetrievalRef(citation.chunkId, citation.documentId)
    ))
    const excerptRefs = chunks.map(chunk => (
      stableRetrievalRef(chunk.chunkId, chunk.documentId)
    ))
    if (sourceRefs.some(ref => ref === null) || excerptRefs.some(ref => ref === null)) {
      throw new Error('invalid_content_supply_reference')
    }
    return {
      status: 'ready',
      contentRef,
      retrievalMode,
      sources: citations.map((citation, index) => ({
        sourceRef: sourceRefs[index]!,
        contentRef,
        contentTitle: citation.knowledgeBaseName,
        documentRef: `document:${citation.documentId}`,
        ...(citation.documentVersionId ? { documentVersionId: citation.documentVersionId } : {}),
        ...(citation.documentVersionRef ? { documentVersionRef: citation.documentVersionRef } : {}),
        revisionRef: `sha256:${citation.fileHash}`,
        title: citation.documentName,
        mediaType: citation.fileType,
        citationLabel: citation.citationLabel,
        ...(citation.chapter ? { chapter: citation.chapter } : {}),
        ...(citation.section ? { section: citation.section } : {}),
        ...(citation.sectionCode ? { sectionCode: citation.sectionCode } : {}),
        ...(citation.pageStart !== undefined ? { pageStart: citation.pageStart } : {}),
        ...(citation.pageEnd !== undefined ? { pageEnd: citation.pageEnd } : {}),
        ...(citation.verifiedPdfPage ? { verifiedPdfPage: citation.verifiedPdfPage } : {}),
        snippet: citation.snippet,
      })),
      excerpts: chunks.map((chunk, index) => ({
        excerptRef: excerptRefs[index]!,
        contentRef,
        documentRef: `document:${chunk.documentId}`,
        ...(chunk.documentVersionId !== undefined ? { documentVersionId: chunk.documentVersionId } : {}),
        title: chunk.fileName,
        text: chunk.content,
        score: chunk.score,
        ...(chunk.retrievalKind ? { retrievalKind: chunk.retrievalKind } : {}),
        ...(chunk.evidenceFileHash ? { evidenceRevisionRef: `sha256:${chunk.evidenceFileHash}` } : {}),
        ...(chunk.chapterPath ? { chapter: chunk.chapterPath } : {}),
        ...(chunk.sectionPath ? { section: chunk.sectionPath } : {}),
        ...(chunk.sectionCode ? { sectionCode: chunk.sectionCode } : {}),
        ...(chunk.pageStart !== undefined ? { pageStart: chunk.pageStart } : {}),
        ...(chunk.pageEnd !== undefined ? { pageEnd: chunk.pageEnd } : {}),
      })),
    }
  }

  private readRetrievalMode(query: string): ContentSupplyRetrievalMode {
    if (this.dependencies.retrieval.isDeterministicSectionLocationRequest?.(query)) {
      return 'section_location'
    }
    if (this.dependencies.retrieval.isDeterministicOutlineRequest?.(query)) return 'outline'
    return 'semantic'
  }

  private notAccessible(contentRef: string) {
    return {
      status: 'not_accessible' as const,
      contentRef,
      code: 'CONTENT_ACCESS_DENIED' as const,
    }
  }

  private invalidScope(contentRef: string) {
    return {
      status: 'failed' as const,
      contentRef,
      code: 'CONTENT_SCOPE_INVALID' as const,
    }
  }

  private async resolveScope(scope: ContentScope | undefined): Promise<ContentRetrievalScope | null> {
    if (!scope) return null
    const documentId = readCanonicalNumericLearningRef(scope.documentRef, 'document')
    if (documentId === null) return null
    if (!scope.chapterRef && !scope.sectionRef) return { documentId }

    let outline: ContentOutline | null = null
    if (scope.chapterRef) {
      if (!this.dependencies.store.documentOutline) return null
      const chapterId = readCanonicalNumericLearningRef(scope.chapterRef, 'document-outline')
      if (chapterId === null) return null
      outline = await this.dependencies.store.documentOutline.findUnique({
        where: { id: chapterId },
        select: chunkSectionSelect,
      })
      if (!outline || outline.documentId !== documentId) return null
    }

    if (scope.sectionRef) {
      if (!this.dependencies.store.documentSection) return null
      const sectionId = readCanonicalNumericLearningRef(scope.sectionRef, 'document-section')
      if (sectionId === null) return null
      const section = await this.dependencies.store.documentSection.findUnique({
        where: { id: sectionId },
        select: {
          id: true,
          outline: {
            select: chunkSectionSelect,
          },
        },
      })
      if (!section || section.outline.documentId !== documentId
        || (outline && outline.id !== section.outline.id)) return null
      outline = section.outline
      const index = outline.sections.findIndex(item => item.id === section.id)
      const current = index < 0 ? undefined : outline.sections[index]
      const next = index < 0 ? undefined : outline.sections[index + 1]
      if (!current?.pageNumber) return null
      const pageEnd = next?.pageNumber
        ? next.pageNumber - 1
        : outline.pageEnd ?? current.pageNumber
      if (pageEnd < current.pageNumber) return null
      return {
        documentId,
        ...(this.readChunkRange(outline)),
        pageStart: current.pageNumber,
        pageEnd,
      }
    }

    if (!outline) return null
    const range = this.readChunkRange(outline)
    if (!range && (!outline.pageStart || !outline.pageEnd)) return null
    return {
      documentId,
      ...(range || {}),
      ...(outline.pageStart ? { pageStart: outline.pageStart } : {}),
      ...(outline.pageEnd ? { pageEnd: outline.pageEnd } : {}),
    }
  }

  private readChunkRange(outline: ContentOutline): Pick<ContentRetrievalScope, 'chunkStartIndex' | 'chunkEndIndex'> | null {
    if (!Number.isInteger(outline.chunkStartIndex)
      || !Number.isInteger(outline.chunkEndIndex)
      || Number(outline.chunkEndIndex) < Number(outline.chunkStartIndex)) return null
    return {
      chunkStartIndex: Number(outline.chunkStartIndex),
      chunkEndIndex: Number(outline.chunkEndIndex),
    }
  }

}

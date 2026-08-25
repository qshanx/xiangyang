import type { ChunkResult } from '../../../rag/retrieval.service'
import type { SourceCitation } from '../../../rag/source-citation.service'
import type {
  ContentSupply,
  ContentSupplyReady,
  ContentSupplyRequest,
  ContentSupplyRetrievalMode,
} from '../public/v1'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import {
  isCanonicalContentRequesterRef,
  stableRetrievalRef,
} from '../implementation/canonical-content-supply'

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
}

type ContentRetrieval = {
  isDeterministicOutlineRequest?(query: string): boolean
  isDeterministicSectionLocationRequest?(query: string): boolean
  retrieve(query: string, contentIds: number[], limit: number, documentIds: number[]): Promise<ChunkResult[]>
}

type ContentSupplyDependencies = {
  store: ContentStore
  canRead(requesterRef: string, contentId: number): Promise<boolean>
  isReady(contentIds: number[]): Promise<boolean>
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
      if (retrievalMode === 'semantic'
        && !(await this.dependencies.isReady([contentId]))) {
        return {
          status: 'not_ready' as const,
          contentRef: request.contentRef,
          code: 'CONTENT_INDEX_NOT_READY' as const,
        }
      }

      const requestedDocumentIds = (request.sourceRefs || [])
        .map(ref => readCanonicalNumericLearningRef(ref, 'document'))
        .filter((id): id is number => Boolean(id))
      const hasRequestedScope = Boolean(request.sourceRefs?.length)
      const documents = await this.dependencies.store.knowledgeDocument.findMany({
        where: {
          knowledgeBaseId: contentId,
          qualityStatus: { not: 3 },
          ...(hasRequestedScope ? { id: { in: requestedDocumentIds } } : {}),
        },
        select: { id: true },
      })
      const documentIds = documents.map(document => document.id)
      const chunks = documentIds.length > 0
        ? await this.dependencies.retrieval.retrieve(
            request.query,
            [contentId],
            request.limit ?? 8,
            documentIds,
          )
        : []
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
        revisionRef: `sha256:${citation.fileHash}`,
        title: citation.documentName,
        mediaType: citation.fileType,
        citationLabel: citation.citationLabel,
        ...(citation.chapter ? { chapter: citation.chapter } : {}),
        ...(citation.section ? { section: citation.section } : {}),
        ...(citation.sectionCode ? { sectionCode: citation.sectionCode } : {}),
        ...(citation.pageStart !== undefined ? { pageStart: citation.pageStart } : {}),
        ...(citation.pageEnd !== undefined ? { pageEnd: citation.pageEnd } : {}),
        snippet: citation.snippet,
      })),
      excerpts: chunks.map((chunk, index) => ({
        excerptRef: excerptRefs[index]!,
        contentRef,
        documentRef: `document:${chunk.documentId}`,
        title: chunk.fileName,
        text: chunk.content,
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

}

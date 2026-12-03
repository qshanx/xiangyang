import type { ChunkResult } from '../../../rag/retrieval.service'
import type { SourceCitation } from '../../../rag/source-citation.service'
import type { ContentSupplyReady } from '../../content/public/v1'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'

/** Maps the public content seam back to the temporary V1/V2 tutor adapters. */
export function toLegacyContentChunks(content: ContentSupplyReady): ChunkResult[] {
  const knowledgeBaseId = readRef(content.contentRef, 'knowledge-base')
  return content.excerpts.map(excerpt => {
    const documentId = readRef(excerpt.documentRef, 'document')
    const retrievalKind = excerpt.retrievalKind ?? (content.retrievalMode === 'section_location' ? 'section_location' : undefined)
    return {
      chunkId: readRetrievalRef(excerpt.excerptRef, documentId),
      documentId,
      ...(excerpt.documentVersionId !== undefined ? { documentVersionId: excerpt.documentVersionId } : {}),
      fileName: excerpt.title,
      content: excerpt.text,
      score: excerpt.score,
      knowledgeBaseId,
      ...(excerpt.chapter ? { chapterPath: excerpt.chapter } : {}),
      ...(excerpt.section ? { sectionPath: excerpt.section } : {}),
      ...(excerpt.sectionCode ? { sectionCode: excerpt.sectionCode } : {}),
      ...(excerpt.pageStart !== undefined ? { pageStart: excerpt.pageStart } : {}),
      ...(excerpt.pageEnd !== undefined ? { pageEnd: excerpt.pageEnd } : {}),
      ...(retrievalKind ? { retrievalKind } : {}),
      ...(excerpt.evidenceRevisionRef ? { evidenceFileHash: excerpt.evidenceRevisionRef.replace(/^sha256:/, '') } : {}),
    }
  })
}

export function toLegacyContentSources(content: ContentSupplyReady): SourceCitation[] {
  return content.sources.map(source => {
    const documentId = readRef(source.documentRef, 'document')
    return {
      citationLabel: source.citationLabel,
      knowledgeBaseId: readRef(source.contentRef, 'knowledge-base'),
      knowledgeBaseName: source.contentTitle,
      documentId,
      chunkId: readRetrievalRef(source.sourceRef, documentId),
      ...(source.documentVersionId ? { documentVersionId: source.documentVersionId } : {}),
      ...(source.documentVersionRef ? { documentVersionRef: source.documentVersionRef } : {}),
      documentName: source.title,
      fileType: source.mediaType,
      fileHash: source.revisionRef.replace(/^sha256:/, ''),
      ...(source.chapter ? { chapter: source.chapter } : {}),
      ...(source.section ? { section: source.section } : {}),
      ...(source.sectionCode ? { sectionCode: source.sectionCode } : {}),
      ...(source.pageStart !== undefined ? { pageStart: source.pageStart } : {}),
      ...(source.pageEnd !== undefined ? { pageEnd: source.pageEnd } : {}),
      ...(source.verifiedPdfPage ? { verifiedPdfPage: source.verifiedPdfPage } : {}),
      snippet: source.snippet,
    }
  })
}

export function filterLegacyContentSources(
  sources: SourceCitation[],
  chunks: ChunkResult[],
): SourceCitation[] {
  return sources.filter(source => chunks.some(chunk => {
    if (source.knowledgeBaseId !== chunk.knowledgeBaseId || source.documentId !== chunk.documentId
      || source.documentVersionId !== chunk.documentVersionId || source.chunkId !== chunk.chunkId) return false
    // Original pages share a document-level reference, even when a turn keeps only one of them.
    if (source.verifiedPdfPage || chunk.retrievalKind === 'page_evidence') {
      return source.verifiedPdfPage === true && chunk.retrievalKind === 'page_evidence'
        && source.fileHash === chunk.evidenceFileHash && source.pageStart === chunk.pageStart && source.pageEnd === chunk.pageEnd
    }
    return true
  }))
}

function readRef(ref: string, prefix: string): number {
  const value = readCanonicalNumericLearningRef(ref, prefix)
  if (value === null) throw new Error(`invalid_${prefix}_reference`)
  return value
}

function readRetrievalRef(ref: string, documentId: number): number {
  if (ref.startsWith('chunk:')) return readRef(ref, 'chunk')
  if (readRef(ref, 'document') === documentId) return 0
  throw new Error('invalid_retrieval_reference')
}

import type { ChunkResult } from '../rag/retrieval.service'
import type { SourceCitation } from '../rag/source-citation.service'
import type { ContentSupplyReady } from '../learning-core/public/v1'

export function toLegacyContentChunks(content: ContentSupplyReady): ChunkResult[] {
  const knowledgeBaseId = readRef(content.contentRef, 'knowledge-base')
  return content.excerpts.map(excerpt => ({
    chunkId: readRef(excerpt.excerptRef, 'chunk'),
    documentId: readRef(excerpt.documentRef, 'document'),
    fileName: excerpt.title,
    content: excerpt.text,
    score: 1,
    knowledgeBaseId,
    ...(excerpt.chapter ? { chapterPath: excerpt.chapter } : {}),
    ...(excerpt.section ? { sectionPath: excerpt.section } : {}),
    ...(excerpt.sectionCode ? { sectionCode: excerpt.sectionCode } : {}),
    ...(excerpt.pageStart !== undefined ? { pageStart: excerpt.pageStart } : {}),
    ...(excerpt.pageEnd !== undefined ? { pageEnd: excerpt.pageEnd } : {}),
    ...(content.retrievalMode === 'section_location'
      ? { retrievalKind: 'section_location' as const }
      : {}),
  }))
}

export function toLegacyContentSources(content: ContentSupplyReady): SourceCitation[] {
  return content.sources.map(source => ({
    citationLabel: source.citationLabel,
    knowledgeBaseId: readRef(source.contentRef, 'knowledge-base'),
    knowledgeBaseName: source.contentTitle,
    documentId: readRef(source.documentRef, 'document'),
    chunkId: readRef(source.sourceRef, 'chunk'),
    documentName: source.title,
    fileType: source.mediaType,
    fileHash: source.revisionRef.replace(/^sha256:/, ''),
    ...(source.chapter ? { chapter: source.chapter } : {}),
    ...(source.section ? { section: source.section } : {}),
    ...(source.sectionCode ? { sectionCode: source.sectionCode } : {}),
    ...(source.pageStart !== undefined ? { pageStart: source.pageStart } : {}),
    ...(source.pageEnd !== undefined ? { pageEnd: source.pageEnd } : {}),
    snippet: source.snippet,
  }))
}

export function filterLegacyContentSources(
  sources: SourceCitation[],
  chunks: ChunkResult[],
): SourceCitation[] {
  const included = new Set(chunks.map(chunk => `${chunk.documentId}:${chunk.chunkId}`))
  return sources.filter(source => included.has(`${source.documentId}:${source.chunkId}`))
}

function readRef(ref: string, prefix: string): number {
  const value = Number(ref.slice(prefix.length + 1))
  if (!ref.startsWith(`${prefix}:`) || !Number.isInteger(value) || value <= 0) {
    throw new Error(`invalid_${prefix}_reference`)
  }
  return value
}

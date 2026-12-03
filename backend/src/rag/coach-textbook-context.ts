import type { ChunkResult, RetrievalSnapshot } from './retrieval.service'
import type { SourceCitation } from './source-citation.service'

export type TextbookReadMode = 'legacy' | 'versioned' | 'mixed' | 'unknown' | 'none'
type ReadFailure = 'not_ready' | 'retrieval_failed' | 'scope_invalid' | 'access_denied'
export type TextbookRead = { mode?: TextbookReadMode; failure?: ReadFailure; missing?: boolean }
export const textbookNotReadyNotice = '这本教材还在准备中，本次回答没有引用教材。'

export function snapshotReadMode(snapshot: RetrievalSnapshot | undefined): TextbookReadMode {
  if (!snapshot) return 'legacy'
  const modes = new Set([...snapshot.values()].map(item => item.versionId === null ? 'legacy' : 'versioned'))
  return modes.size > 1 ? 'mixed' : modes.values().next().value ?? 'unknown'
}

export type TextbookObservation = {
  mode: TextbookReadMode
  attempts: number
  candidateCount: number | null
  resolvedSourceCount: number | null
  verifiedPageCount: number | null
  topScore: number | null
  /** Ordered result identities from the latest completed read, before answer citation selection. */
  lastCandidates?: { kbId: number; documentId: number; versionId: number | null; chunkId: number; pageStart: number | null; pageEnd: number | null }[]
  failure?: ReadFailure
}

function total(left: number | null, right: number | null) {
  return right === null ? left : (left ?? 0) + right
}

/** One authorized turn. Only numeric observations and controlled codes cross the persistence boundary. */
export class CoachTextbookContext {
  readonly observation: TextbookObservation

  constructor(readonly kbIds: number[], saved?: TextbookObservation) {
    this.observation = saved ? { ...saved } : {
      mode: kbIds.length ? 'unknown' : 'none', attempts: 0, candidateCount: null,
      resolvedSourceCount: null, verifiedPageCount: null, topScore: null,
    }
  }

  async resolve<T extends { chunks: ChunkResult[]; textbookRead?: TextbookRead }>(read: () => Promise<T>): Promise<T> {
    let result: T
    try { result = await read() }
    catch (error) {
      this.observe([], { failure: 'retrieval_failed' })
      throw error
    }
    this.observe(result.chunks, result.textbookRead)
    return result
  }

  observe(chunks: readonly ChunkResult[], read: TextbookRead = {}) {
    const data = this.observation
    const hits = read.missing ? [] : chunks
    const versions = new Set(hits.map(chunk => chunk.documentVersionId === undefined ? 'legacy' : 'versioned'))
    const scores = hits.filter(chunk => chunk.retrievalKind !== 'physical_page').map(chunk => chunk.score).filter(Number.isFinite)
    const physicalPages = hits.filter(chunk => chunk.retrievalKind === 'physical_page')
    const lastCandidates = hits.filter(chunk => this.kbIds.includes(chunk.knowledgeBaseId)
      && Number.isSafeInteger(chunk.documentId) && chunk.documentId > 0
      && Number.isSafeInteger(chunk.chunkId) && chunk.chunkId >= 0).slice(0, 5)
      .map(chunk => ({ kbId: chunk.knowledgeBaseId, documentId: chunk.documentId, versionId: chunk.documentVersionId ?? null,
        chunkId: chunk.chunkId, pageStart: chunk.pageStart ?? null, pageEnd: chunk.pageEnd ?? null }))
    this.join({
      mode: read.mode ?? (versions.size > 1 ? 'mixed' : versions.values().next().value ?? 'unknown'),
      attempts: 1, candidateCount: read.failure ? null : hits.length, resolvedSourceCount: null,
      verifiedPageCount: physicalPages.length ? new Set(physicalPages.map(chunk => `${chunk.documentId}:${chunk.documentVersionId}:${chunk.pageStart}`)).size : null,
      topScore: scores.length ? Math.max(...scores) : null,
      ...(lastCandidates.length ? { lastCandidates } : {}),
    })
    if (read.failure) data.failure = read.failure
    else delete data.failure
  }

  join(observed: TextbookObservation) {
    const data = this.observation
    if (observed.mode !== 'unknown' && observed.mode !== 'none') {
      data.mode = data.mode === 'unknown' || data.mode === observed.mode ? observed.mode : 'mixed'
    }
    data.attempts += observed.attempts
    if (observed.attempts > 0) {
      if (observed.lastCandidates?.length) data.lastCandidates = observed.lastCandidates
      else delete data.lastCandidates
    }
    data.candidateCount = total(data.candidateCount, observed.candidateCount)
    data.resolvedSourceCount = total(data.resolvedSourceCount, observed.resolvedSourceCount)
    data.verifiedPageCount = total(data.verifiedPageCount, observed.verifiedPageCount)
    if (observed.topScore !== null) data.topScore = Math.max(data.topScore ?? observed.topScore, observed.topScore)
    if (observed.failure) data.failure = observed.failure
    else if (observed.candidateCount !== null) delete data.failure
  }

  sources(candidates: readonly SourceCitation[]) {
    this.observation.resolvedSourceCount = candidates.length
    const verified = candidates.filter(source => source.verifiedPdfPage)
    if (verified.length) this.pages(verified)
  }

  /** Called only after the existing original-page verifier has returned. */
  pages(sources: readonly SourceCitation[]) {
    this.observation.verifiedPageCount = new Set(sources.flatMap(source =>
      source.pageStart && source.pageStart === source.pageEnd
        ? [`${source.documentId}:${source.documentVersionId ?? ''}:${source.fileHash}:${source.pageStart}`] : [])).size
  }

  finish(sources: readonly SourceCitation[], interrupted?: 'answer_failed' | 'answer_stopped') {
    const { failure, ...observed } = this.observation
    let reason: string | null = null
    if (!sources.length) {
      if (failure) reason = failure
      else if (!this.kbIds.length) reason = 'not_selected'
      else if (observed.candidateCount === 0 && !observed.resolvedSourceCount) reason = 'no_relevant_content'
      else if (observed.verifiedPageCount === 0) reason = 'original_page_unverified'
      else if (interrupted) reason = interrupted
      else if (observed.resolvedSourceCount || observed.verifiedPageCount) reason = 'sources_filtered'
      else if (observed.candidateCount) reason = 'sources_unresolved'
      else reason = 'not_requested'
    }
    return { version: 1, kbIds: this.kbIds, ...observed, sourceCount: sources.length, reason }
  }
}

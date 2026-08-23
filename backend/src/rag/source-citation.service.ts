import { Inject, Injectable } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { ChunkResult } from './retrieval.service'

export interface SourceCitation {
  citationLabel: string
  knowledgeBaseId: number
  knowledgeBaseName: string
  documentId: number
  chunkId: number
  documentName: string
  fileType: string
  fileHash: string
  chapter?: string
  pageStart?: number
  pageEnd?: number
  snippet: string
}

@Injectable()
export class SourceCitationService {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  async resolve(results: ChunkResult[]): Promise<SourceCitation[]> {
    if (results.length === 0) return []
    const chunkIds = [...new Set(results.map(result => result.chunkId).filter(id => id > 0))]
    const documentIds = [...new Set(results.map(result => result.documentId))]
    const outlineDocumentIds = [...new Set(results.filter(result => result.chunkId <= 0).map(result => result.documentId))]

    const [chunks, fallbackDocuments, outlines, outlineContents] = await Promise.all([
      this.prisma.knowledgeChunk.findMany({
        where: { id: { in: chunkIds } },
        include: {
          document: {
            include: { knowledgeBase: { select: { id: true, name: true } } },
          },
        },
      }),
      this.prisma.knowledgeDocument.findMany({
        where: { id: { in: documentIds } },
        include: { knowledgeBase: { select: { id: true, name: true } } },
      }),
      this.prisma.documentOutline.findMany({
        where: { documentId: { in: documentIds } },
        orderBy: [{ documentId: 'asc' }, { sortOrder: 'asc' }],
      }),
      outlineDocumentIds.length > 0 && this.prisma.documentContent?.findMany
        ? this.prisma.documentContent.findMany({
          where: { documentId: { in: outlineDocumentIds }, pageNumber: { not: null } },
          select: { documentId: true, pageNumber: true, content: true },
          orderBy: [{ documentId: 'asc' }, { pageNumber: 'asc' }],
        })
        : Promise.resolve([]),
    ])

    const blockFilters = chunks.flatMap(chunk => {
      const indices = this.readBlockIndices(chunk.blockIdRange)
      return indices.length > 0 ? [{ documentId: chunk.documentId, blockIndex: { in: indices } }] : []
    })
    const blocks = blockFilters.length > 0
      ? await this.prisma.documentBlock.findMany({
        where: { OR: blockFilters },
        select: { documentId: true, blockIndex: true, content: true, source: true },
        orderBy: [{ documentId: 'asc' }, { blockIndex: 'asc' }],
      })
      : []

    const chunkMap = new Map(chunks.map(chunk => [chunk.id, chunk]))
    const documentMap = new Map(fallbackDocuments.map(document => [document.id, document]))
    const blocksByDocument = this.groupBy(blocks, block => block.documentId)
    const outlinesByDocument = this.groupBy(outlines, outline => outline.documentId)
    const outlineContentsByDocument = this.groupBy(outlineContents, content => content.documentId)

    const citations: SourceCitation[] = []
    for (const result of results) {
      const chunk: any = chunkMap.get(result.chunkId)
      const document: any = chunk?.document || documentMap.get(result.documentId)
      if (!document) continue

      const blockIndices = this.readBlockIndices(chunk?.blockIdRange)
      const matchedBlocks = (blocksByDocument.get(result.documentId) || [])
        .filter((block: any) => blockIndices.includes(block.blockIndex))
      const blockPages = matchedBlocks
        .map((block: any) => this.readPageNumber(block.source))
        .filter((page): page is number => page !== undefined)
      const metadataPage = this.readPageNumber(chunk?.metadata)
      const pages = blockPages.length > 0 ? blockPages : (metadataPage ? [metadataPage] : [])
      let pageStart = pages.length > 0 ? Math.min(...pages) : undefined
      let pageEnd = pages.length > 0 ? Math.max(...pages) : undefined
      const documentOutlines = outlinesByDocument.get(result.documentId) || []
      const isOutlineResult = !chunk && result.chunkId <= 0 && documentOutlines.length > 0
      if (isOutlineResult) {
        const outlineStarts = documentOutlines.map((item: any) => item.pageStart).filter((page: unknown): page is number => Number.isInteger(page))
        const outlineEnds = documentOutlines.map((item: any) => item.pageEnd).filter((page: unknown): page is number => Number.isInteger(page))
        const firstChapterPage = outlineStarts.length > 0 ? Math.min(...outlineStarts) : undefined
        const tocPages = (outlineContentsByDocument.get(result.documentId) || [])
          .filter((content: any) => content.pageNumber && (!firstChapterPage || content.pageNumber < firstChapterPage))
          .filter((content: any) => /目录/.test(content.content) || (content.content.match(/第[一二三四五六七八九十\d]+章/g) || []).length >= 2)
          .map((content: any) => content.pageNumber as number)
        pageStart = tocPages.length > 0 ? Math.min(...tocPages) : firstChapterPage
        pageEnd = tocPages.length > 0
          ? Math.max(...tocPages)
          : (outlineEnds.length > 0 ? Math.max(...outlineEnds) : pageStart)
      }
      const outline = this.findOutline(documentOutlines, chunk?.chunkIndex, pageStart)
      const chapter = isOutlineResult
        ? '教材目录与章节结构'
        : (outline ? `${outline.chapterLabel} ${outline.chapterTitle}`.trim() : undefined)
      const snippet = this.buildSnippet(matchedBlocks, chunk?.content || result.content)

      citations.push({
        citationLabel: `S${citations.length + 1}`,
        knowledgeBaseId: document.knowledgeBaseId,
        knowledgeBaseName: document.knowledgeBase.name,
        documentId: document.id,
        chunkId: result.chunkId,
        documentName: document.fileName,
        fileType: document.fileType,
        fileHash: document.fileHash,
        ...(chapter ? { chapter } : {}),
        ...(pageStart !== undefined ? { pageStart } : {}),
        ...(pageEnd !== undefined ? { pageEnd } : {}),
        snippet,
      })
    }
    return citations
  }

  selectForAnswer(answer: string, sources: SourceCitation[]): SourceCitation[] {
    const labels = new Set<string>()
    for (const match of answer.matchAll(/\[S(\d+)\]/gi)) labels.add(`S${Number(match[1])}`)
    if (labels.size === 0) return []
    return sources.filter(source => labels.has(source.citationLabel))
  }

  private findOutline(outlines: any[], chunkIndex?: number, page?: number): any | undefined {
    if (page !== undefined) {
      const byPage = outlines.find(outline =>
        outline.pageStart !== null && outline.pageEnd !== null &&
        page >= outline.pageStart && page <= outline.pageEnd,
      )
      if (byPage) return byPage
    }
    if (chunkIndex !== undefined) {
      const byChunk = outlines.find(outline =>
        outline.chunkStartIndex !== null && outline.chunkEndIndex !== null &&
        chunkIndex >= outline.chunkStartIndex && chunkIndex <= outline.chunkEndIndex,
      )
      if (byChunk) return byChunk
    }
    return undefined
  }

  private buildSnippet(blocks: any[], fallback: string): string {
    const text = blocks.length > 0 ? blocks.map(block => block.content).join('\n') : fallback
    return text.length > 300 ? `${text.slice(0, 300)}…` : text
  }

  private readBlockIndices(value: any): number[] {
    return Array.isArray(value?.blockIndices)
      ? value.blockIndices.filter((index: unknown) => Number.isInteger(index))
      : []
  }

  private readPageNumber(value: any): number | undefined {
    const page = value?.pageNumber ?? value?.page ?? value?.pageNum
    return Number.isInteger(page) && page > 0 ? page : undefined
  }

  private groupBy<T, K>(items: T[], keyOf: (item: T) => K): Map<K, T[]> {
    const grouped = new Map<K, T[]>()
    for (const item of items) {
      const key = keyOf(item)
      grouped.set(key, [...(grouped.get(key) || []), item])
    }
    return grouped
  }
}

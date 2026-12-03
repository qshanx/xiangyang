import { BadRequestException, ConflictException } from '@nestjs/common'
import type { OutlineEntry } from '../outline/outline.service'
import { numberedTextbookHeading } from '../outline/numbered-textbook-heading'

export const TEXTBOOK_PDF_PARSER = 'textbook-pdf-pages/v1'
export type PdfTocEntry = { page: number; title: string; children?: PdfTocEntry[] }
export type TextbookPdfStage = 'uploaded' | 'parsed' | 'chunked' | 'embedded' | 'verified' | 'published'
export type TextbookPdfCompileOptions = { toc?: PdfTocEntry[]; onStage?: (stage: TextbookPdfStage) => Promise<void> }
export const pdfRootSelection = {
  id: true, totalChunks: true, currentReadyVersion: { select: { parserVersion: true } },
  _count: { select: { chunks: true, blocks: true, contents: true, outlines: true } },
} as const

/** Existing reviewed and legacy material is promoted only by its own audited migration. */
export function assertWritablePdfRoot(root: { currentReadyVersion: { parserVersion: string | null } | null; totalChunks: number; _count: Record<string, number> }) {
  if (root.currentReadyVersion) {
    if (root.currentReadyVersion.parserVersion !== TEXTBOOK_PDF_PARSER) throw new ConflictException('EXISTING_READY_VERSION_PROTECTED')
  } else if (root.totalChunks || Object.values(root._count).some(count => count > 0)) throw new ConflictException('PDF_LEGACY_IMPORT_REQUIRES_AUDIT')
}

/** A TOC is navigation metadata. It never supplies source text for a PDF page. */
export function validatePdfToc(value: unknown, pageCount = Number.MAX_SAFE_INTEGER): PdfTocEntry[] {
  if (!Array.isArray(value)) throw new BadRequestException('PDF_TOC_INVALID')
  let total = 0
  function items(entries: unknown[], depth: number, firstPage: number, lastPage: number): PdfTocEntry[] {
    let previous = firstPage
    return entries.map((entry: any, index) => {
      if (++total > 2000 || depth > 12 || !entry || typeof entry.title !== 'string' || !entry.title.trim()
        || entry.title.length > 200 || !Number.isSafeInteger(entry.page) || entry.page < previous || entry.page > lastPage
        || (entry.children !== undefined && !Array.isArray(entry.children))) throw new BadRequestException('PDF_TOC_INVALID')
      previous = entry.page
      const next = entries[index + 1] as PdfTocEntry | undefined
      return { page: entry.page, title: entry.title.trim(), ...(entry.children?.length
        ? { children: items(entry.children, depth + 1, entry.page, Math.min(lastPage, next?.page ?? lastPage)) } : {}) }
    })
  }
  return items(value, 0, 1, pageCount)
}

export function pdfOutlines(entries: PdfTocEntry[], pageCount: number): OutlineEntry[] {
  return entries.map((chapter, index) => {
    const pageEnd = Math.max(chapter.page, (entries[index + 1]?.page ?? pageCount + 1) - 1)
    const sections: OutlineEntry['sections'] = []
    function addChildren(children: PdfTocEntry[], parents: string[]) {
      for (const child of children) {
        const title = [...parents, child.title]
        sections.push({ sectionNo: String(sections.length + 1), sectionTitle: title.join(' / '), pageNumber: child.page })
        if (child.children) addChildren(child.children, title)
      }
    }
    if (chapter.children) addChildren(chapter.children, [])
    const heading = numberedTextbookHeading(chapter.title)
    return { chapterNo: index + 1, chapterLabel: heading?.label ?? chapter.title, chapterTitle: heading?.title || chapter.title,
      pageStart: chapter.page, pageEnd, sourceText: chapter.title, confidence: 'high', sections }
  })
}

export function samplePhysicalPages(pageNumbers: number[]): number[] {
  const pages = [...new Set(pageNumbers)].sort((a, b) => a - b)
  if (pages.length <= 9) return pages
  const middle = Math.floor((pages.length - 3) / 2)
  return [...pages.slice(0, 3), ...pages.slice(middle, middle + 3), ...pages.slice(-3)]
}

/** Check stored provenance again at promotion, including range metadata which isn't covered by a text hash. */
export function assertPhysicalPdfArtifacts(version: any, manifest: any, contents: any[], blocks: any[], chunks: any[]) {
  const proof = manifest?.physicalPdf
  if (!proof && version.parserVersion !== TEXTBOOK_PDF_PARSER) return
  const invalid = () => { throw new ConflictException('PDF_PAGE_PROVENANCE_INVALID') }
  if (version.parserVersion !== TEXTBOOK_PDF_PARSER || version.documentKind !== 'textbook' || version.retrievalMode !== 'vector'
    || proof?.parserVersion !== TEXTBOOK_PDF_PARSER || proof.sourceHash !== version.sourceFileHash
    || proof.pageCount !== contents.length || !chunks.length || blocks.length !== chunks.length) invalid()
  const original = new Map<number, string>()
  for (const row of contents) {
    if (row.pageNumber !== row.sortOrder + 1 || row.pageNumber < 1 || row.pageNumber > contents.length || original.has(row.pageNumber)) invalid()
    original.set(row.pageNumber, row.content)
  }
  const byIndex = new Map(blocks.map(block => [block.blockIndex, block]))
  const offsets = new Map<number, number>()
  const used = new Set<number>()
  for (const chunk of [...chunks].sort((a, b) => a.chunkIndex - b.chunkIndex)) {
    const indices = chunk.blockIdRange?.blockIndices
    const block = Array.isArray(indices) && indices.length === 1 ? byIndex.get(indices[0]) : undefined
    const src = block?.source
    const page = src?.pageNumber
    const start = offsets.get(page) ?? 0
    if (!block || used.has(block.blockIndex) || !original.has(page) || !chunk.content || !block.isRagEligible
      || block.content !== chunk.content || block.normalizedContent !== chunk.content
      || src.sourceHash !== proof.sourceHash || src.contentRole !== 'textbook_source'
      || !Array.isArray(src.sourcePages) || src.sourcePages.length !== 1 || src.sourcePages[0] !== page
      || src.charStart !== start || src.charEnd !== start + chunk.content.length
      || original.get(page)!.slice(start, src.charEnd) !== chunk.content || chunk.metadata?.sourceHash !== proof.sourceHash
      || chunk.metadata?.pageStart !== page || chunk.metadata?.pageEnd !== page) invalid()
    used.add(block.blockIndex)
    offsets.set(page, src.charEnd)
  }
  if ([...original].some(([page, content]) => content.length !== (offsets.get(page) ?? 0))
    || JSON.stringify(proof.checkPages) !== JSON.stringify(samplePhysicalPages([...offsets.keys()]))) invalid()
}

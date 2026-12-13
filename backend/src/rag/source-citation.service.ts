import { Inject, Injectable } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import type { BoundCoachAnswer } from './ai-coach-answer-context'
import type { ChunkResult } from './retrieval.service'
import { readBlockSourcePages, readTextbookBlockSourceMetadata } from '../blockify/blockify.types'
import { calligraphyActivity, calligraphyTopic, englishUnitExample, englishUnitHeadings, englishUnitPageNumbers, hasEnglishUnitActivity, requestedEnglishUnits } from './textbook-unit-evidence'

const pageToken = String.raw`[−-]?\d+(?:\.\d+)?`
function pdfPageRange(token: string) {
  const page = String.raw`(?:第\s*)?${token}`
  return String.raw`${page}(?:\s*(?:页\s*)?[-–—~至到]\s*${page})?`
}
const pageRange = pdfPageRange(pageToken)
const pageBounds = new RegExp(String.raw`^${pdfPageRange(`(${pageToken})`)}(?:\s*页)?$`)
const pageListSeparator = String.raw`(?:[、,]|以及|和|及|与|或)`
const pageEmphasis = String.raw`(?:\*\*|__)?`
const pdfPagePrefix = String.raw`${pageEmphasis}(?:\bPDF\s*(?:物理(?:\s*页(?:码)?)?|页码|原页)?|物理\s*页(?:码)?)${pageEmphasis}\s*[:：]?\s*${pageEmphasis}`
const pageClaimBody = String.raw`((?:${pageRange}(?:\s*页)?\s*${pageListSeparator}\s*)*${pageRange}\s*页)${pageEmphasis}((?:\s*\[S\d+\])*)`
const pdfPageClaim = new RegExp(pdfPagePrefix + pageClaimBody, 'gi')
const openingPageClaim = new RegExp(`(?:${pdfPagePrefix}|(?=第))${pageClaimBody}`, 'gi')

export interface SourceCitation {
  citationLabel: string
  knowledgeBaseId: number
  knowledgeBaseName: string
  documentId: number
  chunkId: number
  documentVersionId?: number
  documentVersionRef?: string
  documentName: string
  fileType: string
  fileHash: string
  chapter?: string
  section?: string
  sectionCode?: string
  pageStart?: number
  pageEnd?: number
  verifiedPdfPage?: true
  snippet: string
}

export function isPdfCitation(source: Pick<SourceCitation, 'fileType'>): boolean {
  return ['pdf', 'application/pdf'].includes(source.fileType?.toLowerCase())
}

function normalizeCitationLabels(text: string): string {
  return text.normalize('NFKC').replace(/[【〔]/g, '[').replace(/[】〕]/g, ']')
}

function textbookCitationText(answer: string, explanation: string): string {
  const text = explanation.replace(/[*_`]/gu, '').replace(/^[-#>\s]+/u, '')
  const opening = text.split(/[。！？!?\n；;]/u, 1)[0].trim()
  // A bare “没有” needs context. A separate topic cannot invalidate an earlier supported answer.
  const scope = /^(?:没有|没找到|没有找到|未找到|未提及)$/u.test(opening)
    ? text.split(/[。！？!?\n]\s*(?:至于|另外|另一个问题)/u, 1)[0] : opening
  const denial = /不在(?:所选|这本|这册|本册)?(?:教材|课本|本书|书)(?:的?(?:内容|范围)|中|里|内|$)/u.exec(scope)
    ?? /(?:教材|课本|本书|本册|书中)(?:的?范围)?[中里内上]?(?:并)?(?:没有|没|未)(?:提到|提及|涉及|给出|收录|出现|包含|记载|写明|提供|答案|相关(?:内容|资料|信息))/u.exec(scope)
  if (!denial) return answer
  // Only labels attached to the alternative explanation can support it. Don't
  // require a particular teaching verb or borrow labels from the next topic.
  const contrast = /^[^。！？!?\n；;]*?[，,。！？!?\n；;]\s*(?:但是?|却|不过|而是)/u
    .exec(text.slice(denial.index + denial[0].length))
  if (!contrast) return ''
  // Mask punctuation inside quotes and factorials within expressions only
  // while locating the boundary. Keep the answer and page claims unchanged.
  const quotations = /“[^“”]*”|‘[^‘’]*’|「[^「」]*」|『[^『』]*』|"[^"]*"|'[^'\n]*'/gu
  const rest = normalizeCitationLabels(contrast.input.slice(contrast[0].length))
    // Delimited math is one unit, including TeX punctuation such as \;.
    // Leave any following line break in place to separate the next topic.
    .replace(/(?:\r?\n[ \t]*)*(?:\\\[[\s\S]*?\\\]|\$\$[\s\S]*?\$\$|\\\([\s\S]*?\\\)|\$[^$\n]+\$)/gu, ' ')
    .replace(/(?<=[a-z])['’](?=[a-z])/giu, '')
    .replace(/(?<=[\da-z)\]}])!+(?=\s*[=≠≈<>≤≥+\-−*/×÷·^)\]}])/giu, ' ')
    .replace(quotations, quote => quote.replace(/[。！？!?\n；;]/gu, ' '))
  const statement = rest.split(/[。！？!?\n；;]/u, 1)[0]
  const guidance = statement.replace(quotations, '')
  if (/(?:^\s*[去到]|建议|不妨|可以|请|登录|查询|访问|查阅)[^，,。]{0,24}(?:官网|官方网站)|(?:官网|官方网站)(?:上)?(?:查|搜|核实)|网上查|上网搜/u.test(guidance)) return ''
  if (/^(?:教材|课本|本书|本册|例题|原文|文中|书中)?[中里内上]?(?:也|仍|并)?(?:没有|没|未|不能|无法)(?:直接|明确)?(?:说明|给出|提供|提到|展示|证明)/u.test(statement)) return ''
  const adjacent = /^[。！？!?\n；;](?:\s*(?:\[[^\]\n]+\]|\(S\d+\)))+(?=\s*(?:$|[。！？!?\n；;]))/iu.exec(rest.slice(statement.length))
  return statement + (adjacent?.[0] ?? '')
}

export function useSourceCardsForPdfPages(answer: string): string {
  return answer.replace(pdfPageClaim, (_claim, _pages, labels: string) => `教材原页${labels}`)
}

type OriginalPageRequest = {
  question: string
  previousQuestion?: string
  previousAnswer?: string
  previousAnswerWasUnverified?: boolean
  chunks: readonly ChunkResult[]
  candidates: readonly SourceCitation[]
  knowledgeBaseId: number
}

function triangleRuleStatement(text: string): string | undefined {
  for (const sentence of text.match(/[^。.!?！？;；]+[。.!?！？;；]?/gu) ?? []) {
    const statement = sentence.trim().replace(/\s+/gu, ' ')
    const compact = statement.normalize('NFKC').replace(/\s+/gu, '')
    if (statement.length > 300) continue
    // Require a complete, affirmative statement. A question or just one inequality is insufficient.
    const inequalities = /^(?:triangleinequalit(?:y|ies)|三角形不等式):(.+?)[.。]?$/iu.exec(compact)?.[1]
    if (inequalities) {
      const sides = inequalities.toLowerCase().split(/[,、](?:and)?/u).map(term => /^([abc])\+([abc])>([abc])$/u.exec(term))
      if (sides.length === 3 && sides.every(side => side && new Set(side.slice(1)).size === 3)
        && new Set(sides.map(side => side?.[3])).size === 3) return statement
    }
    const rule = compact.replace(/^(?:(?:由此)?(?:可知|可得|可以得到|结论|定理):?)?(?:在?三角形(?:中|的)?,?)?(?:任意|任何)?/u, '')
    if (/^两(?:条)?边(?:的?长度|长)?(?:的和|之和|和|相加|加起来)(?:都|要|应当|应|需要|需|须|必须|严格|一定)*(?:大于|超过|>)第三边(?:的长度)?[.。!;]?$/u.test(rule)) return statement
  }
}

const originalPageUnavailable = '这次未能核验支持本次请求的同版教材原页。'
function englishWords(text: string): string {
  return ` ${(text.toLowerCase().match(/[a-z]+(?:['’][a-z]+)?/g) ?? []).join(' ')} `
}

const englishDirectoryPage = /^\s*[#*]*\s*(?:\b(?:table of contents|contents)\b|目\s*录)/iu
const englishOutlineOpening = /(?:^|[?!][ \t]+)[ \t#*]*Unit\b\s*(?:[•·]\s*)?(\d{1,2})\b[ \t#*.:·–—-]*\s*/gimu
type EnglishUnitText = { chunk: ChunkResult; source: SourceCitation; outlineHeading?: string }
type EnglishUnitPage = EnglishUnitText & { source: { pageStart: number; pageEnd: number } }

function readEnglishUnitHeadings({ chunk, source, outlineHeading }: EnglishUnitText, unit: number, text = chunk.content) {
  if (outlineHeading) return { headings: [outlineHeading], matchesChapter: true }
  const headings = englishUnitHeadings(text, unit)
  const chunkChapter = englishUnitHeadings(chunk.chapterPath || '', unit)
  const chapterNames = (chunkChapter.length ? chunkChapter : englishUnitHeadings(source.chapter || '', unit)).map(englishWords)
  if (!chapterNames.length) return { headings, matchesChapter: false }
  const matches = headings.filter(heading => chapterNames.includes(englishWords(heading)))
  return { headings: matches, matchesChapter: matches.length > 0 }
}

function hasEnglishOutlineOpening(text: string, unit: number, title: string): boolean {
  const normalized = text.normalize('NFKC')
  const [marker, adjacentUnit] = normalized.matchAll(englishOutlineOpening)
  if (!marker) {
    // Some PDFs flatten the opening spread into “UNIT Title N Title N”.
    // Only recover this imprint against the unique same-version outline, never an inline mention.
    const flat = normalized.trim().replace(/\s+/gu, ' ').toLowerCase()
    const printed = title.trim().normalize('NFKC').replace(/\s+/gu, ' ').toLowerCase()
    const imprint = `unit ${printed} ${unit} ${printed} ${unit}`
    return (flat === imprint || flat.endsWith(' ' + imprint))
      && !/\bunit\s*[•·]?\s*\d+\b/iu.test(flat)
  }
  if (adjacentUnit || Number(marker[1]) !== unit) return false

  const expected = englishWords(title)
  const opening = normalized.slice(marker.index + marker[0].length)
  const matchesTitle = (heading: string) => {
    const [first, second = ''] = heading.split(/\r?\n/u, 2)
    return [first, `${first} ${second}`].some(line =>
      englishWords(line.replace(/\s+Section\s+[A-Z]\b.*$/iu, '')) === expected)
  }
  // Keep Introduction when it is the title or its first word.
  return matchesTitle(opening) || matchesTitle(opening.replace(/^Introduction\b\s+/iu, ''))
}

function supportsEnglishUnitPage(text: string, scope: string, unit: number): boolean {
  if (/目录/u.test(scope) || englishDirectoryPage.test(text)) return false
  const annotations = new Set([
    ...requestedEnglishUnits(scope),
    ...englishUnitPageNumbers(text),
  ])
  return annotations.size === 1 && annotations.has(unit)
}

@Injectable()
export class SourceCitationService {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  async resolve(results: ChunkResult[]): Promise<SourceCitation[]> {
    const groups = new Map<number | undefined, Array<{ result: ChunkResult; index: number }>>()
    results.forEach((result, index) => {
      // Negative retrieval notices describe missing evidence; only verified locations can open an original.
      if (result.chunkId < 0 && !result.retrievalKind) return
      const group = groups.get(result.documentVersionId) || []
      group.push({ result, index })
      groups.set(result.documentVersionId, group)
    })
    const resolved = new Map<number, SourceCitation>()
    for (const [documentVersionId, group] of groups) {
      const citations = await this.resolveSelected(group.map(item => item.result), documentVersionId)
      for (const citation of citations) {
        const position = Number(citation.citationLabel.slice(1)) - 1
        if (group[position]) resolved.set(group[position].index, citation)
      }
    }
    return [...resolved].sort(([left], [right]) => left - right)
      .map(([index, citation]) => ({ ...citation, citationLabel: `S${index + 1}` }))
  }

  private async resolveSelected(results: ChunkResult[], documentVersionId?: number): Promise<SourceCitation[]> {
    if (results.length === 0) return []
    const chunkIds = [...new Set(results.map(result => result.chunkId).filter(id => id > 0))]
    const documentIds = [...new Set(results.map(result => result.documentId))]
    const outlineDocumentIds = [...new Set(results.filter(result => result.chunkId <= 0 && result.retrievalKind !== 'page_evidence').map(result => result.documentId))]

    const version = documentVersionId ? await this.prisma.knowledgeDocumentVersion.findFirst({
      where: { id: documentVersionId, documentId: { in: documentIds }, status: 'ready' },
      include: { document: { include: { knowledgeBase: { select: { id: true, name: true } } } } },
    }) : null
    if (documentVersionId && !version) return []
    const versionDocument = version ? {
      ...version.document,
      fileName: version.sourceFileNameSnapshot,
      fileType: version.sourceFileType,
      fileHash: version.sourceFileHash,
    } : null
    const versionData = versionDocument ? await Promise.all([
      this.prisma.documentVersionChunk.findMany({ where: { documentVersionId, id: { in: chunkIds } } })
        .then(rows => rows.map(row => ({ ...row, documentId: version!.documentId, document: versionDocument }))),
      Promise.resolve([versionDocument]),
      this.prisma.documentOutlineVersion.findMany({ where: { documentVersionId }, orderBy: { sortOrder: 'asc' } })
        .then(rows => rows.map(row => ({ ...row, documentId: version!.documentId }))),
      outlineDocumentIds.length > 0 && this.prisma.documentVersionContent?.findMany
        ? this.prisma.documentVersionContent.findMany({
          where: { documentVersionId, pageNumber: { not: null } },
          select: { pageNumber: true, content: true }, orderBy: { pageNumber: 'asc' },
        }).then(rows => rows.map(row => ({ ...row, documentId: version!.documentId })))
        : Promise.resolve([]),
    ]) : null
    const [chunks, fallbackDocuments, outlines, outlineContents] = versionData || await Promise.all([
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
      const indices = this.readBlockIndices((chunk as any).blockIdRange)
      if (indices.length === 0) return []
      return [{
        documentId: chunk.documentId,
        blockIndex: {
          gte: Math.max(0, Math.min(...indices) - 12),
          lte: Math.max(...indices),
        },
      }]
    })
    const blocks = blockFilters.length > 0
      ? version ? await this.prisma.documentVersionBlock.findMany({
        where: { documentVersionId, OR: blockFilters.map(filter => ({ blockIndex: filter.blockIndex })) },
        select: { blockIndex: true, content: true, source: true }, orderBy: { blockIndex: 'asc' },
      }).then(rows => rows.map(row => ({ ...row, documentId: version.documentId })))
      : await this.prisma.documentBlock.findMany({
        where: { OR: blockFilters },
        select: { documentId: true, blockIndex: true, content: true, source: true },
        orderBy: [{ documentId: 'asc' }, { blockIndex: 'asc' }],
      })
      : []

    const chunkMap = new Map<number, any>(chunks.map((chunk: any) => [chunk.id, chunk] as [number, any]))
    const documentMap = new Map<number, any>(fallbackDocuments.map((document: any) => [document.id, document] as [number, any]))
    const blocksByDocument = this.groupBy(blocks, block => block.documentId)
    const outlinesByDocument = this.groupBy(outlines as any[], outline => outline.documentId)
    const outlineContentsByDocument = this.groupBy(outlineContents, content => content.documentId)

    const citations: SourceCitation[] = []
    for (const [resultIndex, result] of results.entries()) {
      const chunk: any = chunkMap.get(result.chunkId)
      if (result.chunkId > 0 && (!chunk || chunk.documentId !== result.documentId)) continue
      const document: any = chunk?.document || documentMap.get(result.documentId)
      if (!document) continue

      const pageEvidence = result.retrievalKind === 'page_evidence'
      const evidencePage = pageEvidence ? this.readPositiveInteger(result.pageStart) : undefined
      if (pageEvidence && (!evidencePage || evidencePage !== result.pageEnd || result.knowledgeBaseId !== document.knowledgeBaseId
        || !result.evidenceFileHash || result.evidenceFileHash !== document.fileHash
        || !isPdfCitation(document) || !result.content.trim())) continue

      const blockIndices = this.readBlockIndices(chunk?.blockIdRange)
      const matchedBlocks = (blocksByDocument.get(result.documentId) || [])
        .filter((block: any) => blockIndices.includes(block.blockIndex))
      const blockPages = matchedBlocks
        .flatMap((block: any) => {
          const pages = readBlockSourcePages(block.source)
          const legacyPage = this.readPageNumber(block.source)
          return pages.length ? pages : legacyPage ? [legacyPage] : []
        })
      const metadataPageStart = this.readPageNumber(chunk?.metadata)
      const metadataPageEnd = this.readPositiveInteger(chunk?.metadata?.pageEnd)
      const pages = blockPages.length > 0 ? blockPages : (metadataPageStart ? [metadataPageStart] : [])
      let pageStart = pages.length > 0 ? Math.min(...pages) : undefined
      let pageEnd = blockPages.length > 0
        ? Math.max(...blockPages)
        : (metadataPageEnd || pageStart)
      if ((result.retrievalKind === 'section_location' || result.retrievalKind === 'figure_location') && result.pageStart) {
        pageStart = result.pageStart
        pageEnd = Math.max(result.pageStart, result.pageEnd || result.pageStart)
      }
      if (evidencePage) pageStart = pageEnd = evidencePage
      const documentOutlines = outlinesByDocument.get(result.documentId) || []
      const isOutlineResult = !chunk
        && result.chunkId <= 0
        && !pageEvidence
        && result.retrievalKind !== 'section_location'
        && documentOutlines.length > 0
      if (isOutlineResult) {
        const outlineStarts = documentOutlines.map((item: any) => item.pageStart).filter((page: unknown): page is number => Number.isInteger(page))
        const outlineEnds = documentOutlines.map((item: any) => item.pageEnd).filter((page: unknown): page is number => Number.isInteger(page))
        const firstChapterPage = outlineStarts.length > 0 ? Math.min(...outlineStarts) : undefined
        const preChapterContents = (outlineContentsByDocument.get(result.documentId) || [])
          .filter((content: any) => content.pageNumber && (!firstChapterPage || content.pageNumber < firstChapterPage))
        const strictTocPages = preChapterContents
          .filter((content: any) => /^\s*目\s*录(?:\s|$)|\bCONTENTS\b/i.test(String(content.content || '')))
          .map((content: any) => content.pageNumber as number)
        const firstStrictTocPage = strictTocPages.length > 0 ? Math.min(...strictTocPages) : undefined
        const directTocPages = preChapterContents
          .filter((content: any) => {
            const text = String(content.content || '')
            const englishUnitCount = (text.match(/\bUnit\s+\d+\b/gi) || []).length
            const englishLessonCount = (text.match(/\bLesson\s+\d+\b/gi) || []).length
            const isIntroPage = /亲爱的同学|致同学|编写说明|编者的话/.test(text)
            return content.pageNumber === firstStrictTocPage
              || (!isIntroPage && (
                /^\s*Unit\s+Section\s+A\b/i.test(text)
              || /^\s*Section\s+B\b/i.test(text)
              || (englishUnitCount >= 1 && englishLessonCount >= 3)
              || (englishUnitCount >= 3 && /\b(?:Review|Vocabulary|Words\s+in)\b/i.test(text))
              || (text.match(/第\s*[一二三四五六七八九十\d]+\s*章/g) || []).length >= 2
              || (text.match(/第\s*[一二三四五六七八九十\d]+\s*单元/g) || []).length >= 2
              || (text.match(/附录[Ⅰ-ⅫIVX\d]*/gi) || []).length >= 2
              ))
          })
          .map((content: any) => content.pageNumber as number)
        const hasEnglishToc = preChapterContents.some((content: any) => /\bCONTENTS\b/i.test(String(content.content || '')))
        const firstTocPage = directTocPages.length > 0 ? Math.min(...directTocPages) : undefined
        let lastTocPage = directTocPages.length > 0 ? Math.max(...directTocPages) : undefined
        if (firstTocPage && lastTocPage) {
          const followingPages = preChapterContents
            .filter((content: any) => content.pageNumber > lastTocPage!)
            .sort((left: any, right: any) => left.pageNumber - right.pageNumber)
          for (const content of followingPages) {
            if (content.pageNumber !== lastTocPage + 1) break
            const text = String(content.content || '')
            const chineseChapterCount = (text.match(/第\s*[一二三四五六七八九十\d]+\s*章/g) || []).length
            const chineseSectionCount = (text.match(/第\s*[一二三四五六七八九十\d]+\s*节/g) || []).length
            const chineseUnitCount = (text.match(/第\s*[一二三四五六七八九十\d]+\s*单元/g) || []).length
            const numberedChineseLessonCount = (text.match(/(?:^|\s)\d{1,2}\*?\s+[\u3400-\u9fff《]/g) || []).length
            const chineseTocTopicCount = (text.match(/阅读综合实践|整本书阅读|专题学习活动|课外古诗词诵读|(?:^|\s)写作(?:\s|$)/g) || []).length
            const bareChineseRootCount = (text.match(/(?:^|\s)[一二三四五六七八九十]\s+[\u3400-\u9fff]/g) || []).length
            const isChineseTocContinuation = (chineseChapterCount >= 1 && chineseSectionCount >= 2)
              || (chineseUnitCount >= 1 && /单元(?:学习|研习)任务/.test(text))
              || (chineseUnitCount >= 1 && numberedChineseLessonCount >= 2)
              || chineseTocTopicCount >= 2
              || (bareChineseRootCount >= 2 && /[⋯…•·.]{3,}/.test(text))
              || /^\s*附\s*录(?:\s|$)/.test(text)
              || (lastTocPage === firstTocPage && /^\s*注\s*[：:].*篇名前标有/.test(text))
            const isEnglishTocContinuation = hasEnglishToc
              && Boolean(text.trim())
              && !/^\s*(?:List\s+of\s+(?:the\s+)?Main\s+Characters|Main\s+Characters|Characters)\b/i.test(text)
            if (!isChineseTocContinuation && !isEnglishTocContinuation) break
            lastTocPage = content.pageNumber
          }
        }
        const tocPages = firstTocPage && lastTocPage
          ? preChapterContents
            .filter((content: any) => content.pageNumber >= firstTocPage
              && content.pageNumber <= lastTocPage
              && String(content.content || '').trim())
            .map((content: any) => content.pageNumber as number)
          : []
        pageStart = tocPages.length > 0 ? Math.min(...tocPages) : firstChapterPage
        pageEnd = tocPages.length > 0
          ? Math.max(...tocPages)
          : (outlineEnds.length > 0 ? Math.max(...outlineEnds) : pageStart)
      }
      const nearbyOutline = this.findOutlineFromNearbyBlocks(
        documentOutlines,
        blocksByDocument.get(result.documentId) || [],
        blockIndices,
      )
      const outline = nearbyOutline || this.findOutline(documentOutlines, chunk?.chunkIndex, pageStart)
      const metadataChapter = this.readNonEmptyString(chunk?.metadata?.chapterPath)
        || this.readNonEmptyString(result.chapterPath)
      const metadataSection = this.readNonEmptyString(chunk?.metadata?.sectionPath)
        || this.readNonEmptyString(result.sectionPath)
      const metadataSectionCode = this.readNonEmptyString(chunk?.metadata?.sectionCode)
        || this.readNonEmptyString(result.sectionCode)
      const chapter = isOutlineResult
        ? '教材目录与章节结构'
        : (metadataChapter || (outline ? `${outline.chapterLabel} ${outline.chapterTitle}`.trim() : undefined))
      const section = !isOutlineResult && metadataSection && metadataSection !== metadataChapter
        ? metadataSection
        : undefined
      const snippet = pageEvidence || result.retrievalKind === 'article_excerpt'
        ? this.buildSnippet([], result.content) : this.buildSnippet(matchedBlocks, chunk?.content || result.content)

      citations.push({
        citationLabel: `S${resultIndex + 1}`,
        knowledgeBaseId: document.knowledgeBaseId,
        knowledgeBaseName: document.knowledgeBase.name,
        documentId: document.id,
        chunkId: pageEvidence ? 0 : result.chunkId,
        ...(documentVersionId ? { documentVersionId } : {}),
        ...(version?.versionRef ? { documentVersionRef: version.versionRef } : {}),
        documentName: document.fileName,
        fileType: document.fileType,
        fileHash: document.fileHash,
        ...(chapter ? { chapter } : {}),
        ...(section ? { section } : {}),
        ...(metadataSectionCode ? { sectionCode: metadataSectionCode } : {}),
        ...(pageStart !== undefined ? { pageStart } : {}),
        ...(pageEnd !== undefined ? { pageEnd } : {}),
        ...(pageEvidence ? { verifiedPdfPage: true as const } : {}),
        snippet,
      })
    }
    return citations
  }

  /** Grade from the card's saved scope; never search with the submitted label. */
  async resolveCoachCardSources({ sourceCitations: saved, question }: Pick<BoundCoachAnswer, 'sourceCitations' | 'question'>, selectedKbIds: number[]): Promise<SourceCitation[]> {
    if (!Array.isArray(saved) || !selectedKbIds.length) return []
    const refs = (saved as Partial<SourceCitation>[]).slice(0, 8).filter((ref): ref is SourceCitation =>
      !!ref && selectedKbIds.includes(ref.knowledgeBaseId!) && Number.isSafeInteger(ref.documentId)
      && Number.isSafeInteger(ref.chunkId) && ref.chunkId! > 0 && !!ref.fileHash
      && !!(ref.sectionCode || ref.section))
    if (!refs.length) return []
    const docs = await this.prisma.knowledgeDocument.findMany({
      where: { id: { in: refs.map(ref => ref.documentId) }, knowledgeBaseId: { in: selectedKbIds },
        qualityStatus: { not: 3 }, knowledgeBase: { isActive: 1 } },
      select: { id: true, knowledgeBaseId: true, fileName: true, fileHash: true, currentReadyVersionId: true },
    })
    const eligible = refs.flatMap(ref => {
      const doc = docs.find(item => item.id === ref.documentId && item.knowledgeBaseId === ref.knowledgeBaseId)
      if (!doc || (doc.currentReadyVersionId || undefined) !== ref.documentVersionId
        || !ref.documentVersionId && doc.fileHash !== ref.fileHash) return []
      return [{ ref, doc }]
    })
    const resolved = await this.resolve(eligible.map(({ ref, doc }) => ({
      chunkId: ref.chunkId, documentId: doc.id, documentVersionId: ref.documentVersionId,
      fileName: doc.fileName, knowledgeBaseId: doc.knowledgeBaseId, content: '', score: 1,
    })))
    const sections = new Map<string, SourceCitation[]>()
    for (const citation of resolved) {
      if (!eligible.some(({ ref }) => ref.chunkId === citation.chunkId && ref.documentId === citation.documentId
        && ref.documentVersionId === citation.documentVersionId && ref.fileHash === citation.fileHash
        && (ref.sectionCode || ref.section) === (citation.sectionCode || citation.section))) continue
      const key = JSON.stringify([citation.documentId, citation.documentVersionId, citation.sectionCode || citation.section])
      sections.set(key, [...(sections.get(key) || []), citation])
    }
    if (sections.size <= 1) return [...sections.values()].flat()
    // The card can have several contextual references. Rank only those saved,
    // verifiable sections by terms in the original stem/options, without the submission.
    const grams = new Set<string>()
    const words = (value: string) => value.normalize('NFKC').match(/\p{Script=Han}+/gu) || []
    const questionText = [question.stem, ...(question.options || []).map(option => option.text)].join(' ')
    for (const word of words(questionText)) {
      for (let index = 0; index < word.length - 1; index++) {
        for (const size of [2, 3]) if (index + size <= word.length) grams.add(word.slice(index, index + size))
      }
    }
    const ranked = [...sections.values()].map(sources => {
      const text = sources.flatMap(source => words(`${source.section || ''} ${source.snippet}`))
      const score = [...grams].reduce((sum, gram) => sum + (text.some(word => word.includes(gram)) ? gram.length - 1 : 0), 0)
      return { score, sources }
    }).sort((left, right) => right.score - left.score)
    return ranked[0].score >= 2 && ranked[0].score > ranked[1].score ? ranked[0].sources : []
  }

  selectForAnswer(answer: string, sources: SourceCitation[], policy: boolean | 'textbook-pdf' = false): SourceCitation[] {
    const verifiedPages = policy === 'textbook-pdf' ? sources.filter(source => source.verifiedPdfPage) : []
    const isPdfExcerpt = (source: SourceCitation) => isPdfCitation(source) && (source.chunkId !== 0 || source.verifiedPdfPage)
    const verifyPdf = policy === 'textbook-pdf' && sources.some(isPdfExcerpt)
    const explicitOnly = policy === true || verifyPdf
    const openingSource = verifyPdf && sources.find(source => isPdfExcerpt(source)
      && answer.startsWith(`教材依据：${source.snippet}[${source.citationLabel}]\n\n`))
    const explanation = openingSource ? answer.slice(answer.indexOf('\n\n') + 2) : answer
    const citationText = policy === 'textbook-pdf' && sources.some(isPdfCitation)
      ? textbookCitationText(answer, explanation) : answer
    const narrowed = citationText !== answer
    if (narrowed && !citationText) return []
    if (explicitOnly) {
      const opening = explanation.trim().replace(/^[-*#>\s]+/, '').split(/[。！？\n]/u, 1)[0]
      const refusal = policy === true
        ? /教材资料不足以支持本题|(?:本书|这本书|教材|本册).{0,18}(?:没有|不包含|未涉及|不涉及|未找到)|不在.{0,36}(?:这本书|本书|本册|这册|教材)/u
        : /教材资料不足以支持本题|(?:教材|课本|本书|本册).{0,10}(?:没有|未找到|未检索到)(?:可(?:核验|核对)的|(?:能)?(?:支持|回答)本题的|本题所需的|与本题相关的)(?:原文|资料|片段|依据)/u
      if (refusal.test(opening)) return []
      if (openingSource && /(?:教材|课本|本书|本册).{0,10}(?:没有|没|未)(?:找到|查到|检索到)?(?:相关的?|相应的?)?(?:依据|原文|资料|片段)/u.test(opening)) return []
    }
    if (verifiedPages.length && !narrowed) return verifiedPages
    const labels = new Set<string>()
    const normalizedAnswer = normalizeCitationLabels(citationText)
    for (const match of normalizedAnswer.matchAll(/\[S(\d+)\]/gi)) labels.add(`S${Number(match[1])}`)
    for (const match of normalizedAnswer.matchAll(/\[\^S(\d+)\]/gi)) labels.add(`S${Number(match[1])}`)
    for (const match of normalizedAnswer.matchAll(/\[(\d+)\]/g)) labels.add(`S${Number(match[1])}`)
    for (const match of normalizedAnswer.matchAll(/\(S(\d+)\)/gi)) labels.add(`S${Number(match[1])}`)
    for (const match of normalizedAnswer.matchAll(/\bS(\d+)\b(?=(?:\*{1,2})?\s*[:：])/gi)) {
      labels.add(`S${Number(match[1])}`)
    }
    for (const bracket of normalizedAnswer.matchAll(/\[(?:来源于|来源|教材来源|资料来源)[^\]]+\]/gi)) {
      for (const match of bracket[0].matchAll(/\bS(\d+)\b/gi)) labels.add(`S${Number(match[1])}`)
    }
    if (verifiedPages.length) return verifiedPages.filter(source => labels.has(source.citationLabel))
    const selected = sources.filter(source => labels.has(source.citationLabel))
    if (verifyPdf) {
      const pageText = (narrowed ? normalizeCitationLabels(answer) : normalizedAnswer).replace(/\*\*/g, '')
      const physical = openingSource
        ? pageText.replace(/(?:印刷|书面|纸质)(?:页(?:码)?)?\s*[:：]?\s*第\s*\d+\s*页/gu, '')
        : pageText
      const claims = [...physical.matchAll(openingSource ? openingPageClaim : pdfPageClaim)].map(([, pages, adjacentLabels]) => ({
        ranges: pages.split(new RegExp(pageListSeparator)).map(page => {
          const [, first, last = first] = pageBounds.exec(page.trim()) ?? []
          const [start, end] = [first, last].map(digits => /^\d+$/.test(digits ?? '') ? Number(digits) : NaN)
          return { start, end }
        }),
        labels: Array.from(adjacentLabels.matchAll(/\[S(\d+)\]/gi), ([, label]) => `S${Number(label)}`),
      }))
      if (openingSource) {
        for (const { labels, ranges } of claims) {
          const linked = labels.length ? labels.map(label => selected.find(s => s.citationLabel === label)) : [openingSource]
          // Multiple adjacent labels can jointly support a range, but cannot bridge a missing page.
          const intervals: { start: number; end: number }[] = []
          for (const source of linked) {
            if (!source || !isPdfExcerpt(source) || !this.sameEdition(openingSource, source)) return []
            const { pageStart: start, pageEnd: end = start } = source
            if (!start || !end || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || start > end
              || !ranges.some(range => start <= range.end && end >= range.start)) return []
            intervals.push({ start, end })
          }
          intervals.sort((a, b) => a.start - b.start)
          for (const { start, end } of ranges) {
            if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || start > end) return []
            let covered = start - 1
            for (const page of intervals) {
              if (page.start > covered + 1) break
              covered = Math.max(covered, page.end)
            }
            if (covered < end) return []
          }
        }
      }
      return selected.filter(source => {
        if (openingSource && isPdfCitation(source) && !this.sameEdition(openingSource, source)) return false
        if (!isPdfExcerpt(source)) return true
        const { pageStart, pageEnd = pageStart } = source
        if (!pageStart || !pageEnd || !Number.isSafeInteger(pageStart) || !Number.isSafeInteger(pageEnd)
          || pageStart < 1 || pageEnd < pageStart) return false
        // The current reply can contradict an index match, but cannot supply a new source or move its link.
        const linked = claims.filter(claim => claim.labels.includes(source.citationLabel))
        const applicable = linked.length > 0 || openingSource ? linked : claims
        return applicable.length === 0 || applicable.some(claim => claim.ranges.some(({ start, end }) =>
          Number.isSafeInteger(start) && Number.isSafeInteger(end) && start > 0 && start <= end
          && start <= pageEnd && end >= pageStart))
      })
    }
    // 模型偶尔会遗漏 [S1]，但检索已经命中了授权教材。此时仍须保留
    // 一个可核验的来源入口，不能把“没有引用编号”伪装成“没有来源”。
    return explicitOnly || narrowed || selected.length > 0 ? selected : sources.slice(0, 3)
  }

  async completeOriginalPageReply({ question, previousQuestion = '', previousAnswer = '', previousAnswerWasUnverified, chunks, candidates, knowledgeBaseId }: OriginalPageRequest): Promise<{
    content: string
    sources: SourceCitation[]
  } | undefined> {
    const request = question.slice(0, 1200).normalize('NFKC')
    const earlierQuestion = previousQuestion.slice(0, 1200).normalize('NFKC')
    const earlierAnswer = previousAnswer.slice(0, 1500).normalize('NFKC')
    const refersBack = /刚才|上(?:一轮|面|文)|前面|上述|那(?:两|几|些)处/u.test(request)
    const currentUnits = requestedEnglishUnits(request)
    const units = currentUnits.size || !refersBack ? currentUnits : requestedEnglishUnits(earlierQuestion)
    const [unit] = units
    const topic = refersBack ? `${request}\n${earlierQuestion}` : request
    const asksForTitle = /标题|单元名|\btitle\b/iu.test(topic)
    const asksForActivity = calligraphyTopic.test(request)
      || (refersBack && /活动|兴趣|爱好|休闲|\bactivity\b/iu.test(topic) && calligraphyTopic.test(earlierAnswer))
    if (units.size !== 1 || unit < 1 || !asksForTitle || !asksForActivity) return

    const unavailable = { content: originalPageUnavailable, sources: [] }
    const priorTitleText = englishWords(earlierAnswer)
    const { pages: originals } = await this.readEnglishUnitPages(unit, knowledgeBaseId, chunks, candidates)
    const recheckTitle = previousAnswerWasUnverified && refersBack && englishUnitExample(earlierQuestion) === unit
    const outlineHeading = originals.find(page => page.outlineHeading)?.outlineHeading
    const expectedTitle = outlineHeading && englishWords(outlineHeading)
    const evidence = originals.flatMap(page => {
      const { chunk, source } = page
      const text = chunk.content.slice(0, 6000).normalize('NFKC')
      const { headings, matchesChapter } = readEnglishUnitHeadings(page, unit, text)
      const title = headings.map(englishWords).some(heading => (!expectedTitle || heading === expectedTitle)
        && (priorTitleText.includes(heading) || (recheckTitle && matchesChapter)))
      const activity = text.split(/[.!?;。！？；\n]/u).some(line => calligraphyActivity.test(line)
        && !/不(?:会|能|要|练)|没有|禁止|\b(?:not|never|no|cannot|without|[a-z]+n['’]t)\b/iu.test(line))
      return title || activity ? [{ source, title, activity }] : []
    })
    evidence.sort((left, right) => left.source.pageStart - right.source.pageStart)
    const title = evidence.find(item => item.title)?.source
    const activity = evidence.find(item => item.activity)?.source
    if (!title || !activity || evidence.some(item => !this.sameEdition(item.source, title))) return unavailable
    const pages = title.pageStart === activity.pageStart ? [title] : [title, activity]
    const sources = pages.map((source, index) => ({ ...source, citationLabel: `S${index + 1}` }))
    const roles = sources.length === 1 ? ['单元标题和该活动'] : ['单元标题', '该活动']
    const locations = sources.map((source, index) => `- ${roles[index]}见 PDF 物理第 ${source.pageStart} 页 [${source.citationLabel}]`)
    return { content: `可点击下方的同版教材原页。\n\n${locations.join('\n')}`, sources }
  }

  private sameEdition(left: SourceCitation, right: SourceCitation): boolean {
    return left.knowledgeBaseId === right.knowledgeBaseId && left.documentId === right.documentId
      && left.documentVersionId === right.documentVersionId && left.fileHash === right.fileHash
  }

  async findTriangleRuleSource(chunks: ChunkResult[], sources: SourceCitation[], knowledgeBaseId: number): Promise<SourceCitation | undefined> {
    return (await this.findTriangleRulePage(chunks, sources, knowledgeBaseId))?.source
  }

  async findTriangleRulePage(chunks: ChunkResult[], sources: SourceCitation[], knowledgeBaseId: number) {
    const matches = await Promise.all(sources.map(async source => {
      if (source.knowledgeBaseId !== knowledgeBaseId || !source.documentVersionId || source.chunkId <= 0
        || !isPdfCitation(source) || !/^[a-f0-9]{64}$/iu.test(source.fileHash)) return []
      const chunk = chunks.find(item => item.knowledgeBaseId === knowledgeBaseId && item.documentId === source.documentId
        && item.documentVersionId === source.documentVersionId && item.chunkId === source.chunkId && !item.citationUnavailable
        && (!item.evidenceFileHash || item.evidenceFileHash === source.fileHash)
        && (!item.retrievalKind || item.retrievalKind === 'physical_page'))
      if (!chunk) return []
      const blocks = await this.readOriginalBlocks(source)
      return this.originalPageExcerpts(chunk, source, blocks).map(page => ({ ...page, score: chunk.score }))
    }))
    const pages = matches.flat()
    const rules = pages.flatMap(page => {
      const snippet = triangleRuleStatement(page.text)
      return snippet ? [{ source: { ...page.source, snippet }, score: page.score }] : []
    })
    const [first] = rules
    if (!first) return
    const { source, score } = first
    const samePage = (other: SourceCitation) => this.sameEdition(source, other) && source.pageStart === other.pageStart
    if (!rules.every(rule => samePage(rule.source))) return
    // Other blocks from the same physical page may contain the worked example.
    // Never send the original multi-page chunk under a single-page label.
    const content = [...new Set(pages.filter(page => samePage(page.source)).map(page => page.text))].join('\n')
    return { source, content, score }
  }

  async prepareUnitExamplePages(unit: number, knowledgeBaseId: number, chunks: ChunkResult[], candidates: SourceCitation[]) {
    const { pages, unlocatedOpening, unlocatedActivities } = await this.readEnglishUnitPages(unit, knowledgeBaseId, chunks, candidates, true)
    const heading = pages.find(page => readEnglishUnitHeadings(page, unit).headings.length)
    if (!heading && !unlocatedOpening) return { chunks: [], sources: [] }
    const distinctPages = new Map<number, EnglishUnitPage>()
    const activities = pages.filter(({ chunk }) => hasEnglishUnitActivity(chunk.content))
    for (const page of heading ? [heading, ...activities] : activities) {
      const physicalPage = page.source.pageStart
      const prior = distinctPages.get(physicalPage)
      if (!prior) distinctPages.set(physicalPage, page)
      else if (!prior.chunk.content.includes(page.chunk.content)) {
        const content = `${prior.chunk.content}\n${page.chunk.content}`
        distinctPages.set(physicalPage, {
          chunk: { ...prior.chunk, content },
          source: { ...prior.source, snippet: this.buildSnippet([], content) },
        })
      }
    }
    const bodyOnly = !heading && unlocatedOpening ? [unlocatedOpening] : []
    if (!activities.length && unlocatedActivities?.length) bodyOnly.push(unlocatedActivities[0])
    const originals = [...distinctPages.values()].slice(0, 5 - bodyOnly.length)
    return {
      chunks: [...originals.map(page => page.chunk), ...bodyOnly],
      sources: originals.map(({ source }, index) => ({ ...source, citationLabel: `S${index + 1}` })),
    }
  }

  private async readEnglishUnitPages(unit: number, knowledgeBaseId: number, chunks: readonly ChunkResult[],
    candidates: readonly SourceCitation[], includeUnlocated = false): Promise<{
      pages: EnglishUnitPage[]; unlocatedOpening?: ChunkResult; unlocatedActivities?: ChunkResult[]
    }> {
    const scoped = await Promise.all(candidates.map(async source => {
      if (source.knowledgeBaseId !== knowledgeBaseId || source.chunkId <= 0 || !source.documentVersionId
        || !isPdfCitation(source) || !/^[a-f0-9]{64}$/iu.test(source.fileHash)) return []
      const chunk = chunks.find(ch => ch.chunkId === source.chunkId && ch.documentId === source.documentId
        && ch.documentVersionId === source.documentVersionId && ch.knowledgeBaseId === knowledgeBaseId
        && (!ch.retrievalKind || ch.retrievalKind === 'physical_page'))
      if (!chunk) return []
      const section = [chunk.chapterPath, chunk.sectionPath, source.chapter, source.section].filter(Boolean).join('\n')
      const blocks = await this.readOriginalBlocks(source)
      const pages = this.originalPageExcerpts(chunk, source, blocks)
      const located = pages.filter(({ text }) => supportsEnglishUnitPage(text.slice(0, 6000).normalize('NFKC'), section, unit)).map(({ text, source: pageSource }) => ({
        chunk: { ...chunk, content: text, pageStart: pageSource.pageStart, pageEnd: pageSource.pageEnd },
        source: pageSource,
      }))
      // Never manufacture page numbers from a chunk range. A missing location
      // is usable as text only when the selected unit and original blocks agree.
      const unlocated = includeUnlocated ? blocks.filter(block => !readBlockSourcePages(block.source).length
        && supportsEnglishUnitPage(block.content, section, unit))
        .map(block => ({ source, chunk: { ...chunk, content: block.content, pageStart: undefined,
          pageEnd: undefined, citationUnavailable: true as const } })) : []
      return [{ located, unlocated }]
    }))
    const groups = scoped.flat()
    const pages: EnglishUnitPage[] = groups.flatMap(entry => entry.located)
    const unlocated = groups.flatMap(entry => entry.unlocated)
    const anchor = pages[0] ?? unlocated[0]
    if (!anchor || ![...pages, ...unlocated].every(item => this.sameEdition(item.source, anchor.source))) return { pages: [] }
    const hasHeading = pages.some(page => readEnglishUnitHeadings(page, unit).matchesChapter)
    const printed = unlocated.find(item => readEnglishUnitHeadings(item, unit).matchesChapter)
    const heading = !hasHeading ? await this.readEnglishOutlineHeading(unit, anchor, includeUnlocated) : undefined
    if (heading?.page) pages.unshift(heading.page)
    return { pages, unlocatedOpening: printed?.chunk ?? heading?.unlocatedOpening,
      unlocatedActivities: unlocated.filter(item => item !== printed && hasEnglishUnitActivity(item.chunk.content)).map(item => item.chunk) }
  }

  private async readEnglishOutlineHeading(unit: number, { source, chunk }: EnglishUnitText,
    includeUnlocatedOpening: boolean): Promise<{ page?: EnglishUnitPage; unlocatedOpening?: ChunkResult } | undefined> {
    const { documentId, documentVersionId, fileHash, knowledgeBaseId } = source
    if (!documentVersionId) return
    const version = { documentId, status: 'ready', sourceFileHash: fileHash, document: { knowledgeBaseId } }
    const outlines = await this.prisma.documentOutlineVersion.findMany({
      where: { documentVersionId, documentVersion: version },
      select: { chapterLabel: true, chapterTitle: true, pageStart: true, pageEnd: true },
    })
    const matches = outlines.filter(outline => /^Unit\s+\d{1,2}$/iu.test(outline.chapterLabel.trim())
      && requestedEnglishUnits(outline.chapterLabel).has(unit))
    if (matches.length !== 1) return
    const { pageStart, pageEnd, chapterLabel, chapterTitle } = matches[0]
    if (pageStart === null || pageEnd === null || pageStart < 1 || pageEnd < pageStart
      || !/[a-z]/iu.test(chapterTitle)) return
    const indexed = await this.prisma.documentVersionChunk.findMany({
      where: { documentVersionId, documentVersion: version, OR: [
        { metadata: { path: ['pageStart'], equals: pageStart } },
        { metadata: { path: ['pageEnd'], equals: pageStart } },
        { AND: [
          { metadata: { path: ['pageStart'], lte: pageStart } },
          { metadata: { path: ['pageEnd'], gte: pageStart } },
        ] },
      ] },
      orderBy: { chunkIndex: 'asc' },
      select: { id: true },
    })
    let unlocatedOpening: ChunkResult | undefined
    for (const row of indexed) {
      // The outline points to the opening page; only that page's eligible
      // original text can confirm its title, even when the chunk starts earlier.
      const chapter = chapterLabel + ' ' + chapterTitle
      const openingChunk = { ...chunk, chunkId: row.id, chapterPath: chapter, sectionPath: undefined,
        sectionCode: undefined, pageStart, pageEnd: pageStart }
      const openingSource = { ...source, chunkId: row.id, chapter, section: undefined,
        sectionCode: undefined, pageStart, pageEnd: pageStart }
      const blocks = await this.readOriginalBlocks(openingSource)
      const confirmsTitle = (text: string) => supportsEnglishUnitPage(text, chapter, unit)
        && hasEnglishOutlineOpening(text, unit, chapterTitle)
      const heading = this.originalPageExcerpts(openingChunk, openingSource, blocks).find(({ text }) => confirmsTitle(text))
      if (heading) return { page: { chunk: { ...openingChunk, content: heading.text }, source: heading.source, outlineHeading: chapterTitle } }
      if (includeUnlocatedOpening && !unlocatedOpening) {
        const body = blocks.find(({ content }) => confirmsTitle(content))
        if (body) unlocatedOpening = { ...openingChunk, content: body.content, pageStart: undefined, pageEnd: undefined, citationUnavailable: true }
      }
    }
    if (unlocatedOpening) return { unlocatedOpening }
  }

  private async readOriginalBlocks(source: SourceCitation) {
    const { documentId, documentVersionId, fileHash, knowledgeBaseId } = source
    if (!documentVersionId) return []
    // A chunk page range does not establish that its text came from the original PDF.
    const indexedChunk = await this.prisma.documentVersionChunk.findFirst({
      where: { id: source.chunkId, documentVersionId,
        documentVersion: { documentId, status: 'ready', sourceFileHash: fileHash, document: { knowledgeBaseId } } },
      select: { blockIdRange: true },
    })
    const indices = this.readBlockIndices(indexedChunk?.blockIdRange)
    if (!indices.length) return []
    const blocks = await this.prisma.documentVersionBlock.findMany({
      where: { documentVersionId, blockIndex: { in: indices }, isRagEligible: true },
      select: { content: true, source: true }, orderBy: { blockIndex: 'asc' },
    })
    return blocks.filter(({ source }) => {
      const metadata = readTextbookBlockSourceMetadata(source)
      return !metadata.sourceOnly && metadata.ragEligible !== false && metadata.contentRole !== 'knowledge_point_ai_summary'
    })
  }

  private originalPageExcerpts(chunk: ChunkResult, source: SourceCitation, blocks: ReadonlyArray<{ content: string; source: unknown }>) {
    const { pageStart, pageEnd = pageStart } = source
    if (pageStart === undefined || pageEnd === undefined || !Number.isSafeInteger(pageStart)
      || !Number.isSafeInteger(pageEnd) || pageStart <= 0 || pageEnd < pageStart) return []
    const excerpts = new Map<number, string[]>()
    for (const block of blocks) {
      const pages = readBlockSourcePages(block.source)
      const [page] = pages
      if (pages.length !== 1 || page < Math.max(pageStart, chunk.pageStart ?? pageStart)
        || page > Math.min(pageEnd, chunk.pageEnd ?? pageEnd)) continue
      const texts = excerpts.get(page) ?? []
      texts.push(block.content)
      excerpts.set(page, texts)
    }
    return [...excerpts].map(([page, texts]) => {
      const text = texts.join('\n')
      return { text, source: { ...source, pageStart: page, pageEnd: page, snippet: this.buildSnippet([], text) } }
    })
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

  private findOutlineFromNearbyBlocks(outlines: any[], blocks: any[], blockIndices: number[]): any | undefined {
    if (outlines.length === 0 || blockIndices.length === 0) return undefined
    const firstBlockIndex = Math.min(...blockIndices)
    const nearbyBlocks = blocks
      .filter(block => block.blockIndex >= firstBlockIndex - 12 && block.blockIndex <= firstBlockIndex)
      .sort((a, b) => b.blockIndex - a.blockIndex)

    for (const block of nearbyBlocks) {
      const text = this.normalizeHeadingText(block.content)
      const matched = outlines.find(outline => {
        const label = this.normalizeHeadingText(outline.chapterLabel)
        const title = this.normalizeHeadingText(outline.chapterTitle)
        return Boolean(label) && text.includes(label) && (!title || text.includes(title))
      })
      if (matched) return matched
    }
    return undefined
  }

  private normalizeHeadingText(value: unknown): string {
    return String(value || '').replace(/[\s·•，,。:：()（）【】]/g, '')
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
    const page = value?.pageStart ?? value?.pageNumber ?? value?.page ?? value?.pageNum
    return Number.isInteger(page) && page > 0 ? page : undefined
  }

  private readPositiveInteger(value: unknown): number | undefined {
    return Number.isInteger(value) && Number(value) > 0 ? Number(value) : undefined
  }

  private readNonEmptyString(value: unknown): string | undefined {
    const text = typeof value === 'string' ? value.trim() : ''
    return text || undefined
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

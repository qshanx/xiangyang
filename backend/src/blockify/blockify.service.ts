    // 补充外部字符范围：音节文字/扩展阿拉伯/杂项数学
    
    
    
    
/**
 * BlockifyService — 文档标准化内容块生成服务
 *
 * 职责：
 *   blockify(rawParseResult) → DocumentBlock[]
 *   generatePreviewText(blocks) → string
 *   buildChunksFromBlocks(blocks) → KnowledgeChunk[]
 *   saveBlocks(docId, kbId, blocks) → void
 *
 * 设计原则：
 *   - 所有 match* 方法为纯函数，无副作用
 *   - 分类规则按优先级逐级匹配，不重叠
 *   - content 和 normalizedContent 采用两阶段清洗
 */
import { Injectable, Logger, Inject } from '@nestjs/common'
import { Prisma, PrismaClient } from '@prisma/client'
import { BlockType, QualityLevel, BlockStats, BlockSource, DocumentBlockData, BlockifyOptions, readTextbookBlockSourceMetadata, readBlockSourcePages, readSemanticTextbookBlockType } from './blockify.types'

// ─── 常量 ───

const PREVIEW_VISIBLE_TYPES = new Set([
  BlockType.BODY, BlockType.CHAPTER, BlockType.SECTION, BlockType.SUBSECTION,
  BlockType.EXERCISE,
  BlockType.APPENDIX, BlockType.FIGURE_CAPTION, BlockType.TABLE_TEXT,
])

const RAG_ELIGIBLE_TYPES = new Set([
  BlockType.BODY, BlockType.CHAPTER, BlockType.SECTION, BlockType.SUBSECTION,
  BlockType.EXERCISE, BlockType.TABLE_TEXT, BlockType.UNKNOWN, BlockType.APPENDIX,
])

const FOREIGN_SCRIPT_RANGES: Array<{ name: string; re: RegExp }> = [
  { name: 'thai', re: /[฀-๿]/g },
  { name: 'tibetan', re: /[ༀ-࿿]/g },
  { name: 'myanmar', re: /[က-႟]/g },
  { name: 'khmer', re: /[ក-៿]/g },
  { name: 'lao', re: /[຀-໿]/g },
  { name: 'malayalam', re: /[ഀ-ൿ]/g },
  { name: 'tamil', re: /[஀-௿]/g },
  { name: 'telugu', re: /[ఀ-౿]/g },
  { name: 'kannada', re: /[ಀ-೿]/g },
  { name: 'sinhala', re: /[඀-෿]/g },
  { name: 'bengali', re: /[ঀ-৿]/g },
  { name: 'gurmukhi', re: /[਀-੿]/g },
  { name: 'gujarati', re: /[઀-૿]/g },
  { name: 'oriya', re: /[଀-୿]/g },
  { name: 'arabic', re: /[؀-ۿ]/g },
  { name: 'syriac', re: /[܀-ݏ]/g },
  { name: 'hebrew', re: /[֐-׿]/g },
  { name: 'combining', re: /[̀-ͯ]/g },
  { name: 'cherokee', re: /[Ꭰ-᏿]/g },
  { name: 'balinese', re: /[ᬀ-᭿]/g },
  { name: 'cyrillic', re: /[Ѐ-ӿ]/g },
  { name: 'devanagari', re: /[ऀ-ॿ]/g },
  { name: 'ethiopic', re: /[ሀ-፼]/g },
  { name: 'sundanese', re: /[ᮀ-ᮿ]/g },
  { name: 'tifinagh', re: new RegExp('[' + String.fromCodePoint(0x2D00) + '-' + String.fromCodePoint(0x2D7F) + ']', 'g') },
  { name: 'batak', re: new RegExp('[' + String.fromCodePoint(0x1BC0) + '-' + String.fromCodePoint(0x1BFF) + ']', 'g') },
  { name: 'hanunoo', re: new RegExp('[' + String.fromCodePoint(0x1720) + '-' + String.fromCodePoint(0x173F) + ']', 'g') },
  { name: 'cjkExtA', re: new RegExp('[' + String.fromCodePoint(0x3400) + '-' + String.fromCodePoint(0x4DBF) + ']', 'g') },
]

// 全域移除正则（一次性匹配所有外来文字符）
function buildAllForeignRe(): RegExp {
  const chunks: string[] = []
  for (const { re } of FOREIGN_SCRIPT_RANGES) {
    const src = re.source
    if (src.startsWith('[') && src.endsWith('/g')) chunks.push(src.substring(1, src.indexOf(']')))
    else { /* skip complex regexes */ }
  }
  // 额外定向移除
  chunks.push(String.fromCodePoint(0x2101)) // ℁
  chunks.push(String.fromCodePoint(0x02D7)) // ˗
  return new RegExp('[' + chunks.join('') + ']', 'g')
}

@Injectable()
export class BlockifyService {
  private readonly logger = new Logger(BlockifyService.name)
  private readonly allForeignRe: RegExp

  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
  ) {
    this.allForeignRe = buildAllForeignRe()
  }

  // ════════════════════════════════════════════════════════════════
  //  公开方法
  // ════════════════════════════════════════════════════════════════

  /**
   * 主入口：将 ParseResult 转换为标准 DocumentBlock 数组。
   */
  async blockify(
    result: any, // ParseResult — duck-typed to avoid circular dep
    options: BlockifyOptions,
  ): Promise<DocumentBlockData[]> {
    const rawSegments = this.segmentText(result)
    const classified = rawSegments.map((seg, i) => ({
      ...seg,
      blockType: this.classifyBlock(seg, i, rawSegments),
    }))
    // ★ Carry metadata through pipeline: store in source
    for (const seg of classified) {
      if (seg.metadata && Object.keys(seg.metadata).length > 0) {
        const textbookSource = readTextbookBlockSourceMetadata(seg.metadata)
        seg.source = {
          ...seg.source,
          ...(seg.metadata.level ? { headingLevel: seg.metadata.level } : {}),
          ...(seg.metadata.type ? { contentType: seg.metadata.type } : {}),
          ...(typeof seg.metadata.chapterPath === 'string' ? { chapterPath: seg.metadata.chapterPath } : {}),
          ...(typeof seg.metadata.sectionPath === 'string' ? { sectionPath: seg.metadata.sectionPath } : {}),
          ...(typeof seg.metadata.sectionCode === 'string' ? { sectionCode: seg.metadata.sectionCode } : {}),
          ...textbookSource,
        };
      }
    }
    // ★ Pre-merge split: split segments at chapter/section markers (handles short mixed-content)
    const preSplit = this.splitBySectionMarkers(classified)
    const merged = this.mergeAdjacent(preSplit)
    // ★ Split oversized blocks after merge (handles 300+ page segments becoming 1 body block)
    const splitBlocks = this.forceSplitLargeSegments(merged).map((seg, i) => ({ ...seg, blockIndex: i }))
    const blocks = splitBlocks.map(block => {
      const normalizedContent = this.fullClean(block.content)
      return {
        ...block,
        content: this.lightClean(block.content),
        normalizedContent,
        stats: this.computeStats(normalizedContent),
        qualityLevel: this.computeQualityLevel(block.blockType, normalizedContent),
        issueReasons: this.collectIssues(block.blockType, normalizedContent),
      }
    })
    return this.dedupChapters(this.setVisibilityFlags(blocks))
  }


  /**
   * ★ 去重相同章节号的 CHAPTER blocks — 页面页眉导致同一章号出现多次
   */
  private dedupChapters(blocks: DocumentBlockData[]): DocumentBlockData[] {
    const seenChapters = new Set<string>()
    return blocks.map(b => {
      if (b.blockType !== BlockType.CHAPTER) return b
      const m = b.content.match(/第\s*([一二三四五六七八九十百]+)\s*章/)
      if (!m) return b
      const num = m[1]
      if (seenChapters.has(num)) {
        return { ...b, blockType: BlockType.BODY }
      }
      seenChapters.add(num)
      return b
    })
  }

  /**
   * 从 blocks 生成预览文本。
   */
  generatePreviewText(blocks: DocumentBlockData[]): string {
    const visible = blocks.filter(b => b.isPreviewVisible)
    if (visible.length === 0) return ''

    const paragraphs: string[] = []
    let lastType: BlockType | undefined

    for (const block of visible) {
      const text = block.normalizedContent.trim()
      if (!text) continue

      if (block.blockType !== lastType && paragraphs.length > 0) {
        if (block.blockType === BlockType.EXERCISE) {
          paragraphs.push('', '【练习/习题】', '')
        } else if (block.blockType === BlockType.APPENDIX) {
          paragraphs.push('', '【附录/参考答案】', '')
        } else if (block.blockType === BlockType.TOC) {
          paragraphs.push('', '【目录】', '')
        }
      }
      lastType = block.blockType
      paragraphs.push(text)
    }

    let preview = paragraphs.join('\n')
    preview = preview.replace(/\n{3,}/g, '\n\n').trim()
    return preview
  }

  /**
   * 从 RAG-eligible blocks 构建 KnowledgeChunk。
   */
  buildChunksFromBlocks(
    blocks: DocumentBlockData[],
    options: { docType?: string; maxChunkSize?: number; minChunkSize?: number },
  ): Array<{ content: string; metadata: Record<string, any>; blockIdRange: { blockIndices: number[] } }> {
    const configuredMax = options.maxChunkSize
    const MAX = typeof configuredMax === 'number' && Number.isSafeInteger(configuredMax) && configuredMax > 0
      ? configuredMax
      : 1200
    const MIN = options.minChunkSize || 200
    const eligible = blocks.filter(b => b.isRagEligible && b.source.sourceOnly !== true && b.source.ragEligible !== false)
    if (eligible.length === 0) return []

    type ChunkContributor = { start: number; end: number; blockIndex: number }
    type TrackedChunk = { content: string; contributors: ChunkContributor[] }
    const emptyChunk = (): TrackedChunk => ({ content: '', contributors: [] })
    const appendSeparator = (chunk: TrackedChunk, separator: string) => { chunk.content += separator }
    const appendText = (chunk: TrackedChunk, text: string, blockIndex: number, separator = '') => {
      const start = chunk.content.length + separator.length
      chunk.content += separator + text
      chunk.contributors.push({ start, end: start + text.length, blockIndex })
    }
    const appendTracked = (target: TrackedChunk, source: TrackedChunk, separator = '') => {
      const offset = target.content.length + separator.length
      target.content += separator + source.content
      target.contributors.push(...source.contributors.map(contributor => ({
        start: contributor.start + offset,
        end: contributor.end + offset,
        blockIndex: contributor.blockIndex,
      })))
    }
    const sliceTracked = (chunk: TrackedChunk, start: number, end: number): TrackedChunk => {
      const left = Math.max(0, Math.min(start, chunk.content.length))
      const right = Math.max(left, Math.min(end, chunk.content.length))
      return {
        content: chunk.content.slice(left, right),
        contributors: chunk.contributors.flatMap(contributor => contributor.end <= left || contributor.start >= right
          ? []
          : [{
            start: Math.max(contributor.start, left) - left,
            end: Math.min(contributor.end, right) - left,
            blockIndex: contributor.blockIndex,
          }]),
      }
    }
    const trimTracked = (chunk: TrackedChunk): TrackedChunk => {
      let start = 0, end = chunk.content.length
      while (start < end && /\s/.test(chunk.content[start])) start += 1
      while (end > start && /\s/.test(chunk.content[end - 1])) end -= 1
      return sliceTracked(chunk, start, end)
    }
    const blockIndicesFor = (chunk: TrackedChunk) => {
      const seen = new Set<number>()
      return chunk.contributors.reduce<number[]>((indices, contributor) => {
        if (!seen.has(contributor.blockIndex)) {
          seen.add(contributor.blockIndex)
          indices.push(contributor.blockIndex)
        }
        return indices
      }, [])
    }
    const piecesFor = (chunk: TrackedChunk, separator: RegExp) => {
      const pieces: TrackedChunk[] = []
      let start = 0
      separator.lastIndex = 0
      for (let match = separator.exec(chunk.content); match; match = separator.exec(chunk.content)) {
        const piece = trimTracked(sliceTracked(chunk, start, match.index))
        if (piece.content) pieces.push(piece)
        start = match.index + match[0].length
        // A lookbehind sentence delimiter can validly match an empty string.
        // Advance only the regexp search cursor; keep `start` at the boundary
        // so the next source span is not skipped.
        if (match[0].length === 0) separator.lastIndex += 1
      }
      const last = trimTracked(sliceTracked(chunk, start, chunk.content.length))
      if (last.content) pieces.push(last)
      return pieces
    }
    const groupPieces = (pieces: TrackedChunk[], separator: string) => {
      const grouped: TrackedChunk[] = []
      let current = emptyChunk()
      for (const piece of pieces) {
        if (current.content.length + piece.content.length > MAX && current.content.length >= MIN) {
          const finished = trimTracked(current)
          if (finished.content) grouped.push(finished)
          current = piece
        } else {
          appendTracked(current, piece, current.content ? separator : '')
        }
      }
      const finished = trimTracked(current)
      if (finished.content) grouped.push(finished)
      return grouped
    }
    const hardSplit = (chunk: TrackedChunk) => {
      const result: TrackedChunk[] = []
      for (let start = 0; start < chunk.content.length; start += MAX) {
        const part = trimTracked(sliceTracked(chunk, start, Math.min(start + MAX, chunk.content.length)))
        if (part.content) result.push(part)
      }
      return result
    }
    const forceSplit = (chunk: TrackedChunk): TrackedChunk[] => {
      if (chunk.content.length <= MAX * 2) return [chunk]
      const paragraphs = groupPieces(piecesFor(chunk, /\n{2,}/g), '\n\n')
      return paragraphs.flatMap(paragraph => {
        if (paragraph.content.length <= MAX * 2) return [paragraph]
        const sentences = groupPieces(piecesFor(paragraph, /(?<=[。！？；!?])\s*/g), '')
        return sentences.flatMap(sentence => sentence.content.length <= MAX * 2 ? [sentence] : hardSplit(sentence))
      })
    }

    let rawChunks: TrackedChunk[] = []
    let current = emptyChunk()
    let currentSectionCode: string | undefined
    const overlapTail = (content: string) => content.slice(-Math.min(180, Math.max(24, Math.floor(MAX * 0.2))))
    const pushCurrent = () => {
      const finished = trimTracked(current)
      if (finished.content) rawChunks.push(finished)
    }

    for (const block of eligible) {
      const text = block.normalizedContent
      if (!text) continue

      const isHeading = [BlockType.CHAPTER, BlockType.SECTION, BlockType.SUBSECTION].includes(block.blockType)
      const sectionCode = typeof block.source.sectionCode === 'string' && block.source.sectionCode.trim()
        ? block.source.sectionCode.trim()
        : undefined
      const sectionChanged = current.contributors.length > 0 && Boolean(sectionCode && currentSectionCode && sectionCode !== currentSectionCode)
      if (sectionChanged || (isHeading && current.content.length >= MIN && current.contributors.length > 0)) {
        pushCurrent()
        current = emptyChunk()
        appendText(current, text, block.blockIndex)
        appendSeparator(current, '\n')
        currentSectionCode = sectionCode
      } else if (current.content.length + text.length > MAX && current.content.length >= MIN) {
        pushCurrent()
        const overlap = overlapTail(current.content)
        current = sliceTracked(current, current.content.length - overlap.length, current.content.length)
        if (overlap) appendSeparator(current, '\n')
        appendText(current, text, block.blockIndex)
        appendSeparator(current, '\n')
        currentSectionCode = sectionCode
      } else {
        appendText(current, text, block.blockIndex, current.content ? '\n\n' : '')
        currentSectionCode = sectionCode || currentSectionCode
      }
    }
    pushCurrent()
    rawChunks = rawChunks.flatMap(forceSplit)

    return rawChunks.map((chunk, idx) => {
      const blockIndices = blockIndicesFor(chunk)
      const pages = blockIndices
        .flatMap(blockIndex => readBlockSourcePages(blocks.find(block => block.blockIndex === blockIndex)?.source))
      const pageStart = pages.length > 0 ? Math.min(...pages) : undefined
      const pageEnd = pages.length > 0 ? Math.max(...pages) : undefined

      return {
        content: chunk.content,
        metadata: {
          index: idx,
          total: rawChunks.length,
          contentType: this.inferChunkTypeFromBlocks(blockIndices, blocks),
          documentType: options.docType || 'other',
          blockCount: blockIndices.length,
          ...(pageStart !== undefined ? { pageStart, pageEnd } : {}),
        },
        blockIdRange: {
          blockIndices,
        },
      }
    })
  }

  /**
   * 将 blocks 写入数据库。
   */
  async saveBlocks(
    docId: number,
    kbId: number,
    blocks: DocumentBlockData[],
    db: PrismaClient | Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    // 先清除旧 blocks（幂等）
    await db.documentBlock.deleteMany({ where: { documentId: docId } })

    const data = blocks.map(b => ({
      documentId: docId,
      knowledgeBaseId: kbId,
      blockIndex: b.blockIndex,
      blockType: b.blockType,
      content: b.content,
      normalizedContent: b.normalizedContent,
      isPreviewVisible: b.isPreviewVisible,
      isRagEligible: b.isRagEligible,
      qualityLevel: b.qualityLevel,
      issueReasons: b.issueReasons.length > 0 ? b.issueReasons : undefined,
      stats: b.stats as any,
      source: b.source as any,
    }))
    // 批量插入（每次最多500条）
    for (let i = 0; i < data.length; i += 500) {
      await db.documentBlock.createMany({ data: data.slice(i, i + 500) })
    }
    this.logger.log(`[Blockify] Saved ${blocks.length} blocks for doc ${docId}`)
  }

  // ════════════════════════════════════════════════════════════════
  //  文本清洗（从 document-parser.service.ts 提取）
  // ════════════════════════════════════════════════════════════════

  /**
   * 轻量清洗：仅移除控制字符和不可见字符。
   * 适用于 content 字段。
   */
  lightClean(text: string): string {
    if (!text) return ''
    let t = text
    t = t.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\x9F]/g, '')
    // 保留合法 UTF-16 代理对，只移除孤立高/低代理项。旧规则会留下高代理项、
    // 删掉低代理项，形成 PostgreSQL JSON 无法接受的非法 Unicode。
    t = t.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/g, '')
    t = t.replace(/(^|[^\uD800-\uDBFF])([\uDC00-\uDFFF])/g, '$1')
    t = t.replace(/[￰-￿]/g, '')
    t = t.replace(new RegExp('[' + String.fromCodePoint(0x200B) + '-' + String.fromCodePoint(0x200F) + String.fromCodePoint(0x2028) + '-' + String.fromCodePoint(0x202F) + String.fromCodePoint(0xFEFF) + ']', 'g'), '')
    return t.trim()
  }

  /**
   * 全量清洗：移除所有噪声，适用于 normalizedContent 字段。
   */
  fullClean(text: string): string {
    if (!text) return ''
    let t = this.lightClean(text)

    // 移除私有区字符
    t = t.replace(/[-]/g, '')

    // 移除外来文字符
    t = t.replace(this.allForeignRe, '')
    // 补充范围（不分批的 regex）
    t = t.replace(/[฀-๿ༀ-࿿က-႟ក-៿຀-໿ഀ-ൿ஀-௿ఀ-౿ಀ-೿඀-෿ঀ-৿਀-੿઀-૿଀-୿؀-ۿ܀-ݏ֐-׿Ꭰ-᏿ᬀ-᭿Ѐ-ӿऀ-ॿሀ-፼ᮀ-ᮿⴰ-⵿ᰀ-᷿ᜀ-ᜟ]/g, '')
    t = t.replace(/[℁˗]/g, '')

    // 移除方框/占位字符
    t = t.replace(/[■-◿⬚-⭕✀-➿⟰-⟿⠀-⣿⬀-⯿⃐-⃿︀-️]/g, '')

    // 百分比图表噪声清理
    t = t.replace(/\d+%\s*[^\d%\s.,，。；;：:\dA-Za-z一-鿿㐀-䶿]{1,10}\s*\d+%/g, (m) => m.replace(/[^\d%\s]/g, ' ').replace(/\s+/g, ' ').trim())

    
    // 补充音节文字/扩展阿拉伯/杂项数学
    t = t.replace(new RegExp("[" + String.fromCodePoint(0x1400) + "-" + String.fromCodePoint(0x167F) + "]", "g"), "")
    t = t.replace(new RegExp("[" + String.fromCodePoint(0x0750) + "-" + String.fromCodePoint(0x077F) + "]", "g"), "")
    t = t.replace(new RegExp("[" + String.fromCodePoint(0x2980) + "-" + String.fromCodePoint(0x29FF) + "]", "g"), "")
    t = t.replace(new RegExp("[" + String.fromCodePoint(0x2100) + "-" + String.fromCodePoint(0x214F) + "]", "g"), "")
    // 没有图表来源身份时，数列、百分比和年份仍可能是题面事实。
    t = t.replace(/[\s]{2,}/g, " ")
    // 合并空白
    t = t.replace(/(\S)\s{3,}(\S)/g, '$1 $2')
    t = t.replace(/\s{2,}\n/g, '\n')
    t = t.replace(/\n{4,}/g, '\n\n')

    return t.trim()
  }

  // ════════════════════════════════════════════════════════════════
  //  分段与合并
  // ════════════════════════════════════════════════════════════════

  private segmentText(result: any): Array<{ content: string; source: BlockSource; metadata?: any }> {
    const contents = result.contents || []
    if (contents.length > 0) {
      return contents.map((c: any, i: number) => ({
        content: c.content || '',
        metadata: c.metadata || {},
        source: {
          parser: result.formatInfo?.parserVersion || result.formatInfo?.parser || 'unknown',
          parseVersion: 'v5',
          pageNumber: c.pageNumber || undefined,
          rawStartOffset: i,
          rawEndOffset: i + 1,
        },
      }))
    }

    // Fallback: split fullText
    const fullText = result.fullText || ''
    if (!fullText.trim()) return []
    const paragraphs = fullText.split(/\n\s*\n/).map(p => p.trim()).filter(p => p.length > 0)
    return paragraphs.map((text, i) => ({
      content: text,
      source: { parser: 'fallback', parseVersion: 'v5', rawStartOffset: i, rawEndOffset: i + 1 },
    }))
  }

  /**
   * ★ 大段二次切分 — 将超大 segment 按语义边界拆分为多个子 segment。
   *
   * 阈值：body 类文本 > 5000 chars 时触发切分。
   * 切分优先级：章节标题 → 节标题 → 页码标记 → 段落 → 句子 → 字符
   *
   * 每个子 segment 在 source 中记录 splitFromLargeSegment、splitIndex、splitTotal。
   */
  private forceSplitLargeSegments(
    segments: Array<{ content: string; source: BlockSource; blockType: BlockType }>,
  ): Array<{ content: string; source: BlockSource; blockType: BlockType }> {
    const MAX_BODY = 5000
    const MAX_TOC = 3000
    const MAX_OTHER = 4000

    const result: Array<{ content: string; source: BlockSource; blockType: BlockType }> = []
    for (const seg of segments) {
      const len = seg.content.length

      // 根据 blockType 决定截断阈值
      const threshold =
        seg.blockType === BlockType.BODY ? MAX_BODY :
        seg.blockType === BlockType.TOC ? MAX_TOC :
        MAX_OTHER

      if (len <= threshold) {
        // ★ 即使内容很短，如果包含多个「第X节」「第X章」标记，也应切分
        // 解决地图页中"第三节 撒哈拉以南非洲 撒哈拉以南非洲的位置和地形 第九章..."混在同一行的问题
        const secMarks = seg.content.match(/第[一二三四五六七八九十\d百]+[章节篇]/g);
        if (secMarks && secMarks.length >= 2) {
          const parts = seg.content.split(/(?=第[一二三四五六七八九十\d百]+[章节篇])/).filter(p => p.trim());
          if (parts.length > 1) {
            for (let pi = 0; pi < parts.length; pi++) {
              result.push({
                content: parts[pi].trim(),
                blockType: /第[一二三四五六七八九十\d百]+[章节篇]/.test(parts[pi]) ?
                  (/第[一二三四五六七八九十\d百]+章/.test(parts[pi]) ? BlockType.CHAPTER :
                   /第[一二三四五六七八九十\d百]+节/.test(parts[pi]) ? BlockType.SECTION : seg.blockType)
                  : seg.blockType,
                source: { ...seg.source, rawStartOffset: seg.source.rawStartOffset + pi, splitFromLargeSegment: true, splitIndex: pi, splitTotal: parts.length },
              });
            }
            continue;
          }
        }
        result.push(seg)
        continue
      }

      // 需要切分
      const parts = this.splitLargeSegment(seg.content, threshold)
      for (let i = 0; i < parts.length; i++) {
        result.push({
          content: parts[i],
          blockType: seg.blockType,
          source: {
            ...seg.source,
            rawStartOffset: seg.source.rawStartOffset,
            rawEndOffset: seg.source.rawEndOffset + i,
            splitFromLargeSegment: true,
            splitIndex: i,
            splitTotal: parts.length,
          },
        })
      }
    }
    return result
  }

  /**
   * 按优先级策略切分大段文本。
   */
  private splitLargeSegment(text: string, maxLen: number): string[] {
    if (!text || text.length <= maxLen) return [text]
    let t = text

    // 策略 1: 按章节标题切分（第X章）
    // 先尝试按行分割，检测章节标题行
    const lines = t.split('\n').filter(l => l.trim().length > 0)
    if (lines.length >= 3) {
      const chapterIndices: number[] = []
      for (let i = 0; i < lines.length; i++) {
        if (/^\s*第[一二三四五六七八九十\d百]+章/.test(lines[i]) ||
            /^\s*第[一二三四五六七八九十\d百]+节/.test(lines[i]) && lines[i].length < 100) {
          chapterIndices.push(i)
        }
      }
      // 如果有章节标题，按章节边界切分
      if (chapterIndices.length >= 2) {
        const parts: string[] = []
        for (let ci = 0; ci < chapterIndices.length; ci++) {
          const start = chapterIndices[ci]
          const end = ci + 1 < chapterIndices.length ? chapterIndices[ci + 1] : lines.length
          const partText = lines.slice(start, end).join('\n').trim()
          if (partText) {
            // 如果子段还是太长，递归切分
            if (partText.length > maxLen * 1.5) {
              parts.push(...this.splitLargeSegment(partText, maxLen))
            } else {
              parts.push(partText)
            }
          }
        }
        if (parts.length > 1) return parts
      }
    }

    // 策略 2: 按页码标记切分（数字+第X章）
    const pageMatches = t.match(/^\d{1,3}\s+第[一二三四五六七八九十\d百]+[章节篇]/gm)
    if (pageMatches && pageMatches.length >= 3) {
      const parts = t.split(/^(?=\d{1,3}\s+第[一二三四五六七八九十\d百]+[章节篇])/m).filter(p => p.trim())
      if (parts.length > 1) {
        const result: string[] = []
        for (const part of parts) {
          if (part.length > maxLen * 1.5) {
            result.push(...this.splitLargeSegment(part, maxLen))
          } else {
            result.push(part.trim())
          }
        }
        if (result.length > 1) return result
      }
    }

    // 策略 3: 按双换行（自然段落）切分
    const paragraphs = t.split(/\n\s*\n/).filter(p => p.trim().length > 0)
    if (paragraphs.length >= 3) {
      const parts = this.mergeToMaxLen(paragraphs, maxLen)
      if (parts.length > 1) return parts
    }

    // 策略 4: 按单行切分后合并
    const singleLines = t.split('\n').filter(l => l.trim().length > 0)
    if (singleLines.length >= 5) {
      const parts = this.mergeToMaxLen(singleLines, maxLen)
      if (parts.length > 1) return parts
    }

    // 策略 5: 按句子边界切分后合并
    const sentences = t.split(/(?<=[。！？；；!?;])\s*/).filter(s => s.trim().length > 0)
    if (sentences.length >= 3) {
      const parts = this.mergeToMaxLen(sentences, maxLen)
      if (parts.length > 1) return parts
    }

    // 策略 6: 字符硬切分（最后手段）
    return this.hardSplit(t, maxLen)
  }

  /**
   * 将多个文本片段合并为不超过 maxLen 的块。
   */
  private mergeToMaxLen(items: string[], maxLen: number): string[] {
    const result: string[] = []
    let current = ''
    for (const item of items) {
      if (!item.trim()) continue
      if (current.length + item.length > maxLen && current.length > 0) {
        result.push(current.trim())
        current = item
      } else {
        current += (current ? '\n\n' : '') + item
      }
    }
    if (current.trim().length > 0) result.push(current.trim())
    return result
  }

  /**
   * 字符硬切分（最后手段）。
   */
  private hardSplit(text: string, maxLen: number): string[] {
    const parts: string[] = []
    let pos = 0
    while (pos < text.length) {
      let end = Math.min(pos + maxLen, text.length)
      if (end < text.length) {
        // 在 .。！？处断开
        const lastPunct = text.lastIndexOf('。', end)
        if (lastPunct > pos + Math.floor(maxLen * 0.5)) end = lastPunct + 1
        else {
          const lastNL = text.lastIndexOf('\n', end)
          if (lastNL > pos + Math.floor(maxLen * 0.3)) end = lastNL + 1
        }
      }
      parts.push(text.substring(pos, end).trim())
      pos = end
    }
    return parts.filter(p => p.length > 0)
  }


  /**
   * ★ 在 mergeAdjacent 之前按章节标记切分。
   * 每个 segment 如果包含 2+ 个「第X节」「第X章」标记，按标记切分为多个独立 segment。
   */
  private splitBySectionMarkers(
    segments: Array<{ content: string; source: BlockSource; blockType: BlockType }>,
  ): Array<{ content: string; source: BlockSource; blockType: BlockType }> {
    const result: Array<{ content: string; source: BlockSource; blockType: BlockType }> = []
    // 带空格兼容的标记匹配：第 一 节、第 八 章 等
    const LOOSE_MARKER = /第\s*[一二三四五六七八九十\d百]+\s*[章节篇]/g
    const LOOSE_CHAPTER = /第\s*[一二三四五六七八九十\d百]+\s*章/
    const LOOSE_SECTION = /第\s*[一二三四五六七八九十\d百]+\s*节/
    for (const seg of segments) {
      const secMarks = seg.content.match(LOOSE_MARKER)
      if (secMarks && secMarks.length >= 2) {
        const parts = seg.content.split(/(?=第\s*[一二三四五六七八九十\d百]+\s*[章节篇])/).filter(p => p.trim())
        if (parts.length > 1) {
          for (let pi = 0; pi < parts.length; pi++) {
            const text = parts[pi].trim()
            // 判断是否为「本章学业要求」「本章练习」等章节内子标题
            const afterMarker = text.replace(/^第\s*[一二三四五六七八九十百\d]+\s*章\s*/, '')
            const isChapterSubSection = /^本\s*章/.test(afterMarker)
            // 判断是否为主章节标题
            const isChapterHeading = LOOSE_CHAPTER.test(text) && !isChapterSubSection
            const blockType = isChapterHeading ? BlockType.CHAPTER :
              LOOSE_SECTION.test(text) ? BlockType.SECTION : seg.blockType
            result.push({ content: text, blockType, source: { ...seg.source, rawStartOffset: seg.source.rawStartOffset + pi } })
          }
          continue
        }
      }
      result.push(seg)
    }
    return result
  }

  private mergeAdjacent(
    segments: Array<{ content: string; source: BlockSource; blockType: BlockType }>,
  ): Array<{ content: string; source: BlockSource; blockType: BlockType }> {
    if (segments.length <= 1) return segments
    const merged: typeof segments = []
    let current = { ...segments[0] }

    for (let i = 1; i < segments.length; i++) {
      const next = segments[i]
      // ★ 不跨越结构边界合并:
      //   - CHAPTER/SECTION/SUBSECTION 从不合并（每个章节独立）
      //   - EXERCISE 从不合并（每个练习/题块独立）
      //   - TABLE_TEXT 从不合并（表格保持独立）
      //   - NOISE 不合并
      const isBoundary = [BlockType.CHAPTER, BlockType.SECTION, BlockType.SUBSECTION,
        BlockType.EXERCISE, BlockType.TABLE_TEXT, BlockType.NOISE,
        BlockType.FIGURE_CAPTION].includes(current.blockType)
      const sameSourcePage = current.source.pageNumber === next.source.pageNumber
      const sameSection = current.source.sectionCode === next.source.sectionCode
      const sameTextbookBlockKey = current.source.textbookBlockKey === next.source.textbookBlockKey
      const sameKnowledgePointKeys = this.sameStringList(current.source.knowledgePointKeys, next.source.knowledgePointKeys)
      const sameContentRole = current.source.contentRole === next.source.contentRole
      const sameSourceOnly = current.source.sourceOnly === next.source.sourceOnly
      const sameRagEligible = current.source.ragEligible === next.source.ragEligible
      const sameSourcePages = JSON.stringify(current.source.sourcePages) === JSON.stringify(next.source.sourcePages)

      if (current.blockType === next.blockType && !isBoundary && sameSourcePage && sameSection
        && sameTextbookBlockKey && sameKnowledgePointKeys && sameContentRole && sameSourceOnly && sameRagEligible && sameSourcePages) {
        current.content += '\n\n' + next.content
        current.source.rawEndOffset = next.source.rawEndOffset
      } else {
        merged.push(current)
        current = { ...next }
      }
    }
    merged.push(current)
    return merged
  }

  // ════════════════════════════════════════════════════════════════
  //  Block 分类
  // ════════════════════════════════════════════════════════════════

  private classifyBlock(
    segment: { content: string; source: BlockSource; metadata?: any },
    _index: number,
    _allSegments: Array<{ content: string; source: BlockSource }>,
  ): BlockType {
    const text = segment.content.trim()
    const stats = this.computeStats(text)
    const len = stats.charCount
    const semanticType = readSemanticTextbookBlockType(segment.metadata)
    if (semanticType) return semanticType

    // ★ 优先使用解析器传递的元数据（docx 标题层级/表格标记）
    const metaType = segment.metadata?.type
    const metaLevel = segment.metadata?.level
    if (metaType === 'heading' && metaLevel) {
      if (metaLevel <= 1) return BlockType.CHAPTER
      if (metaLevel === 2) return BlockType.SECTION
      return BlockType.SUBSECTION
    }
    if (metaType === 'table') return BlockType.TABLE_TEXT

    const numericInTextContext = /\d/.test(text)
      && Number.isInteger(segment.source.pageNumber)
      && !this.matchCopyright(text) && !this.matchHeaderFooter(text)
      && _allSegments.some(other => other.source.pageNumber === segment.source.pageNumber
        && /[一-鿿]/.test(other.content)
        && !this.matchCopyright(other.content) && !this.matchHeaderFooter(other.content))
    // 1. NOISE
    if (len < 10 && !numericInTextContext) return BlockType.NOISE
    if (stats.rareCharRatio > 0.3) return BlockType.NOISE
    if (stats.chineseRatio < 0.02 && stats.digitRatio > 0.6 && !numericInTextContext) return BlockType.NOISE
    if (this.matchChartNoise(text, stats) && !numericInTextContext) return BlockType.NOISE

    // 2. COPYRIGHT
    if (this.matchCopyright(text)) return BlockType.COPYRIGHT

    // 3. HEADER_FOOTER
    if (this.matchHeaderFooter(text)) return BlockType.HEADER_FOOTER

    // 4. TOC
    if (this.matchToc(text)) return BlockType.TOC

    // 5. CHAPTER / SECTION / SUBSECTION
    const headingType = this.matchHeading(text)
    if (headingType) return headingType

    // 6. EXERCISE
    if (this.matchExercise(text)) return BlockType.EXERCISE

    // 6.5 ★ 检测 SECTION A/B / Part 1 / Unit 1 等
    if (/^(SECTION|Section|Part|PART|UNIT|Unit|TOPIC|Topic|Module)\s+[A-Z\d]/i.test(text) && text.length < 50) {
      return BlockType.SECTION
    }

    // 6.6 ★ 检测编号题项 "1a." "1b." "(1)" 等短行→EXERCISE
    if (/^\d+[a-zA-Z]?[\.、．]\s/.test(text) && text.length < 120) return BlockType.EXERCISE
    if (/^[\(（]\d+[\)）]\s/.test(text) && text.length < 120) return BlockType.EXERCISE
    if (/^[①②③④⑤⑥⑦⑧⑨⑩]/.test(text) && text.length < 100) return BlockType.EXERCISE

    // 7. FIGURE_CAPTION
    if (this.matchFigureCaption(text)) return BlockType.FIGURE_CAPTION

    // 8. TABLE_TEXT
    if (this.matchTableText(text)) return BlockType.TABLE_TEXT

    // 9. APPENDIX
    if (this.matchAppendix(text)) return BlockType.APPENDIX

    // 10. BODY (default for content with Chinese or substantial English text)
    if (stats.chineseRatio > 0.03) return BlockType.BODY
    if (text.length >= 50 && /[a-zA-Z]{3,}/.test(text)) {
      const alphaRatio = (text.match(/[a-zA-Z]/g) || []).length / text.length;
      // 英文正文（字母占比 > 25%）
      if (alphaRatio > 0.25) return BlockType.BODY;
      // 英汉混合内容
      if (stats.chineseRatio > 0.01 && alphaRatio > 0.1) return BlockType.BODY;
    }

    return BlockType.UNKNOWN;
  }

  // ─── match* 纯函数 ───

  private matchCopyright(text: string): boolean {
    const copyrightScore = [/ISBN/i, /定价/, /出版/, /印刷/, /发行/, /版\s*次/, /字\s*数/, /开\s*本/, /印\s*张/, /书\s*号/, /审图号/, /绿\s*色\s*印\s*刷/, /著作权/, /版权所有/, /违者必究/, /举报电话/, /价格批准/, /责任编辑/, /封面设计/, /责任校对/].filter(p => p.test(text)).length
    return copyrightScore >= 2 || /^[◎]?ISBN/i.test(text) || /^定价[：:]\s*[\d.]+元/.test(text)
  }

  private matchHeaderFooter(text: string): boolean {
    return /^第?\s*\d+\s*页\s*[/|]\s*(?:共\s*)?\d+\s*页?$/m.test(text) ||
      /^页码[：:]\s*\d+[/|]\d+$/m.test(text)
  }

  private matchToc(text: string): boolean {
    if (/^(目\s*录|Contents|TOC|目次)/i.test(text) && text.split('\n').length > 3) return true
    // ★ 多行TOC检测：逐行检查 "…/... + 页码"
    const lines = text.split('\n').filter(l => l.trim().length > 0)
    if (lines.length >= 2) {
      let tocLineCount = 0
      let hasChapterRef = false
      for (const line of lines) {
        if (/…{3,}\s*\d+\s*$/.test(line.trim()) || /\.{4,}\s*\d+\s*$/.test(line.trim())) tocLineCount++
        if (/第[一二三四五六七八九十\d百]+[章节篇课]/.test(line)) hasChapterRef = true
      }
      if (tocLineCount >= 3 && hasChapterRef) return true
    }
    // 单行降级检测
    const hasDots = /…{3,}/.test(text) || /\.{4,}/.test(text)
    const hasChapterRef = /第[一二三四五六七八九十\d百]+[章节篇]/.test(text)
    return hasDots && hasChapterRef && /\d+\s*$/.test(text.trim())
  }

  private matchHeading(text: string): BlockType | null {
    if (text.length > 100) return null
    if (/^第[一二三四五六七八九十\d百]+章/.test(text)) {
      // 章标题检测：短标题且不含节标记→真正章标题
      if (/第\s*[一二三四五六七八九十\d百]+\s*节/.test(text)) return BlockType.SECTION
      const afterTitle = text.replace(/^第[一二三四五六七八九十\d百]+章\s*/, '').trim()
      if (/^本\s*章/.test(afterTitle)) return BlockType.SECTION
      if (afterTitle.length < 15) return BlockType.CHAPTER
      return BlockType.SECTION
    }
    if (/^第[一二三四五六七八九十\d百]+节/.test(text)) return BlockType.SECTION
    if (/^第[一二三四五六七八九十\d百]+[篇课单元部]/.test(text)) return BlockType.SECTION
    if (/^(Unit|Lesson|Chapter)\s+\d+/i.test(text) && text.length < 40) return BlockType.CHAPTER
    if (/^Section\s+[A-Z\d]/i.test(text) && text.length < 50) return BlockType.SECTION
    if (/^学习与探究/.test(text)) return BlockType.SECTION
    if (/^跨学科/.test(text)) return BlockType.SECTION
    if (/^\d+[\.、]\s+/.test(text) && text.length < 80) return BlockType.SUBSECTION
    if (/^[一二三四五六七八九十]+[、]/.test(text) && text.length < 60) return BlockType.SUBSECTION
    return null
  }

  private matchExercise(text: string): boolean {
    if (/^(复习题|习题|练习\s*[题卷]|检测|单元测试|综合练习|思考题)/.test(text)) return true
    const exerciseKeywords = (text.match(/习题|练习|复习题|试一试|做一做|思考题/gi) || []).length
    return exerciseKeywords >= 3 && text.length < 600
  }

  private matchFigureCaption(text: string): boolean {
    return (/^[\(（]?[图表]\s*\d+[\.\-．]\s*\d+[\)）]?/.test(text) || /^图\s*\d+[-\.]/.test(text)) && text.length < 120
  }

  private matchTableText(text: string): boolean {
    const pipeCount = (text.match(/\|/g) || []).length
    const tabCount = (text.match(/\t/g) || []).length
    return (pipeCount >= 3 || tabCount >= 3) && text.length < 200
  }

  private matchAppendix(text: string): boolean {
    return /^附\s*录/i.test(text) || /^参考[答案|文献]/.test(text) || /^(后记|跋)/.test(text) || /^(索引|参考文献|主要参考)/.test(text)
  }

  private matchChartNoise(text: string, stats: BlockStats): boolean {
    // 1. 连续百分比 + 低中文（原逻辑）
    if (stats.chineseRatio < 0.15 && stats.digitRatio > 0.3) {
      const pctCount = (text.match(/%/g) || []).length
      if (pctCount >= 3) return true
    }
    // 2. 坐标轴数字序列：3+ 个连续 3-4 位数字
    if (/d{3,4}s+d{3,4}s+d{3,4}/.test(text) && stats.chineseRatio < 0.2) return true
    // 3. 连续百分比链：2+ 个百分比值
    if (/d+%s+d+%/.test(text) && stats.chineseRatio < 0.2 && stats.digitRatio > 0.3) return true
    // 4. 异常符号密集：音节文字/扩展阿拉伯/特定残留
    const abnormalSymbols = /[ᘼݖ⦋℘ㆠⓠχᆮࣷϧ]/g
    const abMatch = text.match(abnormalSymbols)
    if (abMatch && abMatch.length >= 2 && stats.chineseRatio < 0.3) return true
    return false
  }

  // ════════════════════════════════════════════════════════════════
  //  统计与质量
  // ════════════════════════════════════════════════════════════════

  private computeStats(text: string): BlockStats {
    if (!text) return { charCount: 0, chineseRatio: 0, digitRatio: 0, symbolRatio: 0, rareCharRatio: 0, chartNoiseScore: 0, layoutNoiseScore: 0 }
    const len = text.length
    const cjkCount = (text.match(/[一-鿿]/g) || []).length
    const digitCount = (text.match(/\d/g) || []).length
    const symbolCount = (text.match(/[，。！？；：、""''（）《》【】—…·,.!?;:()\-+×÷=<>/%]/g) || []).length
    const foreignCount = this.countForeign(text)
    return {
      charCount: len,
      chineseRatio: cjkCount / len,
      digitRatio: digitCount / len,
      symbolRatio: symbolCount / len,
      rareCharRatio: foreignCount / len,
      chartNoiseScore: 0,
      layoutNoiseScore: 0,
    }
  }

  private countForeign(text: string): number {
    this.allForeignRe.lastIndex = 0
    const m = text.match(this.allForeignRe)
    return m ? m.length : 0
  }

  private computeQualityLevel(blockType: BlockType, text: string): QualityLevel {
    if (!text) return 'FAILED'
    const stats = this.computeStats(text)
    if (blockType === BlockType.NOISE) return 'FAILED'
    if (blockType === BlockType.UNKNOWN) return 'WARNING'
    if (stats.rareCharRatio > 0.2) return 'FAILED'
    if (stats.chineseRatio < 0.02 && stats.digitRatio > 0.8) return 'WARNING'
    return 'PASS'
  }

  private collectIssues(blockType: BlockType, text: string): string[] {
    const issues: string[] = []
    const stats = this.computeStats(text)
    if (stats.rareCharRatio > 0.05) issues.push(`外来文字符比例 ${(stats.rareCharRatio * 100).toFixed(1)}%`)
    if (stats.chineseRatio < 0.1) issues.push(`中文比例低 ${(stats.chineseRatio * 100).toFixed(0)}%`)
    if (stats.digitRatio > 0.5) issues.push(`数字比例高 ${(stats.digitRatio * 100).toFixed(0)}%`)
    return issues
  }

  private inferChunkTypeFromBlocks(blockIndices: number[], blocks: DocumentBlockData[]): 'body' | 'reference' | 'exercise' | 'noise' {
    const relevant = blocks.filter(b => blockIndices.includes(b.blockIndex))
    const types = new Set(relevant.map(b => b.blockType))
    if (types.has(BlockType.EXERCISE) && !types.has(BlockType.BODY)) return 'exercise'
    if (types.has(BlockType.APPENDIX)) return 'reference'
    if (types.has(BlockType.NOISE)) return 'noise'
    return 'body'
  }

  private setVisibilityFlags(blocks: Omit<DocumentBlockData, 'isPreviewVisible' | 'isRagEligible'>[]): DocumentBlockData[] {
    return blocks.map(block => ({
      ...block,
      isPreviewVisible: PREVIEW_VISIBLE_TYPES.has(block.blockType) && block.qualityLevel !== 'FAILED',
      isRagEligible: block.source.sourceOnly !== true && block.source.ragEligible !== false && RAG_ELIGIBLE_TYPES.has(block.blockType) && block.qualityLevel !== 'FAILED',
    }))
  }

  private sameStringList(left: string[] | undefined, right: string[] | undefined): boolean {
    return left === right || Boolean(left && right && left.length === right.length && left.every((value, index) => value === right[index]))
  }
}

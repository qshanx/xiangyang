/**
 * OutlineService
 *
 * 从教材PDF完整原始文本中提取结构化章节目录（DocumentOutline / DocumentSection）。
 * 独立于 chunk 边界，解决目录跨 chunk 遗漏问题。
 *
 * 章节提取规则：
 *   1. 扫描全文匹配 "第X章 XXXX" 格式
 *   2. 支持中英文数字混用（第十二章、第12章）
 *   3. 小节提取：章节下的 "1  XXX" / "2  XXX" 编号
 *   4. 支持综合与实践、总复习题等特殊章节
 *   5. 去重：同一章标题在全文出现多次时只取首次
 */
import { Injectable, Logger } from '@nestjs/common'
import { Inject } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'

export interface OutlineEntry {
  chapterNo: number
  chapterLabel: string
  chapterTitle: string
  sections: Array<{ sectionNo: string; sectionTitle: string; pageNumber?: number }>
  pageStart?: number
  pageEnd?: number
  sourceText?: string
  confidence: 'high' | 'medium' | 'low'
}

export interface OutlinePageContent {
  pageNumber?: number | null
  pageType?: string
  content: string
}

@Injectable()
export class OutlineService {
  private readonly logger = new Logger(OutlineService.name)

  // 中文数字 → 阿拉伯数字
  private readonly CHINESE_NUM: Record<string, number> = {
    '一':1,'二':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10,
    '十一':11,'十二':12,'十三':13,'十四':14,'十五':15,'十六':16,'十七':17,'十八':18,'十九':19,'二十':20,
  }

  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  extractOutlineFromPages(pages: OutlinePageContent[]): OutlineEntry[] {
    const orderedPages = pages
      .filter(page => page.content?.trim())
      .map((page, index) => ({ ...page, pageNumber: page.pageNumber ?? index + 1 }))
      .sort((a, b) => (a.pageNumber || 0) - (b.pageNumber || 0))
    if (orderedPages.length === 0) return []

    const tocPages = orderedPages.filter(page => this.isTocPage(page))
    const tocText = tocPages.map(page => page.content).join(' ')
    const entries = tocText ? this.extractOutlineFromToc(tocText) : []
    const result = entries.length > 0
      ? entries
      : this.extractOutline(orderedPages.map(page => page.content).join('\n'))

    this.attachPdfPages(result, orderedPages, new Set(tocPages.map(page => page.pageNumber)))
    return result
  }

  /**
   * 从全文原始文本中提取结构化章节目录。
   * @param fullText 文档完整原始文本
   * @returns 提取到的章节列表（按章号排序）
   */
  extractOutline(fullText: string): OutlineEntry[] {
    if (!fullText || fullText.trim().length === 0) return []

    const entries: OutlineEntry[] = []
    const seenChapters = new Set<number>()

    // ★ 检测英文教材模式（Unit/Topic/Section）
    const hasUnitPattern = /^Unit\s+\d+/im.test(fullText)
    const hasChapterPattern = /第[一二三四五六七八九十\d百]+章/.test(fullText)

    if (hasUnitPattern && !hasChapterPattern) {
      // ★ 改进的 Unit 提取：过滤空标题、长段落、重复取最佳
      const unitRe = /^Unit\s+(\d+)\s*[.．、]?\s*([^\n]{0,80})/gim
      const unitCandidates = new Map<number, { title: string; match: string }>()
      let um: RegExpExecArray | null
      while ((um = unitRe.exec(fullText)) !== null) {
        const unitNum = parseInt(um[1])
        const rawTitle = (um[2] || '').trim()
        if (unitNum < 1 || unitNum > 30) continue
        if (!rawTitle || rawTitle.length < 3) continue
        if (rawTitle.length > 60) continue

        const existing = unitCandidates.get(unitNum)
        if (!existing || rawTitle.length < existing.title.length) {
          unitCandidates.set(unitNum, { title: rawTitle, match: um[0] })
        }
      }
      const sortedUnits = [...unitCandidates.entries()].sort((a, b) => a[0] - b[0])
      for (const [unitNum, { title, match }] of sortedUnits) {
        entries.push({
          chapterNo: unitNum,
          chapterLabel: 'Unit ' + unitNum,
          chapterTitle: this.cleanChapterTitle(title),
          sections: [],
          sourceText: match,
          confidence: 'high' as const,
        })
      }
      // 提取 Topic / Section 分配给对应的 Unit
      for (const entry of entries) {
        const uIdx = fullText.indexOf(entry.chapterLabel)
        const nextIdx = entries.indexOf(entry) < entries.length - 1
          ? fullText.indexOf(entries[entries.indexOf(entry) + 1].chapterLabel)
          : fullText.length
        const uText = uIdx >= 0 ? fullText.substring(uIdx, nextIdx > uIdx ? nextIdx : fullText.length) : ''

        const topicRe = /^Topic\s+(\d+)\s*[.．、]?\s*([^\n]{0,80})/gim
        let tm: RegExpExecArray | null
        while ((tm = topicRe.exec(uText)) !== null) {
          const tTitle = (tm[2] || '').trim()
          if (tTitle) entry.sections.push({ sectionNo: 'Topic ' + tm[1], sectionTitle: tTitle })
        }

        const secRe = /^(Section\s+[A-Z])\s*[.．、]?\s*([^\n]{0,80})?/gim
        let sm: RegExpExecArray | null
        while ((sm = secRe.exec(uText)) !== null) {
          const sLabel = 'Section ' + sm[1]
          const sTitle = (sm[2] || '').trim()
          entry.sections.push({ sectionNo: sLabel, sectionTitle: sTitle })
        }
      }
      if (entries.length > 0) {
        this.logger.log('[OutlineService] English textbook: ' + entries.length + ' units extracted')
        for (const e of entries) {
          this.logger.log('[OutlineService]   ' + e.chapterLabel + ' ' + e.chapterTitle + ' (' + e.sections.length + ' sections)')
        }
        entries.sort((a, b) => a.chapterNo - b.chapterNo)
        return entries
      }
    }

    // ── 1. 提取章级标题 ──
    let match: RegExpExecArray | null

    // 先试中文数字 "第七章 二元一次方程组"
    const chMatches: Array<{ match: string; ch: string; title: string; index: number }> = []
    const re1 = /第([一二三四五六七八九十二十三十]+)章\s*([^\n]+)/g
    while ((match = re1.exec(fullText)) !== null) {
      const chStr = match[1]
      const rawTitle = match[2].trim()
      const chNum = this.parseChineseNumber(chStr)
      if (!chNum || !rawTitle) continue

      // ★ 正式章节标题 vs 引导语区分
      // 正式章节标题格式: "第六章 特殊平行四边形"（后跟名词性短语）
      // 引导语格式: "第六章的学习" "第九章中你会探个究竟"（后跟"的""中""里"等功能词）
      const guideWordAfterChapter = /^的[学讲探研讨]|^中你|^里你|^的学习|^的探究|^你会|^我们/.test(rawTitle)
      // 正式章节标题: 4-12字，为教材章节名（名词性）
      const isFormalTitle = !guideWordAfterChapter && rawTitle.length >= 2 && rawTitle.length <= 20

      if (isFormalTitle && !seenChapters.has(chNum)) {
        const isSpecial = /习题|回顾|复习|综合|实践|※|★/.test(rawTitle)
        seenChapters.add(chNum)
        chMatches.push({
          match: match[0],
          ch: chStr,
          title: rawTitle,
          index: match.index,
        })
        entries.push({
          chapterNo: chNum,
          chapterLabel: `第${chStr}章`,
          chapterTitle: this.cleanChapterTitle(rawTitle),
          sections: [],
          sourceText: match[0],
          confidence: isSpecial ? 'medium' : 'high',
        })
      }
    }

    // 再试阿拉伯数字（补漏）
    const re2 = /第(\d+)章\s*([^\n]+)/g
    while ((match = re2.exec(fullText)) !== null) {
      const chNum = parseInt(match[1])
      const title = match[2].trim()
      if (chNum >= 1 && chNum <= 30 && title && !seenChapters.has(chNum)) {
        const isSpecial = /习题|回顾|复习|综合|实践|※|★/.test(title)
        seenChapters.add(chNum)
        entries.push({
          chapterNo: chNum,
          chapterLabel: `第${chNum}章`,
          chapterTitle: this.cleanChapterTitle(title),
          sections: [],
          sourceText: match[0],
          confidence: isSpecial ? 'medium' : 'high',
        })
      }
    }

    // ★ 提取"第X单元"结构（语文/历史/道法等教材的单元制）
    const unitRe1 = /第([一二三四五六七八九十百零]+)单元\s*([^\n]{0,40})/g
    while ((match = unitRe1.exec(fullText)) !== null) {
      const unitStr = match[1]
      const rawTitle = (match[2] || '').trim()
      const unitNum = this.parseChineseNumber(unitStr)
      if (!unitNum) continue
      // 单元编号使用100+偏移，不与章冲突（第一单元→101，第二单元→102...）
      const entryNo = 100 + unitNum
      if (seenChapters.has(entryNo)) continue
      seenChapters.add(entryNo)
      entries.push({
        chapterNo: entryNo,
        chapterLabel: `第${unitStr}单元`,
        chapterTitle: this.cleanChapterTitle(rawTitle || ''),
        sections: [],
        sourceText: match[0],
        confidence: rawTitle ? 'high' : 'medium',
      })
    }
    // 阿拉伯数字单元（补漏）
    const unitRe2 = /第(\d+)单元\s*([^\n]{0,40})/g
    while ((match = unitRe2.exec(fullText)) !== null) {
      const unitNum = parseInt(match[1])
      const rawTitle = (match[2] || '').trim()
      const entryNo = 100 + unitNum
      if (unitNum < 1 || unitNum > 20 || seenChapters.has(entryNo)) continue
      seenChapters.add(entryNo)
      entries.push({
        chapterNo: entryNo,
        chapterLabel: `第${unitNum}单元`,
        chapterTitle: this.cleanChapterTitle(rawTitle || ''),
        sections: [],
        sourceText: match[0],
        confidence: rawTitle ? 'high' : 'medium',
      })
    }

    // ★ 提取中文数字章节（青岛版等教材的"一 大数知多少"格式）
    const cnChapterRe = /^([一二三四五六七八九十])\s+(\S{2,30})/gm
    while ((match = cnChapterRe.exec(fullText)) !== null) {
      const chStr = match[1]
      const title = match[2].trim()
      const chNum = this.parseChineseNumber(chStr)
      if (!chNum || chNum < 1 || chNum > 20) continue
      if (seenChapters.has(chNum)) continue
      // 跳过常见非章节词
      if (/^[的了个是就也在和与有都]/ .test(title)) continue
      if (title.length < 2 || title.length > 30) continue
      seenChapters.add(chNum)
      entries.push({
        chapterNo: chNum,
        chapterLabel: `第${chStr}章`,
        chapterTitle: this.cleanChapterTitle(title),
        sections: [],
        sourceText: match[0],
        confidence: 'high',
      })
    }

    // 按章号排序
    entries.sort((a, b) => a.chapterNo - b.chapterNo)

    // ── 2. 提取节级标题 ──
    // 对每个章节，在全文定位该章范围，提取 "1  XXX" 格式的小节
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i]
      const chapterEnd = i < entries.length - 1
        ? fullText.indexOf(entries[i + 1].chapterLabel)
        : fullText.length

      const chapterText = chapterEnd > 0
        ? fullText.substring(fullText.indexOf(entry.chapterLabel), chapterEnd)
        : ''

      if (!chapterText) continue

      // 提取小节：行首编号 + 中文标题
      // PDF提取的格式为 "1  认识二元一次方程组 ....................2"
      // 用 [^.] 捕获句点前的标题部分
      const sectionRe = /^(\d{1,2})\s+([^.]{2,40})/gm
      let secMatch: RegExpExecArray | null
      const seenSections = new Set<string>()

      while ((secMatch = sectionRe.exec(chapterText)) !== null) {
        const secNo = secMatch[1]
        let secTitle = secMatch[2].trim()

        // 质量过滤：忽略习题/变量/单位行
        if (secTitle.length < 2 || secTitle.length > 36) continue
        if (/[xXyYzZ=+\-*/]/.test(secTitle)) continue
        if (/\d+/.test(secTitle) && /元|kg|cm|m2|g|人|枚|个|只|棵/.test(secTitle)) continue
        if (/^[\d\s]+$/.test(secTitle)) continue
        if (/[。？“”‘’（）\)]/.test(secTitle)) continue
        if (/min|max|℃/.test(secTitle)) continue
        if (/习题|复习|练习|综合|实践|※|★|答案|解题|提示|思路|分析|回顾|思考/.test(secTitle)) continue
        const num = parseInt(secNo)
        if (num < 1 || num > 20) continue
        if (seenSections.has(secNo)) continue

        seenSections.add(secNo)
        entry.sections.push({
          sectionNo: secNo,
          sectionTitle: this.cleanChapterTitle(secTitle),
        })
      }
    }

    this.logger.log(`[OutlineService] Extracted ${entries.length} chapters from text (${fullText.length} chars)`)
    for (const e of entries) {
      this.logger.log(`[OutlineService]   ${e.chapterLabel} ${e.chapterTitle} (${e.sections.length} sections)`)
    }

    return entries
  }

  private extractOutlineFromToc(rawText: string): OutlineEntry[] {
    const text = rawText.replace(/\s+/g, ' ').trim()
    const entries: OutlineEntry[] = []
    const chapterMatches: Array<{ index: number; end: number; entry: OutlineEntry }> = []
    const chapterRe = /第([一二三四五六七八九十百\d]+)章\s+(.{1,30}?)\s+(?=(?:※\s*)?\d{1,2}\s+)/g
    let match: RegExpExecArray | null

    while ((match = chapterRe.exec(text)) !== null) {
      const chapterNo = /^\d+$/.test(match[1]) ? Number(match[1]) : this.parseChineseNumber(match[1])
      const chapterTitle = this.cleanChapterTitle(match[2])
      if (!chapterNo || !chapterTitle || entries.some(entry => entry.chapterNo === chapterNo)) continue
      const entry: OutlineEntry = {
        chapterNo,
        chapterLabel: `第${match[1]}章`,
        chapterTitle,
        sections: [],
        sourceText: match[0].trim(),
        confidence: 'high',
      }
      entries.push(entry)
      chapterMatches.push({ index: match.index, end: chapterRe.lastIndex, entry })
    }

    const specialStart = text.indexOf('综合与实践')
    const reviewStart = text.indexOf('总复习题')
    for (let index = 0; index < chapterMatches.length; index++) {
      const current = chapterMatches[index]
      const nextChapter = chapterMatches[index + 1]?.index ?? text.length
      const segmentEnd = Math.min(
        nextChapter,
        specialStart > current.end ? specialStart : text.length,
        reviewStart > current.end ? reviewStart : text.length,
      )
      current.entry.sections = this.extractTocSections(text.slice(current.end, segmentEnd))
    }

    if (specialStart >= 0) {
      const end = reviewStart > specialStart ? reviewStart : text.length
      entries.push({
        chapterNo: 1001,
        chapterLabel: '综合与实践',
        chapterTitle: '',
        sections: this.extractTocSpecialSections(text.slice(specialStart + '综合与实践'.length, end)),
        sourceText: '综合与实践',
        confidence: 'high',
      })
    }
    if (reviewStart >= 0) {
      entries.push({
        chapterNo: 1002,
        chapterLabel: '总复习题',
        chapterTitle: '',
        sections: [],
        sourceText: '总复习题',
        confidence: 'high',
      })
    }

    return entries
  }

  private extractTocSections(segment: string): OutlineEntry['sections'] {
    const matches: Array<{ index: number; value: OutlineEntry['sections'][number] }> = []
    const numberedRe = /(?:^|\s)(?:※\s*)?(\d{1,2})\s+(.{2,60}?)\s*[.…]{4,}\s*(\d{1,3})(?=\s|$)/g
    let match: RegExpExecArray | null
    while ((match = numberedRe.exec(segment)) !== null) {
      const sectionNumber = Number(match[1])
      if (sectionNumber < 1 || sectionNumber > 20) continue
      matches.push({
        index: match.index,
        value: {
          sectionNo: match[1],
          sectionTitle: this.cleanChapterTitle(match[2]),
          pageNumber: Number(match[3]),
        },
      })
    }

    const namedPatterns: Array<{ sectionNo: string; pattern: RegExp }> = [
      { sectionNo: '专题', pattern: /(?:★\s*)?(问题解决策略[:：]\s*[^.…]{1,40})\s*[.…]{4,}\s*(\d{1,3})/g },
      { sectionNo: '回顾', pattern: /(回顾与思考)\s*[.…]{4,}\s*(\d{1,3})/g },
      { sectionNo: '复习题', pattern: /(复习题)\s*[.…]{4,}\s*(\d{1,3})/g },
    ]
    for (const item of namedPatterns) {
      while ((match = item.pattern.exec(segment)) !== null) {
        matches.push({
          index: match.index,
          value: {
            sectionNo: item.sectionNo,
            sectionTitle: this.cleanChapterTitle(match[1]),
            pageNumber: Number(match[2]),
          },
        })
      }
    }

    return matches
      .sort((a, b) => a.index - b.index)
      .map(item => item.value)
      .filter((section, index, all) => all.findIndex(item => item.sectionNo === section.sectionNo) === index)
  }

  private extractTocSpecialSections(segment: string): OutlineEntry['sections'] {
    const sections: OutlineEntry['sections'] = []
    const itemRe = /(?:^|\s)([^.…]{2,50}?)\s*[.…]{4,}\s*(\d{1,3})(?=\s|$)/g
    let match: RegExpExecArray | null
    while ((match = itemRe.exec(segment)) !== null) {
      const title = this.cleanChapterTitle(match[1])
      if (!title) continue
      sections.push({ sectionNo: String(sections.length + 1), sectionTitle: title, pageNumber: Number(match[2]) })
    }
    return sections
  }

  private attachPdfPages(
    entries: OutlineEntry[],
    pages: Array<OutlinePageContent & { pageNumber: number }>,
    tocPageNumbers: Set<number | null | undefined>,
  ): void {
    const contentPages = pages.filter(page => !tocPageNumbers.has(page.pageNumber))
    const compact = (value: string) => value.replace(/\s+/g, '')
    const findPage = (needle: string, start = 0, end = Number.MAX_SAFE_INTEGER) => {
      const target = compact(needle)
      return contentPages.find(page =>
        page.pageNumber >= start && page.pageNumber <= end && compact(page.content).includes(target),
      )?.pageNumber
    }

    for (const entry of entries) {
      entry.pageStart = findPage(`${entry.chapterLabel}${entry.chapterTitle}`)
        ?? findPage(entry.chapterLabel)
    }

    const offsets: number[] = []
    const printedPages = new Map<OutlineEntry['sections'][number], number>()
    const matchedPages = new Map<OutlineEntry['sections'][number], number>()
    for (let index = 0; index < entries.length; index++) {
      const entry = entries[index]
      const nextStart = entries[index + 1]?.pageStart ?? Number.MAX_SAFE_INTEGER
      for (const section of entry.sections) {
        const printedPage = section.pageNumber
        if (printedPage !== undefined) printedPages.set(section, printedPage)
        const actualPage = findPage(section.sectionTitle, entry.pageStart || 0, nextStart - 1)
        if (actualPage !== undefined) {
          if (printedPage !== undefined) offsets.push(actualPage - printedPage)
          matchedPages.set(section, actualPage)
        }
      }
    }

    const pageOffset = this.mostCommonNumber(offsets)
    for (let index = 0; index < entries.length; index++) {
      const entry = entries[index]
      const nextStart = entries[index + 1]?.pageStart ?? Number.MAX_SAFE_INTEGER
      for (const section of entry.sections) {
        const printedPage = printedPages.get(section)
        const mappedPage = printedPage !== undefined && pageOffset !== undefined
          ? printedPage + pageOffset
          : undefined
        if (mappedPage !== undefined && mappedPage >= (entry.pageStart || 0) && mappedPage < nextStart) {
          section.pageNumber = mappedPage
        } else {
          section.pageNumber = matchedPages.get(section)
        }
      }
    }

    const lastPage = Math.max(...pages.map(page => page.pageNumber))
    for (let index = 0; index < entries.length; index++) {
      const entry = entries[index]
      if (!entry.pageStart) {
        const firstSectionPage = entry.sections.find(section => section.pageNumber)?.pageNumber
        if (firstSectionPage) entry.pageStart = firstSectionPage
      }
      entry.pageEnd = entries[index + 1]?.pageStart
        ? entries[index + 1].pageStart! - 1
        : lastPage
    }
  }

  private isTocPage(page: OutlinePageContent): boolean {
    if (page.pageType === 'toc') return true
    if (/(^|\s)目\s*录(\s|$)/.test(page.content)) return true
    return (page.content.match(/[.…]{4,}/g) || []).length >= 3
  }

  private mostCommonNumber(values: number[]): number | undefined {
    if (values.length === 0) return undefined
    const counts = new Map<number, number>()
    for (const value of values) counts.set(value, (counts.get(value) || 0) + 1)
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0]
  }

  /**
   * 将提取到的 outline 持久化到数据库。
   * 先清除该文档已有的 outline，再写入新的。
   * 同时计算并存储每个章节的 chunkStartIndex / chunkEndIndex。
   */
  async saveOutline(docId: number, entries: OutlineEntry[]): Promise<void> {
    if (entries.length === 0) return

    // 获取该文档的 chunk 列表 → 用于计算章节范围
    const chunks = await this.prisma.knowledgeChunk.findMany({
      where: { documentId: docId },
      orderBy: { chunkIndex: 'asc' },
      select: { id: true, chunkIndex: true, content: true },
    })

    // 清除旧数据
    await this.prisma.documentOutline.deleteMany({
      where: { documentId: docId },
    })

    for (let i = 0; i < entries.length; i++) {
      const e = entries[i]

      // 计算 chunk 范围
      let chunkStart: number | null = null
      let chunkEnd: number | null = null
      if (chunks.length > 0) {
        for (const chunk of chunks) {
          if (chunk.content.includes(e.chapterLabel)) {
            chunkStart = chunk.chunkIndex
            break
          }
        }
        if (chunkStart !== null) {
          if (i + 1 < entries.length) {
            const nextLabel = entries[i + 1].chapterLabel
            for (const chunk of chunks) {
              if (chunk.content.includes(nextLabel)) {
                chunkEnd = chunk.chunkIndex - 1
                if (chunkEnd < chunkStart) chunkEnd = chunkStart
                break
              }
            }
          }
          if (chunkEnd === null) {
            chunkEnd = chunks[chunks.length - 1].chunkIndex
          }
        }
      }

      const outline = await this.prisma.documentOutline.create({
        data: {
          documentId: docId,
          chapterNo: e.chapterNo,
          chapterLabel: e.chapterLabel,
          chapterTitle: e.chapterTitle,
          chunkStartIndex: chunkStart,
          chunkEndIndex: chunkEnd,
          pageStart: e.pageStart || null,
          pageEnd: e.pageEnd || null,
          sourceText: e.sourceText || null,
          confidence: e.confidence,
          sortOrder: i,
        },
      })

      if (e.sections.length > 0) {
        await this.prisma.documentSection.createMany({
          data: e.sections.map((s, si) => ({
            outlineId: outline.id,
            sectionNo: s.sectionNo,
            sectionTitle: s.sectionTitle,
            pageNumber: s.pageNumber || null,
            sortOrder: si,
          })),
        })
      }
    }

    this.logger.log(`[OutlineService] Saved ${entries.length} outlines for doc ${docId} with chunk ranges`)
  }

  /**
   * 获取指定文档的结构化目录。
   */
  async getOutline(docId: number): Promise<OutlineEntry[]> {
    const outlines = await this.prisma.documentOutline.findMany({
      where: { documentId: docId },
      include: { sections: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { sortOrder: 'asc' },
    })

    return outlines.map(o => ({
      chapterNo: o.chapterNo,
      chapterLabel: o.chapterLabel,
      chapterTitle: o.chapterTitle,
      sections: o.sections.map(s => ({
        sectionNo: s.sectionNo,
        sectionTitle: s.sectionTitle,
        pageNumber: s.pageNumber || undefined,
      })),
      pageStart: o.pageStart || undefined,
      pageEnd: o.pageEnd || undefined,
      sourceText: o.sourceText || undefined,
      confidence: o.confidence as 'high' | 'medium' | 'low',
    }))
  }

  /**
   * 获取知识库中所有教材文档的结构化目录聚合。
   * 用于 LLM context 构建。
   */
  async getCombinedOutline(knowledgeBaseIds: number[]): Promise<string> {
    const docs = await this.prisma.knowledgeDocument.findMany({
      where: {
        knowledgeBaseId: { in: knowledgeBaseIds },
        outlines: { some: {} }, // 有关目录的文档
      },
      include: {
        outlines: {
          include: { sections: { orderBy: { sortOrder: 'asc' } } },
          orderBy: { sortOrder: 'asc' },
        },
      },
    })

    if (docs.length === 0) return ''

    const lines: string[] = []
    lines.push('【教材目录 — 从PDF正文中提取的完整章节列表】')
    lines.push('以下目录是系统从教材PDF自动提取的，确认存在于该教材中：')
    lines.push('')

    for (const doc of docs) {
      lines.push(`📄 ${doc.fileName}`)
      for (const o of doc.outlines) {
        lines.push(`  ${o.chapterLabel} ${o.chapterTitle}`)
        for (const s of o.sections) {
          lines.push(`    ${s.sectionNo} ${s.sectionTitle}`)
        }
      }
      lines.push('')
    }

    return lines.join('\n')
  }

  // ── 工具方法 ──

  private parseChineseNumber(ch: string): number | null {
    // 直接匹配
    if (this.CHINESE_NUM[ch] !== undefined) return this.CHINESE_NUM[ch]
    // 十一 → 11, 十二 → 12
    if (/^十[一二三四五六七八九]$/.test(ch)) return 10 + (this.CHINESE_NUM[ch[1]] || 0)
    // 二十 → 20, 三十 → 30
    if (/^[二三]十$/.test(ch)) return (this.CHINESE_NUM[ch[0]] || 0) * 10
    // 二十一 → 21
    if (/^[二三]十[一二三四五六七八九]$/.test(ch)) {
      return (this.CHINESE_NUM[ch[0]] || 0) * 10 + (this.CHINESE_NUM[ch[2]] || 0)
    }
    return null
  }

  /** 清理章节标题中的噪音字符 */
  private cleanChapterTitle(title: string): string {
    return title
      .replace(/^[※★*#\s]+/, '')
      .replace(/[\s]+$/, '')
      .replace(/\s+/g, ' ')
      .trim()
  }
}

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
  chapterCode?: string
  chapterLabel: string
  chapterTitle: string
  sections: Array<{
    sectionNo: string
    sectionTitle: string
    sectionCode?: string
    pageNumber?: number
    /** 原栏目明确覆盖的末页，可与下一小节共用同一物理页。 */
    pageEnd?: number
  }>
  pageStart?: number
  pageEnd?: number
  /** 该章正文起始 chunk 索引（按物理页推算，早期数据可能为空） */
  chunkStartIndex?: number
  /** 该章正文结束 chunk 索引（按物理页推算，早期数据可能为空） */
  chunkEndIndex?: number
  sourceText?: string
  confidence: 'high' | 'medium' | 'low'
}

export interface OutlinePageContent {
  pageNumber?: number | null
  pageType?: string
  content: string
}

export interface OutlineValidationIssue {
  code: string
  message: string
  chapterIndex?: number
  sectionIndex?: number
}

export interface OutlineValidationResult {
  ok: boolean
  issues: OutlineValidationIssue[]
}

export interface OutlineValidationOptions {
  requireCompleteTextbook?: boolean
}

export class OutlineValidationError extends Error {
  constructor(public readonly issues: OutlineValidationIssue[]) {
    super(`教材目录候选未通过校验: ${issues.map(issue => issue.code).join(', ')}`)
    this.name = 'OutlineValidationError'
  }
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
    if (tocPages.length === 0 && this.isClearlyTailOnly(orderedPages)) {
      this.logger.warn('[OutlineService] Refused outline extraction from an incomplete tail-only page set')
      return []
    }
    const tocText = tocPages.map(page => page.content).join(' ')
    const entries = tocText ? this.extractOutlineFromToc(tocText) : []
    const plainUnitEntries = entries.length === 0 && tocText
      ? this.extractPlainUnitOutline(tocText, orderedPages, new Set(tocPages.map(page => page.pageNumber)))
      : []
    const result = entries.length > 0
      ? entries
      : plainUnitEntries.length > 0
        ? plainUnitEntries
        : this.extractOutline(orderedPages.map(page => page.content).join('\n'))

    if (plainUnitEntries.length === 0) {
      this.attachPdfPages(result, orderedPages, new Set(tocPages.map(page => page.pageNumber)))
    }
    return tocPages.length > 0 ? result : result.filter(entry => entry.pageStart !== undefined)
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
    if (entries.length === 0) {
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

    if (entries.length === 0) {
      const unitMatches: Array<{ index: number; end: number; entry: OutlineEntry }> = []
      const unitRe = /第\s*([一二三四五六七八九十百\d]+)\s*单\s*元(?:\s+([^.…·]{1,30}?))?\s*[.…·]{4,}\s*(\d{1,3})/g
      while ((match = unitRe.exec(text)) !== null) {
        const unitNo = /^\d+$/.test(match[1]) ? Number(match[1]) : this.parseChineseNumber(match[1])
        if (!unitNo || unitNo > 20 || entries.some(entry => entry.chapterNo === 100 + unitNo)) continue
        const entry: OutlineEntry = {
          chapterNo: 100 + unitNo,
          chapterLabel: `第${match[1]}单元`,
          chapterTitle: this.cleanChapterTitle(match[2] || ''),
          sections: [],
          sourceText: match[0].trim(),
          confidence: 'high',
        }
        entries.push(entry)
        unitMatches.push({ index: match.index, end: unitRe.lastIndex, entry })
      }
      for (let index = 0; index < unitMatches.length; index++) {
        const current = unitMatches[index]
        const nextUnit = unitMatches[index + 1]?.index ?? text.length
        current.entry.sections = this.extractTocSections(text.slice(current.end, nextUnit))
      }
      if (entries.length > 0) return entries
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

  /**
   * 语文教材常见的多栏目录没有点线，PDF 文本层还会先读出多列的单元标题。
   * 这里先按目录原序取出条目，再用正文标题逐项反查物理页和所属单元。
   */
  private extractPlainUnitOutline(
    rawText: string,
    pages: Array<OutlinePageContent & { pageNumber: number }>,
    tocPageNumbers: Set<number | null | undefined>,
  ): OutlineEntry[] {
    const text = rawText.replace(/\s+/g, ' ').trim()
    if (!/目\s*录/.test(text) || /[.…]{4,}/.test(text)) return []

    const entries: OutlineEntry[] = []
    const seenUnits = new Set<number>()
    const unitRe = /第\s*([一二三四五六七八九十百\d]+)\s*单\s*元/g
    let match: RegExpExecArray | null
    while ((match = unitRe.exec(text)) !== null) {
      const unitNo = /^\d+$/.test(match[1]) ? Number(match[1]) : this.parseChineseNumber(match[1])
      if (!unitNo || unitNo > 20 || seenUnits.has(unitNo)) continue
      seenUnits.add(unitNo)
      entries.push({
        chapterNo: 100 + unitNo,
        chapterLabel: `第${match[1]}单元`,
        chapterTitle: '',
        sections: [],
        sourceText: match[0].trim(),
        confidence: 'high',
      })
    }
    if (entries.length < 2) return []

    const contentPages = pages.filter(page => !tocPageNumbers.has(page.pageNumber))
    const compact = (value: string) => value
      .normalize('NFKC')
      .replace(/[\s，,。:：()（）【】《》]/g, '')
      .toLocaleLowerCase('zh-CN')
    let previousStart = 0
    for (const entry of entries) {
      const target = compact(entry.chapterLabel)
      const bodyPage = contentPages.find(page =>
        page.pageNumber > previousStart && compact(page.content).includes(target),
      )
      if (bodyPage) {
        entry.pageStart = bodyPage.pageNumber
        previousStart = bodyPage.pageNumber
        if (/活动\s*[·•]?\s*探究/.test(bodyPage.content)) entry.chapterTitle = '活动·探究'
        else if (/阅\s*读/.test(bodyPage.content)) entry.chapterTitle = '阅读'
      }
    }
    const lastPage = Math.max(...pages.map(page => page.pageNumber))
    for (let index = 0; index < entries.length; index++) {
      entries[index].pageEnd = entries[index + 1]?.pageStart
        ? entries[index + 1].pageStart! - 1
        : lastPage
    }

    const candidates: Array<{
      order: number
      sectionNo: string
      sectionTitle: string
      printedPage: number
    }> = []
    const numberedRe = /(?<!\S)(\d{1,2}\s*\*?)\s+/g
    while ((match = numberedRe.exec(text)) !== null) {
      const sectionNo = match[1].replace(/\s+/g, '')
      const sectionNumber = Number(sectionNo.replace('*', ''))
      const value = text.slice(numberedRe.lastIndex).match(/^([^\d]{2,100}?)\s+(\d{1,3})(?=\s|$)/)
      const title = this.cleanChapterTitle(value?.[1] || '')
      if (sectionNumber < 1 || sectionNumber > 99 || !title
        || /^(?:阅读|目录|单元|写作|口语交际|综合性学习|名著导读|课外古诗词|任务[一二三])(?:\s|$)/.test(title)) continue
      candidates.push({ order: match.index, sectionNo, sectionTitle: title, printedPage: Number(value![2]) })
    }

    const namedRe = /(?:^|\s)(写作|口语交际|综合性学习|名著导读|课外古诗词诵读|课外古诗词|任务[一二三])\s+([^\d]{0,100}?)\s*(\d{1,3})(?=\s|$)/g
    while ((match = namedRe.exec(text)) !== null) {
      const sectionNo = match[1]
      const title = this.cleanChapterTitle(match[2]) || sectionNo
      candidates.push({ order: match.index, sectionNo, sectionTitle: title, printedPage: Number(match[3]) })
    }

    candidates.sort((left, right) => left.order - right.order)
    // 保留所有目录候选；断号、重号交由校验层显式拒绝，
    // 不在提取阶段静默丢弃第一个异常项及其后的课文。
    const orderedCandidates = candidates
    const unitIntroPages = new Set(entries.map(entry => entry.pageStart).filter(Number.isInteger))
    const strictBodyPages = new Map<typeof orderedCandidates[number], Array<typeof contentPages[number]>>()
    const offsetEvidence: number[] = []
    for (const candidate of orderedCandidates) {
      const titleNeedle = candidate.sectionTitle.split('/')[0].trim()
      const normalizedTitle = compact(titleNeedle)
      if (normalizedTitle.length < 2) continue
      const numberedSection = /^\d+\*?$/.test(candidate.sectionNo)
      const sectionNumber = Number(candidate.sectionNo.replace('*', ''))
      const headerMatchingPages = contentPages.filter(page => {
        const compactContent = compact(page.content)
        if (!numberedSection) {
          return compactContent.includes(compact(`${candidate.sectionNo}${titleNeedle}`))
        }
        let titleIndex = compactContent.indexOf(normalizedTitle)
        while (titleIndex >= 0) {
          const prefix = compactContent.slice(Math.max(0, titleIndex - 24), titleIndex)
          if (new RegExp(`(?:^|\\D)${sectionNumber}\\*?$`).test(prefix)) return true
          titleIndex = compactContent.indexOf(normalizedTitle, titleIndex + normalizedTitle.length)
        }
        return false
      })
      if (headerMatchingPages.length === 0) continue
      // 单元导语页常会提前列出任务或课文，优先使用后续独立正文页。
      strictBodyPages.set(candidate, [
        ...headerMatchingPages.filter(page => !unitIntroPages.has(page.pageNumber)),
        ...headerMatchingPages.filter(page => unitIntroPages.has(page.pageNumber)),
      ])
      if (numberedSection) {
        const bodyPage = strictBodyPages.get(candidate)![0]
        offsetEvidence.push(bodyPage.pageNumber - candidate.printedPage)
      }
    }

    const offsetCounts = new Map<number, number>()
    for (const offset of offsetEvidence) {
      offsetCounts.set(offset, (offsetCounts.get(offset) || 0) + 1)
    }
    const rankedOffsetEntries = [...offsetCounts.entries()]
      .sort((left, right) => right[1] - left[1])
    const reliableOffsetEntry = rankedOffsetEntries[0]
    const secondOffsetEntry = rankedOffsetEntries[1]
    // 偏移只能在至少三个正文标题锚点且唯一占优时推广。
    // 2:2 平局或仅两个锚点都不能证明全书偏移。
    const reliablePageOffset = reliableOffsetEntry?.[1] >= 3
      && reliableOffsetEntry[1] > (secondOffsetEntry?.[1] || 0)
      ? reliableOffsetEntry[0]
      : undefined

    const pageByNumber = new Map(contentPages.map(page => [page.pageNumber, page]))
    let minimumPage = entries[0].pageStart || 1
    for (const candidate of orderedCandidates) {
      const mappedPage = reliablePageOffset === undefined
        ? undefined
        : pageByNumber.get(candidate.printedPage + reliablePageOffset)
      const strictBodyPage = strictBodyPages.get(candidate)
        ?.find(page => page.pageNumber >= minimumPage)
      const bodyPage = mappedPage && mappedPage.pageNumber >= minimumPage
        ? mappedPage
        : strictBodyPage
      const pageNumber = bodyPage?.pageNumber
      if (pageNumber !== undefined) minimumPage = pageNumber
      const parent = pageNumber === undefined
        ? undefined
        : entries.find(entry => entry.pageStart !== undefined && entry.pageEnd !== undefined
          && pageNumber >= entry.pageStart && pageNumber <= entry.pageEnd)
      if (!parent) continue
      parent.sections.push({
        sectionNo: candidate.sectionNo,
        sectionTitle: candidate.sectionTitle,
        pageNumber,
      })
    }

    return entries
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

  private isClearlyTailOnly(pages: Array<OutlinePageContent & { pageNumber: number }>): boolean {
    const pageNumbers = [...new Set(pages.map(page => page.pageNumber).filter(Number.isInteger))]
    if (pageNumbers.length === 0) return false
    const firstPage = Math.min(...pageNumbers)
    const lastPage = Math.max(...pageNumbers)
    return lastPage >= 40 && firstPage > 10 && firstPage / lastPage > 0.25
  }

  private mostCommonNumber(values: number[]): number | undefined {
    if (values.length === 0) return undefined
    const counts = new Map<number, number>()
    for (const value of values) counts.set(value, (counts.get(value) || 0) + 1)
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0]
  }

  /**
   * 上线前校验候选目录。这里只检查可由候选本身确定的硬约束；
   * 与 PDF 金标准逐项一致的校验由批量验收脚本负责。
   */
  validateOutlineCandidate(
    entries: OutlineEntry[],
    totalPages: number,
    options?: OutlineValidationOptions,
  ): OutlineValidationResult {
    const issues: OutlineValidationIssue[] = []
    const addIssue = (
      code: string,
      message: string,
      chapterIndex?: number,
      sectionIndex?: number,
    ) => issues.push({ code, message, chapterIndex, sectionIndex })

    if (!Array.isArray(entries) || entries.length === 0) {
      addIssue('OUTLINE_CANDIDATE_EMPTY', '候选目录为空')
      return { ok: false, issues }
    }
    if (!Number.isInteger(totalPages) || totalPages < 1) {
      addIssue('DOCUMENT_TOTAL_PAGES_INVALID', `PDF 总页数无效: ${totalPages}`)
    }

    const chapterNumbers = new Set<number>()
    const chapterIdentities = new Set<string>()
    let previousPageEnd: number | undefined

    entries.forEach((entry, chapterIndex) => {
      const chapterLabel = String(entry.chapterLabel || '').trim()
      const chapterTitle = String(entry.chapterTitle || '').trim()
      const chapterIdentity = `${chapterLabel}\u0000${chapterTitle}`.toLocaleLowerCase('zh-CN')

      if (!chapterLabel && !chapterTitle) {
        addIssue('OUTLINE_TITLE_EMPTY', '章/单元标签与标题不能同时为空', chapterIndex)
      }
      if (chapterTitle.length > 200) {
        addIssue(
          'OUTLINE_TITLE_TOO_LONG',
          `章/单元标题长度 ${chapterTitle.length} 超过数据库上限 200`,
          chapterIndex,
        )
      }
      if (chapterNumbers.has(entry.chapterNo)) {
        addIssue('OUTLINE_NUMBER_DUPLICATE', `章号重复: ${entry.chapterNo}`, chapterIndex)
      }
      chapterNumbers.add(entry.chapterNo)
      if (chapterIdentities.has(chapterIdentity)) {
        addIssue('OUTLINE_TITLE_DUPLICATE', `章/单元重复: ${chapterLabel} ${chapterTitle}`.trim(), chapterIndex)
      }
      chapterIdentities.add(chapterIdentity)
      if (entry.confidence === 'low') {
        addIssue('OUTLINE_CONFIDENCE_LOW', `章/单元置信度过低: ${chapterLabel}`, chapterIndex)
      }

      const pageStart = entry.pageStart
      const pageEnd = entry.pageEnd
      if (!Number.isInteger(pageStart) || !Number.isInteger(pageEnd)) {
        addIssue('OUTLINE_PAGE_MISSING', `章/单元缺少可核验 PDF 页码: ${chapterLabel}`, chapterIndex)
      } else {
        if (pageStart! < 1 || pageEnd! > totalPages) {
          addIssue(
            'OUTLINE_PAGE_OUT_OF_RANGE',
            `章/单元页码 ${pageStart}-${pageEnd} 超出 PDF 1-${totalPages}`,
            chapterIndex,
          )
        }
        if (pageStart! > pageEnd!) {
          addIssue('OUTLINE_PAGE_ORDER_INVALID', `pageStart(${pageStart}) > pageEnd(${pageEnd})`, chapterIndex)
        }
        // 同一 PDF 物理页可同时开始多个附录/索引项；顺序非递减即可。
        if (previousPageEnd !== undefined && pageStart! < previousPageEnd) {
          addIssue(
            'OUTLINE_PAGE_OVERLAP',
            `当前章起始页 ${pageStart} 早于上一章结束页 ${previousPageEnd}`,
            chapterIndex,
          )
        }
        previousPageEnd = pageEnd
      }

      const sections = Array.isArray(entry.sections) ? entry.sections : []
      const isNumberedOutline = /(?:第\s*[0-9零〇一二两三四五六七八九十百]+\s*(?:章|单\s*元)|\bUnit\s*\d+)/i
        .test(chapterLabel)
      if (isNumberedOutline && sections.length === 0) {
        addIssue('OUTLINE_SECTIONS_MISSING', `正式章/单元没有小节: ${chapterLabel}`, chapterIndex)
      }

      const sectionNumbers = new Set<string>()
      let previousSectionPage: number | undefined
      sections.forEach((section, sectionIndex) => {
        const sectionNo = String(section.sectionNo || '').trim()
        const sectionTitle = String(section.sectionTitle || '').trim()
        const normalizedSectionNo = sectionNo.toLocaleLowerCase('zh-CN')
        if (!sectionNo) {
          addIssue('SECTION_NUMBER_EMPTY', '小节编号为空', chapterIndex, sectionIndex)
        } else if (sectionNumbers.has(normalizedSectionNo)) {
          addIssue('SECTION_NUMBER_DUPLICATE', `小节编号重复: ${sectionNo}`, chapterIndex, sectionIndex)
        }
        if (sectionNo.length > 20) {
          addIssue(
            'SECTION_NUMBER_TOO_LONG',
            `小节编号长度 ${sectionNo.length} 超过数据库上限 20`,
            chapterIndex,
            sectionIndex,
          )
        }
        sectionNumbers.add(normalizedSectionNo)
        if (!sectionTitle) {
          addIssue('SECTION_TITLE_EMPTY', `小节标题为空: ${sectionNo}`, chapterIndex, sectionIndex)
        }
        if (sectionTitle.length > 200) {
          addIssue(
            'SECTION_TITLE_TOO_LONG',
            `小节标题长度 ${sectionTitle.length} 超过数据库上限 200: ${sectionNo}`,
            chapterIndex,
            sectionIndex,
          )
        }

        const pageNumber = section.pageNumber
        if (!Number.isInteger(pageNumber)) {
          addIssue('SECTION_PAGE_MISSING', `小节缺少可核验 PDF 页码: ${sectionNo} ${sectionTitle}`, chapterIndex, sectionIndex)
          return
        }
        if (pageNumber! < 1 || pageNumber! > totalPages) {
          addIssue(
            'SECTION_PAGE_OUT_OF_RANGE',
            `小节页码 ${pageNumber} 超出 PDF 1-${totalPages}`,
            chapterIndex,
            sectionIndex,
          )
        }
        if (Number.isInteger(pageStart) && Number.isInteger(pageEnd)
          && (pageNumber! < pageStart! || pageNumber! > pageEnd!)) {
          addIssue(
            'SECTION_PAGE_OUTSIDE_OUTLINE',
            `小节页码 ${pageNumber} 不在所属章 ${pageStart}-${pageEnd} 内`,
            chapterIndex,
            sectionIndex,
          )
        }
        if (previousSectionPage !== undefined && pageNumber! < previousSectionPage) {
          addIssue(
            'SECTION_PAGE_ORDER_INVALID',
            `小节页码 ${pageNumber} 早于上一小节 ${previousSectionPage}`,
            chapterIndex,
            sectionIndex,
          )
        }
        previousSectionPage = pageNumber
      })
    })

    if (options?.requireCompleteTextbook) {
      const unitEntries = entries.filter(entry => /单\s*元/.test(entry.chapterLabel))
      const numberedLessons = unitEntries.flatMap((entry, chapterIndex) =>
        entry.sections.flatMap((section, sectionIndex) => {
          if (!/^\d+\*?$/.test(section.sectionNo)) return []
          if (/^第\s*[\d一二三四五六七八九十]+\s*节/.test(section.sectionTitle)) return []
          return [{
            number: Number(section.sectionNo.replace('*', '')),
            title: section.sectionTitle,
            chapterIndex,
            sectionIndex,
          }]
        }),
      )
      if (unitEntries.length >= 4 && numberedLessons.length >= 4) {
        const seenLessonNumbers = new Set<number>()
        for (const lesson of numberedLessons) {
          if (seenLessonNumbers.has(lesson.number)) {
            addIssue(
              'TEXTBOOK_LESSON_NUMBER_DUPLICATE',
              `整本教材课文编号重复: ${lesson.number}`,
              lesson.chapterIndex,
              lesson.sectionIndex,
            )
          }
          seenLessonNumbers.add(lesson.number)
        }
        const maximumLessonNumber = Math.max(...numberedLessons.map(lesson => lesson.number))
        const missingLessonNumbers = Array.from(
          { length: maximumLessonNumber },
          (_, index) => index + 1,
        ).filter(number => !seenLessonNumbers.has(number))
        if (missingLessonNumbers.length > 0) {
          addIssue(
            'TEXTBOOK_LESSON_NUMBER_GAP',
            `整本教材课文编号断号: 缺 ${missingLessonNumbers.join(', ')}`,
          )
        }

        for (let index = 1; index < numberedLessons.length; index++) {
          const previous = numberedLessons[index - 1]
          const current = numberedLessons[index]
          const normalizeTitle = (value: string) => value
            .split('/')[0]
            .replace(/[\s　，,。.·•—–_]/g, '')
            .toLocaleLowerCase('zh-CN')
          if (current.number === previous.number + 1
            && normalizeTitle(current.title) === normalizeTitle(previous.title)) {
            addIssue(
              'TEXTBOOK_LESSON_TITLE_DUPLICATE',
              `相邻课文标题重复: ${previous.number}/${current.number} ${current.title}`,
              current.chapterIndex,
              current.sectionIndex,
            )
          }
        }
      }
    }

    return { ok: issues.length === 0, issues }
  }

  /**
   * 将提取到的 outline 持久化到数据库。
   * 先清除该文档已有的 outline，再写入新的。
   * 同时计算并存储每个章节的 chunkStartIndex / chunkEndIndex。
  */
  async saveOutline(
    docId: number,
    entries: OutlineEntry[],
    options?: { dryRun?: boolean; requireCompleteTextbook?: boolean },
  ): Promise<void> {
    const document = await this.prisma.knowledgeDocument.findUnique({
      where: { id: docId },
      select: { totalPages: true, fileHash: true },
    })
    const validation = this.validateOutlineCandidate(entries, document?.totalPages || 0, options)
    if (!validation.ok) {
      throw new OutlineValidationError(validation.issues)
    }
    const fileHash = document?.fileHash
    if (typeof fileHash !== 'string' || !/^[a-f0-9]{64}$/.test(fileHash)) {
      throw new OutlineValidationError([{
        code: 'DOCUMENT_REVISION_INVALID',
        message: `文档 ${docId} 缺少有效的 canonical revision`,
      }])
    }

    // 获取该文档的 chunk 列表 → 用于计算章节范围
    const chunks = await this.prisma.knowledgeChunk.findMany({
      where: { documentId: docId },
      orderBy: { chunkIndex: 'asc' },
      select: { id: true, chunkIndex: true, content: true, blockIdRange: true, metadata: true },
    })

    const blockIndices = [...new Set(chunks.flatMap(chunk => {
      const value = chunk.blockIdRange as any
      return Array.isArray(value?.blockIndices)
        ? value.blockIndices.filter((index: unknown): index is number => Number.isInteger(index))
        : []
    }))]
    const blocks = blockIndices.length > 0
      ? await this.prisma.documentBlock.findMany({
        where: { documentId: docId, blockIndex: { in: blockIndices } },
        select: { blockIndex: true, source: true },
      })
      : []
    const physicalPageByBlock = new Map<number, number>()
    for (const block of blocks) {
      const source = block.source as any
      const pageNumber = source?.pageNumber ?? source?.page ?? source?.pageNum
      if (Number.isInteger(pageNumber) && pageNumber > 0) {
        physicalPageByBlock.set(block.blockIndex, pageNumber)
      }
    }

    const chunkBindings: Array<{ id: number; metadata: Record<string, unknown> }> = []
    const chunkIssues: OutlineValidationIssue[] = []
    for (const chunk of chunks) {
      const metadata = (chunk.metadata && typeof chunk.metadata === 'object' && !Array.isArray(chunk.metadata))
        ? { ...(chunk.metadata as Record<string, unknown>) }
        : {}
      const contentType = String(metadata.contentType || '').toLowerCase()
      const isNonBody = ['cover', 'title_page', 'toc', 'appendix'].includes(contentType)
      if (isNonBody) continue

      const range = chunk.blockIdRange as any
      const indices = Array.isArray(range?.blockIndices)
        ? range.blockIndices.filter((index: unknown): index is number => Number.isInteger(index))
        : []
      const missingIndices = indices.filter((index: number) => !physicalPageByBlock.has(index))
      if (indices.length === 0 || missingIndices.length > 0) {
        chunkIssues.push({
          code: 'CHUNK_PHYSICAL_PAGE_MISSING',
          message: `chunk ${chunk.id} 缺少可核验物理页${missingIndices.length ? `: block ${missingIndices.join(',')}` : ''}`,
        })
        continue
      }

      const pages = indices.map((index: number) => physicalPageByBlock.get(index)!)
      const pageStart = Math.min(...pages)
      const pageEnd = Math.max(...pages)
      const outlineIndex = entries.findIndex(entry =>
        Number.isInteger(entry.pageStart) && Number.isInteger(entry.pageEnd)
        && pageStart >= entry.pageStart! && pageStart <= entry.pageEnd!,
      )
      const entry = outlineIndex >= 0 ? entries[outlineIndex] : undefined
      const chapterCode = entry
        ? (entry.chapterCode || (entry.chapterNo >= 101 && entry.chapterNo <= 199
          ? String(entry.chapterNo - 100)
          : (entry.chapterNo >= 1 && entry.chapterNo <= 99 ? String(entry.chapterNo) : String(outlineIndex + 1))))
        : (pageStart < (entries[0].pageStart || 1) ? '0' : String(entries.length + 1))
      const chapterPath = entry
        ? `${entry.chapterLabel} ${entry.chapterTitle}`.trim()
        : (pageStart < (entries[0].pageStart || 1) ? '教材前置内容' : '教材附录内容')
      const sectionIndex = entry
        ? entry.sections.reduce((latest, section, index) =>
          Number.isInteger(section.pageNumber) && section.pageNumber! <= pageStart ? index : latest,
        -1)
        : -1
      const section = entry && sectionIndex >= 0 ? entry.sections[sectionIndex] : undefined
      const sectionCode = section
        ? (section.sectionCode || `${chapterCode}-${sectionIndex + 1}`)
        : chapterCode
      const sectionPath = section
        ? `${chapterPath} / ${section.sectionNo} ${section.sectionTitle}`.trim()
        : chapterPath

      chunkBindings.push({
        id: chunk.id,
        metadata: {
          ...(contentType ? { contentType } : {}),
          pageStart,
          pageEnd,
          chapterPath,
          sectionPath,
          sectionCode,
          documentRef: `document:${docId}`,
          revisionRef: `sha256:${fileHash}`,
        },
      })
    }
    if (chunkIssues.length > 0) {
      throw new OutlineValidationError(chunkIssues)
    }
    if (options?.dryRun) {
      this.logger.log(
        `[OutlineService] Dry-run passed for doc ${docId}: ${entries.length} outlines, ${chunkBindings.length} chunk bindings`,
      )
      return
    }

    const chunkPageRanges = new Map(chunkBindings.map(binding => [
      binding.id,
      {
        pageStart: Number(binding.metadata.pageStart),
        pageEnd: Number(binding.metadata.pageEnd),
      },
    ]))

    await this.prisma.$transaction(async (tx) => {
      // 候选通过全部门禁后，才在同一事务内删除旧目录并写入新目录。
      await tx.documentOutline.deleteMany({
        where: { documentId: docId },
      })

      for (let i = 0; i < entries.length; i++) {
        const e = entries[i]

        // 按物理页计算 chunk 范围。不能按正文中的章标签判断，因为目录页会提前出现后续章节名。
        let chunkStart: number | null = null
        let chunkEnd: number | null = null
        const scopedChunks = Number.isInteger(e.pageStart) && Number.isInteger(e.pageEnd)
          ? chunks.filter(chunk => {
            const range = chunkPageRanges.get(chunk.id)
            return range
              && range.pageEnd >= e.pageStart!
              && range.pageStart <= e.pageEnd!
          })
          : []
        if (scopedChunks.length > 0) {
          chunkStart = Math.min(...scopedChunks.map(chunk => chunk.chunkIndex))
          chunkEnd = Math.max(...scopedChunks.map(chunk => chunk.chunkIndex))
        }

        const outline = await tx.documentOutline.create({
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
          await tx.documentSection.createMany({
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

      for (const binding of chunkBindings) {
        await tx.knowledgeChunk.update({
          where: { id: binding.id },
          data: { metadata: binding.metadata as any },
        })
      }
    })

    this.logger.log(`[OutlineService] Saved ${entries.length} outlines for doc ${docId} with chunk ranges`)
  }

  /**
   * 获取指定文档的结构化目录。
   */
  async getOutline(docId: number, documentVersionId?: number | null): Promise<OutlineEntry[]> {
    const [outlines, chunkBindings] = await Promise.all([
      documentVersionId ? this.prisma.documentOutlineVersion.findMany({
        where: { documentVersionId, documentVersion: { documentId: docId } },
        include: { sections: { orderBy: { sortOrder: 'asc' } } },
        orderBy: { sortOrder: 'asc' },
      }) : this.prisma.documentOutline.findMany({
        where: { documentId: docId },
        include: { sections: { orderBy: { sortOrder: 'asc' } } },
        orderBy: { sortOrder: 'asc' },
      }),
      documentVersionId ? this.prisma.documentVersionChunk.findMany({
        where: { documentVersionId, documentVersion: { documentId: docId } },
        orderBy: { chunkIndex: 'asc' },
        select: { metadata: true },
      }) : this.prisma.knowledgeChunk.findMany({
        where: { documentId: docId },
        orderBy: { chunkIndex: 'asc' },
        select: { metadata: true },
      }),
    ])
    if (documentVersionId && outlines.length === 0) {
      const version = await this.prisma.knowledgeDocumentVersion.findFirst({
        where: { id: documentVersionId, documentId: docId, status: 'ready' }, select: { artifactManifest: true },
      })
      const structured = (version?.artifactManifest as Record<string, any> | null)?.structuredTextbook
      if (structured?.schemaVersion === 'xiangyang.structured-textbook-rag/v3') {
        const sources = await this.prisma.documentVersionContent.findMany({
          where: { documentVersionId, contentType: 'TEXTBOOK_SOURCE_BLOCK' },
          select: { pageNumber: true, metadata: true }, orderBy: { sortOrder: 'asc' },
        })
        const pages = new Map<string, number[]>()
        const primaryPages = new Map<string, number[]>()
        for (const source of sources) {
          const metadata = source.metadata as Record<string, any> | null
          if (typeof metadata?.lessonRef !== 'string') continue
          const numbers = [source.pageNumber, ...(Array.isArray(metadata.sourcePages) ? metadata.sourcePages : [])]
            .filter((page): page is number => Number.isSafeInteger(page) && page > 0)
          pages.set(metadata.lessonRef, [...(pages.get(metadata.lessonRef) || []), ...numbers])
          if (metadata.sourceOnly === true) {
            primaryPages.set(metadata.lessonRef, [...(primaryPages.get(metadata.lessonRef) || []), ...numbers])
          }
        }
        // 原栏目定位本节；知识点可能引用其他课节的前置定义，仍保留其真实原页。
        for (const [lessonRef, numbers] of primaryPages) {
          if (numbers.length) pages.set(lessonRef, numbers)
        }
        return structured.chapters.map((chapter: any, index: number): OutlineEntry => {
          const heading = String(chapter.title).match(/^(第[一二三四五六七八九十百零〇\d]+(?:章|单元))\s*(.*)$/)
          const numbers = chapter.lessons.flatMap((lesson: any) => pages.get(lesson.lessonRef) || [])
          const start = numbers.length ? Math.min(...numbers) : undefined, end = numbers.length ? Math.max(...numbers) : undefined
          const indices = chunkBindings.flatMap((chunk, chunkIndex) => {
            const metadata = chunk.metadata as Record<string, any> | null
            return start && end && metadata?.pageStart <= end && (metadata?.pageEnd || metadata?.pageStart) >= start ? [chunkIndex] : []
          })
          return { chapterNo: index + 1, chapterLabel: heading?.[1] || chapter.title, chapterTitle: heading?.[2] || '', confidence: 'high',
            pageStart: start, pageEnd: end, chunkStartIndex: indices[0], chunkEndIndex: indices.at(-1),
            sections: chapter.lessons.map((lesson: any) => ({ sectionNo: lesson.sectionCode, sectionCode: lesson.sectionCode, sectionTitle: lesson.title,
              pageNumber: pages.get(lesson.lessonRef)?.length ? Math.min(...pages.get(lesson.lessonRef)!) : undefined,
              pageEnd: pages.get(lesson.lessonRef)?.length ? Math.max(...pages.get(lesson.lessonRef)!) : undefined })) }
        })
      }
    }
    const normalize = (value: unknown) => String(value || '')
      .normalize('NFKC')
      .toLocaleLowerCase('zh-CN')
      .replace(/[\s·•・*/\\《》〈〉，,。.（）()[\]“”"'【】—–_:/]/g, '')
    const bindings = chunkBindings.map(chunk => {
      const metadata = chunk.metadata as any
      return {
        chapterPath: String(metadata?.chapterPath || ''),
        sectionPath: String(metadata?.sectionPath || ''),
        sectionCode: String(metadata?.sectionCode || ''),
        pageStart: Number(metadata?.pageStart || 0),
      }
    }).filter(binding => binding.sectionCode && binding.pageStart > 0)

    return outlines.map(o => ({
      chapterNo: o.chapterNo,
      chapterLabel: o.chapterLabel,
      chapterTitle: o.chapterTitle,
      sections: o.sections.map((s, sectionIndex) => {
        const chapterMatch = String(o.chapterLabel || '').trim()
          .match(/^第\s*([一二三四五六七八九十百零〇\d]+)\s*章$/)
        const displayChapterNo = chapterMatch
          ? (/^\d+$/.test(chapterMatch[1])
            ? Number(chapterMatch[1])
            : this.parseChineseNumber(chapterMatch[1]))
          : null
        const structuralBindings = bindings.filter(binding => (
          normalize(binding.chapterPath).includes(normalize(o.chapterLabel))
          && normalize(binding.sectionPath).includes(normalize(s.sectionTitle))
        ))
        const matchedBinding = structuralBindings.find(item => item.pageStart === (s.pageNumber || 0))
          || structuralBindings.find(item => item.pageStart >= (s.pageNumber || 0))
          || structuralBindings[0]
        const binding = displayChapterNo
          && !matchedBinding?.sectionCode.startsWith(`${displayChapterNo}-`)
          ? undefined
          : matchedBinding
        const chapterCode = displayChapterNo || o.chapterNo
        const isThematicSection = /跨学科主题学习|学习与探究/.test(`${s.sectionNo} ${s.sectionTitle}`)
        const thematicIndex = isThematicSection
          ? o.sections.slice(0, sectionIndex + 1).filter(section =>
            /跨学科主题学习|学习与探究/.test(`${section.sectionNo} ${section.sectionTitle}`),
          ).length
          : 0
        const fallbackSectionCode = !String(o.chapterLabel || '').includes('/') && chapterCode > 0
          ? (isThematicSection
            ? `${chapterCode}-X${thematicIndex}`
            : `${chapterCode}-${sectionIndex + 1}`)
          : undefined
        return {
          sectionNo: s.sectionNo,
          sectionTitle: s.sectionTitle,
          // 专题节点常与前一节落在同一跨页 chunk；此时不能按普通位置序号伪造为 "9-3"。
          sectionCode: isThematicSection ? fallbackSectionCode : (binding?.sectionCode || fallbackSectionCode),
          pageNumber: s.pageNumber || undefined,
        }
      }),
      pageStart: o.pageStart || undefined,
      pageEnd: o.pageEnd || undefined,
      chunkStartIndex: o.chunkStartIndex ?? undefined,
      chunkEndIndex: o.chunkEndIndex ?? undefined,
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
      .replace(/\s*[.…·]{3,}\s*\d{0,3}\s*$/, '')
      .replace(/\s*,\s*/g, '，')
      .replace(/[\s]+$/, '')
      .replace(/\s+/g, ' ')
      .trim()
  }
}

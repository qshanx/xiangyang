const { createHash } = require('node:crypto')
const { readFileSync, readdirSync } = require('node:fs')
const { dirname, join, resolve } = require('node:path')
const { spawnSync } = require('node:child_process')
const { buildReviewedOcrRecord } = require('./golden-reviewed-ocr-outline.js')

const defaultExpectationPath = resolve(
  __dirname,
  'golden-math-outline-expectations.json',
)

function normalize(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLocaleLowerCase('zh-CN')
    .replace(/[^\p{L}\p{N}]+/gu, '')
}

function collectContentStrings(value, output = []) {
  if (Array.isArray(value)) {
    value.forEach(item => collectContentStrings(item, output))
    return output
  }
  if (!value || typeof value !== 'object') return output
  if (typeof value.content === 'string') {
    output.push(value.content)
    return output
  }
  for (const [key, child] of Object.entries(value)) {
    if (['type', 'level', 'list_type', 'item_type', 'path'].includes(key)) continue
    collectContentStrings(child, output)
  }
  return output
}

function contentText(value) {
  return collectContentStrings(value)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function tocEntriesForPage(pageItems, physicalPage) {
  const entries = []
  pageItems.forEach((item, itemIndex) => {
    const common = {
      physicalPage,
      pageIndex: physicalPage - 1,
      itemIndex,
      bbox: Array.isArray(item.bbox) ? item.bbox : null,
      itemType: item.type,
    }
    if (item.type === 'index') {
      const listItems = item.content?.list_items || []
      listItems.forEach((listItem, listItemIndex) => {
        const text = contentText(listItem.item_content)
        if (text) entries.push({ ...common, listItemIndex, text })
      })
      return
    }
    const text = contentText(item.content)
    if (text) entries.push({ ...common, listItemIndex: null, text })
  })
  return entries
}

function findMineruContentListV2(manifestPath, source, documentId) {
  const outputRoot = resolve(dirname(manifestPath), 'full-toc-output')
  const prefix = `${documentId}-${source.fileHash.slice(0, 12)}`
  const outputDir = readdirSync(outputRoot).find(name => name === prefix)
  if (!outputDir) throw new Error(`MINERU_OUTPUT_MISSING:${prefix}`)
  const autoDir = join(outputRoot, outputDir, 'auto')
  const fileName = readdirSync(autoDir).find(name => name.endsWith('_content_list_v2.json'))
  if (!fileName) throw new Error(`MINERU_CONTENT_LIST_V2_MISSING:${prefix}`)
  return join(autoDir, fileName)
}

function readPdfPageText(pdfPath, physicalPage) {
  const result = spawnSync(
    'pdftotext',
    ['-f', String(physicalPage), '-l', String(physicalPage), '-layout', pdfPath, '-'],
    { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
  )
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`PDF_PAGE_TEXT_FAILED:${physicalPage}:${String(result.stderr || '').trim()}`)
  }
  return result.stdout
}

function readPdfPages(pdfPath) {
  const result = spawnSync('pdftotext', ['-layout', pdfPath, '-'], {
    encoding: 'utf8',
    maxBuffer: 128 * 1024 * 1024,
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`PDF_TEXT_FAILED:${String(result.stderr || '').trim()}`)
  }
  const pages = result.stdout.split('\f')
  if (pages.at(-1)?.trim() === '') pages.pop()
  return pages
}

function buildTocEvidence(pages, expectation) {
  const issues = []
  const entries = expectation.tocPhysicalPages.flatMap(physicalPage => {
    const pageItems = pages[physicalPage - 1]
    if (!Array.isArray(pageItems)) {
      issues.push(`TOC_PHYSICAL_PAGE_MISSING:${physicalPage}`)
      return []
    }
    return tocEntriesForPage(pageItems, physicalPage)
  })
  const chapterEvidence = expectation.chapters.map(chapter => {
    const chapterTitle = chapter[1]
    const needle = normalize(chapterTitle)
    const evidence = entries.find(entry => normalize(entry.text).includes(needle))
    if (!evidence) issues.push(`TOC_CHAPTER_EVIDENCE_MISSING:${chapterTitle}`)
    return evidence
      ? {
          chapterLabel: chapter[0],
          chapterTitle,
          physicalPage: evidence.physicalPage,
          pageIndex: evidence.pageIndex,
          itemIndex: evidence.itemIndex,
          listItemIndex: evidence.listItemIndex,
          bbox: evidence.bbox,
          text: evidence.text,
        }
      : { chapterLabel: chapter[0], chapterTitle, missing: true }
  })
  return { chapterEvidence, entries, issues }
}

function buildBodyAnchorEvidence(source, expectation, pdfPages) {
  const issues = []
  const anchors = expectation.anchors.map(anchor => {
    const [title, printedPage, physicalPage] = anchor
    const offset = physicalPage - printedPage
    if (offset !== expectation.physicalPageOffset) {
      issues.push(`BODY_ANCHOR_OFFSET_MISMATCH:${title}`)
    }
    const pageText = pdfPages?.[physicalPage - 1]
      ?? readPdfPageText(source.sourceFilePath, physicalPage)
    const sourceVerified = normalize(pageText).includes(normalize(title))
    if (!sourceVerified) issues.push(`BODY_ANCHOR_TEXT_MISSING:${title}`)
    return { title, printedPage, physicalPage, offset, sourceVerified }
  })
  if (anchors.length < 3) issues.push('BODY_ANCHOR_EVIDENCE_INSUFFICIENT')
  if (new Set(anchors.map(anchor => anchor.offset)).size !== 1) {
    issues.push('PHYSICAL_PAGE_OFFSET_MIXED')
  }
  return { anchors, issues }
}

function expectationOutline(expectation) {
  return expectation.chapters.map(chapter => ({
    chapterLabel: chapter[0],
    chapterTitle: chapter[1],
    coreSectionCount: chapter[2],
    supportSectionCount: chapter[3],
  }))
}

const CHINESE_DIGITS = new Map([
  ['零', 0], ['〇', 0], ['一', 1], ['二', 2], ['三', 3], ['四', 4], ['五', 5],
  ['六', 6], ['七', 7], ['八', 8], ['九', 9],
])

function numeralValue(value) {
  const normalized = String(value || '').normalize('NFKC')
  if (/^\d+$/.test(normalized)) return Number(normalized)
  if (normalized === '十') return 10
  const parts = normalized.split('十')
  if (parts.length === 2) {
    const tens = parts[0] ? CHINESE_DIGITS.get(parts[0]) : 1
    const ones = parts[1] ? CHINESE_DIGITS.get(parts[1]) : 0
    return (tens ?? 0) * 10 + (ones ?? 0)
  }
  return CHINESE_DIGITS.get(normalized)
}

function numberFromLabel(label) {
  const match = String(label || '').match(/([0-9一二三四五六七八九十零〇]+)/u)
  return match ? numeralValue(match[1]) : undefined
}

function cleanTocRow(value) {
  return String(value || '')
    .normalize('NFKC')
    .replace(/<sub>\s*[.．·．]\s*<\/sub>/gi, '.')
    .replace(/<\/?(?:sub|sup)>/gi, '')
    .replace(/[．]/g, '.')
    .replace(/\s+/g, ' ')
    .trim()
}

function titleAndPrintedPage(value) {
  let title = cleanTocRow(value)
  let printedPage
  const withLeader = title.match(/^(.*?)(?:[…‥⋯·.]{2,}|\s+)(\d{1,3})\s*$/u)
  if (withLeader) {
    title = withLeader[1]
    printedPage = Number(withLeader[2])
  }
  title = title.replace(/[…‥⋯·.\s]+$/gu, '').trim()
  return { title, printedPage }
}

function pdfTocEntries(pdfPages, physicalPages) {
  return physicalPages.flatMap(physicalPage => (
    (pdfPages[physicalPage - 1] || '')
      .split('\n')
      .map(text => ({ text: cleanTocRow(text), physicalPage }))
      .filter(entry => entry.text)
  ))
}

function pagedTocEntries(entries) {
  const output = []
  let pending = []
  let previousPrintedPage = 0
  for (const entry of entries) {
    const row = cleanTocRow(entry.text)
    const parsed = titleAndPrintedPage(row)
    if (!Number.isInteger(parsed.printedPage) || parsed.printedPage < previousPrintedPage) {
      pending.push(row)
      continue
    }
    output.push({
      ...entry,
      text: [...pending, parsed.title].filter(Boolean).join(' ').trim(),
      printedPage: parsed.printedPage,
    })
    previousPrintedPage = parsed.printedPage
    pending = []
  }
  return output
}

function finalizeOutlineRanges(outline, totalPages) {
  const sorted = outline
    .map((entry, sourceOrder) => ({ ...entry, sourceOrder }))
    .sort((left, right) => left.pageStart - right.pageStart || left.sourceOrder - right.sourceOrder)
    .map(({ sourceOrder, ...entry }) => entry)
  for (let index = 0; index < sorted.length; index += 1) {
    const nextPageStart = sorted[index + 1]?.pageStart
    sorted[index].pageEnd = Number.isInteger(nextPageStart)
      ? Math.max(sorted[index].pageStart, nextPageStart - 1)
      : totalPages
  }
  return sorted
}

function chapterEntryIndexes(entries, expectation) {
  return expectation.chapters.map(chapter => {
    const needle = normalize(chapter[1])
    return entries.findIndex(entry => normalize(entry.text).includes(needle))
  })
}

function locateTitlePage(pdfPages, title, minimumPhysicalPage, maximumPhysicalPage) {
  const needle = normalize(title)
  if (!needle) return undefined
  const abbreviatedNeedle = needle.length > 16 ? needle.slice(0, 16) : needle
  for (let physicalPage = minimumPhysicalPage; physicalPage <= maximumPhysicalPage; physicalPage += 1) {
    const topText = (pdfPages[physicalPage - 1] || '')
      .split('\n')
      .filter(line => line.trim())
      .slice(0, 36)
      .join('\n')
    const normalizedTop = normalize(topText)
    if (normalizedTop.includes(needle) || (
      abbreviatedNeedle.length >= 8 && normalizedTop.includes(abbreviatedNeedle)
    )) return physicalPage
  }
  return undefined
}

function locateDecimalHeadingPage(
  pdfPages,
  sectionNo,
  title,
  minimumPhysicalPage,
  maximumPhysicalPage,
) {
  const titleNeedle = normalize(title)
  const escapedSectionNo = sectionNo.replace('.', '\\s*[.\uff0e\ue010]\s*')
  const headingPattern = new RegExp(`^\\s*${escapedSectionNo}\\s*[*※]?\\s*(.+)$`, 'u')
  for (let physicalPage = minimumPhysicalPage; physicalPage <= maximumPhysicalPage; physicalPage += 1) {
    const lines = (pdfPages[physicalPage - 1] || '').split('\n').filter(line => line.trim()).slice(0, 24)
    for (const line of lines) {
      const match = line.normalize('NFKC').replace(/[\ue010．]/g, '.').match(headingPattern)
      if (match && normalize(match[1]).includes(titleNeedle)) return physicalPage
    }
  }
  return undefined
}

function locateSimpleHeadingPage(
  pdfPages,
  sectionIndex,
  title,
  minimumPhysicalPage,
  maximumPhysicalPage,
) {
  const titleNeedle = normalize(title)
  if (!titleNeedle) return undefined
  const headingPattern = new RegExp(`^\\s*${sectionIndex}(?!\\d)\\s*[*※]?\\s*(.+)$`, 'u')
  for (let physicalPage = minimumPhysicalPage; physicalPage <= maximumPhysicalPage; physicalPage += 1) {
    const lines = (pdfPages[physicalPage - 1] || '').split('\n').filter(line => line.trim()).slice(0, 24)
    for (const line of lines) {
      const match = line.normalize('NFKC').match(headingPattern)
      if (match && normalize(match[1]).includes(titleNeedle)) return physicalPage
    }
  }
  return undefined
}

const PEP_HIGH_TITLE_REPAIRS = {
  405: {
    '5.6': '函数 y=A sin(ωx+φ)',
  },
}

const PEP_HIGH_SUPPORT_TITLE_REPAIRS = {
  404: {
    '7-5': '探究与发现 1 的 n 次方根',
    '8-8': '探究与发现 祖暅原理与柱体、锥体的体积',
  },
  405: {
    '3-7': '探究与发现 探究函数 y=x+1/x 的图象与性质',
    '5-9': '探究与发现 函数 y=A sin(ωx+φ) 及函数 y=A cos(ωx+φ) 的周期',
  },
  408: {
    '3-5': '探究与发现 为什么 y=±(b/a)x 是双曲线 x²/a²−y²/b²=1 的渐近线',
    '3-6': '探究与发现 为什么二次函数 y=ax²+bx+c 的图象是抛物线',
  },
}

function buildPepHighOutline({ documentId, expectation, pdfPages, totalPages, issues }) {
  const sourceTocEntries = pagedTocEntries(
    pdfTocEntries(pdfPages, expectation.tocPhysicalPages),
  )
  const chapterIndexes = chapterEntryIndexes(sourceTocEntries, expectation)
  const bookSupplements = []
  const outline = expectation.chapters.map((chapter, chapterIndex) => {
    const [chapterLabel, chapterTitle, expectedCoreCount, supportSectionCount] = chapter
    const chapterNumber = numberFromLabel(chapterLabel)
    const blockStart = chapterIndexes[chapterIndex]
    const blockEnd = chapterIndexes[chapterIndex + 1] >= 0
      ? chapterIndexes[chapterIndex + 1]
      : sourceTocEntries.length
    const block = sourceTocEntries.slice(blockStart, blockEnd)
    const chapterEntry = block[0]
    const chapterPrintedPage = chapterEntry?.printedPage
    const rawSections = []
    const sectionPattern = new RegExp(
      `^${chapterNumber}\\s*(?:[.．]\\s*)?(\\d+)\\s*[*※]?\\s*(.+)$`,
      'u',
    )
    for (const entry of block.slice(1)) {
      const row = cleanTocRow(entry.text)
      const match = row.match(sectionPattern)
      if (!match) continue
      const sectionIndex = Number(match[1])
      if (sectionIndex < 1 || sectionIndex > expectedCoreCount) continue
      const parsed = titleAndPrintedPage(match[2])
      rawSections.push({
        sectionIndex,
        sectionNo: `${chapterNumber}.${sectionIndex}`,
        sectionTitle: PEP_HIGH_TITLE_REPAIRS[documentId]?.[`${chapterNumber}.${sectionIndex}`]
          || parsed.title.replace(/^[^\p{L}\p{N}]+/u, '').trim(),
        printedPage: entry.printedPage ?? parsed.printedPage,
      })
    }
    const uniqueSections = [...new Map(
      rawSections.map(section => [section.sectionIndex, section]),
    ).values()].sort((left, right) => left.sectionIndex - right.sectionIndex)
    if (uniqueSections.length !== expectedCoreCount) {
      issues.push(`CORE_SECTION_COUNT_MISMATCH:${chapterLabel}`)
    }
    const sections = uniqueSections.map(section => {
      const expectedPhysicalPage = Number.isInteger(section.printedPage)
        ? section.printedPage + expectation.physicalPageOffset
        : undefined
      const pageNumber = locateDecimalHeadingPage(
        pdfPages,
        section.sectionNo,
        section.sectionTitle,
        Math.max(...expectation.tocPhysicalPages) + 1,
        totalPages,
      ) || expectedPhysicalPage || locateTitlePage(
        pdfPages,
        section.sectionTitle,
        Math.max(...expectation.tocPhysicalPages) + 1,
        totalPages,
      )
      if (!Number.isInteger(pageNumber)) {
        issues.push(`SECTION_PAGE_MISSING:${section.sectionNo}:${section.sectionTitle}`)
      }
      return {
        sectionNo: section.sectionNo,
        sectionTitle: section.sectionTitle,
        sectionCode: `${chapterNumber}-${section.sectionIndex}`,
        pageNumber: pageNumber ?? null,
      }
    })
    const coreRows = new Set(rawSections.map(section => section.sectionIndex))
    const auxiliaryRows = block.slice(1).filter(entry => {
      const match = cleanTocRow(entry.text).match(sectionPattern)
      return !match || !coreRows.has(Number(match[1]))
    })
    const expectedBookSupplementCount = chapterIndex === expectation.chapters.length - 1
      ? expectation.bookSupplementCount
      : 0
    if (auxiliaryRows.length !== supportSectionCount + expectedBookSupplementCount) {
      issues.push(`AUXILIARY_SECTION_COUNT_MISMATCH:${chapterLabel}`)
    }
    auxiliaryRows.slice(0, supportSectionCount).forEach((entry, supportIndex) => {
      const sectionCode = `${chapterNumber}-${expectedCoreCount + supportIndex + 1}`
      const sectionTitle = PEP_HIGH_SUPPORT_TITLE_REPAIRS[documentId]?.[sectionCode]
        || cleanTocRow(entry.text)
      const pageNumber = entry.printedPage + expectation.physicalPageOffset
      if (!sectionTitle || !Number.isInteger(pageNumber)) {
        issues.push(`SUPPORT_SECTION_INVALID:${chapterLabel}:${supportIndex + 1}`)
      }
      sections.push({
        sectionNo: `补充${supportIndex + 1}`,
        sectionTitle,
        sectionCode,
        pageNumber,
      })
    })
    if (expectedBookSupplementCount > 0) {
      auxiliaryRows.slice(supportSectionCount).forEach(entry => {
        bookSupplements.push({
          chapterLabel: '附录',
          chapterTitle: cleanTocRow(entry.text),
          pageStart: entry.printedPage + expectation.physicalPageOffset,
          pageEnd: null,
          coreSectionCount: 0,
          supportSectionCount: 0,
          sections: [],
        })
      })
    }
    sections.sort((left, right) => left.pageNumber - right.pageNumber)
    const firstSectionPage = sections.find(section => Number.isInteger(section.pageNumber))?.pageNumber
    const pageStart = Number.isInteger(chapterPrintedPage)
      ? chapterPrintedPage + expectation.physicalPageOffset
      : locateTitlePage(
          pdfPages,
          chapterTitle,
          Math.max(...expectation.tocPhysicalPages) + 1,
          firstSectionPage || totalPages,
        ) || (firstSectionPage ? firstSectionPage - 1 : null)
    return {
      chapterLabel,
      chapterTitle,
      pageStart,
      pageEnd: null,
      coreSectionCount: expectedCoreCount,
      supportSectionCount,
      sections,
    }
  })
  return finalizeOutlineRanges([...outline, ...bookSupplements], totalPages)
}

function chapterBlocks(tocEntries, expectation) {
  const indexes = chapterEntryIndexes(tocEntries, expectation)
  return expectation.chapters.map((chapter, chapterIndex) => {
    const start = indexes[chapterIndex]
    const next = indexes[chapterIndex + 1]
    return tocEntries.slice(start, next >= 0 ? next : tocEntries.length)
  })
}

const PRIMARY_REVIEWED_SUPPLEMENTS = {
  438: [
    ['荡秋千', 52],
    ['全家自驾游', 98],
    ['智慧广场', 111],
    ['回顾整理—总复习', 113],
  ],
  442: [
    ['聪明的测量员', 52],
    ['关注我们的生活空间', 91],
    ['智慧广场', 118],
    ['回顾整理—总复习', 120],
  ],
}

function buildPrimaryOutline({ documentId, expectation, tocEntries, pdfPages, totalPages, issues }) {
  const blocks = chapterBlocks(tocEntries, expectation)
  const outline = []
  let minimumPhysicalPage = Math.max(...expectation.tocPhysicalPages) + 1
  expectation.chapters.forEach((chapter, chapterIndex) => {
    const [chapterLabel, chapterTitle, coreSectionCount, supportSectionCount] = chapter
    const block = blocks[chapterIndex]
    const topicEntry = block.slice(1).find(entry => {
      const row = cleanTocRow(entry.text).replace(/^[—-]+/u, '').trim()
      return row && !/^(?:回顾整理|总复习|智慧广场|综合与实践)/u.test(row)
    })
    const sectionTitle = titleAndPrintedPage(
      cleanTocRow(topicEntry?.text).replace(/^[—-]+/u, '').trim(),
    ).title.replace(/[…⋯·.]+$/gu, '').replace(/\s+/g, '')
    const pageNumber = locateTitlePage(
      pdfPages,
      sectionTitle,
      minimumPhysicalPage,
      totalPages,
    )
    if (!sectionTitle) issues.push(`PRIMARY_TOPIC_MISSING:${chapterLabel}`)
    if (!Number.isInteger(pageNumber)) issues.push(`SECTION_PAGE_MISSING:${chapterLabel}:${sectionTitle}`)
    outline.push({
      chapterLabel,
      chapterTitle,
      pageStart: pageNumber ?? null,
      pageEnd: null,
      coreSectionCount,
      supportSectionCount,
      sections: [{
        sectionNo: '1',
        sectionTitle,
        sectionCode: `${chapterIndex + 1}-1`,
        pageNumber: pageNumber ?? null,
      }],
    })
    if (Number.isInteger(pageNumber)) minimumPhysicalPage = pageNumber + 1
  })
  const supplements = (PRIMARY_REVIEWED_SUPPLEMENTS[documentId] || []).map(([title, pageStart]) => {
    const pageText = normalize(pdfPages[pageStart - 1])
    const evidenceTitles = title.split('—').filter(Boolean)
    if (!evidenceTitles.some(part => pageText.includes(normalize(part)))) {
      issues.push(`BOOK_SUPPLEMENT_BODY_MISSING:${title}`)
    }
    return {
      chapterLabel: title,
      chapterTitle: '',
      pageStart,
      pageEnd: null,
      coreSectionCount: 0,
      supportSectionCount: 0,
      sections: [],
    }
  })
  if (supplements.length !== expectation.bookSupplementCount) {
    issues.push('BOOK_SUPPLEMENT_COUNT_MISMATCH')
  }
  return finalizeOutlineRanges([...outline, ...supplements], totalPages)
}

function parseLujiaoSection(block, expectedIndex) {
  const patterns = [
    new RegExp(`^\\s*(?:[*※]\\s*)?${expectedIndex}(?!\\d)\\s*(.+)$`, 'u'),
    new RegExp(`^[…‥⋯·.\\s]*(\\d{1,3})\\s+${expectedIndex}\\s+(.+)$`, 'u'),
  ]
  for (const entry of block.slice(1)) {
    const row = cleanTocRow(entry.text)
    let match = row.match(patterns[0])
    let precedingPrintedPage
    if (!match) {
      const reversed = row.match(patterns[1])
      if (reversed) {
        precedingPrintedPage = Number(reversed[1])
        match = [reversed[0], reversed[2]]
      }
    }
    if (!match) continue
    const parsed = titleAndPrintedPage(match[1])
    const title = parsed.title.replace(/^[*※] ?/u, '').trim()
    if (!title || /^(?:回顾|复习|问题解决|综合与实践)/u.test(title)) continue
    return {
      sectionIndex: expectedIndex,
      sectionTitle: title,
      printedPage: parsed.printedPage ?? precedingPrintedPage,
    }
  }
  return null
}

const LUJIAO_REPAIRS = {
  449: {
    '1-2': ['从立体图形到平面图形', 9],
  },
  459: {
    '1-4': ['利用三角形全等测距离', 33],
    '2-1': ['轴对称及其性质', 44],
    '2-2': ['简单的轴对称图形', 50],
    '2-3': ['利用轴对称进行设计', 62],
    '3-2': ['一定是直角三角形吗', 81],
    '4-1': ['无理数', 96],
    '4-2': ['平方根与立方根', 103],
    '6-4': ['一次函数的应用', 177],
    '5-3': ['轴对称与坐标变化', 144],
  },
  474: {
    '2-5': ['三角函数的应用', 46],
    '2-6': ['利用三角函数测高', 51],
    '3-6': ['二次函数的应用', 96],
    '3-3': ['二次函数 y=ax² 的图象与性质', 71],
    '3-4': ['二次函数 y=ax²+bx+c 的图象与性质', 78],
  },
  475: {
    '1-2': ['圆的对称性', 7],
    '1-4': ['圆周角和圆心角的关系', 18],
    '1-5': ['确定圆的条件', 25],
    '1-6': ['直线和圆的位置关系', 32],
    '1-7': ['切线长定理', 42],
    '1-8': ['正多边形和圆', 45],
    '1-9': ['弧长及扇形的面积', 53],
    '1-10': ['圆锥的侧面积', 56],
    '2-1': ['用树状图或表格求概率', 68],
    '2-2': ['生活中的概率', 78],
    '2-3': ['用频率估计概率', 80],
  },
  483: {
    '3-2': ['用配方法解一元二次方程', 55],
    '3-3': ['用公式法解一元二次方程', 61],
    '3-4': ['用因式分解法解一元二次方程', 68],
    '3-5': ['一元二次方程的根与系数的关系', 70],
    '3-6': ['一元二次方程的应用', 73],
    '4-7': ['利用相似三角形测高', 113],
    '4-8': ['相似三角形的性质', 117],
    '4-9': ['利用位似放缩图形', 123],
  },
}

// 以原 PDF 的目录和章首页人工复核。部分 OCR PDF 的章首页是图片，
// 不能依赖文字层或错误的印刷页偏移推算。
const LUJIAO_CHAPTER_PAGE_REPAIRS = {
  449: [8, 34, 102, 150],
  450: [8, 34, 72, 100, 144],
  459: [8, 50, 80, 102, 132, 162],
  467: [3, 23, 55, 93, 135],
  482: [8, 44, 68, 96, 126],
  483: [8, 38, 56, 90],
}

// 以原 PDF 目录和正文物理页双重复核的辅助目录项。
// 这些节点不计入正式小节数，但必须出现在“全部目录项”中。
const LUJIAO_REVIEWED_SUPPORTS = {
  449: {
    '第一章': [
      ['专题', '问题解决策略：分类讨论', 29],
      ['回顾', '回顾与思考', 30],
      ['复习题', '复习题', 31],
    ],
    '第二章': [
      ['回顾', '回顾与思考', 96],
      ['复习题', '复习题', 96],
    ],
    '第三章': [
      ['专题', '问题解决策略：归纳', 140],
      ['回顾', '回顾与思考', 144],
      ['复习题', '复习题', 144],
    ],
    '第四章': [
      ['回顾', '回顾与思考', 189],
      ['复习题', '复习题', 189],
    ],
  },
  450: {
    '第五章': [
      ['回顾', '回顾与思考', 30],
      ['复习题', '复习题', 31],
    ],
    '第六章': [
      ['专题', '问题解决策略：直观分析', 66],
      ['回顾', '回顾与思考', 69],
      ['复习题', '复习题', 69],
    ],
    '第七章': [
      ['专题', '问题解决活动：折平行线', 94],
      ['回顾', '回顾与思考', 95],
      ['复习题', '复习题', 96],
    ],
    '第八章': [
      ['回顾', '回顾与思考', 139],
      ['复习题', '复习题', 139],
    ],
    '第九章': [
      ['回顾', '回顾与思考', 167],
      ['复习题', '复习题', 167],
    ],
  },
  459: {
    '第一章': [
      ['专题', '问题解决策略：特殊化', 43],
      ['回顾', '回顾与思考', 46],
      ['复习题', '复习题', 46],
    ],
    '第二章': [
      ['专题', '问题解决策略：转化', 72],
      ['回顾', '回顾与思考', 75],
      ['复习题', '复习题', 75],
    ],
    '第三章': [
      ['回顾', '回顾与思考', 97],
      ['复习题', '复习题', 97],
    ],
    '第四章': [
      ['回顾', '回顾与思考', 127],
      ['复习题', '复习题', 128],
    ],
    '第五章': [
      ['回顾', '回顾与思考', 158],
      ['复习题', '复习题', 158],
    ],
    '第六章': [
      ['回顾', '回顾与思考', 194],
      ['复习题', '复习题', 195],
    ],
  },
  467: {
    '第一章': [
      ['回顾', '回顾与思考', 20],
      ['复习题', '复习题', 20],
    ],
    '第二章': [
      ['回顾', '回顾与思考', 51],
      ['复习题', '复习题', 51],
    ],
    '第三章': [
      ['回顾', '回顾与思考', 86],
      ['复习题', '复习题', 86],
    ],
    '第四章': [
      ['专题', '问题解决活动：最短距离', 128],
      ['回顾', '回顾与思考', 130],
      ['复习题', '复习题', 130],
    ],
    '第五章': [
      ['专题', '问题解决策略：正难则反', 174],
      ['回顾', '回顾与思考', 175],
      ['复习题', '复习题', 176],
    ],
  },
  474: {
    '第一章': [
      ['回顾', '回顾与思考', 24],
      ['复习题', '复习题', 24],
      ['综合与实践', '能将矩形的周长和面积同时加倍吗', 26],
    ],
    '第二章': [
      ['回顾', '回顾与思考', 61],
      ['复习题', '复习题', 61],
      ['综合与实践', '设计遮阳篷', 65],
    ],
    '第三章': [
      ['回顾', '回顾与思考', 118],
      ['复习题', '复习题', 119],
      ['综合与实践', '拱桥形状设计', 124],
    ],
    '第四章': [
      ['回顾', '回顾与思考', 148],
      ['复习题', '复习题', 149],
    ],
  },
  475: {
    '第五章': [
      ['回顾', '回顾与思考', 67],
      ['复习题', '复习题', 67],
    ],
    '第六章': [
      ['回顾', '回顾与思考', 94],
      ['复习题', '复习题', 95],
    ],
  },
  482: {
    '第七章': [
      ['专题', '问题解决策略：逐步确定', 39],
      ['回顾', '回顾与思考', 40],
      ['复习题', '复习题', 41],
    ],
    '第八章': [
      ['回顾', '回顾与思考', 64],
      ['复习题', '复习题', 65],
    ],
    '第九章': [
      ['回顾', '回顾与思考', 92],
      ['复习题', '复习题', 92],
    ],
    '第十章': [
      ['回顾', '回顾与思考', 122],
      ['复习题', '复习题', 122],
    ],
    '第十一章': [
      ['专题', '问题解决策略：反思', 178],
      ['回顾', '回顾与思考', 180],
      ['复习题', '复习题', 180],
    ],
  },
  483: {
    '第六章': [
      ['回顾', '回顾与思考', 34],
      ['复习题', '复习题', 34],
    ],
    '第七章': [
      ['回顾', '回顾与思考', 54],
      ['复习题', '复习题', 54],
    ],
    '第八章': [
      ['回顾', '回顾与思考', 87],
      ['复习题', '复习题', 87],
    ],
    '第九章': [
      ['回顾', '回顾与思考', 135],
      ['复习题', '复习题', 136],
    ],
  },
}

const LUJIAO_REVIEWED_BOOK_SUPPLEMENTS = {
  449: [
    {
      chapterLabel: '综合与实践',
      chapterTitle: '',
      pageStart: 194,
      sections: [
        ['1', '制作一个容积尽可能大的无盖长方体形收纳盒', 'P1-1', 194],
        ['2', '关注人口老龄化', 'P1-2', 196],
      ],
    },
    { chapterLabel: '总复习题', chapterTitle: '', pageStart: 198, sections: [] },
  ],
  450: [
    {
      chapterLabel: '综合与实践',
      chapterTitle: '',
      pageStart: 173,
      sections: [
        ['1', '神奇的加密术', 'P1-1', 173],
        ['2', '设计自己的运算程序（一）', 'P1-2', 174],
      ],
    },
    {
      chapterLabel: '总复习题',
      chapterTitle: '',
      pageStart: 176,
      sections: [],
    },
  ],
  459: [
    {
      chapterLabel: '综合与实践',
      chapterTitle: '',
      pageStart: 201,
      sections: [
        ['1', '制作万花筒', 'P1-1', 201],
        ['2', '设计自己的运算程序（二）', 'P1-2', 203],
      ],
    },
    { chapterLabel: '总复习题', chapterTitle: '', pageStart: 204, sections: [] },
  ],
  467: [
    {
      chapterLabel: '综合与实践',
      chapterTitle: '',
      pageStart: 180,
      sections: [
        ['1', '哪个城市夏天更热', 'P1-1', 180],
        ['2', '设计美丽的镶嵌图案', 'P1-2', 181],
      ],
    },
    { chapterLabel: '总复习题', chapterTitle: '', pageStart: 183, sections: [] },
  ],
  474: [
    { chapterLabel: '总复习题', chapterTitle: '', pageStart: 152, sections: [] },
  ],
  475: [
    {
      chapterLabel: '综合与实践',
      chapterTitle: '',
      pageStart: 98,
      sections: [
        ['1', '哪种方式更合算', 'P1-1', 98],
        ['2', '统计活动——视力的变化', 'P1-2', 101],
        ['3', '折纸与数学', 'P1-3', 105],
      ],
    },
    { chapterLabel: '总复习题', chapterTitle: '', pageStart: 108, sections: [] },
  ],
  482: [
    {
      chapterLabel: '综合与实践',
      chapterTitle: '',
      pageStart: 185,
      sections: [
        ['1', '生活中的“一次模型”', 'P1-1', 185],
        ['2', '七巧板', 'P1-2', 186],
      ],
    },
    { chapterLabel: '总复习题', chapterTitle: '', pageStart: 188, sections: [] },
  ],
  483: [
    {
      chapterLabel: '综合与实践',
      chapterTitle: '',
      pageStart: 141,
      sections: [
        ['1', '制作视力表', 'P1-1', 141],
        ['2', '直觉的误导', 'P1-2', 144],
      ],
    },
    { chapterLabel: '总复习题', chapterTitle: '', pageStart: 148, sections: [] },
    {
      chapterLabel: '附录',
      chapterTitle: '标准对数视力表中的“E”形图',
      pageStart: 152,
      sections: [],
    },
  ],
}

function buildLujiaoOutline({ documentId, expectation, tocEntries, pdfPages, totalPages, issues }) {
  const blocks = chapterBlocks(tocEntries, expectation)
  const outline = expectation.chapters.map((chapter, chapterIndex) => {
    const [chapterLabel, chapterTitle, coreSectionCount, supportSectionCount] = chapter
    const block = blocks[chapterIndex]
    const sections = []
    for (let sectionIndex = 1; sectionIndex <= coreSectionCount; sectionIndex += 1) {
      const repair = LUJIAO_REPAIRS[documentId]?.[`${chapterIndex + 1}-${sectionIndex}`]
      const parsed = parseLujiaoSection(block, sectionIndex)
      const sectionTitle = repair?.[0] || parsed?.sectionTitle
      const printedPage = repair?.[1] ?? parsed?.printedPage
      const pageNumber = Number.isInteger(printedPage)
        ? printedPage + expectation.physicalPageOffset
        : locateSimpleHeadingPage(
            pdfPages,
            sectionIndex,
            sectionTitle,
            Math.max(...expectation.tocPhysicalPages) + 1,
            totalPages,
          ) || locateTitlePage(
            pdfPages,
            sectionTitle,
            Math.max(...expectation.tocPhysicalPages) + 1,
            totalPages,
          )
      if (!sectionTitle) issues.push(`SECTION_TITLE_MISSING:${chapterLabel}:${sectionIndex}`)
      if (!Number.isInteger(pageNumber)) issues.push(`SECTION_PAGE_MISSING:${chapterLabel}:${sectionIndex}`)
      sections.push({
        sectionNo: String(sectionIndex),
        sectionTitle: sectionTitle || `第${sectionIndex}节`,
        sectionCode: `${numberFromLabel(chapterLabel) || chapterIndex + 1}-${sectionIndex}`,
        pageNumber: pageNumber ?? null,
      })
    }
    const reviewedSupports = LUJIAO_REVIEWED_SUPPORTS[documentId]?.[chapterLabel] || []
    if (reviewedSupports.length > 0 && reviewedSupports.length !== supportSectionCount) {
      issues.push(`SUPPORT_SECTION_COUNT_MISMATCH:${chapterLabel}`)
    }
    reviewedSupports.forEach(([sectionNo, sectionTitle, pageNumber], supportIndex) => {
      sections.push({
        sectionNo,
        sectionTitle,
        sectionCode: `${numberFromLabel(chapterLabel) || chapterIndex + 1}-${coreSectionCount + supportIndex + 1}`,
        pageNumber,
      })
    })
    // A chapter opener often precedes its first numbered lesson by one
    // physical PDF page.  Use the chapter row in the table of contents
    // first: it remains reliable even when the opener itself is an image
    // page with no PDF text layer (for example doc467 p3).
    const bodyStartPage = Math.max(...expectation.tocPhysicalPages) + 1
    const tocChapter = titleAndPrintedPage(cleanTocRow(block[0]?.text || ''))
    const reviewedChapterPage = LUJIAO_CHAPTER_PAGE_REPAIRS[documentId]?.[chapterIndex]
    const chapterPage = reviewedChapterPage || (Number.isInteger(tocChapter.printedPage)
      ? tocChapter.printedPage + expectation.physicalPageOffset
      : locateTitlePage(
          pdfPages,
          `${chapterLabel} ${chapterTitle}`,
          bodyStartPage,
          totalPages,
        ) || sections[0]?.pageNumber || null)
    return {
      chapterLabel,
      chapterTitle,
      pageStart: chapterPage,
      pageEnd: null,
      coreSectionCount,
      supportSectionCount,
      sections,
    }
  })
  const reviewedBookSupplements = LUJIAO_REVIEWED_BOOK_SUPPLEMENTS[documentId] || []
  reviewedBookSupplements.forEach(supplement => {
    const sections = supplement.sections.map(([sectionNo, sectionTitle, sectionCode, pageNumber]) => {
      return { sectionNo, sectionTitle, sectionCode, pageNumber }
    })
    outline.push({
      chapterLabel: supplement.chapterLabel,
      chapterTitle: supplement.chapterTitle,
      pageStart: supplement.pageStart,
      pageEnd: null,
      coreSectionCount: sections.length,
      supportSectionCount: 0,
      sections,
    })
  })
  for (let index = 0; index < outline.length; index += 1) {
    outline[index].pageEnd = (outline[index + 1]?.pageStart || totalPages + 1) - 1
  }
  return outline
}

function rejectedResult({ documentId, source, expectation, issues }) {
  return {
    documentId,
    fileHash: source?.fileHash || null,
    status: 'REJECTED',
    goldenOutlineHash: createHash('sha256').update('[]').digest('hex'),
    outline: [],
    bodyAnchors: [],
    bodyAnchorCount: 0,
    issues,
    parserEvidence: {
      subject: 'mathematics',
      adapterFamily: expectation?.adapterFamily || null,
      tocPhysicalPages: expectation?.tocPhysicalPages || null,
      physicalPageOffset: expectation?.physicalPageOffset ?? null,
      evidenceGranularity: 'chapter-counts-and-body-anchors',
    },
  }
}

function extractMathDocument({ manifestPath, source, documentId, expectation }) {
  const v2Path = findMineruContentListV2(manifestPath, source, documentId)
  const pages = JSON.parse(readFileSync(v2Path, 'utf8'))
  const toc = buildTocEvidence(pages, expectation)
  const pdfPages = readPdfPages(source.sourceFilePath)
  const body = buildBodyAnchorEvidence(source, expectation, pdfPages)
  const mutableIssues = [...toc.issues, ...body.issues]
  let outline
  if (expectation.adapterFamily === 'math_pep_high_decimal_section') {
    outline = buildPepHighOutline({
      documentId,
      expectation,
      pdfPages,
      totalPages: source.totalPages,
      issues: mutableIssues,
    })
  } else if (expectation.adapterFamily === 'math_qingdao_primary_scenario') {
    outline = buildPrimaryOutline({
      documentId,
      expectation,
      tocEntries: toc.entries,
      pdfPages,
      totalPages: source.totalPages,
      issues: mutableIssues,
    })
  } else if (expectation.adapterFamily === 'math_lujiao_54_chapter') {
    outline = buildLujiaoOutline({
      documentId,
      expectation,
      tocEntries: toc.entries,
      pdfPages,
      totalPages: source.totalPages,
      issues: mutableIssues,
    })
  } else {
    outline = expectationOutline(expectation)
  }
  const issues = [...new Set(mutableIssues)]
  return {
    documentId,
    fileHash: source.fileHash,
    totalPages: source.totalPages,
    status: issues.length === 0 ? 'GOLDEN_READY' : 'REJECTED',
    goldenOutlineHash: createHash('sha256').update(JSON.stringify(outline)).digest('hex'),
    outline,
    bodyAnchors: body.anchors,
    bodyAnchorCount: body.anchors.length,
    bookSupplementCount: expectation.bookSupplementCount,
    issues,
    parserEvidence: {
      subject: 'mathematics',
      adapterFamily: expectation.adapterFamily,
      fileName: source.fileNames[source.documentIds.indexOf(documentId)] || source.fileNames[0],
      sourceFilePath: source.sourceFilePath,
      mineruContentListV2Path: v2Path,
      tocPhysicalPages: expectation.tocPhysicalPages,
      physicalPageOffset: expectation.physicalPageOffset,
      countEvidence: 'reviewed-fixture',
      evidenceGranularity: 'complete-production-outline-nodes',
      tocEvidence: toc.chapterEvidence,
    },
  }
}

function generateMathGoldenOutlineReport({
  manifestPath,
  documentIds,
  expectationPath = defaultExpectationPath,
}) {
  const resolvedManifestPath = resolve(manifestPath)
  const manifest = JSON.parse(readFileSync(resolvedManifestPath, 'utf8'))
  const expectationFile = JSON.parse(readFileSync(resolve(expectationPath), 'utf8'))
  const byDocumentId = new Map(
    expectationFile.documents.map(expectation => [expectation.documentId, expectation]),
  )
  const selectedDocumentIds = documentIds || expectationFile.documents.map(item => item.documentId)
  const results = selectedDocumentIds.map(documentId => {
    const expectation = byDocumentId.get(documentId)
    const source = manifest.sources.find(item => item.documentIds.includes(documentId))
    const reviewedRecord = buildReviewedOcrRecord({ documentId, source })
    if (reviewedRecord) return reviewedRecord
    if (!expectation) {
      return rejectedResult({ documentId, source, issues: ['MATH_EXPECTATION_MISSING'] })
    }
    if (!source || source.status !== 'READY') {
      return rejectedResult({ documentId, source, expectation, issues: ['SOURCE_MISSING'] })
    }
    try {
      return extractMathDocument({
        manifestPath: resolvedManifestPath,
        source,
        documentId,
        expectation,
      })
    } catch (error) {
      return rejectedResult({
        documentId,
        source,
        expectation,
        issues: [`MATH_GOLDEN_EXTRACTION_FAILED:${error.message}`],
      })
    }
  })
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    manifestPath: resolvedManifestPath,
    expectationPath: resolve(expectationPath),
    summary: {
      total: results.length,
      accepted: results.filter(result => result.status === 'GOLDEN_READY').length,
      rejected: results.filter(result => result.status === 'REJECTED').length,
    },
    subjectCoverage: {
      mathematics: {
        total: results.length,
        goldenReady: results.filter(result => result.status === 'GOLDEN_READY').length,
        rejected: results.filter(result => result.status === 'REJECTED').length,
      },
    },
    results,
  }
}

module.exports = {
  generateMathGoldenOutlineReport,
  generateMathProductionOutlineCandidates: generateMathGoldenOutlineReport,
}

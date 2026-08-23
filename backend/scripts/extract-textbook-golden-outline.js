const { spawnSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const { readFileSync, writeFileSync, mkdirSync } = require('node:fs')
const { dirname, resolve } = require('node:path')
const {
  buildChineseGoldenOutlineCandidateReport,
  loadChineseGoldenExpectations,
} = require('./lib/golden-chinese-outline.js')
const {
  generateMathProductionOutlineCandidates,
} = require('./lib/golden-math-outline.js')
const {
  buildReviewedOcrRecord,
} = require('./lib/golden-reviewed-ocr-outline.js')

function argument(name) {
  const prefix = `--${name}=`
  return process.argv.find(value => value.startsWith(prefix))?.slice(prefix.length)
}

function normalize(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLocaleLowerCase('zh-CN')
    .replace(/[^\p{L}\p{N}]+/gu, '')
}

function runPdfText(pdfPath) {
  const result = spawnSync('pdftotext', ['-layout', pdfPath, '-'], {
    encoding: 'utf8',
    maxBuffer: 128 * 1024 * 1024,
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`pdftotext 执行失败: ${String(result.stderr || '').trim()}`)
  }
  const pages = result.stdout.split('\f')
  if (pages.at(-1)?.trim() === '') pages.pop()
  return pages
}

function cleanTocTitle(value) {
  return String(value || '')
    .normalize('NFKC')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[.\u00b7•…․⋯·‧]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function parsePrintedRow(line) {
  const match = String(line).match(/^(.*?\S)(?:\s+|[.\u00b7•…․⋯·‧]{2,})(\d{1,3})\s*$/u)
  if (!match) return undefined
  const title = cleanTocTitle(match[1])
  if (!title) return undefined
  return { title, printedPage: Number(match[2]) }
}

function chineseTocRowCount(page) {
  return page.split('\n').filter(line => {
    const row = parsePrintedRow(line)
    return row && /^(?:第.+[章节]|【|\[|附录|综合实践项目)/u.test(row.title)
  }).length
}

function findChineseTocRange(pages) {
  const start = pages.findIndex(page => /目\s*录/u.test(page))
  if (start < 0) return undefined
  let end = start
  for (let index = start + 1; index < pages.length; index += 1) {
    if (chineseTocRowCount(pages[index]) < 2) break
    end = index
  }
  return { start, end }
}

function newNode({ nodeType, label, title, printedPage }) {
  return {
    nodeType,
    label,
    title,
    printedPage,
    physicalPage: null,
    children: [],
  }
}

function parseGeography(pages) {
  const tocRange = findChineseTocRange(pages)
  if (!tocRange) {
    return { outline: [], supplements: [], tocRange, issues: ['TOC_MARKER_MISSING'] }
  }
  const outline = []
  const supplements = []
  let parent
  const lines = pages.slice(tocRange.start, tocRange.end + 1).join('\n').split('\n')
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    const plain = cleanTocTitle(line)
    const standaloneChapter = plain.match(/^(第[\s一二三四五六七八九十百零〇0-9]+章)$/u)
    if (standaloneChapter) {
      let title = ''
      for (let nextIndex = index + 1; nextIndex < lines.length; nextIndex += 1) {
        const candidate = cleanTocTitle(lines[nextIndex])
        if (!candidate) continue
        if (parsePrintedRow(lines[nextIndex]) || /^第.+[章节]$/u.test(candidate)) break
        title = candidate.replace(/\s+/g, '')
        index = nextIndex
        break
      }
      if (title) {
        parent = newNode({
          nodeType: 'chapter',
          label: standaloneChapter[1].replace(/\s+/g, ''),
          title,
          printedPage: null,
        })
        outline.push(parent)
      }
      continue
    }
    const row = parsePrintedRow(line)
    if (!row) continue
    let match = row.title.match(/^(第[一二三四五六七八九十百零〇0-9]+章)\s*(.+)$/u)
    if (match) {
      parent = newNode({
        nodeType: 'chapter',
        label: match[1],
        title: match[2],
        printedPage: row.printedPage,
      })
      outline.push(parent)
      continue
    }
    match = row.title.match(/^(第[一二三四五六七八九十零〇0-9]+节)\s*(.+)$/u)
    if (match && parent) {
      parent.children.push(newNode({
        nodeType: 'section',
        label: match[1],
        title: match[2],
        printedPage: row.printedPage,
      }))
      continue
    }
    match = row.title.match(/^(【(?:跨学科主题学习|学习与探究|问题研究)】)\s*(.+)$/u)
      || row.title.match(/^(问题研究|学习与探究|跨学科主题学习)\s*(.+)$/u)
    if (match && parent) {
      parent.children.push(newNode({
        nodeType: 'special',
        label: match[1],
        title: match[2],
        printedPage: row.printedPage,
      }))
      continue
    }
    if (/^附录/u.test(row.title)) {
      supplements.push(newNode({
        nodeType: 'appendix',
        label: '附录',
        title: row.title.replace(/^附录[一二三四五0-9]*\s*/u, ''),
        printedPage: row.printedPage,
      }))
    }
  }
  const issues = []
  if (outline.length === 0) issues.push('TOC_PARENT_MISSING')
  if (outline.some(node => node.children.length === 0)) issues.push('TOC_CHAPTER_CHILDREN_MISSING')
  return { outline, supplements, tocRange, issues }
}

function parseBiology(pages) {
  const tocRange = findChineseTocRange(pages)
  if (!tocRange) {
    return { outline: [], supplements: [], tocRange, issues: ['TOC_MARKER_MISSING'] }
  }
  const outline = []
  const supplements = []
  let unit
  let chapter
  const lines = pages.slice(tocRange.start, tocRange.end + 1).join('\n').split('\n')
  for (const line of lines) {
    const plain = cleanTocTitle(line)
    let match = plain.match(/^(第[一二三四五六七八九十零〇0-9]+单元)\s+(.+)$/u)
    if (match) {
      unit = newNode({ nodeType: 'unit', label: match[1], title: match[2], printedPage: null })
      outline.push(unit)
      chapter = undefined
      continue
    }
    const row = parsePrintedRow(line)
    if (!row) continue
    match = row.title.match(/^(第[一二三四五六七八九十零〇0-9]+章)\s*(.+)$/u)
    if (match && unit) {
      chapter = newNode({
        nodeType: 'chapter',
        label: match[1],
        title: match[2],
        printedPage: row.printedPage,
      })
      unit.children.push(chapter)
      continue
    }
    match = row.title.match(/^(第[一二三四五六七八九十零〇0-9]+节)\s*(.+)$/u)
    if (match && chapter) {
      chapter.children.push(newNode({
        nodeType: 'section',
        label: match[1],
        title: match[2],
        printedPage: row.printedPage,
      }))
      continue
    }
    match = row.title.match(/^(综合实践项目)\s*(.+)$/u)
    if (match && chapter) {
      chapter.children.push(newNode({
        nodeType: 'special',
        label: match[1],
        title: match[2],
        printedPage: row.printedPage,
      }))
    }
  }
  const issues = []
  if (outline.length === 0) issues.push('TOC_PARENT_MISSING')
  if (outline.some(node => node.children.length === 0)) issues.push('TOC_UNIT_CHILDREN_MISSING')
  if (flattenNodes(outline).some(node => node.nodeType === 'chapter' && node.children.length === 0)) {
    issues.push('TOC_CHAPTER_CHILDREN_MISSING')
  }
  return { outline, supplements, tocRange, issues }
}

function parsePepBiology(pages) {
  const tocRange = findChineseTocRange(pages)
  if (!tocRange) {
    return { outline: [], supplements: [], tocRange, issues: ['TOC_MARKER_MISSING'] }
  }
  const outline = []
  const supplements = []
  let chapter
  const lines = pages.slice(tocRange.start, tocRange.end + 1).join('\n').split('\n')
  for (const line of lines) {
    const row = parsePrintedRow(line)
    if (!row) continue
    let match = row.title.match(/^第\s*(\d+)\s*章\s*(.+)$/u)
    if (match) {
      chapter = newNode({
        nodeType: 'chapter',
        label: '第' + Number(match[1]) + '章',
        title: match[2],
        printedPage: row.printedPage,
      })
      outline.push(chapter)
      continue
    }
    match = row.title.match(/^第\s*(\d+)\s*节\s*(.+)$/u)
    if (match && chapter) {
      chapter.children.push(newNode({
        nodeType: 'section',
        label: '第' + Number(match[1]) + '节',
        title: match[2],
        printedPage: row.printedPage,
      }))
      continue
    }
    if (/^附录/u.test(row.title)) {
      supplements.push(newNode({
        nodeType: 'appendix',
        label: '附录',
        title: row.title.replace(/^附录\s*/u, ''),
        printedPage: row.printedPage,
      }))
    }
  }
  const issues = []
  if (outline.length === 0) issues.push('TOC_PARENT_MISSING')
  if (outline.some(node => node.children.length === 0)) issues.push('TOC_CHAPTER_CHILDREN_MISSING')
  return { outline, supplements, tocRange, issues }
}

function scienceLine(value) {
  return String(value || '')
    .normalize('NFKC')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseScienceRow(line) {
  const normalized = scienceLine(line)
  const match = normalized.match(/^(.*?\S)(?:\s+|[.\u00b7•…․⋯·‧]{2,})(\d{1,3})\s*$/u)
  if (!match) return undefined
  const title = cleanTocTitle(match[1])
  return title ? { title, printedPage: Number(match[2]) } : undefined
}

const SCIENCE_ROW_START = /^(?:第[\s一二三四五六七八九十百零〇0-9]+[章节单元]|\d+[.、]?\s*\S|整理与提升|实验活动|跨学科实践活动|实\s*践|附录|课题研究|学生实验|索\s*引)/u

function collectScienceRows(text) {
  const rows = []
  let pending = ''
  for (const rawLine of String(text).split('\n')) {
    const line = scienceLine(rawLine)
    if (!line) continue
    const row = parseScienceRow(line)
    if (row) {
      const combined = pending ? parseScienceRow(`${pending} ${line}`) : undefined
      rows.push(combined || row)
      pending = ''
      continue
    }
    if (/^第[\s一二三四五六七八九十百零〇0-9]+单元\s*\S/u.test(line)) {
      rows.push({ title: cleanTocTitle(line), printedPage: null })
      pending = ''
      continue
    }
    if (SCIENCE_ROW_START.test(line)) {
      pending = line
      continue
    }
    if (pending) {
      pending = `${pending} ${line}`
      const combined = parseScienceRow(pending)
      if (combined) {
        rows.push(combined)
        pending = ''
      } else if (pending.length > 240) {
        pending = ''
      }
    }
  }
  return rows
}

function scienceTocScore(page, family) {
  const rows = collectScienceRows(page)
  let score = 0
  for (const row of rows) {
    if (/^第[\s一二三四五六七八九十百零〇0-9]+(?:章|单元)\s*\S/u.test(row.title)) score += 4
    if (family === 'pep_physics' && /^\d+\s+\S/u.test(row.title)) score += 1
    if (family !== 'pep_physics' && /^第[\s一二三四五六七八九十百零〇0-9]+节\s*\S/u.test(row.title)) score += 1
    if (/^(?:整理与提升|实验活动|跨学科实践活动|实\s*践)/u.test(row.title)) score += 1
  }
  return score
}

function findScienceTocRange(pages, family) {
  const scored = pages.slice(0, Math.min(pages.length, 16))
    .map((page, index) => ({ index, score: scienceTocScore(page, family) }))
    .filter(item => item.score >= 5)
  const groups = []
  for (const item of scored) {
    const current = groups.at(-1)
    if (!current || item.index !== current.end + 1) {
      groups.push({ start: item.index, end: item.index, score: item.score })
    } else {
      current.end = item.index
      current.score += item.score
    }
  }
  return groups.sort((left, right) => right.score - left.score || left.start - right.start)[0]
}

function specialScienceNode({ label, title, printedPage, codeSuffix }) {
  const node = newNode({ nodeType: 'special', label, title: title || label, printedPage })
  node.codeSuffix = codeSuffix
  return node
}

function validateScienceOutline(outline) {
  const issues = []
  if (outline.length === 0) return ['TOC_PARENT_MISSING']
  const rootNumbers = outline.map(node => numberFromLabel(node.label))
  if (rootNumbers.some((number, index) => (
    !Number.isInteger(number) || (index > 0 && number !== rootNumbers[index - 1] + 1)
  ))) issues.push('TOC_PARENT_SEQUENCE_GAP')
  for (const parent of outline) {
    const coreNumbers = parent.children
      .filter(child => child.nodeType === 'section')
      .map(child => numberFromLabel(child.label))
    if (coreNumbers.length === 0) issues.push('TOC_CHAPTER_CHILDREN_MISSING')
    if (coreNumbers.some((number, index) => number !== index + 1)) {
      issues.push('TOC_SECTION_SEQUENCE_GAP')
    }
    const pages = [parent, ...parent.children]
      .map(node => node.printedPage)
      .filter(Number.isInteger)
    if (pages.some((page, index) => index > 0 && page <= pages[index - 1])) {
      issues.push('TOC_PAGE_ORDER_INVALID')
    }
  }
  return [...new Set(issues)]
}

function parsePepChemistry(pages) {
  const tocRange = findScienceTocRange(pages, 'pep_chemistry')
  if (!tocRange) return { outline: [], supplements: [], tocRange, issues: ['TOC_MARKER_MISSING'], adapterFamily: 'pep_high_chemistry' }
  const outline = []
  const supplements = []
  let chapter
  const rows = collectScienceRows(pages.slice(tocRange.start, tocRange.end + 1).join('\n'))
  for (const row of rows) {
    let match = row.title.match(/^(第[\s一二三四五六七八九十百零〇0-9]+章)\s*(.+)$/u)
    if (match) {
      if (!outline.length || row.printedPage > outline.at(-1).printedPage) {
        chapter = newNode({ nodeType: 'chapter', label: match[1].replace(/\s+/g, ''), title: match[2], printedPage: row.printedPage })
        outline.push(chapter)
      }
      continue
    }
    match = row.title.match(/(第[\s一二三四五六七八九十百零〇0-9]+节)\s*(.+)$/u)
    if (match && chapter) {
      chapter.children.push(newNode({ nodeType: 'section', label: match[1].replace(/\s+/g, ''), title: match[2], printedPage: row.printedPage }))
      continue
    }
    if (/^整理与提升/u.test(row.title) && chapter) {
      chapter.children.push(specialScienceNode({ label: '整理与提升', title: '', printedPage: row.printedPage, codeSuffix: 'R1' }))
      continue
    }
    match = row.title.match(/^实验活动(?:\s*(\d+))?\s*(.*)$/u)
    if (match && chapter) {
      const experimentNumber = match[1]
        ? Number(match[1])
        : chapter.children.filter(child => String(child.codeSuffix || '').startsWith('E')).length + 1
      chapter.children.push(specialScienceNode({ label: `实验活动 ${experimentNumber}`, title: match[2], printedPage: row.printedPage, codeSuffix: `E${experimentNumber}` }))
      continue
    }
    if (/^附录/u.test(row.title)) {
      supplements.push(newNode({ nodeType: 'appendix', label: '附录', title: row.title.replace(/^附录[\sⅠ-ⅿ一二三四五六0-9]*/u, ''), printedPage: row.printedPage }))
    }
  }
  return { outline, supplements, tocRange, issues: validateScienceOutline(outline), adapterFamily: 'pep_high_chemistry' }
}

function parsePepPhysics(pages) {
  const tocRange = findScienceTocRange(pages, 'pep_physics')
  if (!tocRange) return { outline: [], supplements: [], tocRange, issues: ['TOC_MARKER_MISSING'], adapterFamily: 'pep_high_physics' }
  const outline = []
  const supplements = []
  let chapter
  for (const row of collectScienceRows(pages.slice(tocRange.start, tocRange.end + 1).join('\n'))) {
    let match = row.title.match(/^(第[\s一二三四五六七八九十百零〇0-9]+章)\s*(.+)$/u)
    if (match) {
      if (!outline.length || row.printedPage > outline.at(-1).printedPage) {
        chapter = newNode({ nodeType: 'chapter', label: match[1].replace(/\s+/g, ''), title: match[2], printedPage: row.printedPage })
        outline.push(chapter)
      }
      continue
    }
    match = row.title.match(/^(\d+)\s+(.+)$/u)
    if (match && chapter) {
      chapter.children.push(newNode({ nodeType: 'section', label: String(Number(match[1])), title: match[2], printedPage: row.printedPage }))
      continue
    }
    if (/^(?:课题研究|学生实验|索\s*引)/u.test(row.title)) {
      supplements.push(newNode({ nodeType: 'supplement', label: '', title: row.title, printedPage: row.printedPage }))
    }
  }
  return { outline, supplements, tocRange, issues: validateScienceOutline(outline), adapterFamily: 'pep_high_physics' }
}

function parseLujiaChemistry(pages, forceManualReview) {
  const tocRange = findScienceTocRange(pages, 'lujia_chemistry')
  if (forceManualReview) {
    return {
      outline: [], supplements: [], tocRange: tocRange || { start: 5, end: 6 },
      issues: ['OCR_TEXT_QUALITY_REQUIRES_MANUAL_REVIEW'],
      adapterFamily: 'lujia_chemistry_units_ocr_review',
    }
  }
  if (!tocRange) return { outline: [], supplements: [], tocRange, issues: ['TOC_MARKER_MISSING'], adapterFamily: 'lujia_chemistry_units' }
  const outline = []
  const supplements = []
  let unit
  for (const row of collectScienceRows(pages.slice(tocRange.start, tocRange.end + 1).join('\n'))) {
    let match = row.title.match(/^(第[\s一二三四五六七八九十百零〇0-9]+单元)\s*(.+)$/u)
    if (match) {
      unit = newNode({ nodeType: 'unit', label: match[1].replace(/\s+/g, ''), title: match[2], printedPage: row.printedPage })
      outline.push(unit)
      continue
    }
    match = row.title.match(/^(第[\s一二三四五六七八九十百零〇0-9]+节)\s*(.+)$/u)
    if (match && unit) {
      unit.children.push(newNode({ nodeType: 'section', label: match[1].replace(/\s+/g, ''), title: match[2], printedPage: row.printedPage }))
      continue
    }
    match = row.title.match(/^跨学科实践活动\s*(\d+)\s*(.*)$/u)
    if (match && unit) {
      unit.children.push(specialScienceNode({ label: `跨学科实践活动 ${Number(match[1])}`, title: match[2], printedPage: row.printedPage, codeSuffix: `P${Number(match[1])}` }))
      continue
    }
    if (/^(?:学生实验|附录)/u.test(row.title)) {
      supplements.push(newNode({ nodeType: 'supplement', label: '', title: row.title, printedPage: row.printedPage }))
    }
  }
  return { outline, supplements, tocRange, issues: validateScienceOutline(outline), adapterFamily: 'lujia_chemistry_units' }
}

function parseShanghaiPhysics(pages) {
  const tocRange = findScienceTocRange(pages, 'shanghai_physics')
  if (!tocRange) return { outline: [], supplements: [], tocRange, issues: ['TOC_MARKER_MISSING'], adapterFamily: 'shanghai_scitech_physics' }
  const outline = []
  const supplements = []
  let chapter
  for (const row of collectScienceRows(pages.slice(tocRange.start, tocRange.end + 1).join('\n'))) {
    let match = row.title.match(/^(第[\s一二三四五六七八九十百零〇0-9]+章)\s*(.+)$/u)
    if (match) {
      chapter = newNode({ nodeType: 'chapter', label: match[1].replace(/\s+/g, ''), title: match[2], printedPage: row.printedPage })
      outline.push(chapter)
      continue
    }
    match = row.title.match(/^(第[\s一二三四五六七八九十百零〇0-9]+节)\s*(.+)$/u)
    if (match && chapter) {
      chapter.children.push(newNode({ nodeType: 'section', label: match[1].replace(/\s+/g, ''), title: match[2], printedPage: row.printedPage }))
      continue
    }
    match = row.title.match(/^实\s*践\s*(.*)$/u)
    if (match && chapter) {
      chapter.children.push(specialScienceNode({ label: '实践', title: match[1], printedPage: row.printedPage, codeSuffix: 'P1' }))
      continue
    }
    if (/^索\s*引/u.test(row.title)) {
      supplements.push(newNode({ nodeType: 'supplement', label: '', title: row.title, printedPage: row.printedPage }))
    }
  }
  return { outline, supplements, tocRange, issues: validateScienceOutline(outline), adapterFamily: 'shanghai_scitech_physics' }
}

function findEnglishTocRange(pages) {
  const start = pages.findIndex(page => /\bCONTENTS\b/i.test(page))
  if (start < 0) return undefined
  let end = start
  for (let index = start + 1; index < pages.length; index += 1) {
    const page = pages[index]
    if (!page.trim()) break
    if (!/(?:Section\s+B|Over\s+to\s+You|\bUnit\b|p\.\s*\d+|Vocabulary|APPENDICES|WORKBOOK)/i.test(page)) break
    end = index
  }
  return { start, end }
}

function englishLeftCell(line) {
  const value = String(line || '')
  const firstNonSpace = value.search(/\S/)
  if (firstNonSpace < 0 || firstNonSpace > 20) return ''
  return value
    .slice(0, 42)
    .trim()
    .split(/\s{2,}/)[0]
    .trim()
}

function parseEnglishUnitPage(page) {
  const lines = page.split('\n')
  const header = lines.find(line => /\bUnit\b/i.test(line) && /Section\s+A/i.test(line)) || ''
  const sectionAColumn = header.indexOf('Section A')
  // The English TOC is a two-column table, but the centered column headers do
  // not share the same x-position as the body text. Keep the unit column fixed
  // to the left 30 characters; otherwise Section A text is concatenated into
  // unit titles (for example, "Rain or What's the weather...").
  const sectionAContentColumn = 30
  const headerRows = lines
    .map((line, index) => ({ line, index }))
    .filter(row => /\bUnit\b/i.test(row.line) && /Section\s+A/i.test(row.line))
  const starts = []
  for (let index = 0; index < lines.length; index += 1) {
    const left = englishLeftCell(lines[index])
    const match = left.match(/^(\d+)\s+(.+)$/)
    if (match) {
      const activeHeader = headerRows.filter(row => row.index < index).at(-1)
      starts.push({
        index,
        unitNumber: Number(match[1]),
        firstTitle: match[2],
        scope: /Bridging\s+Unit/i.test(activeHeader?.line || '') ? 'bridging' : 'regular',
      })
    }
  }
  const questions = lines
    .map(line => sectionAColumn >= 0 ? cleanTocTitle(line.slice(sectionAContentColumn)) : '')
    .filter(value => /^[A-Z].+\?$/i.test(value))
  const units = []
  for (let position = 0; position < starts.length; position += 1) {
    const start = starts[position]
    const end = starts[position + 1]?.index ?? lines.length
    const titleParts = [start.firstTitle]
    for (let index = start.index + 1; index < end; index += 1) {
      const left = englishLeftCell(lines[index])
      if (!left) continue
      if (/^(?:What|How|Why)\b/i.test(left) || /^p\./i.test(left) || /^(?:Bridging\s+)?Unit$/i.test(left)) break
      titleParts.push(left)
    }
    const block = lines.slice(start.index, end).join('\n')
    const pageMatch = block.match(/p\.\s*(\d+)/i)
    units.push({
      unitNumber: start.unitNumber,
      scope: start.scope,
      title: titleParts.join(' ').replace(/\s+/g, ' ').trim(),
      printedPage: pageMatch ? Number(pageMatch[1]) : null,
      sectionAAnchor: questions[position],
    })
  }
  return units
}

function parseEnglishSectionBPage(page) {
  const lines = page.split('\n')
  const header = lines.find(line => /Section\s+B/i.test(line) && /Over\s+to\s+You/i.test(line)) || ''
  const overToYouColumn = header.indexOf('Over to You')
  return lines
    .map(line => ({
      indent: line.search(/\S/),
      value: overToYouColumn >= 0 ? cleanTocTitle(line.slice(0, overToYouColumn)) : '',
    }))
    .filter(row => row.indent >= 0 && row.indent <= 8)
    .map(row => row.value.match(/^((?:What|How|Why|When|Where|Who|Which|Is|Are|Can|Do|Does|Did)\b.+?\?)/i)?.[1])
    .filter(Boolean)
}

function parseEnglish(pages) {
  const tocRange = findEnglishTocRange(pages)
  if (!tocRange) {
    return { outline: [], supplements: [], tocRange, issues: ['TOC_MARKER_MISSING'] }
  }
  const tocPages = pages.slice(tocRange.start, tocRange.end + 1)
  const units = []
  const sectionBAnchors = []
  for (const page of tocPages) {
    if (/\bUnit\b/i.test(page) && /Section\s+A/i.test(page)) {
      units.push(...parseEnglishUnitPage(page))
    } else if (/Section\s+B/i.test(page) && /Over\s+to\s+You/i.test(page)) {
      sectionBAnchors.push(...parseEnglishSectionBPage(page))
    }
  }
  const outline = units.map((unit, index) => {
    const node = newNode({
      nodeType: 'unit',
      label: `${unit.scope === 'bridging' ? 'BRIDGING UNIT' : 'UNIT'} ${unit.unitNumber}`,
      title: unit.title,
      printedPage: unit.printedPage,
    })
    node.children.push(
      { ...newNode({ nodeType: 'section', label: 'A', title: 'Section A', printedPage: null }), anchorTitle: unit.sectionAAnchor },
      { ...newNode({ nodeType: 'section', label: 'B', title: 'Section B', printedPage: null }), anchorTitle: sectionBAnchors[index] },
      { ...newNode({ nodeType: 'section', label: 'OTY', title: 'Over to You', printedPage: null }), anchorTitle: 'Over to You' },
    )
    return node
  })
  const supplementNames = [
    'Reading Plus',
    'Listening Scripts',
    'Pronunciation',
    'Grammar',
    'Vocabulary in Each Unit',
    'Vocabulary A-Z',
    'Vocabulary from Primary School',
    'Irregular Verbs',
  ]
  const supplements = []
  const tocText = tocPages.join('\n').replace(/[\u2013\u2014]/g, '-')
  for (const title of supplementNames) {
    const match = tocText.match(new RegExp(`${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+p\\.\\s*(\\d+)`, 'i'))
    if (match) {
      supplements.push(newNode({
        nodeType: 'supplement',
        label: '',
        title,
        printedPage: Number(match[1]),
      }))
    }
  }
  const issues = []
  if (units.length === 0) issues.push('TOC_PARENT_MISSING')
  for (const scope of [...new Set(units.map(unit => unit.scope))]) {
    const unitNumbers = units.filter(unit => unit.scope === scope).map(unit => unit.unitNumber)
    for (let index = 1; index < unitNumbers.length; index += 1) {
      if (unitNumbers[index] !== unitNumbers[index - 1] + 1) issues.push('TOC_UNIT_SEQUENCE_GAP')
    }
  }
  if (outline.some(node => node.children.some(child => !child.anchorTitle))) {
    issues.push('TOC_SECTION_PAIRING_INCOMPLETE')
  }
  return { outline, supplements, tocRange, issues }
}

function simpleEnglishTocRange(pages) {
  let start = -1
  for (let index = 0; index < Math.min(pages.length, 15); index += 1) {
    const unitRows = pages[index].split('\n').filter(line => /^\s*Unit\s+\d+\s+.+\s+\d+\s*$/i.test(line))
    if (unitRows.length >= 2) {
      start = index
      break
    }
  }
  if (start < 0) return undefined
  let end = start
  for (let index = start + 1; index < Math.min(pages.length, 15); index += 1) {
    const hasUnitRow = pages[index].split('\n').some(line => /^\s*Unit\s+\d+\s+.+\s+\d+\s*$/i.test(line))
    const hasDirectoryChild = /^\s*(?:Lesson\s+\d+|Try yourself|Review|Words|Vocabulary)/im.test(pages[index])
    if (!hasUnitRow || !hasDirectoryChild) break
    end = index
  }
  return { start, end }
}

function parseSimpleEnglish(pages) {
  const tocRange = simpleEnglishTocRange(pages)
  if (!tocRange) return { outline: [], supplements: [], tocRange, issues: ['TOC_MARKER_MISSING'], adapterFamily: 'english_simple_unit' }
  const outline = []
  const supplements = []
  let unit
  const lines = pages.slice(tocRange.start, tocRange.end + 1).join('\n').split('\n')
  for (const line of lines) {
    let match = line.match(/^\s*Unit\s+(\d+)\s+(.+?)\s+(\d+)\s*$/i)
    if (match) {
      unit = newNode({
        nodeType: 'unit',
        label: 'UNIT ' + Number(match[1]),
        title: cleanTocTitle(match[2]),
        printedPage: Number(match[3]),
      })
      outline.push(unit)
      continue
    }
    match = line.match(/^\s*Lesson\s+(\d+)\s+(.+?)\s+(\d+)\s*$/i)
    if (match && unit) {
      unit.children.push(newNode({
        nodeType: 'section',
        label: 'LESSON ' + Number(match[1]),
        title: cleanTocTitle(match[2]),
        printedPage: Number(match[3]),
      }))
      continue
    }
    match = line.match(/^\s*(Try yourself)\s+(\d+)\s*$/i)
    if (match && unit) {
      unit.children.push(newNode({
        nodeType: 'section',
        label: 'TRY',
        title: 'Try yourself',
        printedPage: Number(match[2]),
      }))
      continue
    }
    match = line.match(/^\s*(Review|Words.+|Vocabulary.+?)\s+(\d+)\s*$/i)
    if (match) {
      supplements.push(newNode({
        nodeType: 'supplement',
        label: '',
        title: cleanTocTitle(match[1]),
        printedPage: Number(match[2]),
      }))
    }
  }
  const issues = []
  if (outline.length === 0) issues.push('TOC_PARENT_MISSING')
  return { outline, supplements, tocRange, issues, adapterFamily: 'english_simple_unit' }
}

function pepEnglishTocRange(pages) {
  const start = pages.findIndex(page => /\bCONTENTS\b/i.test(page) && /\bWORKBOOK\b/i.test(page))
  if (start < 0) return undefined
  return { start, end: Math.min(start + 1, pages.length - 1) }
}

function extractPepRootTitle(page, unitNumber) {
  const lines = page.split('\n').slice(0, 14)
  const unitPattern = new RegExp('^\\s*UNIT\\s+' + unitNumber + '\\b(.*)$', 'i')
  const unitIndex = lines.findIndex(line => line.search(/\S/) <= 20 && unitPattern.test(line))
  if (unitIndex < 0) return undefined
  const parts = []
  const first = lines[unitIndex].match(unitPattern)?.[1]?.trim().split(/\s{2,}/)[0].trim()
  if (first) parts.push(first)
  for (let index = unitIndex + 1; index < lines.length; index += 1) {
    const value = cleanTocTitle(lines[index])
    if (/^In this unit\b/i.test(value)) break
    const indent = lines[index].search(/\S/)
    if (
      indent >= 20
      && indent <= 40
      && value
      && value.length <= 40
      && value.split(/\s+/).length <= 4
      && !/[.!?]$/.test(value)
      && !/^—/.test(value)
    ) parts.push(value)
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim() || undefined
}

function pepContentsLeftCell(line) {
  const value = String(line || '')
  const firstNonSpace = value.search(/\S/)
  if (firstNonSpace < 0 || (firstNonSpace > 10 && !/^\s*p\.\s*\d+/i.test(value))) return ''
  const pagePrefix = value.match(/^\s*p\.\s*\d+/i)
  const withoutPage = pagePrefix ? value.slice(pagePrefix[0].length) : value
  if (pagePrefix && withoutPage.search(/\S/) > 10) return ''
  return cleanTocTitle(withoutPage
    .replace(/^\s*UNIT\s+\d+\s*/i, '')
    .trim()
    .split(/\s{2,}/)[0])
}

function extractPepTocTitle(contents, unitNumber) {
  const lines = contents.split('\n')
  const marker = new RegExp('^\\s*UNIT\\s+' + unitNumber + '\\b', 'i')
  const start = lines.findIndex(line => marker.test(line))
  if (start < 0) return undefined
  const parts = []
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^\s*(?:UNIT\s+\d+|WORKBOOK)\b/i.test(lines[index])) break
    const value = pepContentsLeftCell(lines[index])
    if (!value || /^(?:Theme|CONTENTS)$/i.test(value)) continue
    parts.push(value)
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim() || undefined
}

function findPepRoot(pages, tocEnd, descriptor) {
  for (let index = tocEnd + 1; index < pages.length; index += 1) {
    const topLines = pages[index].split('\n').filter(line => line.trim()).slice(0, 16)
    if (descriptor.welcome) {
      if (normalize(topLines.slice(0, 5).join('\n')).includes('welcomeunit')) {
        return { physicalPage: index + 1, title: 'WELCOME UNIT' }
      }
      continue
    }
    const title = extractPepRootTitle(pages[index], descriptor.unitNumber)
    if (title) return { physicalPage: index + 1, title }
  }
  return undefined
}

function parsePepEnglish(pages) {
  const tocRange = pepEnglishTocRange(pages)
  if (!tocRange) return { outline: [], supplements: [], tocRange, issues: ['TOC_MARKER_MISSING'], adapterFamily: 'english_pep_high' }
  const tocPage = pages[tocRange.start]
  const contents = tocPage.split(/\bWORKBOOK\b/i)[0]
  const printedPages = [...contents.matchAll(/p\.\s*(\d+)/gi)].map(match => Number(match[1]))
  const descriptors = []
  if (/\bWELCOME\b/i.test(contents) && printedPages.length > [...contents.matchAll(/\bUNIT\s+(\d+)\b/gi)].length) {
    descriptors.push({ welcome: true })
  }
  for (const match of contents.matchAll(/\bUNIT\s+(\d+)\b/gi)) {
    descriptors.push({ welcome: false, unitNumber: Number(match[1]) })
  }
  const outline = []
  const issues = []
  if (printedPages.length !== descriptors.length) issues.push('TOC_PARENT_PAGE_PAIRING_INCOMPLETE')
  for (let index = 0; index < Math.min(printedPages.length, descriptors.length); index += 1) {
    const descriptor = descriptors[index]
    const root = findPepRoot(pages, tocRange.end, descriptor)
    if (!root) {
      issues.push('BODY_PARENT_TITLE_MISSING')
      continue
    }
    const node = newNode({
      nodeType: 'unit',
      label: descriptor.welcome ? 'WELCOME UNIT' : 'UNIT ' + descriptor.unitNumber,
      title: descriptor.welcome
        ? root.title
        : extractPepTocTitle(contents, descriptor.unitNumber) || root.title,
      printedPage: printedPages[index],
    })
    outline.push(node)
  }
  if (outline.length === 0) issues.push('TOC_PARENT_MISSING')
  const supplements = []
  const workbookMatch = tocPage.match(/\bWORKBOOK\b[\s\S]*?\bUnit\s+1\s+p\.\s*(\d+)/i)
  if (workbookMatch) {
    supplements.push(newNode({
      nodeType: 'supplement',
      label: '',
      title: 'Workbook',
      printedPage: Number(workbookMatch[1]),
    }))
  }
  const appendixText = pages[tocRange.end]
  for (const match of appendixText.matchAll(/^\s*(Notes|Grammar|Words and Expressions in Each Unit|Vocabulary|Irregular Verbs)\s+p\.\s*(\d+)\s*$/gim)) {
    supplements.push(newNode({
      nodeType: 'supplement',
      label: '',
      title: cleanTocTitle(match[1]),
      printedPage: Number(match[2]),
    }))
  }
  return { outline, supplements, tocRange, issues, adapterFamily: 'english_pep_high' }
}

const CIRCLED_UNIT_NUMBER = new Map([
  ['➊', 1], ['➋', 2], ['➌', 3], ['➍', 4], ['➎', 5],
  ['➏', 6], ['➐', 7], ['➑', 8], ['➒', 9], ['➓', 10],
])

function parseLegacyEnglish(pages) {
  const start = pages.findIndex(page => /\bContents\b/i.test(page) && /\bUnits\b/i.test(page))
  if (start < 0) return { outline: [], supplements: [], tocRange: undefined, issues: ['TOC_MARKER_MISSING'], adapterFamily: 'english_legacy_units' }
  const lastUnitPage = pages.findIndex((page, index) => index >= start && /Notes on the Text/i.test(page))
  const end = lastUnitPage >= 0 ? Math.min(lastUnitPage + 1, pages.length - 1) : start
  const outline = []
  const supplements = []
  for (let pageIndex = start; pageIndex <= end; pageIndex += 1) {
    if (!/\bUnits\b/i.test(pages[pageIndex])) continue
    const lines = pages[pageIndex].split('\n')
    const header = lines.find(line => /\bUnits\b/i.test(line) && /\bTopics\b/i.test(line)) || ''
    const topicsColumn = header.indexOf('Topics')
    const unitColumnEnd = topicsColumn > 0 ? topicsColumn - 1 : 24
    const starts = lines
      .map((line, index) => ({ line, index, symbol: line.match(/[➊➋➌➍➎➏➐➑➒➓]/)?.[0] }))
      .filter(row => row.symbol)
    for (let position = 0; position < starts.length; position += 1) {
      const block = lines.slice(starts[position].index, starts[position + 1]?.index || lines.length)
      const pageRowIndex = block.findIndex(line => /\bPage\s+\d+/i.test(line))
      const printedPage = Number(block[pageRowIndex]?.match(/\bPage\s+(\d+)/i)?.[1])
      const title = block
        .slice(1, pageRowIndex)
        .filter(line => line.search(/\S/) >= 0 && line.search(/\S/) <= 2)
        .map(line => line.slice(0, unitColumnEnd).replace(/[➊➋➌➍➎➏➐➑➒➓]/g, '').trim())
        .filter(value => value && !/^Page\b/i.test(value))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
      outline.push(newNode({
        nodeType: 'unit',
        label: 'UNIT ' + CIRCLED_UNIT_NUMBER.get(starts[position].symbol),
        title,
        printedPage: Number.isInteger(printedPage) ? printedPage : null,
      }))
    }
  }
  const directoryText = pages.slice(start, end + 1).join('\n')
  for (const match of directoryText.matchAll(/^\s*Page\s+(\d+)\s+(Notes on the Text|Tapescripts|Grammar|Words and Expressions in Each Unit|Vocabulary Index|Irregular Verbs)\s*$/gim)) {
    supplements.push(newNode({
      nodeType: 'supplement',
      label: '',
      title: cleanTocTitle(match[2]),
      printedPage: Number(match[1]),
    }))
  }
  const issues = []
  if (outline.length === 0) issues.push('TOC_PARENT_MISSING')
  if (outline.some(node => !Number.isInteger(node.printedPage) || !node.title)) issues.push('TOC_PARENT_PAGE_PAIRING_INCOMPLETE')
  return { outline, supplements, tocRange: { start, end }, issues, adapterFamily: 'english_legacy_units' }
}

function parseEnglishByFamily(pages, fileName) {
  if (fileName.includes('人教版')) return parsePepEnglish(pages)
  if (pages.some(page => /\bUnits\b/i.test(page) && /\bTopics\b/i.test(page))) return parseLegacyEnglish(pages)
  if (pages.some(page => /Section\s+A/i.test(page) && /\bUnit\b/i.test(page))) {
    return { ...parseEnglish(pages), adapterFamily: 'english_sectioned' }
  }
  return parseSimpleEnglish(pages)
}

function flattenNodes(nodes) {
  const result = []
  for (const node of nodes) {
    result.push(node)
    result.push(...flattenNodes(node.children || []))
  }
  return result
}

function findBodyAnchors(pages, tocEnd, nodes) {
  const topPages = pages.map((page, index) => ({
    physicalPage: index + 1,
    compact: normalize(page.split('\n').filter(line => line.trim()).slice(0, 24).join('\n')),
  }))
  const anchors = []
  for (const node of flattenNodes(nodes)) {
    if (!Number.isInteger(node.printedPage)) continue
    const needle = normalize(`${node.label}${node.title}`)
    if (needle.length < 3) continue
    const matches = topPages.filter(page => page.physicalPage > tocEnd + 1 && page.compact.includes(needle))
    if (node.nodeType === 'unit' && /^(?:BRIDGING\s+)?UNIT\s+\d+$/i.test(node.label)) {
      const titleNeedle = normalize(node.title)
      for (const page of topPages) {
        if (page.physicalPage <= tocEnd + 1) continue
        if (!page.compact.includes(titleNeedle)) continue
        if (!matches.some(match => match.physicalPage === page.physicalPage)) matches.push(page)
      }
    }
    for (const match of matches) {
      const physicalPage = match.physicalPage
      anchors.push({
        node: `${node.label} ${node.title}`.trim(),
        printedPage: node.printedPage,
        physicalPage,
        offset: physicalPage - node.printedPage,
      })
    }
  }
  return anchors
}

function deriveStableOffset(anchors) {
  const rejectionReasons = []
  const byOffset = new Map()
  anchors.forEach((anchor, index) => {
    const offsetAnchors = byOffset.get(anchor.offset) || new Map()
    offsetAnchors.set(anchor.node || `anchor-${index}`, anchor)
    byOffset.set(anchor.offset, offsetAnchors)
  })
  const ranked = [...byOffset.entries()].sort((left, right) => right[1].size - left[1].size)
  const bestCount = ranked[0]?.[1].size || 0
  const winners = ranked.filter(([, offsetAnchors]) => offsetAnchors.size === bestCount)
  if (bestCount < 3) rejectionReasons.push('BODY_ANCHOR_EVIDENCE_INSUFFICIENT')
  if (bestCount >= 3 && winners.length > 1) rejectionReasons.push('PHYSICAL_PAGE_OFFSET_MIXED')
  const winner = rejectionReasons.length === 0 ? winners[0] : undefined
  return {
    offset: winner?.[0],
    anchors: winner ? [...winner[1].values()] : [],
    rejectionReasons,
  }
}

function applyPhysicalPages(nodes, offset) {
  for (const node of nodes) {
    if (Number.isInteger(node.printedPage)) node.physicalPage = node.printedPage + offset
    applyPhysicalPages(node.children || [], offset)
  }
}

function locateUnpagedParents(pages, tocEnd, nodes, offset) {
  const topPages = pages.map((page, index) => ({
    physicalPage: index + 1,
    compact: normalize(page.split('\n').filter(line => line.trim()).slice(0, 24).join('\n')),
  }))
  for (const node of nodes) {
    if (Number.isInteger(node.physicalPage)) continue
    const needle = normalize(node.label + node.title)
    if (!needle) continue
    const match = topPages.find(page => (
      page.physicalPage > tocEnd + 1 && page.compact.includes(needle)
    ))
    if (!match) continue
    node.physicalPage = match.physicalPage
    node.printedPage = match.physicalPage - offset
  }
}

function locateEnglishSections(pages, outline, offset, tocEnd) {
  const compactPages = pages.map((page, index) => ({
    physicalPage: index + 1,
    compact: normalize(page),
    topCompact: normalize(page.split('\n').filter(line => line.trim()).slice(0, 16).join('\n')),
  }))
  for (let index = 0; index < outline.length; index += 1) {
    const unit = outline[index]
    const rangeStart = unit.physicalPage
    const rangeEnd = outline[index + 1]?.physicalPage - 1 || pages.length
    for (const section of unit.children) {
      const needle = normalize(section.anchorTitle)
      if (!needle) continue
      const match = compactPages.find(page => (
        page.physicalPage > tocEnd + 1
        && page.physicalPage >= rangeStart
        && page.physicalPage <= rangeEnd
        && (section.label === 'OTY' ? page.topCompact.includes(needle) : page.compact.includes(needle))
      ))
      if (match) {
        section.physicalPage = match.physicalPage
        section.printedPage = match.physicalPage - offset
      }
    }
  }
}

function populateSimpleEnglishSections(pages, outline, supplements, offset) {
  for (let unitIndex = 0; unitIndex < outline.length; unitIndex += 1) {
    const unit = outline[unitIndex]
    if (unit.children.length > 0) continue
    const rangeStart = unit.physicalPage
    const rangeEnd = (
      outline[unitIndex + 1]?.physicalPage
      || supplements.find(node => Number.isInteger(node.physicalPage))?.physicalPage
      || pages.length + 1
    ) - 1
    for (let physicalPage = rangeStart; physicalPage <= rangeEnd; physicalPage += 1) {
      const lines = pages[physicalPage - 1].split('\n').filter(line => line.trim()).slice(0, 12)
      const lessonIndex = lines.findIndex(line => /^\s*Lesson\s+\d+\b/i.test(line))
      if (lessonIndex >= 0) {
        const match = cleanTocTitle(lines[lessonIndex]).match(/^Lesson\s+(\d+)\s+(.+)$/i)
        if (!match) continue
        const titleParts = [match[2]]
        for (let index = lessonIndex + 1; index < lines.length; index += 1) {
          const rawValue = String(lines[index] || '').normalize('NFKC').trim()
          if (!rawValue || /^\d+\s*[.\uFF0E)\uFF09、]/u.test(rawValue)) break
          const value = cleanTocTitle(rawValue)
          if (!value || /^\d+\s+/u.test(value)) break
          titleParts.push(value)
        }
        unit.children.push(newNode({
          nodeType: 'section',
          label: 'LESSON ' + Number(match[1]),
          title: titleParts.join(' ').replace(/\s+/g, ' ').trim(),
          printedPage: physicalPage - offset,
        }))
        unit.children.at(-1).physicalPage = physicalPage
        continue
      }
      if (lines.some(line => /^\s*Try yourself\b/i.test(line))) {
        const child = newNode({
          nodeType: 'section',
          label: 'TRY',
          title: 'Try yourself',
          printedPage: physicalPage - offset,
        })
        child.physicalPage = physicalPage
        unit.children.push(child)
      }
    }
    unit.children.sort((left, right) => left.physicalPage - right.physicalPage)
  }
}

const PEP_ENGLISH_MODULES = [
  'Listening and Speaking',
  'Reading and Thinking',
  'Discovering Useful Structures',
  'Listening and Talking',
  'Reading for Writing',
  'Assessing Your Progress',
  'Video Time',
]

function populatePepEnglishSections(pages, outline, supplements, offset) {
  for (let unitIndex = 0; unitIndex < outline.length; unitIndex += 1) {
    const unit = outline[unitIndex]
    const rangeStart = unit.physicalPage
    const rangeEnd = (
      outline[unitIndex + 1]?.physicalPage
      || supplements.find(node => Number.isInteger(node.physicalPage))?.physicalPage
      || pages.length + 1
    ) - 1
    const located = []
    for (const moduleTitle of PEP_ENGLISH_MODULES) {
      const needle = normalize(moduleTitle)
      for (let physicalPage = rangeStart; physicalPage <= rangeEnd; physicalPage += 1) {
        const top = normalize(pages[physicalPage - 1].split('\n').filter(line => line.trim()).slice(0, 24).join('\n'))
        if (!top.includes(needle)) continue
        located.push({ moduleTitle, physicalPage })
        break
      }
    }
    located.sort((left, right) => left.physicalPage - right.physicalPage)
    unit.children = located.map((item, index) => {
      const child = newNode({
        nodeType: 'section',
        label: String(index + 1),
        title: item.moduleTitle,
        printedPage: item.physicalPage - offset,
      })
      child.physicalPage = item.physicalPage
      return child
    })
  }
}

function populateLegacyEnglishSections(pages, outline, supplements, offset) {
  const definitions = [
    { label: 'A', title: 'Section A', needle: 'sectiona' },
    { label: 'B', title: 'Section B', needle: 'sectionb' },
    { label: 'SELF', title: 'Self Check', needle: 'selfcheck' },
  ]
  for (let unitIndex = 0; unitIndex < outline.length; unitIndex += 1) {
    const unit = outline[unitIndex]
    const rangeStart = unit.physicalPage
    const rangeEnd = (
      outline[unitIndex + 1]?.physicalPage
      || supplements.find(node => Number.isInteger(node.physicalPage))?.physicalPage
      || pages.length + 1
    ) - 1
    for (const definition of definitions) {
      for (let physicalPage = rangeStart; physicalPage <= rangeEnd; physicalPage += 1) {
        const topLines = pages[physicalPage - 1].split('\n').filter(line => line.trim()).slice(0, 24)
        const top = normalize(topLines.join('\n'))
        const splitSectionMatch = definition.label === 'A' || definition.label === 'B'
          ? topLines.some((line, index) => (
            /^\s*Section\s*$/i.test(line)
            && topLines.slice(index + 1, index + 6).some(next => new RegExp('^\\s*' + definition.label + '\\b', 'i').test(next))
          ))
          : false
        if (!top.includes(definition.needle) && !splitSectionMatch) continue
        const child = newNode({
          nodeType: 'section',
          label: definition.label,
          title: definition.title,
          printedPage: physicalPage - offset,
        })
        child.physicalPage = physicalPage
        unit.children.push(child)
        break
      }
    }
  }
}

function validateEnglishBodySections(parsed, pages) {
  if (parsed.outline.some(node => {
    if (!Number.isInteger(node.physicalPage)) return true
    const top = normalize(pages[node.physicalPage - 1].split('\n').filter(line => line.trim()).slice(0, 24).join('\n'))
    const title = normalize(node.title)
    const topWithoutChapterLabel = top.replace(normalize(node.label), '')
    return !top.includes(title) && !topWithoutChapterLabel.includes(title)
  })) {
    parsed.issues.push('BODY_PARENT_TITLE_MISMATCH')
  }
  if (parsed.outline.some(node => node.children.length === 0)) {
    parsed.issues.push('BODY_SECTION_EVIDENCE_MISSING')
  }
  if (parsed.outline.some(node => node.children.some(child => !Number.isInteger(child.physicalPage)))) {
    parsed.issues.push('BODY_SECTION_PAGE_MISSING')
  }
  if (parsed.adapterFamily === 'english_simple_unit') {
    const expected = 'LESSON 1|LESSON 2|LESSON 3|LESSON 4|TRY'
    if (parsed.outline.some(node => node.children.map(child => child.label).join('|') !== expected)) {
      parsed.issues.push('BODY_LESSON_SEQUENCE_INCOMPLETE')
    }
  }
  if (parsed.adapterFamily === 'english_pep_high' && parsed.outline.some(node => node.children.length < 3)) {
    parsed.issues.push('BODY_MODULE_EVIDENCE_INSUFFICIENT')
  }
  if (parsed.adapterFamily === 'english_legacy_units') {
    if (parsed.outline.some(node => node.children.map(child => child.label).join('|') !== 'A|B|SELF')) {
      parsed.issues.push('BODY_LEGACY_SECTION_SEQUENCE_INCOMPLETE')
    }
  }
  for (let index = 0; index < parsed.outline.length; index += 1) {
    const node = parsed.outline[index]
    const rangeEnd = (parsed.outline[index + 1]?.physicalPage || pages.length + 1) - 1
    if (node.children.some(child => (
      child.physicalPage < node.physicalPage || child.physicalPage > rangeEnd
    ))) {
      parsed.issues.push('BODY_SECTION_OUTSIDE_PARENT_RANGE')
      break
    }
  }
}

const CHINESE_DIGITS = new Map([
  ['零', 0], ['〇', 0], ['一', 1], ['二', 2], ['三', 3], ['四', 4], ['五', 5],
  ['六', 6], ['七', 7], ['八', 8], ['九', 9],
])

function numeralValue(value) {
  const normalized = String(value).normalize('NFKC')
  if (/^\d+$/.test(normalized)) return Number(normalized)
  if (normalized === '十') return 10
  const parts = normalized.split('十')
  if (parts.length === 2) {
    const tens = parts[0] ? CHINESE_DIGITS.get(parts[0]) : 1
    const ones = parts[1] ? CHINESE_DIGITS.get(parts[1]) : 0
    return tens * 10 + ones
  }
  return CHINESE_DIGITS.get(normalized)
}

function numberFromLabel(label) {
  const match = String(label).match(/([0-9一二三四五六七八九十零〇]+)/u)
  return match ? numeralValue(match[1]) : undefined
}

function standardizeOutline(subject, nestedOutline, supplements, totalPages) {
  const chapters = []
  if (subject === 'biology' && nestedOutline.some(node => node.nodeType === 'unit')) {
    for (const unit of nestedOutline) {
      const unitNumber = numberFromLabel(unit.label)
      for (const chapter of unit.children) {
        const chapterNumber = numberFromLabel(chapter.label)
        let specialIndex = 0
        chapters.push({
          chapterLabel: `${unit.label} / ${chapter.label}`,
          chapterTitle: `${unit.title} / ${chapter.title}`,
          pageStart: chapter.physicalPage,
          pageEnd: null,
          sections: chapter.children.map(section => {
            const sectionNumber = numberFromLabel(section.label)
            if (!sectionNumber) specialIndex += 1
            return {
              sectionNo: section.label,
              sectionTitle: section.title,
              sectionCode: sectionNumber
                ? `${unitNumber}-${chapterNumber}-${sectionNumber}`
                : `${unitNumber}-${chapterNumber}-P${specialIndex}`,
              pageNumber: section.physicalPage,
            }
          }),
        })
      }
    }
  } else {
    for (const chapter of nestedOutline) {
      const chapterNumber = numberFromLabel(chapter.label)
      const englishChapterCode = chapter.label === 'WELCOME UNIT'
        ? 'W'
        : chapter.label.startsWith('BRIDGING UNIT')
          ? 'B' + chapterNumber
          : String(chapterNumber)
      let specialIndex = 0
      chapters.push({
        chapterLabel: chapter.label,
        chapterTitle: chapter.title,
        pageStart: chapter.physicalPage,
        pageEnd: null,
        sections: chapter.children.map(section => {
          const sectionNumber = numberFromLabel(section.label)
          if (subject === 'geography' && !sectionNumber) specialIndex += 1
          return {
            sectionNo: section.label,
            sectionTitle: section.title,
            sectionCode: section.codeSuffix
              ? `${chapterNumber}-${section.codeSuffix}`
              : subject === 'english'
                ? `${englishChapterCode}-${section.label}`
                : sectionNumber
                  ? `${chapterNumber}-${sectionNumber}`
                  : `${chapterNumber}-X${specialIndex}`,
            pageNumber: section.physicalPage,
          }
        }),
      })
    }
  }
  const finalBoundary = supplements.find(node => Number.isInteger(node.physicalPage))?.physicalPage || totalPages + 1
  for (let index = 0; index < chapters.length; index += 1) {
    chapters[index].pageEnd = (chapters[index + 1]?.pageStart || finalBoundary) - 1
  }
  const supplementRoots = subject === 'mathematics' ? [] : supplements.map((supplement, index) => {
    const pageStart = supplement.physicalPage
    const nextBoundary = supplements
      .slice(index + 1)
      .find(node => Number.isInteger(node.physicalPage))?.physicalPage ?? totalPages + 1
    return {
      chapterLabel: supplement.label,
      chapterTitle: supplement.title,
      pageStart,
      pageEnd: Number.isInteger(pageStart) ? Math.max(pageStart, nextBoundary - 1) : null,
      sections: [],
    }
  })
  return [...chapters, ...supplementRoots]
}

function detectSubject(fileName) {
  if (fileName.includes('地理')) return 'geography'
  if (fileName.includes('生物')) return 'biology'
  if (fileName.includes('英语')) return 'english'
  if (fileName.includes('化学')) return 'chemistry'
  if (fileName.includes('物理')) return 'physics'
  if (fileName.includes('语文')) return 'chinese'
  if (fileName.includes('数学')) return 'mathematics'
  return 'unsupported'
}

function buildIntegratedChineseRecords(manifestPath, manifest) {
  const fixturePath = resolve(__dirname, '../test/fixtures/chinese-golden-outline-expectations.json')
  const outputRoot = resolve(__dirname, '../reports/mineru-staging/full-toc-output')
  const candidateReport = buildChineseGoldenOutlineCandidateReport({
    manifestPath,
    fixturePath,
    outputRoot,
  })
  const expectations = loadChineseGoldenExpectations(fixturePath).records
  const expectationById = new Map(expectations.map(record => [record.documentId, record]))
  return new Map(candidateReport.results.map(candidate => {
    const expectation = expectationById.get(candidate.documentId)
    const source = manifest.sources.find(item => item.documentIds.includes(candidate.documentId))
    const issues = [...new Set(candidate.issues || [])]
    if (!source || source.status !== 'READY') issues.push('SOURCE_MISSING')
    if (!expectation) issues.push('CHINESE_EXPECTATION_MISSING')
    if (candidate.status !== 'GOLDEN_CANDIDATE_READY') issues.push('CHINESE_CANDIDATE_NOT_READY')
    if (source && source.fileHash !== candidate.fileHash) issues.push('FILE_HASH_MISMATCH')

    const outline = candidate.outline.map(parent => ({
      chapterLabel: parent.chapterLabel,
      chapterTitle: parent.chapterTitle,
      pageStart: parent.pageStart,
      pageEnd: parent.pageEnd,
      sections: parent.sections.map(section => ({
        sectionNo: section.sectionNo,
        sectionTitle: section.sectionTitle,
        sectionCode: section.sectionCode,
        pageNumber: section.pageNumber,
      })),
    }))
    const bodyAnchors = (expectation?.bodyAnchors || []).map(anchor => ({
      title: anchor.title,
      printedPage: anchor.printedPage,
      physicalPage: anchor.physicalPage,
      offset: anchor.physicalPage - anchor.printedPage,
    }))
    if (bodyAnchors.length < 3) issues.push('BODY_ANCHOR_EVIDENCE_INSUFFICIENT')
    const uniqueIssues = [...new Set(issues)]
    const fileName = source
      ? (source.fileNames[source.documentIds.indexOf(candidate.documentId)] || source.fileNames[0])
      : candidate.fileName
    const record = {
      documentId: candidate.documentId,
      fileHash: candidate.fileHash,
      totalPages: source?.totalPages || null,
      status: uniqueIssues.length === 0 ? 'GOLDEN_READY' : 'REJECTED',
      bodyAnchors,
      bodyAnchorCount: bodyAnchors.length,
      goldenOutlineHash: createHash('sha256').update(JSON.stringify(outline)).digest('hex'),
      outline,
      issues: uniqueIssues,
      parserEvidence: {
        fileName,
        subject: 'chinese',
        adapterFamily: candidate.family,
        sourceFilePath: source?.sourceFilePath || null,
        tocPhysicalPages: candidate.parserEvidence.tocPhysicalPages,
        physicalPageOffset: candidate.parserEvidence.physicalPageOffset,
        supplements: candidate.parserEvidence.supplements || [],
        route: candidate.parserEvidence.route,
      },
    }
    return [candidate.documentId, record]
  }))
}

function extractDocument(source, documentId) {
  const fileName = source.fileNames[source.documentIds.indexOf(documentId)] || source.fileNames[0]
  const subject = detectSubject(fileName)
  const pages = runPdfText(source.sourceFilePath)
  const parsed = subject === 'geography'
    ? parseGeography(pages)
    : subject === 'biology'
      ? (fileName.includes('人教版') ? parsePepBiology(pages) : parseBiology(pages))
      : subject === 'english'
        ? parseEnglishByFamily(pages, fileName)
        : subject === 'chemistry'
          ? (fileName.includes('人教版')
              ? parsePepChemistry(pages)
              : parseLujiaChemistry(pages, fileName.includes('(OCR)')))
          : subject === 'physics'
            ? (fileName.includes('人教版') ? parsePepPhysics(pages) : parseShanghaiPhysics(pages))
            : { outline: [], supplements: [], tocRange: undefined, issues: ['SUBJECT_ADAPTER_UNSUPPORTED'] }
  const candidateAnchors = parsed.tocRange
    ? findBodyAnchors(pages, parsed.tocRange.end, [...parsed.outline, ...parsed.supplements])
    : []
  const mapping = deriveStableOffset(candidateAnchors)
  const anchors = mapping.anchors
  if (mapping.offset !== undefined) {
    applyPhysicalPages(parsed.outline, mapping.offset)
    applyPhysicalPages(parsed.supplements, mapping.offset)
    locateUnpagedParents(pages, parsed.tocRange.end, parsed.outline, mapping.offset)
    if (subject === 'english') {
      if (parsed.adapterFamily === 'english_sectioned') {
        locateEnglishSections(pages, parsed.outline, mapping.offset, parsed.tocRange.end)
      } else if (parsed.adapterFamily === 'english_simple_unit') {
        populateSimpleEnglishSections(pages, parsed.outline, parsed.supplements, mapping.offset)
      } else if (parsed.adapterFamily === 'english_pep_high') {
        populatePepEnglishSections(pages, parsed.outline, parsed.supplements, mapping.offset)
      } else if (parsed.adapterFamily === 'english_legacy_units') {
        populateLegacyEnglishSections(pages, parsed.outline, parsed.supplements, mapping.offset)
      }
      validateEnglishBodySections(parsed, pages)
    }
  }
  const rejectionReasons = [...new Set([...parsed.issues, ...mapping.rejectionReasons])]
  const outline = standardizeOutline(subject, parsed.outline, parsed.supplements, source.totalPages)
  const sectionCodes = outline.flatMap(chapter => chapter.sections.map(section => section.sectionCode))
  if (new Set(sectionCodes).size !== sectionCodes.length) {
    rejectionReasons.push('SECTION_CODE_DUPLICATE')
  }
  const supplementRootCount = subject === 'mathematics' ? 0 : parsed.supplements.length
  const formalOutlineCount = outline.length - supplementRootCount
  if (outline.some((chapter, index) => (
    !Number.isInteger(chapter.pageStart)
    || !Number.isInteger(chapter.pageEnd)
    || chapter.pageStart > chapter.pageEnd
    || (index < formalOutlineCount && chapter.sections.length === 0)
    || chapter.sections.some(section => !Number.isInteger(section.pageNumber))
  ))) rejectionReasons.push('GOLDEN_OUTLINE_INCOMPLETE')
  const goldenOutlineHash = createHash('sha256').update(JSON.stringify(outline)).digest('hex')
  return {
    documentId,
    fileHash: source.fileHash,
    totalPages: source.totalPages,
    status: rejectionReasons.length === 0 ? 'GOLDEN_READY' : 'REJECTED',
    bodyAnchors: anchors.map(anchor => ({
      title: anchor.node,
      printedPage: anchor.printedPage,
      physicalPage: anchor.physicalPage,
      offset: anchor.offset,
    })),
    bodyAnchorCount: anchors.length,
    goldenOutlineHash,
    outline,
    issues: rejectionReasons,
    parserEvidence: {
      fileName,
      subject,
      adapterFamily: parsed.adapterFamily || null,
      sourceFilePath: source.sourceFilePath,
      tocPhysicalPages: parsed.tocRange
        ? [parsed.tocRange.start + 1, parsed.tocRange.end + 1]
        : null,
      physicalPageOffset: mapping.offset ?? null,
      supplements: parsed.supplements.map(node => ({
        title: node.title,
        printedPage: node.printedPage,
        physicalPage: node.physicalPage,
      })),
    },
  }
}

function emptyOutlineHash() {
  return createHash('sha256').update('[]').digest('hex')
}

function rejectedResult({ documentId, source, fileName, issues }) {
  return {
    documentId,
    fileHash: source?.fileHash || null,
    totalPages: source?.totalPages || null,
    status: 'REJECTED',
    bodyAnchors: [],
    bodyAnchorCount: 0,
    goldenOutlineHash: emptyOutlineHash(),
    outline: [],
    issues,
    parserEvidence: {
      fileName: fileName || null,
      subject: fileName ? detectSubject(fileName) : 'unsupported',
      sourceFilePath: source?.sourceFilePath || null,
      tocPhysicalPages: null,
      physicalPageOffset: null,
      supplements: [],
    },
  }
}

function buildSubjectCoverage(results) {
  const coverage = {}
  for (const subject of [
    'geography', 'biology', 'english', 'chemistry', 'physics', 'chinese', 'mathematics',
  ]) {
    const subjectResults = results.filter(result => result.parserEvidence?.subject === subject)
    const rejectionReasonCounts = {}
    for (const result of subjectResults) {
      for (const issue of result.issues || []) {
        rejectionReasonCounts[issue] = (rejectionReasonCounts[issue] || 0) + 1
      }
    }
    coverage[subject] = {
      total: subjectResults.length,
      goldenReady: subjectResults.filter(result => result.status === 'GOLDEN_READY').length,
      rejected: subjectResults.filter(result => result.status === 'REJECTED').length,
      rejectionReasonCounts,
    }
  }
  return coverage
}

function generateGoldenOutlineReport({ manifestPath, documentIds }) {
  const manifest = JSON.parse(readFileSync(resolve(manifestPath), 'utf8'))
  const selectedDocumentIds = documentIds || manifest.sources
    .filter(source => source.fileNames.some(fileName => detectSubject(fileName) !== 'unsupported'))
    .map(source => source.documentIds[0])
  const includesChinese = selectedDocumentIds.some(documentId => {
    const source = manifest.sources.find(item => item.documentIds.includes(documentId))
    const fileName = source
      ? (source.fileNames[source.documentIds.indexOf(documentId)] || source.fileNames[0])
      : ''
    return detectSubject(fileName) === 'chinese'
  })
  const chineseRecords = includesChinese
    ? buildIntegratedChineseRecords(resolve(manifestPath), manifest)
    : new Map()
  const mathDocumentIds = selectedDocumentIds.filter(documentId => {
    const source = manifest.sources.find(item => item.documentIds.includes(documentId))
    const fileName = source
      ? (source.fileNames[source.documentIds.indexOf(documentId)] || source.fileNames[0])
      : ''
    return detectSubject(fileName) === 'mathematics'
  })
  const mathRecords = mathDocumentIds.length > 0
    ? new Map(generateMathProductionOutlineCandidates({
        manifestPath: resolve(manifestPath),
        documentIds: mathDocumentIds,
      }).results.map(record => [record.documentId, record]))
    : new Map()
  const results = []
  for (const documentId of selectedDocumentIds) {
    const source = manifest.sources.find(item => item.documentIds.includes(documentId))
    if (!source || source.status !== 'READY') {
      results.push(rejectedResult({ documentId, source, issues: ['SOURCE_MISSING'] }))
      continue
    }
    const fileName = source.fileNames[source.documentIds.indexOf(documentId)] || source.fileNames[0]
    try {
      const subject = detectSubject(fileName)
      const reviewedOcrRecord = buildReviewedOcrRecord({ documentId, source })
      results.push(reviewedOcrRecord || (subject === 'chinese'
        ? (chineseRecords.get(documentId) || rejectedResult({
            documentId,
            source,
            fileName,
            issues: ['CHINESE_GOLDEN_RECORD_MISSING'],
          }))
        : subject === 'mathematics'
          ? (mathRecords.get(documentId) || rejectedResult({
              documentId,
              source,
              fileName,
              issues: ['MATH_GOLDEN_RECORD_MISSING'],
            }))
          : extractDocument(source, documentId)))
    } catch (error) {
      results.push(rejectedResult({
        documentId,
        source,
        fileName,
        issues: [`PDF_TEXT_EXTRACTION_FAILED:${error.message}`],
      }))
    }
  }
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    manifestPath: resolve(manifestPath),
    summary: {
      total: results.length,
      accepted: results.filter(result => result.status === 'GOLDEN_READY').length,
      rejected: results.filter(result => result.status === 'REJECTED').length,
    },
    subjectCoverage: buildSubjectCoverage(results),
    results,
  }
}

function main() {
  const manifestPath = resolve(argument('manifest') || 'reports/mineru-staging/full-toc-manifest.json')
  const outputPath = resolve(argument('output') || 'reports/mineru-staging/golden-outline-prototype.json')
  const documentIds = argument('document-ids')
    ? argument('document-ids').split(',').map(value => Number(value.trim()))
    : undefined
  const report = generateGoldenOutlineReport({ manifestPath, documentIds })
  mkdirSync(dirname(outputPath), { recursive: true })
  writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`)
  console.log(JSON.stringify({ outputPath, summary: report.summary }, null, 2))
  if (report.summary.rejected > 0) process.exitCode = 1
}

if (require.main === module) main()

module.exports = {
  deriveStableOffset,
  generateGoldenOutlineReport,
}

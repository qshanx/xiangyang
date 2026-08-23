const { createHash } = require('node:crypto')
const { spawnSync } = require('node:child_process')
const { existsSync, readFileSync, readdirSync } = require('node:fs')
const { basename, resolve } = require('node:path')

function loadChineseGoldenExpectations(fixturePath) {
  const fixture = JSON.parse(readFileSync(resolve(fixturePath), 'utf8'))
  if (fixture.schemaVersion !== 1 || !Array.isArray(fixture.records)) {
    throw new Error('语文金标准 fixture 格式无效')
  }
  return fixture
}

function detectChineseFamily(fileName) {
  const name = String(fileName || '').normalize('NFKC')
  if (!name.includes('语文')) return undefined
  if (/人教版语文(?:选择性)?必修/u.test(name)) {
    return 'chinese_pep_high_mixed_unit'
  }
  if (/[四五]年级/u.test(name) && /人教(?:部编版|版)/u.test(name)) {
    return 'chinese_pep_primary_two_column'
  }
  if (/[六七八九]年级/u.test(name) && /人教(?:统编版|版)/u.test(name)) {
    return 'chinese_pep_54_mixed_unit'
  }
  return undefined
}

function contentText(value) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string' || typeof value === 'number') return String(value)
  if (Array.isArray(value)) return value.map(contentText).join(' ')
  if (typeof value !== 'object') return ''
  return Object.entries(value)
    .filter(([key]) => ![
      'bbox', 'type', 'level', 'list_type', 'attribute', 'item_type',
    ].includes(key))
    .map(([, child]) => contentText(child))
    .join(' ')
}

function normalize(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLocaleLowerCase('zh-CN')
    .replace(/[^\p{L}\p{N}]+/gu, '')
}

function sha256(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex')
}

const pdfTextCache = new Map()

function runPdfText(pdfPath) {
  if (pdfTextCache.has(pdfPath)) return pdfTextCache.get(pdfPath)
  const result = spawnSync('pdftotext', ['-layout', pdfPath, '-'], {
    encoding: 'utf8',
    maxBuffer: 128 * 1024 * 1024,
  })
  if (result.error || result.status !== 0) return []
  const pages = result.stdout.split('\f')
  if (pages.at(-1)?.trim() === '') pages.pop()
  pdfTextCache.set(pdfPath, pages)
  return pages
}

function locateMineruContentList(outputRoot, source) {
  const stagedBase = basename(source.stagedFileName, '.pdf')
  const direct = resolve(
    outputRoot,
    stagedBase,
    'auto',
    `${stagedBase}_content_list_v2.json`,
  )
  if (existsSync(direct)) return direct

  const prefix = `${source.documentIds[0]}-`
  const matchingDirectory = readdirSync(resolve(outputRoot)).find(name => name.startsWith(prefix))
  if (!matchingDirectory) return undefined
  const fallback = resolve(
    outputRoot,
    matchingDirectory,
    'auto',
    `${matchingDirectory}_content_list_v2.json`,
  )
  return existsSync(fallback) ? fallback : undefined
}

function verifyRecord({ expectation, source, outputRoot }) {
  const issues = []
  const fileNameIndex = source?.documentIds?.indexOf(expectation.documentId) ?? -1
  const sourceFileName = fileNameIndex >= 0
    ? source.fileNames[fileNameIndex]
    : source?.fileNames?.[0]

  if (!source || source.status !== 'READY') issues.push('SOURCE_MISSING')
  if (source?.fileHash !== expectation.fileHash) issues.push('MANIFEST_HASH_MISMATCH')
  if (sourceFileName !== expectation.fileName) issues.push('MANIFEST_FILENAME_MISMATCH')
  if (detectChineseFamily(sourceFileName) !== expectation.family) {
    issues.push('ADAPTER_FAMILY_MISMATCH')
  }
  if (source?.sourceFilePath && sha256(source.sourceFilePath) !== expectation.fileHash) {
    issues.push('SOURCE_FILE_HASH_MISMATCH')
  }

  const contentListPath = source
    ? locateMineruContentList(outputRoot, source)
    : undefined
  if (!contentListPath) issues.push('MINERU_CONTENT_LIST_MISSING')

  const mineruPages = contentListPath
    ? JSON.parse(readFileSync(contentListPath, 'utf8'))
    : []
  const pdfPages = source?.sourceFilePath ? runPdfText(source.sourceFilePath) : []
  const tocPageMisses = expectation.tocPhysicalPages.filter(physicalPage => {
    const page = mineruPages[physicalPage - 1] || []
    return !page.some(item => item.type === 'index')
      && !normalize(contentText(page)).includes('目录')
  })
  if (tocPageMisses.length > 0) issues.push('TOC_PAGE_EVIDENCE_MISSING')

  const anchorMisses = []
  const offsets = []
  for (const anchor of expectation.bodyAnchors) {
    offsets.push(anchor.physicalPage - anchor.printedPage)
    const mineruText = contentText(mineruPages[anchor.physicalPage - 1] || [])
    const pdfText = pdfPages[anchor.physicalPage - 1] || ''
    const combined = normalize(`${mineruText}\n${pdfText}`)
    const title = normalize(anchor.title)
    if (!title || !combined.includes(title)) {
      anchorMisses.push(anchor)
    }
  }
  const uniqueOffsets = [...new Set(offsets)]
  if (expectation.bodyAnchors.length < 3) issues.push('BODY_ANCHOR_EVIDENCE_INSUFFICIENT')
  if (anchorMisses.length > 0) issues.push('BODY_ANCHOR_TITLE_MISSING')
  if (uniqueOffsets.length !== 1 || uniqueOffsets[0] !== expectation.physicalPageOffset) {
    issues.push('PHYSICAL_PAGE_OFFSET_MIXED')
  }
  if (expectation.rootLabels.length !== expectation.directChildCounts.length) {
    issues.push('ROOT_CHILD_COUNT_PAIRING_INVALID')
  }
  if (expectation.directChildCounts.some(count => !Number.isInteger(count) || count < 1)) {
    issues.push('DIRECT_CHILD_COUNT_INVALID')
  }

  return {
    documentId: expectation.documentId,
    fileHash: expectation.fileHash,
    fileName: expectation.fileName,
    family: expectation.family,
    status: issues.length === 0 ? 'GOLDEN_FIXTURE_READY' : 'REVIEW_REQUIRED',
    activationAllowed: false,
    rootCount: expectation.rootLabels.length,
    rootLabels: expectation.rootLabels,
    directChildCounts: expectation.directChildCounts,
    directChildTotal: expectation.directChildCounts.reduce((sum, count) => sum + count, 0),
    tocPhysicalPages: expectation.tocPhysicalPages,
    physicalPageOffset: expectation.physicalPageOffset,
    bodyAnchors: expectation.bodyAnchors,
    bodyAnchorCount: expectation.bodyAnchors.length - anchorMisses.length,
    issues,
    evidence: {
      contentListPath: contentListPath || null,
      tocPageMisses,
      anchorMisses,
      offsets: uniqueOffsets,
    },
  }
}

function cleanIndexRow(value) {
  return String(value || '')
    .normalize('NFKC')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[.…•⋯․‧]{2,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function extractIndexRows(mineruPages, tocPhysicalPages) {
  const rows = []
  let order = 0
  for (const physicalPage of tocPhysicalPages) {
    for (const item of mineruPages[physicalPage - 1] || []) {
      if (item.type !== 'index') continue
      for (const listItem of item.content?.list_items || []) {
        const raw = cleanIndexRow(contentText(listItem.item_content))
        if (!raw) continue
        order += 1
        rows.push({ raw, tocPhysicalPage: physicalPage, order })
      }
    }
  }
  return rows
}

const SPECIAL_SECTION_PREFIXES = [
  '单元学习任务',
  '单元研习任务',
  '阅读综合实践',
  '课外古诗词诵读',
  '专题学习活动',
  '整本书阅读',
  '综合性学习',
  '快乐读书吧',
  '习作例文',
  '口语交际',
  '表达与呈现',
  '名著导读',
  '语文园地',
  '任务一',
  '任务二',
  '任务三',
  '任务四',
  '任务五',
  '任务六',
  '写作',
  '习作',
]

function plausiblePrintedPage(raw, totalPages, offset) {
  const maximum = Math.max(1, totalPages - offset)
  const matches = [...String(raw).matchAll(/(\d{1,3})\s*$/gu)]
  for (let index = matches.length - 1; index >= 0; index -= 1) {
    const page = Number(matches[index][1])
    if (page >= 1 && page <= maximum) return page
  }
  return undefined
}

function numberedStarts(raw) {
  const starts = []
  const pattern = /(?:^|\s)(\d{1,2})\s*\*?\s*(?=[\p{L}《“])/gu
  let match
  while ((match = pattern.exec(raw))) {
    starts.push({
      index: match.index + (match[0].startsWith(' ') ? 1 : 0),
      sectionNo: match[1],
    })
  }
  return starts
}

function stripTrailingPages(value) {
  const stripped = String(value || '')
    .replace(/(?:\s+\d{1,3})+\s*$/u, '')
    .replace(/(?<=\p{L})(\d{1,3})\s*$/u, '')
    .trim()
  return /^\d{1,3}$/u.test(stripped) ? '' : stripped
}

function lessonTitle(raw) {
  const withoutNumber = String(raw || '').replace(/^\d{1,2}\s*\*?\s*/u, '')
  const withoutPage = stripTrailingPages(withoutNumber)
  return (withoutPage.split('/')[0] || withoutPage)
    .replace(/^[-—]\s*/u, '')
    .trim()
}

function specialSection(raw, prefix) {
  const remainder = stripTrailingPages(
    String(raw).slice(prefix.length).replace(/^\s*[:：]?\s*/u, ''),
  )
  return {
    sectionNo: prefix,
    sectionTitle: remainder || prefix,
    raw,
    kind: 'special',
    pendingContinuation: !remainder,
  }
}

function activitySection(raw, activityNumber) {
  const title = stripTrailingPages(raw)
    .replace(/^[一二三四五六七八九十]+\s+/u, '')
    .trim()
  return {
    sectionNo: `活动${activityNumber}`,
    sectionTitle: title,
    raw,
    kind: 'activity',
    pendingContinuation: false,
  }
}

function splitNumberedSections(raw) {
  const starts = numberedStarts(raw)
  return starts.map((start, index) => {
    const end = starts[index + 1]?.index ?? raw.length
    const segment = raw.slice(start.index, end).trim()
    return {
      sectionNo: start.sectionNo,
      sectionTitle: lessonTitle(segment),
      raw: segment,
      kind: 'lesson',
      pendingContinuation: false,
    }
  }).filter(section => section.sectionTitle && !/^目录\s*[IiⅠ]$/u.test(section.sectionTitle))
}

function parseChineseTocRows(expectation, rows, totalPages) {
  const units = expectation.rootLabels.map((chapterLabel, index) => ({
    chapterLabel,
    chapterTitle: '',
    tocPrintedPage: undefined,
    rawRows: [],
    sections: [],
    activityMode: false,
    activityCount: 0,
    order: index + 1,
  }))
  const supplements = []
  const parsingIssues = []
  let unitIndex = 0
  let stopped = false
  let pendingSection
  let multiRowSpecialPrefix
  let multiRowSpecialCount = 0

  const addSection = (unit, section, row) => {
    const reviewedTitle = expectation.sectionTitleCorrections?.find(correction => (
      correction.chapterLabel === unit.chapterLabel
      && correction.sectionNo === section.sectionNo
    ))?.sectionTitle
    if (reviewedTitle) section.sectionTitle = reviewedTitle
    section.tocPhysicalPage = row.tocPhysicalPage
    section.tocOrder = row.order
    section.printedPage = plausiblePrintedPage(
      section.raw,
      totalPages,
      expectation.physicalPageOffset,
    )
    if (Number.isInteger(section.printedPage)) section.pendingContinuation = false
    unit.sections.push(section)
    pendingSection = section.pendingContinuation ? section : undefined
  }

  for (const row of rows) {
    if (stopped) break
    let raw = row.raw
    let matchedRootIndex = -1
    let matchedRootOffset = -1
    for (let index = 0; index < expectation.rootLabels.length; index += 1) {
      const offset = raw.indexOf(expectation.rootLabels[index])
      if (offset >= 0 && (matchedRootOffset < 0 || offset < matchedRootOffset)) {
        matchedRootIndex = index
        matchedRootOffset = offset
      }
    }

    if (matchedRootIndex >= 0) {
      unitIndex = matchedRootIndex
      pendingSection = undefined
      multiRowSpecialPrefix = undefined
      multiRowSpecialCount = 0
      const unit = units[unitIndex]
      unit.activityMode = false
      unit.rawRows.push(row.raw)
      raw = cleanIndexRow(raw.slice(
        matchedRootOffset + expectation.rootLabels[matchedRootIndex].length,
      ))
      const parentTheme = raw.match(/^活动\s*[·・]?\s*探究(?:\s+(\d{1,3}))?$/u)
      if (parentTheme) {
        unit.chapterTitle = '活动·探究'
        unit.tocPrintedPage = parentTheme[1] ? Number(parentTheme[1]) : undefined
        continue
      }
      if (!raw || /^\d{1,3}$/u.test(raw)) {
        unit.tocPrintedPage = raw ? Number(raw) : undefined
        continue
      }
    }

    const unit = units[unitIndex]
    unit.rawRows.push(row.raw)

    if (/^\d{1,3}$/u.test(raw)
      && unit.sections.length >= expectation.directChildCounts[unitIndex]
      && unitIndex + 1 < units.length) {
      unitIndex += 1
      units[unitIndex].tocPrintedPage = Number(raw)
      pendingSection = undefined
      multiRowSpecialPrefix = undefined
      multiRowSpecialCount = 0
      continue
    }

    raw = raw.replace(/^阅读\s+/u, '').replace(/^[Oo○◯]\s*/u, '')
    if (expectation.family === 'chinese_pep_primary_two_column'
      && unitIndex === units.length - 1
      && /^综合性学习/u.test(raw)) {
      unit.activityMode = true
      unit.activityCount = 0
      pendingSection = undefined
      multiRowSpecialPrefix = undefined
      multiRowSpecialCount = 0
      continue
    }
    if (/^学习活动(?:\s+\d+)?$/u.test(raw)) {
      unit.activityMode = true
      unit.activityCount = 0
      pendingSection = undefined
      multiRowSpecialPrefix = undefined
      multiRowSpecialCount = 0
      continue
    }

    const isHighSupplement = expectation.family === 'chinese_pep_high_mixed_unit'
      && /^古诗词诵读/u.test(raw)
    const isPrimarySupplement = expectation.family === 'chinese_pep_primary_two_column'
      && /^(?:古诗词诵读|识字表|写字表|词语表)/u.test(raw)
    const isFinalOverflowSupplement = unitIndex === units.length - 1
      && unit.sections.length >= expectation.directChildCounts[unitIndex]
      && /^课外古诗词诵读/u.test(raw)
    if (isHighSupplement || isPrimarySupplement || isFinalOverflowSupplement) {
      unit.activityMode = false
      const printedPage = plausiblePrintedPage(
        raw,
        totalPages,
        expectation.physicalPageOffset,
      )
      supplements.push({ raw, printedPage, tocPhysicalPage: row.tocPhysicalPage })
      pendingSection = undefined
      multiRowSpecialPrefix = undefined
      multiRowSpecialCount = 0
      if (isPrimarySupplement) stopped = true
      continue
    }

    const numbered = splitNumberedSections(raw)
    if (numbered.length > 0) {
      pendingSection = undefined
      multiRowSpecialPrefix = undefined
      multiRowSpecialCount = 0
      for (const section of numbered) addSection(unit, section, row)
      continue
    }

    const prefix = SPECIAL_SECTION_PREFIXES.find(value => raw.startsWith(value))
    if (prefix) {
      const section = specialSection(raw, prefix)
      const isMultiRowSpecial = section.pendingContinuation
        && expectation.multiRowSpecialPrefixes?.includes(prefix)
      multiRowSpecialPrefix = isMultiRowSpecial ? prefix : undefined
      multiRowSpecialCount = 0
      pendingSection = undefined
      if (!isMultiRowSpecial) addSection(unit, section, row)
      continue
    }

    const printedPage = plausiblePrintedPage(
      raw,
      totalPages,
      expectation.physicalPageOffset,
    )
    if (multiRowSpecialPrefix && printedPage) {
      multiRowSpecialCount += 1
      addSection(unit, {
        sectionNo: `${multiRowSpecialPrefix}${multiRowSpecialCount}`,
        sectionTitle: stripTrailingPages(raw),
        raw,
        kind: 'special',
        pendingContinuation: false,
      }, row)
      continue
    }
    if (unit.activityMode && printedPage) {
      unit.activityCount += 1
      addSection(unit, activitySection(raw, unit.activityCount), row)
      continue
    }

    if (pendingSection && printedPage) {
      pendingSection.raw = `${pendingSection.raw} ${raw}`
      pendingSection.sectionTitle = pendingSection.sectionTitle === pendingSection.sectionNo
        ? `${pendingSection.sectionNo} ${stripTrailingPages(raw)}`
        : `${pendingSection.sectionTitle} ${stripTrailingPages(raw)}`
      pendingSection.printedPage = printedPage
      pendingSection.pendingContinuation = false
      pendingSection = undefined
    }
  }

  const actualCounts = units.map(unit => unit.sections.length)
  if (actualCounts.some((count, index) => count !== expectation.directChildCounts[index])) {
    parsingIssues.push('DIRECT_CHILD_COUNT_MISMATCH')
  }
  return { units, supplements, parsingIssues }
}

function combinedBodyPages(pdfPages, mineruPages) {
  const count = Math.max(pdfPages.length, mineruPages.length)
  return Array.from({ length: count }, (_, index) => normalize(
    `${pdfPages[index] || ''}\n${contentText(mineruPages[index] || [])}`,
  ))
}

function findBodyPage(
  pageTexts,
  title,
  minimumPhysicalPage,
  expectedPhysicalPage,
  maximumPhysicalPage = pageTexts.length,
) {
  const target = normalize(title)
  if (!target) return undefined
  const matches = []
  const lastIndex = Math.min(pageTexts.length, maximumPhysicalPage)
  for (let index = Math.max(0, minimumPhysicalPage - 1); index < lastIndex; index += 1) {
    if (pageTexts[index].includes(target)) matches.push(index + 1)
  }
  if (matches.length === 0) return undefined
  if (Number.isInteger(expectedPhysicalPage)) {
    return matches.reduce((best, page) => (
      Math.abs(page - expectedPhysicalPage) < Math.abs(best - expectedPhysicalPage)
        ? page
        : best
    ), matches[0])
  }
  return matches[0]
}

function locateChineseOutline(expectation, parsed, pdfPages, mineruPages, totalPages) {
  const issues = [...parsed.parsingIssues]
  const pageTexts = combinedBodyPages(pdfPages, mineruPages)
  const bodyStart = Math.max(...expectation.tocPhysicalPages) + 1

  for (const unit of parsed.units) {
    for (const section of unit.sections) {
      const expectedPhysicalPage = Number.isInteger(section.printedPage)
        ? section.printedPage + expectation.physicalPageOffset
        : undefined
      const foundPhysicalPage = findBodyPage(
        pageTexts,
        section.sectionTitle,
        bodyStart,
        expectedPhysicalPage,
      )
      const physicalPage = expectedPhysicalPage || foundPhysicalPage
      section.physicalPage = physicalPage
      section.physicalPageVerified = Number.isInteger(foundPhysicalPage)
        || Number.isInteger(expectedPhysicalPage)
      section.locationMethod = Number.isInteger(expectedPhysicalPage)
        ? foundPhysicalPage === expectedPhysicalPage
          ? 'TOC_AND_BODY_TITLE_MATCH'
          : 'TOC_PRINTED_PAGE_WITH_STABLE_OFFSET'
        : Number.isInteger(foundPhysicalPage)
          ? 'BODY_TITLE_MATCH'
          : 'UNRESOLVED'
    }
    unit.sections.sort((left, right) => (
      (left.physicalPage || Number.MAX_SAFE_INTEGER)
      - (right.physicalPage || Number.MAX_SAFE_INTEGER)
      || left.tocOrder - right.tocOrder
    ))
  }

  let previousStart = bodyStart - 1
  for (const unit of parsed.units) {
    const firstSectionPage = unit.sections.find(section => Number.isInteger(section.physicalPage))?.physicalPage
    const expectedPhysicalPage = Number.isInteger(unit.tocPrintedPage)
      ? unit.tocPrintedPage + expectation.physicalPageOffset
      : undefined
    const bodyPage = findBodyPage(
      pageTexts,
      unit.chapterLabel,
      previousStart + 1,
      expectedPhysicalPage || firstSectionPage,
    )
    unit.physicalPage = expectedPhysicalPage
      || bodyPage
      || (Number.isInteger(firstSectionPage) ? Math.max(bodyStart, firstSectionPage - 1) : undefined)
    unit.locationMethod = expectedPhysicalPage
      ? bodyPage === expectedPhysicalPage
        ? 'TOC_AND_BODY_TITLE_MATCH'
        : 'TOC_PRINTED_PAGE_WITH_STABLE_OFFSET'
      : bodyPage
        ? 'BODY_TITLE_MATCH'
        : Number.isInteger(firstSectionPage)
          ? 'INFERRED_FROM_FIRST_SECTION'
          : 'UNRESOLVED'
    if (Number.isInteger(unit.physicalPage)) previousStart = unit.physicalPage
  }

  const supplementPages = parsed.supplements
    .filter(item => Number.isInteger(item.printedPage))
    .map(item => item.printedPage + expectation.physicalPageOffset)
  const finalBoundary = supplementPages.length > 0
    ? Math.min(...supplementPages)
    : totalPages + 1
  for (let index = 0; index < parsed.units.length; index += 1) {
    const unit = parsed.units[index]
    const nextStart = parsed.units[index + 1]?.physicalPage || finalBoundary
    unit.pageEnd = nextStart - 1
  }

  for (const unit of parsed.units) {
    for (const section of unit.sections) {
      const expectedPhysicalPage = Number.isInteger(section.printedPage)
        ? section.printedPage + expectation.physicalPageOffset
        : undefined
      const constrainedBodyPage = findBodyPage(
        pageTexts,
        section.sectionTitle,
        unit.physicalPage,
        expectedPhysicalPage,
        unit.pageEnd,
      )
      const offsetPageInRange = Number.isInteger(expectedPhysicalPage)
        && expectedPhysicalPage >= unit.physicalPage
        && expectedPhysicalPage <= unit.pageEnd
      if (offsetPageInRange) {
        section.physicalPage = expectedPhysicalPage
        section.physicalPageVerified = true
        section.locationMethod = constrainedBodyPage === expectedPhysicalPage
          ? 'TOC_AND_BODY_TITLE_MATCH'
          : 'TOC_PRINTED_PAGE_WITH_STABLE_OFFSET'
      } else if (Number.isInteger(constrainedBodyPage)) {
        section.physicalPage = constrainedBodyPage
        section.physicalPageVerified = true
        section.locationMethod = 'BODY_TITLE_MATCH'
      } else if (section.physicalPage < unit.physicalPage || section.physicalPage > unit.pageEnd) {
        section.physicalPage = undefined
        section.physicalPageVerified = false
        section.locationMethod = 'UNRESOLVED'
      }
    }
    unit.sections.sort((left, right) => (
      (left.physicalPage || Number.MAX_SAFE_INTEGER)
      - (right.physicalPage || Number.MAX_SAFE_INTEGER)
      || left.tocOrder - right.tocOrder
    ))
  }

  if (parsed.units.some(unit => (
    !Number.isInteger(unit.physicalPage)
    || !Number.isInteger(unit.pageEnd)
    || unit.physicalPage > unit.pageEnd
  ))) issues.push('PARENT_PHYSICAL_PAGE_UNRESOLVED')
  if (parsed.units.some(unit => unit.sections.some(section => (
    !Number.isInteger(section.physicalPage) || !section.physicalPageVerified
  )))) issues.push('SECTION_PHYSICAL_PAGE_UNRESOLVED')
  if (parsed.units.some(unit => unit.sections.some(section => (
    section.physicalPage < unit.physicalPage || section.physicalPage > unit.pageEnd
  )))) issues.push('SECTION_OUTSIDE_PARENT_RANGE')
  return issues
}

function standardizeChineseCandidate(expectation, parsed) {
  return parsed.units.map((unit, parentIndex) => ({
    chapterLabel: unit.chapterLabel,
    chapterTitle: unit.chapterTitle,
    pageStart: unit.physicalPage,
    pageEnd: unit.pageEnd,
    evidence: {
      locationMethod: unit.locationMethod,
      tocPrintedPage: unit.tocPrintedPage ?? null,
    },
    sections: unit.sections.map((section, sectionIndex) => ({
      sectionNo: section.sectionNo,
      sectionTitle: section.sectionTitle,
      sectionCode: `${parentIndex + 1}-${sectionIndex + 1}`,
      pageNumber: section.physicalPage,
      evidence: {
        physicalPageVerified: section.physicalPageVerified,
        locationMethod: section.locationMethod,
        printedPage: section.printedPage ?? null,
        tocPhysicalPage: section.tocPhysicalPage,
        tocRaw: section.raw,
      },
    })),
  }))
}

function validateChineseCandidate(expectation, outline) {
  const issues = []
  if (outline.length !== expectation.rootLabels.length) issues.push('PARENT_COUNT_MISMATCH')
  if (outline.some((parent, index) => (
    parent.chapterLabel !== expectation.rootLabels[index]
    || parent.sections.length !== expectation.directChildCounts[index]
  ))) issues.push('OUTLINE_STRUCTURE_MISMATCH')
  const sections = outline.flatMap(parent => parent.sections)
  const sectionCodes = sections.map(section => section.sectionCode)
  if (new Set(sectionCodes).size !== sectionCodes.length) issues.push('SECTION_CODE_DUPLICATE')
  if (outline.some(parent => (
    !Number.isInteger(parent.pageStart)
    || !Number.isInteger(parent.pageEnd)
    || parent.pageStart > parent.pageEnd
  ))) issues.push('PARENT_PAGE_RANGE_INVALID')
  if (sections.some(section => (
    !Number.isInteger(section.pageNumber)
    || !section.evidence.physicalPageVerified
  ))) issues.push('SECTION_PAGE_INVALID')
  if (outline.some(parent => parent.sections.some(section => (
    section.pageNumber < parent.pageStart || section.pageNumber > parent.pageEnd
  )))) issues.push('SECTION_OUTSIDE_PARENT_RANGE')
  if (outline.some(parent => (
    new Set(parent.sections.map(section => section.sectionNo)).size !== parent.sections.length
  ))) issues.push('SECTION_NUMBER_DUPLICATE')
  if (sections.some(section => /^\d+$/u.test(section.sectionTitle))) {
    issues.push('SECTION_TITLE_INVALID')
  }
  if (outline.some(parent => parent.chapterTitle.length > 200)) {
    issues.push('CHAPTER_TITLE_TOO_LONG')
  }
  if (sections.some(section => (
    section.sectionNo.length > 20
    || section.sectionTitle.length > 200
    || section.sectionCode.length > 20
  ))) issues.push('SECTION_FIELD_TOO_LONG')
  return issues
}

function buildChineseGoldenOutlineCandidateReport({ manifestPath, fixturePath, outputRoot }) {
  const manifest = JSON.parse(readFileSync(resolve(manifestPath), 'utf8'))
  const fixture = loadChineseGoldenExpectations(fixturePath)
  const resolvedOutputRoot = resolve(outputRoot)
  const results = fixture.records.map(expectation => {
    const source = manifest.sources.find(item => item.documentIds.includes(expectation.documentId))
    const verification = verifyRecord({ expectation, source, outputRoot: resolvedOutputRoot })
    const issues = verification.status === 'GOLDEN_FIXTURE_READY'
      ? []
      : [...verification.issues]
    const contentListPath = source
      ? locateMineruContentList(resolvedOutputRoot, source)
      : undefined
    const mineruPages = contentListPath
      ? JSON.parse(readFileSync(contentListPath, 'utf8'))
      : []
    const pdfPages = source?.sourceFilePath ? runPdfText(source.sourceFilePath) : []
    const rows = extractIndexRows(mineruPages, expectation.tocPhysicalPages)
    const parsed = parseChineseTocRows(expectation, rows, source?.totalPages || pdfPages.length)
    issues.push(...locateChineseOutline(
      expectation,
      parsed,
      pdfPages,
      mineruPages,
      source?.totalPages || pdfPages.length,
    ))
    const outline = standardizeChineseCandidate(expectation, parsed)
    issues.push(...validateChineseCandidate(expectation, outline))
    const uniqueIssues = [...new Set(issues)]
    return {
      documentId: expectation.documentId,
      fileHash: expectation.fileHash,
      fileName: expectation.fileName,
      family: expectation.family,
      status: uniqueIssues.length === 0 ? 'GOLDEN_CANDIDATE_READY' : 'REVIEW_REQUIRED',
      activationAllowed: false,
      goldenOutlineHash: createHash('sha256').update(JSON.stringify(outline)).digest('hex'),
      outline,
      issues: uniqueIssues,
      parserEvidence: {
        route: 'VERIFIED_FILE_HASH_AND_MINERU_LAYOUT',
        tocPhysicalPages: expectation.tocPhysicalPages,
        physicalPageOffset: expectation.physicalPageOffset,
        tocRowCount: rows.length,
        supplements: parsed.supplements,
      },
    }
  })
  const outlines = results.flatMap(result => result.outline)
  return {
    schemaVersion: 1,
    reportType: 'CHINESE_GOLDEN_OUTLINE_CANDIDATE',
    activationAllowed: false,
    summary: {
      total: results.length,
      candidateReady: results.filter(result => result.status === 'GOLDEN_CANDIDATE_READY').length,
      reviewRequired: results.filter(result => result.status === 'REVIEW_REQUIRED').length,
      parentCount: outlines.length,
      sectionCount: outlines.reduce((sum, parent) => sum + parent.sections.length, 0),
    },
    results,
  }
}

function buildChineseGoldenFixtureReport({ manifestPath, fixturePath, outputRoot }) {
  const manifest = JSON.parse(readFileSync(resolve(manifestPath), 'utf8'))
  const fixture = loadChineseGoldenExpectations(fixturePath)
  const resolvedOutputRoot = resolve(outputRoot)
  const results = fixture.records.map(expectation => {
    const source = manifest.sources.find(item => (
      item.documentIds.includes(expectation.documentId)
    ))
    return verifyRecord({ expectation, source, outputRoot: resolvedOutputRoot })
  })
  return {
    schemaVersion: 1,
    reportType: 'CHINESE_GOLDEN_FIXTURE_EVIDENCE',
    activationAllowed: false,
    summary: {
      total: results.length,
      fixtureReady: results.filter(result => result.status === 'GOLDEN_FIXTURE_READY').length,
      reviewRequired: results.filter(result => result.status === 'REVIEW_REQUIRED').length,
    },
    results,
  }
}

module.exports = {
  buildChineseGoldenOutlineCandidateReport,
  buildChineseGoldenFixtureReport,
  detectChineseFamily,
  loadChineseGoldenExpectations,
}

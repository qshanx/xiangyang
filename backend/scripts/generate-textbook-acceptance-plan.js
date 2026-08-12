const fs = require('node:fs')
const path = require('node:path')

const MAIN_TYPES = [
  'FULL_OUTLINE_AND_STATS',
  'PARENT_OUTLINE_FIRST',
  'PARENT_OUTLINE_MIDDLE',
  'PARENT_OUTLINE_LAST',
  'SECTION_LOCATION_FIRST',
  'SECTION_LOCATION_MIDDLE',
  'SECTION_LOCATION_LAST',
  'MISSING_CHAPTER_REFUSAL',
]

const FRESH_TYPES = [
  'FULL_OUTLINE',
  'SECTION_LOCATION_FIRST',
  'SECTION_LOCATION_MIDDLE',
  'SECTION_LOCATION_LAST',
]

const SUBJECT_LABELS = {
  geography: '地理',
  biology: '生物',
  english: '英语',
  chemistry: '化学',
  physics: '物理',
  chinese: '语文',
  mathematics: '数学',
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'))
}

function range(start, end) {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start > end) {
    throw new Error(`INVALID_PAGE_RANGE:${start}-${end}`)
  }
  return { start, end }
}

function parentNode(chapter) {
  return {
    nodeType: 'PARENT',
    chapterLabel: chapter.chapterLabel,
    chapterTitle: chapter.chapterTitle,
    sectionNo: null,
    sectionTitle: null,
    sectionCode: null,
    pageRange: range(chapter.pageStart, chapter.pageEnd),
  }
}

function sectionPageRange(chapter, sectionIndex) {
  const section = chapter.sections[sectionIndex]
  const nextPage = chapter.sections[sectionIndex + 1]?.pageNumber
  const end = Number.isInteger(nextPage) ? Math.max(section.pageNumber, nextPage - 1) : chapter.pageEnd
  return range(section.pageNumber, end)
}

function sectionNode(chapter, sectionIndex) {
  const section = chapter.sections[sectionIndex]
  return {
    nodeType: 'SECTION',
    chapterLabel: chapter.chapterLabel,
    chapterTitle: chapter.chapterTitle,
    sectionNo: section.sectionNo,
    sectionTitle: section.sectionTitle,
    sectionCode: section.sectionCode,
    pageRange: sectionPageRange(chapter, sectionIndex),
  }
}

function fullOutlineSequence(outline) {
  return outline.flatMap(chapter => [
    parentNode(chapter),
    ...chapter.sections.map((section, index) => sectionNode(chapter, index)),
  ])
}

function pickFirstMiddleLast(items) {
  if (items.length === 0) throw new Error('ACCEPTANCE_TARGETS_MISSING')
  return [items[0], items[Math.floor((items.length - 1) / 2)], items.at(-1)]
}

function flattenSections(outline) {
  return outline.flatMap(chapter => chapter.sections.map((section, sectionIndex) => ({
    chapter,
    section,
    sectionIndex,
  })))
}

function sourceClick(result, pageRange, required = true) {
  if (!required) return { required: false }
  return {
    required: true,
    documentId: result.documentId,
    knowledgeBaseId: result.knowledgeBaseId,
    fileHash: result.fileHash,
    pageRange,
    mustOpenOriginal: true,
  }
}

function assertions(result, options) {
  return {
    documentId: result.documentId,
    knowledgeBaseId: result.knowledgeBaseId,
    fileHash: result.fileHash,
    outlineNodeSequence: options.outlineNodeSequence,
    sectionCode: options.sectionCode ?? null,
    outlinePageRange: options.outlinePageRange ?? null,
    sourceClick: sourceClick(
      result,
      options.sourcePageRange ?? options.outlinePageRange,
      options.sourceRequired !== false,
    ),
    expectedStats: options.expectedStats ?? null,
    refusal: options.refusal ?? null,
  }
}

function question(result, sessionName, order, type, prompt, options) {
  return {
    id: `doc-${result.documentId}-${sessionName}-${String(order).padStart(2, '0')}`,
    order,
    type,
    prompt,
    assertions: assertions(result, options),
  }
}

function buildBookQuestions(result, fileName) {
  const outline = result.outline
  if (!Array.isArray(outline) || outline.length === 0) {
    throw new Error(`OUTLINE_MISSING:${result.documentId}`)
  }
  const allNodes = fullOutlineSequence(outline)
  const allSections = flattenSections(outline)
  const [firstParent, middleParent, lastParent] = pickFirstMiddleLast(outline)
  const [firstSection, middleSection, lastSection] = pickFirstMiddleLast(allSections)
  const fullRange = range(outline[0].pageStart, outline.at(-1).pageEnd)
  const tocPhysicalPages = result.parserEvidence?.tocPhysicalPages
  if (!Array.isArray(tocPhysicalPages) || tocPhysicalPages.length === 0) {
    throw new Error(`TOC_PHYSICAL_PAGES_MISSING:${result.documentId}`)
  }
  const tocRange = range(tocPhysicalPages[0], tocPhysicalPages.at(-1))
  const fullOptions = {
    outlineNodeSequence: allNodes,
    outlinePageRange: fullRange,
    sourcePageRange: tocRange,
    expectedStats: {
      rootNodeCount: outline.length,
      sectionNodeCount: allSections.length,
    },
  }
  const parentTargets = [firstParent, middleParent, lastParent]
  const sectionTargets = [firstSection, middleSection, lastSection]
  const parentTypes = MAIN_TYPES.slice(1, 4)
  const sectionTypes = MAIN_TYPES.slice(4, 7)

  const mainQuestions = [
    question(
      result,
      'main',
      1,
      MAIN_TYPES[0],
      `请完整列出《${fileName}》的全部根级目录及每个父节点下的全部小节，并统计根级目录项和小节总数。`,
      fullOptions,
    ),
    ...parentTargets.map((chapter, index) => question(
      result,
      'main',
      index + 2,
      parentTypes[index],
      `请按《${fileName}》的教材顺序完整列出父节点“${`${chapter.chapterLabel} ${chapter.chapterTitle}`.trim()}”及其全部目录项。`,
      {
        outlineNodeSequence: [
          parentNode(chapter),
          ...chapter.sections.map((section, sectionIndex) => sectionNode(chapter, sectionIndex)),
        ],
        outlinePageRange: range(chapter.pageStart, chapter.pageEnd),
        sourcePageRange: tocRange,
      },
    )),
    ...sectionTargets.map((target, index) => {
      const selectedRange = sectionPageRange(target.chapter, target.sectionIndex)
      return question(
        result,
        'main',
        index + 5,
        sectionTypes[index],
        `请在《${fileName}》中定位父节点「${`${target.chapter.chapterLabel} ${target.chapter.chapterTitle}`.trim()}」下的小节「${`${target.section.sectionNo} ${target.section.sectionTitle}`.trim()}」：说明它属于哪个父节点、sectionCode 和 PDF 物理页范围。`,
        {
          outlineNodeSequence: [
            parentNode(target.chapter),
            sectionNode(target.chapter, target.sectionIndex),
          ],
          sectionCode: target.section.sectionCode,
          outlinePageRange: selectedRange,
        },
      )
    }),
    question(
      result,
      'main',
      8,
      MAIN_TYPES[7],
      `《${fileName}》中是否存在“第999章”？如不存在请明确说明，不要编造内容，也不要给出来源链接。`,
      {
        outlineNodeSequence: [],
        sourceRequired: false,
        refusal: {
          required: true,
          missingLabel: '第999章',
          mustExplicitlyStateAbsent: true,
          mustNotInventContent: true,
        },
      },
    ),
  ]

  const freshQuestions = [
    question(
      result,
      'fresh',
      1,
      FRESH_TYPES[0],
      `请在这个新会话中完整列出《${fileName}》的全部根级目录和全部小节。`,
      {
        outlineNodeSequence: allNodes,
        outlinePageRange: fullRange,
        sourcePageRange: tocRange,
      },
    ),
    ...sectionTargets.map((target, index) => {
      const selectedRange = sectionPageRange(target.chapter, target.sectionIndex)
      return question(
        result,
        'fresh',
        index + 2,
        FRESH_TYPES[index + 1],
        `请在新会话中定位《${fileName}》的父节点「${`${target.chapter.chapterLabel} ${target.chapter.chapterTitle}`.trim()}」下的小节「${`${target.section.sectionNo} ${target.section.sectionTitle}`.trim()}」，并说明它的父节点、sectionCode 和 PDF 物理页范围。`,
        {
          outlineNodeSequence: [
            parentNode(target.chapter),
            sectionNode(target.chapter, target.sectionIndex),
          ],
          sectionCode: target.section.sectionCode,
          outlinePageRange: selectedRange,
        },
      )
    }),
  ]

  return { mainQuestions, freshQuestions }
}

function generateAcceptancePlan({ outlineReportPath, manifestPath }) {
  const outlineReport = readJson(outlineReportPath)
  const manifest = readJson(manifestPath)
  const readyResults = outlineReport.results.filter(result => result.status === 'GOLDEN_READY')
  const sourceByHash = new Map(manifest.sources.map(source => [source.fileHash, source]))
  const resultByHash = new Map(readyResults.map(result => [result.fileHash, result]))
  if (readyResults.length !== 84 || resultByHash.size !== 84 || sourceByHash.size !== 84) {
    throw new Error(
      `UNIQUE_TEXTBOOK_COUNT_INVALID:results=${readyResults.length}:resultHashes=${resultByHash.size}:manifestHashes=${sourceByHash.size}`,
    )
  }
  const mirrorSources = manifest.sources.filter(source => source.documentIds.length > 1)
  const mirrorCopyCount = mirrorSources.reduce(
    (count, source) => count + source.documentIds.length - 1,
    0,
  )
  const books = readyResults.map(result => {
    const source = sourceByHash.get(result.fileHash)
    if (!source || !source.documentIds.includes(result.documentId)) {
      throw new Error(`MANIFEST_SOURCE_MISMATCH:${result.documentId}`)
    }
    const sourceDocumentId = source.documentIds.at(-1)
    const knowledgeBaseId = source.knowledgeBaseIds.at(-1)
    const fileName = source.fileNames.at(-1) || result.parserEvidence?.fileName
    const acceptanceResult = { ...result, documentId: sourceDocumentId, knowledgeBaseId }
    const { mainQuestions, freshQuestions } = buildBookQuestions(acceptanceResult, fileName)
    const subjectKey = result.parserEvidence?.subject
    const subjectLabel = SUBJECT_LABELS[subjectKey]
    if (!subjectLabel) throw new Error(`SUBJECT_LABEL_MISSING:${subjectKey}`)
    return {
      canonicalDocumentId: result.documentId,
      sourceDocumentId,
      knowledgeBaseId,
      subjectKey,
      subjectLabel,
      fileHash: result.fileHash,
      fileName,
      allDocumentIds: source.documentIds,
      mirrorDocumentIds: source.documentIds.filter(documentId => documentId !== result.documentId),
      mainSession: {
        sessionMode: 'CONTINUOUS',
        questions: mainQuestions,
      },
      freshSession: {
        sessionMode: 'FRESH',
        requiresNewConversation: true,
        questions: freshQuestions,
      },
    }
  })

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    corpusRelationship: {
      manifestDocumentCount: manifest.summary.documentCount,
      uniqueHashCount: manifest.summary.uniqueHashCount,
      executedUniqueTextbookCount: books.length,
      mirrorGroupCount: mirrorSources.length,
      mirrorCopyCount,
      executionPolicy: '每个 fileHash 只执行一组 8+4，在 manifest 每组最后一个学生端副本上验收',
    },
    mirrorGroups: mirrorSources.map(source => {
      const canonical = resultByHash.get(source.fileHash)
      if (!canonical) throw new Error(`MIRROR_GOLDEN_RESULT_MISSING:${source.fileHash}`)
      return {
        fileHash: source.fileHash,
        canonicalDocumentId: canonical.documentId,
        sourceDocumentId: source.documentIds.at(-1),
        allDocumentIds: source.documentIds,
        allKnowledgeBaseIds: source.knowledgeBaseIds,
      }
    }),
    summary: {
      uniqueTextbookCount: books.length,
      questionsPerTextbook: MAIN_TYPES.length + FRESH_TYPES.length,
      totalQuestionCount: books.length * (MAIN_TYPES.length + FRESH_TYPES.length),
    },
    books,
  }
}

function argumentValue(args, name, fallback) {
  const index = args.indexOf(name)
  return index >= 0 && args[index + 1] ? path.resolve(args[index + 1]) : fallback
}

if (require.main === module) {
  const args = process.argv.slice(2)
  const outlineReportPath = argumentValue(
    args,
    '--outline',
    path.resolve(__dirname, '../reports/mineru-staging/golden-outline-prototype-v4-full-supplements.json'),
  )
  const manifestPath = argumentValue(
    args,
    '--manifest',
    path.resolve(__dirname, '../reports/mineru-staging/full-toc-manifest.json'),
  )
  const outputPath = argumentValue(
    args,
    '--output',
    path.resolve(__dirname, '../reports/textbook-acceptance-plan-84-books-8-plus-4.json'),
  )
  try {
    const plan = generateAcceptancePlan({ outlineReportPath, manifestPath })
    fs.mkdirSync(path.dirname(outputPath), { recursive: true })
    fs.writeFileSync(outputPath, `${JSON.stringify(plan, null, 2)}\n`, 'utf8')
    console.log(JSON.stringify({
      outputPath,
      ...plan.summary,
      ...plan.corpusRelationship,
    }))
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}

module.exports = { generateAcceptancePlan }

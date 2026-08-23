const { readFileSync, writeFileSync, mkdirSync } = require('node:fs')
const { dirname, resolve } = require('node:path')

const SUBJECT_LABELS = {
  geography: '地理',
  biology: '生物',
  english: '英语',
  chemistry: '化学',
  mathematics: '数学',
  physics: '物理',
  chinese: '语文',
}

function readArgument(name) {
  const prefix = `--${name}=`
  const value = process.argv.find(argument => argument.startsWith(prefix))
  return value ? value.slice(prefix.length) : undefined
}

function selectRetrievalCopy(source) {
  const index = source.knowledgeBaseIds.length - 1
  return {
    knowledgeBaseId: source.knowledgeBaseIds[index],
    sourceDocumentId: source.documentIds[index],
  }
}

function flattenSections(result) {
  return result.outline.flatMap((chapter, chapterIndex) => (
    chapter.sections.map((section, sectionIndex) => {
      const nextSection = chapter.sections[sectionIndex + 1]
      const pageStart = section.pageNumber
      const inferredPageEnd = nextSection ? nextSection.pageNumber - 1 : chapter.pageEnd
      const pageEnd = Math.max(pageStart, Math.min(result.totalPages, inferredPageEnd))
      return {
        chapterIndex,
        sectionIndex,
        chapterLabel: chapter.chapterLabel,
        chapterTitle: chapter.chapterTitle,
        chapterPageStart: chapter.pageStart,
        chapterPageEnd: chapter.pageEnd,
        sectionNo: section.sectionNo,
        sectionTitle: section.sectionTitle,
        sectionCode: section.sectionCode,
        pageStart,
        pageEnd,
      }
    })
  ))
}

function samplePositions(length) {
  if (length < 3) throw new Error(`教材至少需要 3 个可验收的目录项，实际 ${length}`)
  return [
    ['FIRST', 0],
    ['MIDDLE', Math.floor((length - 1) / 2)],
    ['LAST', length - 1],
  ]
}

function generatePlan({ goldenReportPath, manifestPath }) {
  const goldenReport = JSON.parse(readFileSync(goldenReportPath, 'utf8'))
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  const sourceByHash = new Map(manifest.sources.map(source => [source.fileHash, source]))

  const books = goldenReport.results.map(result => {
    if (result.status !== 'GOLDEN_READY') {
      throw new Error(`doc ${result.documentId} 未通过金标准验收`)
    }
    const source = sourceByHash.get(result.fileHash)
    if (!source) throw new Error(`doc ${result.documentId} 在 manifest 中没有来源记录`)
    const subject = SUBJECT_LABELS[result.parserEvidence.subject]
    if (!subject) throw new Error(`doc ${result.documentId} 学科无映射: ${result.parserEvidence.subject}`)
    const sections = flattenSections(result)
    // 同一 PDF 可能同时存在旧的单本库和后来批量建立的合并库。
    // manifest 依时间追加，最后一份是当前学生端语义检索使用的副本。
    const { knowledgeBaseId, sourceDocumentId } = selectRetrievalCopy(source)
    if (!knowledgeBaseId || !sourceDocumentId) throw new Error(`doc ${result.documentId} 没有可选知识库`)

    const cases = samplePositions(sections.length).map(([sample, index]) => {
      const target = sections[index]
      return {
        caseId: `doc${result.documentId}-${String(sample).toLowerCase()}`,
        sample,
        question: `在《${result.parserEvidence.fileName.replace(/\.pdf$/i, '')}》中，“${target.chapterLabel} ${target.chapterTitle}”下的“${target.sectionNo} ${target.sectionTitle}”属于哪个大章节？请回答章节编号、PDF 物理起始页，并给出可点击的教材来源。`,
        target,
        assertions: {
          answerIncludesAny: [target.sectionTitle, target.sectionNo, target.sectionCode],
          answerIncludesChapterAny: [target.chapterLabel, target.chapterTitle].filter(Boolean),
          sourceDocumentId,
          sourceFileHash: result.fileHash,
          sourceSectionCode: target.sectionCode,
          sourcePageStart: target.pageStart,
          sourcePageEnd: target.pageEnd,
          sourceCardRequired: true,
          sourcePanelRequired: true,
          pdfClickRequired: true,
        },
      }
    })

    return {
      documentId: result.documentId,
      sourceDocumentId,
      fileHash: result.fileHash,
      fileName: result.parserEvidence.fileName,
      subject,
      knowledgeBaseId,
      totalPages: result.totalPages,
      outlineHash: result.goldenOutlineHash,
      sectionCount: sections.length,
      cases,
    }
  })

  return {
    schemaVersion: 1,
    suite: 'ALL_BOOK_UI_TRACEABILITY_SMOKE',
    generatedAt: new Date().toISOString(),
    policy: {
      execution: '必须通过学生端真实页面新建对话、选择知识库、提问、点击来源和 PDF；不得用 API 响应代替 UI 验收。',
      sampling: '每本教材按展平目录的 FIRST/MIDDLE/LAST 各取 1 题。',
      pass: '同一本 3/3 回答、来源卡、原文面板和 PDF 页码全部通过，才可标记 BOOK_UI_SMOKE_PASS。',
    },
    summary: {
      bookCount: books.length,
      caseCount: books.reduce((sum, book) => sum + book.cases.length, 0),
      subjectCounts: Object.fromEntries(Object.values(SUBJECT_LABELS).map(subject => [
        subject,
        books.filter(book => book.subject === subject).length,
      ])),
    },
    books,
  }
}

if (require.main === module) {
  const backendRoot = resolve(__dirname, '..')
  const goldenReportPath = resolve(readArgument('golden') || resolve(backendRoot, 'reports/mineru-staging/golden-outline-prototype.json'))
  const manifestPath = resolve(readArgument('manifest') || resolve(backendRoot, 'reports/mineru-staging/full-toc-manifest.json'))
  const outputPath = resolve(readArgument('output') || resolve(backendRoot, 'reports/evidence/all-book-ui-traceability/plan.json'))
  const plan = generatePlan({ goldenReportPath, manifestPath })
  mkdirSync(dirname(outputPath), { recursive: true })
  writeFileSync(outputPath, `${JSON.stringify(plan, null, 2)}\n`)
  console.log(`Generated ${plan.summary.bookCount} books / ${plan.summary.caseCount} cases -> ${outputPath}`)
}

module.exports = { flattenSections, generatePlan, samplePositions }

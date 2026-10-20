#!/usr/bin/env node

/**
 * Builds a v2 textbook sidecar from the three visual-reading proposals for
 * 鲁教版五四制七上数学.  It never reads the PDF, never invokes OCR, and never
 * writes a database.  Every emitted block and question fragment must be an
 * exact slice of the already page-reviewed manifest.
 *
 * Usage:
 *   node scripts/build-grade7-math-visual-rag-package.mjs --batch /absolute/batch
 */

import { createHash } from 'node:crypto'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'

const SOURCE_ROLES = new Set(['explanation', 'activity', 'example', 'solution', 'exercise', 'review'])
const OUTPUT_DIR = 'structured-rag-v7-visual-source-checked'

function usage() {
  throw new Error('usage: node scripts/build-grade7-math-visual-rag-package.mjs --batch /absolute/batch')
}

function parseArguments(argv) {
  if (argv.length !== 2 || argv[0] !== '--batch' || !argv[1]?.startsWith('/')) usage()
  return { batch: argv[1] }
}

function hash(value) { return createHash('sha256').update(value).digest('hex') }
function pageRef(pageNumber) { return `source-page:${String(pageNumber).padStart(3, '0')}` }
function cleanText(value) { return typeof value === 'string' && value.trim() ? value.trim() : undefined }
function sourceRole(value, fallback = 'explanation') { return SOURCE_ROLES.has(value) ? value : fallback }
function asArray(value) { return Array.isArray(value) ? value : [] }

function exactSlice(page, start, end, text, label) {
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start || page.text.slice(start, end) !== text) {
    throw new Error(`可信提案切片不匹配：${label} / 第 ${page.pageNumber} 页`)
  }
}

function chapterNumber(path) {
  const found = String(path || '').match(/第([一二三四五六七八九十]+)章|第(\d+)章/)
  const chinese = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }
  return found ? (found[2] ? Number(found[2]) : chinese[found[1]]) : undefined
}

function sectionCodeFromPath(path) {
  const match = asArray(path).join(' ').match(/(?:^|\s)(\d+)\.(\d+)(?:\s|$)/)
  return match ? `${match[1]}-${match[2]}` : undefined
}

function writeJson(path, value) {
  return writeFile(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
}

function partText(value) {
  if (typeof value === 'string') return cleanText(value)
  if (!value || typeof value !== 'object') return undefined
  return cleanText(value.text) || cleanText(value.originalText) || cleanText(value.value)
}

function partLabel(value) {
  if (!value || typeof value !== 'object') return undefined
  return cleanText(value.label) || cleanText(value.key) || cleanText(value.id)
}

function cardParts(values, questionRef) {
  return asArray(values).flatMap((value, index) => {
    const text = partText(value)
    return text ? [{ partRef: `${questionRef}:part:${index + 1}`, ...(partLabel(value) ? { label: partLabel(value) } : {}), text }] : []
  })
}

function cardOptions(values) {
  return asArray(values).flatMap((value, index) => {
    const text = partText(value)
    return text ? [{ key: partLabel(value) || String.fromCharCode(65 + index), text }] : []
  })
}

function outlineFromChapters(chapters) {
  return chapters.map((chapter, chapterIndex) => {
    const lessonPages = chapter.lessons.map(lesson => lesson.sourcePageRefs.map(ref => Number(String(ref).slice(-3))))
    const pages = lessonPages.flat()
    const standard = chapter.title.match(/^(第[一二三四五六七八九十]+章)\s+(.+)$/)
    return {
      chapterNo: chapterIndex + 1,
      chapterLabel: standard?.[1] || chapter.title,
      chapterTitle: standard?.[2] || chapter.title,
      pageStart: Math.min(...pages),
      pageEnd: Math.max(...pages),
      confidence: 'high',
      sections: chapter.lessons.map((lesson, lessonIndex) => ({
        sectionNo: String(lessonIndex + 1), sectionCode: lesson.sectionCode, sectionTitle: lesson.title,
        pageNumber: Math.min(...lessonPages[lessonIndex]),
      })),
    }
  })
}

const categoryForP2 = role => ({
  exercise_continuation: 'exercise', chapter_review: 'review', chapter_exercise: 'exercise', lesson_start: 'explanation', page_canonical_text: 'explanation',
}[role] || 'explanation')

const categoryForP3 = kind => ({
  question_or_prompt: 'exercise', subquestion_or_prompt: 'exercise', heading: 'review', verbatim_text: 'explanation',
}[kind] || 'explanation')

async function main() {
  const { batch } = parseArguments(process.argv.slice(2))
  const output = join(batch, OUTPUT_DIR)
  try { await stat(output); throw new Error(`输出目录已存在：${output}`) } catch (error) { if (error?.code !== 'ENOENT') throw error }

  const readJson = async relative => JSON.parse(await readFile(join(batch, relative), 'utf8'))
  const [manifest, oldPackage, firstBlocks, firstCards, firstFigures, secondBlocks, secondCards, secondFigures, thirdBlocks, thirdCards, thirdFigures] = await Promise.all([
    readJson('final-reviewed/agent-pages-grade7-math-upper-210.json'),
    readJson('textbook-package-v2/book-package.v2.json'),
    readJson('rebuild-proposals/001-070/trusted-source-blocks.001-070.json'),
    readJson('rebuild-proposals/001-070/question-cards.001-070.json'),
    readJson('rebuild-proposals/001-070/figure-page-block-relations.001-070.json'),
    readJson('rebuild-proposals/071-140/canonical-original-blocks.json'),
    readJson('rebuild-proposals/071-140/question-cards.json'),
    readJson('rebuild-proposals/071-140/figure-block-map.json'),
    readJson('rebuild-proposals/141-210/trusted-page-blocks.json'),
    readJson('rebuild-proposals/141-210/question-cards.json'),
    readJson('rebuild-proposals/141-210/figure-relations.json'),
  ])

  const pages = manifest.pages
  if (!Array.isArray(pages) || pages.length !== manifest.source?.pageCount) throw new Error('页级清单不完整')
  const pageByNumber = new Map(pages.map(page => [page.pageNumber, page]))
  const oldSourceBlocks = new Map(oldPackage.sourceCatalog.sourceBlocks.map(block => [block.sourceBlockRef, block]))
  const lessons = oldPackage.structure.chapters.flatMap(chapter => chapter.lessons.map(lesson => ({ ...lesson, chapterRef: chapter.chapterRef, chapterTitle: chapter.title })))
  const lessonByRef = new Map(lessons.map(lesson => [lesson.lessonRef, lesson]))
  const lessonsByPage = new Map()
  const lessonByCode = new Map()
  for (const lesson of lessons) {
    lessonByCode.set(lesson.sectionCode, lesson.lessonRef)
    for (const ref of lesson.sourcePageRefs) {
      const pageNumber = Number(String(ref).slice(-3))
      lessonsByPage.set(pageNumber, [...(lessonsByPage.get(pageNumber) || []), lesson.lessonRef])
    }
  }

  const resolveLesson = ({ pageNumber, sectionPath, priorSourceBlockRef }) => {
    const prior = priorSourceBlockRef && oldSourceBlocks.get(priorSourceBlockRef)
    if (prior?.lessonRef && lessonByRef.has(prior.lessonRef)) return prior.lessonRef
    const code = sectionCodeFromPath(sectionPath)
    if (code && lessonByCode.has(code)) return lessonByCode.get(code)
    const joined = asArray(sectionPath).join(' / ')
    const chapter = chapterNumber(joined)
    if (chapter) {
      if (joined.includes('回顾与思考')) {
        const match = lessons.find(lesson => lesson.sectionCode.startsWith(`${chapter}-`) && lesson.title === '回顾与思考')
        if (match) return match.lessonRef
      }
      if (joined.includes('复习题')) {
        const match = lessons.find(lesson => lesson.sectionCode.startsWith(`${chapter}-`) && lesson.title.includes('复习题'))
        if (match) return match.lessonRef
      }
    }
    const candidates = lessonsByPage.get(pageNumber) || []
    return candidates.length === 1 ? candidates[0] : undefined
  }

  const finalBlocks = []
  const blockRefByProposalRef = new Map()
  const unassignedBlocks = []
  const registerBlock = ({ proposalRef, aliases = [], pageNumber, sectionPath, priorSourceBlockRef, category, originalText, start, end }) => {
    const page = pageByNumber.get(pageNumber)
    if (!page || !cleanText(originalText)) throw new Error(`可信提案正文为空：${proposalRef}`)
    exactSlice(page, start, end, originalText, proposalRef)
    const lessonRef = resolveLesson({ pageNumber, sectionPath, priorSourceBlockRef })
    if (!lessonRef) {
      unassignedBlocks.push({ proposalRef, physicalPageNumber: pageNumber, reason: '目录边界未能独立归属，保留为原页 sourceOnly' })
      return
    }
    const sourceBlockRef = `source:visual:${proposalRef}`.slice(0, 200)
    finalBlocks.push({
      sourceBlockRef, lessonRef, physicalPageNumbers: [pageNumber], sourcePageRefs: [pageRef(pageNumber)],
      category: sourceRole(category), originalText, figureRefs: [],
    })
    for (const alias of [proposalRef, ...aliases].filter(Boolean)) {
      if (!blockRefByProposalRef.has(alias)) blockRefByProposalRef.set(alias, sourceBlockRef)
    }
  }

  for (const block of firstBlocks.trustedBlocks) registerBlock({
    proposalRef: block.proposalBlockRef, aliases: [block.priorSourceBlockRef], pageNumber: block.physicalPageNumber,
    priorSourceBlockRef: block.priorSourceBlockRef, category: sourceRole(block.category, 'explanation'), originalText: block.originalText,
    start: block.canonicalSpan?.start, end: block.canonicalSpan?.end,
  })
  for (const block of secondBlocks.blocks) registerBlock({
    proposalRef: block.blockId, pageNumber: block.pageNumber, sectionPath: block.sectionPath, category: categoryForP2(block.role), originalText: block.originalText,
    start: block.canonicalTextRange?.start, end: block.canonicalTextRange?.endExclusive,
  })
  for (const page of thirdBlocks.pages) for (const block of page.blocks) registerBlock({
    proposalRef: block.id, pageNumber: page.pageNumber, sectionPath: block.sectionPath, category: categoryForP3(block.kind), originalText: block.originalText,
    start: block.startIndex, end: block.endIndex,
  })

  const sourceBlockByRef = new Map(finalBlocks.map(block => [block.sourceBlockRef, block]))
  const sourceBlocksByPage = new Map()
  for (const block of finalBlocks) {
    const pageNumber = block.physicalPageNumbers[0]
    sourceBlocksByPage.set(pageNumber, [...(sourceBlocksByPage.get(pageNumber) || []), block])
  }

  const figures = []
  const figureAliases = new Map()
  const attachFigure = ({ proposalRef, aliases = [], pageNumber, blockIds }) => {
    const blockRefs = asArray(blockIds).map(id => blockRefByProposalRef.get(id)).filter(Boolean)
    if (!blockRefs.length) return undefined
    const figureRef = `figure:visual:${proposalRef}`.slice(0, 200)
    figures.push({ figureRef, physicalPageNumber: pageNumber })
    for (const alias of [proposalRef, ...aliases].filter(Boolean)) {
      if (!figureAliases.has(alias)) figureAliases.set(alias, figureRef)
    }
    for (const blockRef of blockRefs) {
      const block = sourceBlockByRef.get(blockRef)
      if (block && !block.figureRefs.includes(figureRef)) block.figureRefs.push(figureRef)
    }
    return figureRef
  }
  for (const figure of firstFigures.figures) attachFigure({
    proposalRef: figure.figureProposalRef, aliases: [figure.finalReviewedFigureId], pageNumber: figure.physicalPageNumber, blockIds: figure.contextBlockRefs,
  })
  for (const figure of secondFigures.items) attachFigure({
    proposalRef: `071-140:${figure.pageNumber}:${figure.figureId}`, pageNumber: figure.pageNumber, blockIds: figure.sourceBlockIds,
  })
  for (const figure of thirdFigures.figures) attachFigure({
    proposalRef: `141-210:${figure.sourceFigureId}`, aliases: [figure.sourceFigureId], pageNumber: figure.sourcePageNumber, blockIds: figure.relatedBlockIds,
  })

  const blocksByLesson = new Map()
  for (const block of finalBlocks) blocksByLesson.set(block.lessonRef, [...(blocksByLesson.get(block.lessonRef) || []), block])
  const genericKnowledgePointRef = new Map()
  const knowledgePointsByLesson = new Map()
  for (const lesson of lessons) {
    const blocks = blocksByLesson.get(lesson.lessonRef) || []
    if (!blocks.length) continue
    const knowledgePointRef = `knowledge-point:${lesson.lessonRef}:source-material`
    genericKnowledgePointRef.set(lesson.lessonRef, knowledgePointRef)
    knowledgePointsByLesson.set(lesson.lessonRef, [{
      knowledgePointRef, lessonRef: lesson.lessonRef, name: `${lesson.title}（教材材料待知识点归纳）`,
      textbookDefinition: blocks[0].originalText, sourceBlockRefs: blocks.map(block => block.sourceBlockRef),
      figureRefs: [...new Set(blocks.flatMap(block => block.figureRefs))],
      sourceGroundingState: 'lesson_source_checked_semantic_mapping_pending', reviewState: 'pending',
      aiExplanation: {
        label: 'AI整理', reviewState: 'pending_human_review',
        learningGoal: '先依据已核对的教材原文、图形和题目完成本节知识点边界核对。',
        article: '本节原文已经逐页来源校验。知识点拆分、图题语义关系和教学解释仍待独立复核；当前不能作为自动评分或题目自动归类依据。',
        provenance: '逐页视觉阅读后的 canonical 原文切片；未使用 OCR、未生成原书答案。',
      },
    }])
  }

  const cards = []
  const skippedCards = []
  const addCard = ({ questionRef, pageNumber, sourceProposalRefs, originalText, stem, subquestions, options, figureProposalRefs = [] }) => {
    const page = pageByNumber.get(pageNumber)
    const questionText = cleanText(originalText)
    const questionStem = cleanText(stem) || questionText
    if (!page || !questionText || !questionStem || !page.text.includes(questionText) || !page.text.includes(questionStem)) {
      skippedCards.push({ questionRef, physicalPageNumber: pageNumber, reason: '题干不是同页 canonical 原文' }); return
    }
    let blockRefs = asArray(sourceProposalRefs).map(ref => blockRefByProposalRef.get(ref)).filter(Boolean)
    if (!blockRefs.length) blockRefs = (sourceBlocksByPage.get(pageNumber) || []).filter(block => block.originalText.includes(questionText)).map(block => block.sourceBlockRef)
    blockRefs = [...new Set(blockRefs)]
    if (!blockRefs.length) {
      skippedCards.push({ questionRef, physicalPageNumber: pageNumber, reason: '题干没有可信原文块关系' }); return
    }
    const lessonRefs = [...new Set(blockRefs.map(ref => sourceBlockByRef.get(ref)?.lessonRef).filter(Boolean))]
    if (lessonRefs.length !== 1 || !genericKnowledgePointRef.has(lessonRefs[0])) {
      skippedCards.push({ questionRef, physicalPageNumber: pageNumber, reason: '题干跨越或缺少可确定的小节归属' }); return
    }
    const parts = cardParts(subquestions, questionRef)
    const choices = cardOptions(options)
    if (![...parts.map(part => part.text), ...choices.map(option => option.text)].every(text => page.text.includes(text))) {
      skippedCards.push({ questionRef, physicalPageNumber: pageNumber, reason: '子问或选项不是同页 canonical 原文' }); return
    }
    const boundText = blockRefs.map(ref => sourceBlockByRef.get(ref)?.originalText || '').join('\n')
    if (![questionStem, ...parts.map(part => part.text), ...choices.map(option => option.text)].every(text => boundText.includes(text))) {
      skippedCards.push({ questionRef, physicalPageNumber: pageNumber, reason: '题干、子问或选项缺少绑定原文块关系' }); return
    }
    const figureRefs = [...new Set(asArray(figureProposalRefs).map(ref => figureAliases.get(ref)).filter(Boolean))]
    cards.push({
      questionRef, lessonRef: lessonRefs[0],
      display: { sequenceLabel: basename(questionRef).slice(-120), sourceColumn: '教材题目', stem: questionStem, parts, options: choices, figureRefs },
      classification: { kind: 'source_question', questionType: 'unclassified', originalQuestion: true },
      interaction: { answerMode: 'text', requiresFigure: figureRefs.length > 0, allowAiCoachFollowUp: false, allowWrongBookAttempt: false },
      bindings: {
        sourceBlockRefs: blockRefs, sourcePageRefs: [pageRef(pageNumber)], knowledgePointRefs: [genericKnowledgePointRef.get(lessonRefs[0])], figureRefs,
        knowledgePointBindingState: 'needs_review',
      },
      availability: 'source_ready_knowledge_point_pending_review',
      scoring: { mode: 'unscored', originalAnswerState: 'not_recorded', answerKey: null, sourceSolutionBlockRefs: [], aiAnswerState: 'not_generated' },
    })
  }
  firstCards.trustedCards.forEach((card, index) => addCard({
    questionRef: `question:001-070:${card.physicalPageNumber}:${card.questionRef}:${index + 1}`, pageNumber: card.physicalPageNumber, sourceProposalRefs: card.sourceBlockRefs,
    originalText: card.originalText, stem: card.originalText, subquestions: card.subquestions, options: card.options, figureProposalRefs: card.figureRefs,
  }))
  secondCards.cards.forEach((card, index) => addCard({
    questionRef: `question:071-140:${card.pageNumber}:${card.cardId}:${index + 1}`, pageNumber: card.pageNumber, sourceProposalRefs: [card.sourceBlockId],
    originalText: card.originalText, stem: card.stemText, subquestions: card.subquestions, options: card.options,
    figureProposalRefs: secondFigures.items.filter(figure => asArray(figure.linkedQuestionCardIds).includes(card.cardId)).map(figure => `071-140:${figure.pageNumber}:${figure.figureId}`),
  }))
  thirdCards.cards.forEach((card, index) => addCard({
    questionRef: `question:141-210:${card.pageNumber}:${card.id}:${index + 1}`, pageNumber: card.pageNumber, sourceProposalRefs: card.sourceBlockIds,
    originalText: card.questionText, stem: card.stem, subquestions: card.subquestions, options: card.options,
    figureProposalRefs: thirdFigures.figures.filter(figure => asArray(figure.relatedBlockIds).some(id => asArray(card.sourceBlockIds).includes(id))).map(figure => figure.sourceFigureId),
  }))

  const cardsByLesson = new Map()
  for (const card of cards) cardsByLesson.set(card.lessonRef, [...(cardsByLesson.get(card.lessonRef) || []), card])
  const chapters = oldPackage.structure.chapters.map(chapter => ({
    chapterRef: chapter.chapterRef, title: chapter.title,
    lessons: chapter.lessons.map(lesson => {
      const lessonBlocks = blocksByLesson.get(lesson.lessonRef) || []
      const lessonCards = cardsByLesson.get(lesson.lessonRef) || []
      return {
        lessonRef: lesson.lessonRef, sectionCode: lesson.sectionCode, title: lesson.title, sourcePageRefs: lesson.sourcePageRefs,
        sourceReviewState: 'source_checked', originalTextbookContent: { allSourceBlockRefs: lessonBlocks.map(block => block.sourceBlockRef) },
        knowledgePoints: knowledgePointsByLesson.get(lesson.lessonRef) || [],
        thinkingAndExercises: {
          questionRefs: lessonCards.map(card => card.questionRef), exerciseBlockRefs: lessonBlocks.filter(block => block.category === 'exercise').map(block => block.sourceBlockRef),
          sourceQuestionCount: lessonCards.length,
        },
      }
    }),
  }))

  const textbook = {
    schemaVersion: 'xiangyang.textbook-knowledge-package/v2', packageScope: 'local_structured_candidate_only',
    generatedAt: new Date().toISOString(),
    textbook: { textbookRef: oldPackage.textbook.textbookRef, sourceSha256: manifest.source.sha256, physicalPageCount: manifest.source.pageCount, sourceReview: { allPhysicalPagesVisuallyReviewed: true } },
    structure: { chapters },
    sourceCatalog: {
      sourcePages: pages.map(page => ({ sourcePageRef: pageRef(page.pageNumber), physicalPageNumber: page.pageNumber, originalText: page.text })),
      sourceBlocks: finalBlocks, figures,
    },
    contracts: {
      aiCoach: { questionCardRule: '题卡保留为逐页来源校验后的候选；知识点语义映射、答案和学生调用资格完成独立复核前不得自动调用。' },
      wrongBook: { textbookQuestionImmutable: true, noGeneratedAnswerKey: true },
    },
    limits: { humanApproval: false, runtimeImported: false, embeddingsGenerated: false, studentAiCoachValidated: false, productionEnabled: false },
  }
  const questionPackage = {
    schemaVersion: 'xiangyang.textbook-question-cards/v2', packageRef: textbook.textbook.textbookRef, sourceSha256: manifest.source.sha256,
    generatedAt: textbook.generatedAt, cards,
  }
  const importManifest = { ...manifest, outline: outlineFromChapters(chapters) }
  const report = {
    schemaVersion: 'xiangyang.grade7-math.visual-rag-build-report/v1', generatedAt: textbook.generatedAt,
    source: { sha256: manifest.source.sha256, physicalPages: manifest.source.pageCount, manifestPath: `${OUTPUT_DIR}/import-manifest.json` },
    counts: {
      sourcePages: textbook.sourceCatalog.sourcePages.length, sourceBlocks: finalBlocks.length, figures: figures.length, lessons: lessons.length,
      candidateKnowledgePoints: [...knowledgePointsByLesson.values()].flat().length, questionCards: cards.length,
      unassignedBlocks: unassignedBlocks.length, skippedCards: skippedCards.length,
    },
    guarantees: [
      '每个导出原文块均校验为所在 physical page 的连续 canonical 原文切片。',
      '每张导出题卡的题干、子问和选项均校验为同页 canonical 原文。',
      '题卡没有答案、评分或学生 AI 教练调用资格；AI 知识点记录不进入 RAG。',
      '无独立目录归属的可信文本保留在原页 sourceOnly，不强行挂到知识点。',
    ],
    unassignedBlocks, skippedCards,
    output: { directory: OUTPUT_DIR, bookPackage: 'book-package.v2.json', questionCards: 'question-cards.v2.json', manifest: 'import-manifest.json' },
  }
  await mkdir(output, { recursive: false })
  await Promise.all([
    writeJson(join(output, 'book-package.v2.json'), textbook),
    writeJson(join(output, 'question-cards.v2.json'), questionPackage),
    writeJson(join(output, 'import-manifest.json'), importManifest),
    writeJson(join(output, 'verification-report.json'), report),
    writeFile(join(output, 'README.md'), [
      '# 七上数学视觉重读结构包', '',
      '本包只来自逐页视觉阅读后的 canonical 原文切片；未使用 OCR。',
      '导入前由服务端再次校验每个原文块、题卡和图形关系。',
      '知识点、图题语义关联和答案仍为待独立复核状态，不能当作学生可调用题库。', '',
      `来源 SHA-256：${manifest.source.sha256}`, '',
    ].join('\n'), 'utf8'),
  ])
  process.stdout.write(`${JSON.stringify({ output, ...report.counts, packageSha256: hash(await readFile(join(output, 'book-package.v2.json'))), questionCardsSha256: hash(await readFile(join(output, 'question-cards.v2.json'))) })}\n`)
}

main().catch(error => {
  process.stderr.write(`${error instanceof Error ? error.stack || error.message : String(error)}\n`)
  process.exitCode = 1
})

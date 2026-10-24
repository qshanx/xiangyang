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
const OUTPUT_DIR = 'structured-rag-v17-visual-source-checked'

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
function compactText(value) { return String(value || '').replace(/\s+/g, '') }
function figureTokens(value) {
  return [...String(value || '').matchAll(/图\s*\d+\s*[-－–—]\s*\d+/g)]
    .map(match => compactText(match[0]).replace(/[－–—]/g, '-'))
}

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
    const supportsPage = lessonRef => lessonByRef.get(lessonRef)?.sourcePageRefs.includes(pageRef(pageNumber))
    if (prior?.lessonRef && lessonByRef.has(prior.lessonRef) && supportsPage(prior.lessonRef)) return prior.lessonRef
    const code = sectionCodeFromPath(sectionPath)
    if (code && lessonByCode.has(code) && supportsPage(lessonByCode.get(code))) return lessonByCode.get(code)
    const joined = asArray(sectionPath).join(' / ')
    const chapter = chapterNumber(joined)
    if (chapter) {
      if (joined.includes('回顾与思考')) {
        const match = lessons.find(lesson => lesson.sectionCode.startsWith(`${chapter}-`) && lesson.title === '回顾与思考')
        if (match && supportsPage(match.lessonRef)) return match.lessonRef
      }
      if (joined.includes('复习题')) {
        const match = lessons.find(lesson => lesson.sectionCode.startsWith(`${chapter}-`) && lesson.title.includes('复习题'))
        if (match && supportsPage(match.lessonRef)) return match.lessonRef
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
  const figureTokensByRef = new Map()
  const figureByRef = new Map()
  const attachFigure = ({ proposalRef, aliases = [], pageNumber, blockIds }) => {
    const blockRefs = asArray(blockIds).map(id => blockRefByProposalRef.get(id)).filter(Boolean)
    if (!blockRefs.length) return undefined
    const figureRef = `figure:visual:${proposalRef}`.slice(0, 200)
    const identifiers = [proposalRef, ...aliases].filter(Boolean)
    const printedFigureTokens = [...new Set(identifiers.flatMap(figureTokens))]
    const figure = { figureRef, physicalPageNumber: pageNumber, ...(printedFigureTokens.length ? { printedFigureTokens } : {}) }
    figures.push(figure)
    figureByRef.set(figureRef, figure)
    figureTokensByRef.set(figureRef, printedFigureTokens)
    for (const alias of identifiers) {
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
  const oldBlocksByRef = new Map(oldPackage.sourceCatalog.sourceBlocks.map(block => [block.sourceBlockRef, block]))
  const sourceRefsByOldBlockRef = new Map()
  for (const oldBlock of oldPackage.sourceCatalog.sourceBlocks) {
    const oldText = compactText(oldBlock.originalText)
    if (oldText.length < 8) continue
    const matches = (blocksByLesson.get(oldBlock.lessonRef) || []).filter(block => {
      const candidate = compactText(block.originalText)
      return candidate === oldText || (candidate.length >= 12 && oldText.includes(candidate)) || (oldText.length >= 12 && candidate.includes(oldText))
    }).map(block => block.sourceBlockRef)
    if (matches.length) sourceRefsByOldBlockRef.set(oldBlock.sourceBlockRef, matches)
  }
  const characterBigrams = value => {
    const text = compactText(value)
    const grams = new Set()
    for (let index = 0; index + 1 < text.length; index += 1) grams.add(text.slice(index, index + 2))
    return grams
  }
  const sourceMatchScore = (needle, haystack) => {
    const left = characterBigrams(needle)
    const right = characterBigrams(haystack)
    let shared = 0
    for (const gram of left) if (right.has(gram)) shared += 1
    return shared / Math.max(1, Math.min(left.size, right.size))
  }
  const sourceMappingCounts = { direct: 0, semanticMappingPending: 0 }
  const knowledgePointsByLesson = new Map()
  for (const lesson of lessons) {
    const blocks = blocksByLesson.get(lesson.lessonRef) || []
    if (!blocks.length) continue
    const oldLesson = oldPackage.structure.chapters.flatMap(chapter => chapter.lessons).find(item => item.lessonRef === lesson.lessonRef)
    const points = []
    for (const point of oldLesson?.knowledgePoints || []) {
      const directlyMappedRefs = [...new Set(point.sourceBlockRefs.flatMap(ref => sourceRefsByOldBlockRef.get(ref) || []))]
      const rankedBlocks = [...blocks].sort((left, right) => {
        const rightScore = sourceMatchScore(`${point.name}\n${point.textbookDefinition}\n${point.aiExplanation.article}`, right.originalText)
        const leftScore = sourceMatchScore(`${point.name}\n${point.textbookDefinition}\n${point.aiExplanation.article}`, left.originalText)
        return rightScore - leftScore || right.originalText.length - left.originalText.length
      })
      const sourceBlockRefs = directlyMappedRefs.length
        ? directlyMappedRefs
        : rankedBlocks.slice(0, Math.min(3, rankedBlocks.length)).map(block => block.sourceBlockRef)
      if (!sourceBlockRefs.length) throw new Error(`知识点缺少可信教材依据：${point.knowledgePointRef}`)
      const sourceGroundingState = directlyMappedRefs.length
        ? 'source_checked'
        : 'lesson_source_checked_semantic_mapping_pending'
      sourceMappingCounts[directlyMappedRefs.length ? 'direct' : 'semanticMappingPending'] += 1
      const sourceBlocks = sourceBlockRefs.map(ref => sourceBlockByRef.get(ref))
      const definitionBlock = sourceBlocks.slice().sort((left, right) => {
        const rightScore = sourceMatchScore(point.textbookDefinition, right.originalText)
        const leftScore = sourceMatchScore(point.textbookDefinition, left.originalText)
        return rightScore - leftScore || left.originalText.length - right.originalText.length
      })[0]
      points.push({
        knowledgePointRef: point.knowledgePointRef, lessonRef: lesson.lessonRef, name: point.name,
        // Keep the source-facing field verbatim and local to one current,
        // visually checked source block.  The teaching explanation remains a
        // separate AI-authored field below.
        textbookDefinition: definitionBlock.originalText,
        sourceBlockRefs,
        figureRefs: [...new Set(sourceBlocks.flatMap(block => block.figureRefs))],
        sourceGroundingState, reviewState: 'pending',
        aiExplanation: {
          label: 'AI整理', reviewState: 'pending_human_review',
          learningGoal: point.aiExplanation.learningGoal,
          article: point.aiExplanation.article,
          provenance: sourceGroundingState === 'source_checked'
            ? '逐页视觉阅读后的 canonical 原文切片；AI 整理只基于关联教材块，未使用 OCR、未生成原书答案。'
            : '课时原页已逐页核对；当前 AI 知识点与具体教材块的语义关系仍待人工复核，未进入候选 RAG。',
        },
      })
    }
    knowledgePointsByLesson.set(lesson.lessonRef, points)
  }
  const cards = []
  const skippedCards = []
  const questionKnowledgePointMapping = { sourceOverlap: 0, lessonModuleOnly: 0 }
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
    if (lessonRefs.length !== 1) {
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
    const declaredFigureRefs = asArray(figureProposalRefs).map(ref => figureAliases.get(ref)).filter(Boolean)
    const questionFigureTokens = new Set([questionText, questionStem, ...parts.map(part => part.text), ...choices.map(option => option.text)].flatMap(figureTokens))
    // Do not attach every page figure to a question merely because its source
    // block is broad.  Only infer a figure when the question itself names the
    // printed figure number; otherwise an unlinked image remains a review item.
    // A visual reader's block-to-figure relation is exact but some legacy
    // proposals omitted the printed figure number.  We may restore that label
    // only when the question names exactly one figure and exactly one figure
    // is related to all its bound source blocks; broad or multi-figure blocks
    // stay unattached for reviewer follow-up.
    const relatedFigureRefs = [...new Set(blockRefs.flatMap(ref => sourceBlockByRef.get(ref)?.figureRefs || []))]
    const candidateFigureRefs = [...new Set([...declaredFigureRefs.filter(ref => relatedFigureRefs.includes(ref)), ...relatedFigureRefs])]
    const namedFigureRefs = candidateFigureRefs.filter(ref => (figureTokensByRef.get(ref) || []).some(token => questionFigureTokens.has(token)))
    if (namedFigureRefs.length === 0 && questionFigureTokens.size === 1 && candidateFigureRefs.length === 1) {
      const figureRef = candidateFigureRefs[0]
      const token = [...questionFigureTokens][0]
      const knownTokens = figureTokensByRef.get(figureRef) || []
      if (knownTokens.length === 0) {
        figureTokensByRef.set(figureRef, [token])
        figureByRef.get(figureRef).printedFigureTokens = [token]
      }
    }
    const figureRefs = candidateFigureRefs.filter(ref => (figureTokensByRef.get(ref) || []).some(token => questionFigureTokens.has(token)))
    const lessonPoints = knowledgePointsByLesson.get(lessonRefs[0]) || []
    const prompt = [questionStem, ...parts.map(part => part.text), ...choices.map(option => option.text)].join('\n')
    // Only a direct shared textbook block proves a question-to-point link.
    // A same-lesson semantic resemblance stays available through moduleRef for
    // a reviewer, but must not be persisted as a factual point relation.
    const overlaps = lessonPoints.filter(point => point.sourceGroundingState === 'source_checked' && point.sourceBlockRefs.some(ref => blockRefs.includes(ref)))
    const knowledgePoint = overlaps.slice().sort((left, right) => {
      const rightScore = sourceMatchScore(`${right.name}\n${right.textbookDefinition}\n${right.aiExplanation.article}`, prompt)
      const leftScore = sourceMatchScore(`${left.name}\n${left.textbookDefinition}\n${left.aiExplanation.article}`, prompt)
      return rightScore - leftScore || left.name.localeCompare(right.name, 'zh-CN')
    })[0]
    if (knowledgePoint) questionKnowledgePointMapping.sourceOverlap += 1
    else questionKnowledgePointMapping.lessonModuleOnly += 1
    cards.push({
      questionRef, lessonRef: lessonRefs[0],
      display: { sequenceLabel: basename(questionRef).slice(-120), sourceColumn: '教材题目', stem: questionStem, parts, options: choices, figureRefs },
      classification: { kind: 'source_question', questionType: 'unclassified', originalQuestion: true },
      interaction: { answerMode: 'text', requiresFigure: figureRefs.length > 0, allowAiCoachFollowUp: false, allowWrongBookAttempt: false },
      bindings: {
        moduleRef: lessonRefs[0], sourceBlockRefs: blockRefs, sourcePageRefs: [pageRef(pageNumber)], knowledgePointRefs: knowledgePoint ? [knowledgePoint.knowledgePointRef] : [], figureRefs,
        knowledgePointBindingState: knowledgePoint ? 'source_checked' : 'needs_review',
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
  const lessonPageReconciliations = []
  const chapters = oldPackage.structure.chapters.map(chapter => ({
    chapterRef: chapter.chapterRef, title: chapter.title,
    lessons: chapter.lessons.map(lesson => {
      const lessonBlocks = blocksByLesson.get(lesson.lessonRef) || []
      const lessonCards = cardsByLesson.get(lesson.lessonRef) || []
      const declaredPageRefs = new Set(lesson.sourcePageRefs)
      // The visual proposal's exact block-to-lesson relation is stronger than
      // an older lesson page range. Retain declared pages and add only a page
      // that contains a reviewed block assigned to this same lesson.
      const sourcePageRefs = [...new Set([
        ...lesson.sourcePageRefs,
        ...lessonBlocks.map(block => block.sourcePageRefs[0]),
      ])].sort((left, right) => Number(left.slice(-3)) - Number(right.slice(-3)))
      const addedSourcePageRefs = sourcePageRefs.filter(ref => !declaredPageRefs.has(ref))
      if (addedSourcePageRefs.length) lessonPageReconciliations.push({
        lessonRef: lesson.lessonRef,
        sectionCode: lesson.sectionCode,
        title: lesson.title,
        addedSourcePageRefs,
        reason: '该页已有逐页视觉核验的本课正文块，补齐旧目录页集。',
      })
      return {
        lessonRef: lesson.lessonRef, sectionCode: lesson.sectionCode, title: lesson.title, sourcePageRefs,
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
      lessonPageReconciliations: lessonPageReconciliations.length,
    },
    guarantees: [
      '每个导出原文块均校验为所在 physical page 的连续 canonical 原文切片。',
      '每张导出题卡的题干、子问和选项均校验为同页 canonical 原文。',
      '题卡没有答案或评分；每题以原课时为模块，只有直接教材块关系的知识点进入候选 RAG，学生发布仍需独立复核。',
      '无独立目录归属的可信文本保留在原页 sourceOnly，不强行挂到知识点。',
    ],
    unassignedBlocks, skippedCards, lessonPageReconciliations, sourceMappingCounts, questionKnowledgePointMapping,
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
      '知识点已有逐页教材依据和 AI 整理说明，进入候选 RAG；题卡没有答案或自动评分，学生发布仍待独立复核。', '',
      `来源 SHA-256：${manifest.source.sha256}`, '',
    ].join('\n'), 'utf8'),
  ])
  process.stdout.write(`${JSON.stringify({ output, ...report.counts, packageSha256: hash(await readFile(join(output, 'book-package.v2.json'))), questionCardsSha256: hash(await readFile(join(output, 'question-cards.v2.json'))) })}\n`)
}

main().catch(error => {
  process.stderr.write(`${error instanceof Error ? error.stack || error.message : String(error)}\n`)
  process.exitCode = 1
})

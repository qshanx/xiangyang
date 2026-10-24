import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import type { OutlineEntry } from '../outline/outline.service'
import type { ParsedDocumentContentCandidate } from './document-version-artifact-compiler'

type SourceIdentity = { sha256: string; pageCount: number }
type SourcePage = { sourcePageRef: string; physicalPageNumber: number; originalText: string }
type SourceBlock = {
  sourceBlockRef: string
  lessonRef: string
  physicalPageNumbers: number[]
  sourcePageRefs: string[]
  category: string
  sourceColumn?: string
  originalText: string
  figureRefs?: string[]
}
type Figure = { figureRef: string; physicalPageNumber: number; printedFigureTokens?: string[]; crop?: { normalizedLTRB?: number[] } }
type KnowledgePoint = {
  knowledgePointRef: string
  lessonRef: string
  name: string
  textbookDefinition: string
  sourceBlockRefs: string[]
  figureRefs: string[]
  /**
   * `source_checked` means the point's semantic source mapping was reviewed.
   * A lesson-level candidate may have trustworthy source text while its
   * finer-grained semantic mapping is still deliberately pending.
   */
  sourceGroundingState: 'source_checked' | 'lesson_source_checked_semantic_mapping_pending'
  aiExplanation: { label: string; article: string; learningGoal: string; reviewState: string; provenance: string }
  reviewState: string
}
type Lesson = {
  lessonRef: string
  sectionCode: string
  title: string
  sourcePageRefs: string[]
  sourceReviewState: string
  originalTextbookContent: { allSourceBlockRefs: string[] }
  knowledgePoints: KnowledgePoint[]
  thinkingAndExercises: { questionRefs: string[]; exerciseBlockRefs: string[]; sourceQuestionCount: number }
}
type QuestionCard = {
  questionRef: string
  lessonRef: string
  display: { sequenceLabel: string; sourceColumn: string; stem: string; parts: Array<{ partRef: string; label?: string; text: string }>; options: Array<{ key: string; text: string }>; figureRefs: string[] }
  classification: { kind: string; questionType: string; originalQuestion: boolean }
  interaction: { answerMode: string; requiresFigure: boolean; allowAiCoachFollowUp: boolean; allowWrongBookAttempt: boolean }
  bindings: { moduleRef: string; sourceBlockRefs: string[]; sourcePageRefs: string[]; knowledgePointRefs: string[]; figureRefs: string[]; knowledgePointBindingState: string }
  availability: 'knowledge_point_ready' | 'source_ready_knowledge_point_pending_review'
  scoring: { mode: string; originalAnswerState: string; answerKey: null; sourceSolutionBlockRefs: string[]; aiAnswerState: string }
}

type LessonModuleRole = 'knowledge' | 'thinking_exchange' | 'worked_example' | 'practice'
type LessonModuleNode = {
  nodeRef: string
  order: number
  kind: 'knowledge_point' | 'source_block' | 'question_card'
  entityRef: string
  sourceBlockRefs: string[]
  figureRefs: string[]
  contentRole?: string
}
type LessonModule = {
  moduleRef: string
  lessonRef: string
  role: LessonModuleRole
  title: string
  order: number
  sourcePageNumbers: number[]
  nodes: LessonModuleNode[]
}

type StructuredPackage = {
  schemaVersion: 'xiangyang.textbook-knowledge-package/v2'
  packageScope: 'local_structured_candidate_only'
  textbook: { textbookRef: string; sourceSha256: string; physicalPageCount: number; sourceReview: { allPhysicalPagesVisuallyReviewed: boolean } }
  structure: { chapters: Array<{ chapterRef: string; title: string; lessons: Lesson[] }> }
  sourceCatalog: { sourcePages: SourcePage[]; sourceBlocks: SourceBlock[]; figures: Figure[] }
  contracts: { aiCoach: { questionCardRule: string }; wrongBook: { textbookQuestionImmutable: boolean; noGeneratedAnswerKey: boolean } }
  limits: { humanApproval: boolean; runtimeImported: boolean; embeddingsGenerated: boolean; studentAiCoachValidated: boolean; productionEnabled: boolean }
}

type QuestionCardPackage = {
  schemaVersion: 'xiangyang.textbook-question-cards/v2'
  packageRef: string
  sourceSha256: string
  cards: QuestionCard[]
}

export type StructuredTextbookPackageV2 = {
  contents: ParsedDocumentContentCandidate[]
  artifactMetadata: Record<string, unknown>
}

const MAX_JSON_BYTES = 16 * 1024 * 1024
const SOURCE_ROLES = new Set(['explanation', 'activity', 'example', 'solution', 'exercise', 'review'])
const LESSON_MODULES: Array<{ role: LessonModuleRole; title: string }> = [
  { role: 'knowledge', title: '知识点' },
  { role: 'thinking_exchange', title: '思考与交流' },
  { role: 'worked_example', title: '例题与解答' },
  { role: 'practice', title: '思考与练习' },
]

function invalid(code: string): never { throw new Error(`STRUCTURED_TEXTBOOK_PACKAGE_${code}`) }
function record(value: unknown, code: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(code)
  return value as Record<string, unknown>
}
function text(value: unknown, code: string, max = 200_000) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) invalid(code)
  return value.trim()
}
function strings(value: unknown, code: string, max = 5_000) {
  if (!Array.isArray(value) || value.length > max || value.some(item => typeof item !== 'string' || !item.trim() || item.length > 240)) invalid(code)
  return [...new Set(value.map(item => item.trim()))]
}
function optionalStrings(value: unknown, code: string, max = 5_000) {
  if (!Array.isArray(value) || value.length > max || value.some(item => typeof item !== 'string' || !item.trim() || item.length > 240)) invalid(code)
  return [...new Set(value.map(item => item.trim()))]
}
function positivePages(value: unknown, code: string, pageCount: number) {
  if (!Array.isArray(value) || value.length === 0 || value.some(page => !Number.isSafeInteger(page) || page < 1 || page > pageCount)) invalid(code)
  return [...new Set(value as number[])].sort((left, right) => left - right)
}
function unique<T>(items: T[], key: (item: T) => string, code: string) {
  const result = new Map<string, T>()
  for (const item of items) {
    const ref = key(item)
    if (result.has(ref)) invalid(code)
    result.set(ref, item)
  }
  return result
}
function hash(raw: Buffer) { return createHash('sha256').update(raw).digest('hex') }
function sameStrings(left: string[], right: string[]) { return left.length === right.length && left.every((value, index) => value === right[index]) }
function samePages(left: number[], right: number[]) { return left.length === right.length && left.every((value, index) => value === right[index]) }
function heading(value: string) { return value.replace(/\s+/g, '').replace(/^\d+[.、．)）-]*/, '') }
function pageRef(pageNumber: number) { return `source-page:${String(pageNumber).padStart(3, '0')}` }
function figureTokens(value: string) {
  return [...value.matchAll(/图\s*\d+\s*[-－–—]\s*\d+/g)].map(match => match[0].replace(/\s+/g, '').replace(/[－–—]/g, '-'))
}

function lessonModules(input: {
  lessons: Lesson[]
  knowledgePoints: KnowledgePoint[]
  cards: QuestionCard[]
  sourceBlocks: SourceBlock[]
  sourcePageNumberByRef: Map<string, number>
}): LessonModule[] {
  const sourceBlockOrder = new Map(input.sourceBlocks.map((block, index) => [block.sourceBlockRef, index]))
  const sourceBlockMap = new Map(input.sourceBlocks.map(block => [block.sourceBlockRef, block]))
  const byLesson = <T extends { lessonRef: string }>(items: T[], lessonRef: string) => items.filter(item => item.lessonRef === lessonRef)
  const bySourceOrder = <T>(items: T[], sourceRefs: (item: T) => string[]) => [...items].sort((left, right) => {
    const earliest = (item: T) => Math.min(...sourceRefs(item).map(ref => sourceBlockOrder.get(ref) ?? Number.MAX_SAFE_INTEGER))
    return earliest(left) - earliest(right)
  })
  const pageNumbers = (lesson: Lesson, nodes: LessonModuleNode[]) => {
    const pages = nodes.flatMap(node => node.sourceBlockRefs.flatMap(ref => sourceBlockMap.get(ref)?.physicalPageNumbers || []))
    if (pages.length) return [...new Set(pages)].sort((left, right) => left - right)
    return lesson.sourcePageRefs.map(ref => input.sourcePageNumberByRef.get(ref)!).sort((left, right) => left - right)
  }
  const sourceNode = (moduleRef: string, order: number, block: SourceBlock): LessonModuleNode => ({
    nodeRef: `${moduleRef}:node:${order}`,
    order,
    kind: 'source_block',
    entityRef: block.sourceBlockRef,
    sourceBlockRefs: [block.sourceBlockRef],
    figureRefs: block.figureRefs || [],
    contentRole: block.category,
  })
  const knowledgeNode = (moduleRef: string, order: number, point: KnowledgePoint): LessonModuleNode => ({
    nodeRef: `${moduleRef}:node:${order}`,
    order,
    kind: 'knowledge_point',
    entityRef: point.knowledgePointRef,
    sourceBlockRefs: point.sourceBlockRefs,
    figureRefs: point.figureRefs,
  })
  const questionNode = (moduleRef: string, order: number, card: QuestionCard): LessonModuleNode => ({
    nodeRef: `${moduleRef}:node:${order}`,
    order,
    kind: 'question_card',
    entityRef: card.questionRef,
    sourceBlockRefs: card.bindings.sourceBlockRefs,
    figureRefs: card.bindings.figureRefs,
  })

  return input.lessons.flatMap(lesson => LESSON_MODULES.map(({ role, title }, index) => {
    const moduleRef = `${lesson.lessonRef}:module:${role}`
    const lessonBlocks = input.sourceBlocks.filter(block => block.lessonRef === lesson.lessonRef)
    const nodes = role === 'knowledge'
      ? byLesson(input.knowledgePoints, lesson.lessonRef).map((point, nodeIndex) => knowledgeNode(moduleRef, nodeIndex + 1, point))
      : role === 'thinking_exchange'
        ? lessonBlocks.filter(block => block.category === 'activity').map((block, nodeIndex) => sourceNode(moduleRef, nodeIndex + 1, block))
        : role === 'worked_example'
          ? lessonBlocks.filter(block => block.category === 'example' || block.category === 'solution').map((block, nodeIndex) => sourceNode(moduleRef, nodeIndex + 1, block))
          : [
              ...lessonBlocks.filter(block => block.category === 'exercise' || block.category === 'review').map(block => ({ kind: 'source' as const, block })),
              ...bySourceOrder(byLesson(input.cards, lesson.lessonRef), card => card.bindings.sourceBlockRefs).map(card => ({ kind: 'card' as const, card })),
            ].sort((left, right) => {
              const leftRef = left.kind === 'source' ? left.block.sourceBlockRef : left.card.bindings.sourceBlockRefs[0]
              const rightRef = right.kind === 'source' ? right.block.sourceBlockRef : right.card.bindings.sourceBlockRefs[0]
              return (sourceBlockOrder.get(leftRef) ?? Number.MAX_SAFE_INTEGER) - (sourceBlockOrder.get(rightRef) ?? Number.MAX_SAFE_INTEGER)
            }).map((entry, nodeIndex) => entry.kind === 'source'
              ? sourceNode(moduleRef, nodeIndex + 1, entry.block)
              : questionNode(moduleRef, nodeIndex + 1, entry.card))
    return { moduleRef, lessonRef: lesson.lessonRef, role, title, order: index + 1, sourcePageNumbers: pageNumbers(lesson, nodes), nodes }
  }))
}

type ReviewedOutline = Pick<OutlineEntry, 'chapterNo' | 'chapterLabel' | 'chapterTitle' | 'pageStart' | 'pageEnd' | 'sections'>

function canonicalLessons(outline: ReviewedOutline[] | undefined, sourcePageCount: number) {
  if (!outline) return undefined
  const chapters = outline.map(chapter => ({
    title: heading(chapter.chapterLabel) === heading(chapter.chapterTitle)
      ? chapter.chapterTitle.trim()
      : `${chapter.chapterLabel} ${chapter.chapterTitle}`.trim(),
    pageStart: chapter.pageStart || 1,
    pageEnd: chapter.pageEnd || sourcePageCount,
    lessons: chapter.sections.map((section, index) => ({
      title: section.sectionTitle,
      sectionCode: section.sectionCode || `${chapter.chapterNo}-${section.sectionNo}`,
      pageStart: section.pageNumber || chapter.pageStart || 1,
      // A printed page can contain the end of one lesson and the heading or
      // opening material of the next.  Boundary pages therefore belong to
      // both adjacent lesson page sets; blocks remain individually anchored
      // to their one physical page.
      pageEnd: chapter.sections[index + 1]?.pageNumber || (chapter.pageEnd || sourcePageCount),
    })),
  }))
  if (chapters.some(chapter => chapter.pageStart < 1 || chapter.pageEnd < chapter.pageStart || chapter.pageEnd > sourcePageCount || chapter.lessons.length === 0)) invalid('REVIEWED_OUTLINE')
  return chapters
}

async function json(path: string, code: string) {
  let raw: Buffer
  try { raw = await readFile(path) } catch { invalid(code) }
  if (raw.length > MAX_JSON_BYTES) invalid(code)
  try { return { raw, value: JSON.parse(raw.toString('utf8')) } } catch { invalid(code) }
}

function normalizePackage(value: unknown, source: SourceIdentity, pageTexts: string[], reviewedOutline?: ReviewedOutline[]): { pkg: StructuredPackage; lessons: Lesson[]; knowledgePoints: KnowledgePoint[]; sourceBlocks: SourceBlock[]; figures: Map<string, Figure>; sourcePages: SourcePage[] } {
  const pkg = record(value, 'BOOK_OBJECT') as unknown as StructuredPackage
  if (pkg.schemaVersion !== 'xiangyang.textbook-knowledge-package/v2' || pkg.packageScope !== 'local_structured_candidate_only') invalid('BOOK_SCHEMA')
  if (!pkg.textbook || pkg.textbook.sourceSha256 !== source.sha256 || pkg.textbook.physicalPageCount !== source.pageCount || !pkg.textbook.sourceReview?.allPhysicalPagesVisuallyReviewed) invalid('BOOK_SOURCE')
  text(pkg.textbook.textbookRef, 'BOOK_REF', 180)
  if (pkg.limits?.humanApproval !== false || pkg.limits?.runtimeImported !== false || pkg.limits?.embeddingsGenerated !== false || pkg.limits?.studentAiCoachValidated !== false || pkg.limits?.productionEnabled !== false) invalid('BOOK_LIMITS')
  if (pkg.contracts?.wrongBook?.textbookQuestionImmutable !== true || pkg.contracts?.wrongBook?.noGeneratedAnswerKey !== true || !text(pkg.contracts?.aiCoach?.questionCardRule, 'BOOK_CONTRACT', 1_000)) invalid('BOOK_CONTRACT')

  if (!Array.isArray(pkg.sourceCatalog?.sourcePages) || pkg.sourceCatalog.sourcePages.length !== source.pageCount) invalid('SOURCE_PAGES')
  const sourcePages = pkg.sourceCatalog.sourcePages.map((page, index) => {
    const row = record(page, 'SOURCE_PAGE') as unknown as SourcePage
    if (row.physicalPageNumber !== index + 1 || row.sourcePageRef !== `source-page:${String(index + 1).padStart(3, '0')}` || row.originalText !== pageTexts[index]) invalid('SOURCE_PAGE')
    return row
  })
  const sourcePageNumberByRef = new Map(sourcePages.map(page => [page.sourcePageRef, page.physicalPageNumber]))

  if (!Array.isArray(pkg.sourceCatalog?.figures)) invalid('FIGURES')
  const figures = unique(pkg.sourceCatalog.figures.map(item => {
    const figure = record(item, 'FIGURE') as unknown as Figure
    text(figure.figureRef, 'FIGURE_REF', 200)
    if (!Number.isSafeInteger(figure.physicalPageNumber) || figure.physicalPageNumber < 1 || figure.physicalPageNumber > source.pageCount) invalid('FIGURE_PAGE')
    if (figure.crop?.normalizedLTRB && (!Array.isArray(figure.crop.normalizedLTRB) || figure.crop.normalizedLTRB.length !== 4 || figure.crop.normalizedLTRB.some(value => typeof value !== 'number' || value < 0 || value > 1))) invalid('FIGURE_CROP')
    const printedFigureTokens = optionalStrings(figure.printedFigureTokens || [], 'FIGURE_TOKENS', 30)
    if (printedFigureTokens.some(token => figureTokens(token).length !== 1)) invalid('FIGURE_TOKEN')
    return { ...figure, printedFigureTokens }
  }), figure => figure.figureRef, 'FIGURE_DUPLICATE')

  if (!Array.isArray(pkg.sourceCatalog?.sourceBlocks) || pkg.sourceCatalog.sourceBlocks.length === 0) invalid('SOURCE_BLOCKS')
  const sourceBlocks = pkg.sourceCatalog.sourceBlocks.map(item => {
    const block = record(item, 'SOURCE_BLOCK') as unknown as SourceBlock
    text(block.sourceBlockRef, 'SOURCE_BLOCK_REF', 200); text(block.lessonRef, 'SOURCE_BLOCK_LESSON', 160); text(block.originalText, 'SOURCE_BLOCK_TEXT')
    const physicalPageNumbers = positivePages(block.physicalPageNumbers, 'SOURCE_BLOCK_PAGES', source.pageCount)
    const sourcePageRefs = strings(block.sourcePageRefs, 'SOURCE_BLOCK_PAGE_REFS')
    // A source block is the smallest auditable RAG unit.  Splitting a
    // cross-page paragraph at ingestion keeps its primary page unambiguous;
    // the page reader retains the unsplit original page text separately.
    if (physicalPageNumbers.length !== 1 || sourcePageRefs.length !== 1) invalid('SOURCE_BLOCK_SINGLE_PAGE')
    const referencedPhysicalPages = sourcePageRefs.map(ref => {
      const page = sourcePageNumberByRef.get(ref)
      if (page === undefined) invalid('SOURCE_BLOCK_PAGE_REF')
      return page
    }).sort((left, right) => left - right)
    if (!samePages(physicalPageNumbers, referencedPhysicalPages)) invalid('SOURCE_BLOCK_PAGE_LINK')
    const sourceText = sourcePageRefs.map(ref => sourcePages[sourcePageNumberByRef.get(ref)! - 1].originalText).join('\n')
    if (!sourceText.includes(block.originalText)) invalid('SOURCE_BLOCK_TEXT_LINK')
    if (!SOURCE_ROLES.has(block.category)) invalid('SOURCE_BLOCK_ROLE')
    optionalStrings(block.figureRefs || [], 'SOURCE_BLOCK_FIGURES', 1_000).forEach(ref => {
      const figure = figures.get(ref)
      if (!figure) invalid('SOURCE_BLOCK_FIGURE')
      if (!physicalPageNumbers.includes(figure.physicalPageNumber)) invalid('SOURCE_BLOCK_FIGURE_PAGE_LINK')
    })
    return { ...block, physicalPageNumbers, sourcePageRefs }
  })
  const sourceBlockMap = unique(sourceBlocks, block => block.sourceBlockRef, 'SOURCE_BLOCK_DUPLICATE')

  if (!Array.isArray(pkg.structure?.chapters) || pkg.structure.chapters.length === 0) invalid('STRUCTURE')
  const chapterRefs = new Set<string>()
  const lessons: Lesson[] = []
  const knowledgePoints: KnowledgePoint[] = []
  const canonicalOutline = canonicalLessons(reviewedOutline, source.pageCount)
  if (canonicalOutline && canonicalOutline.length !== pkg.structure.chapters.length) invalid('STRUCTURE_OUTLINE_CHAPTER_SET')
  for (const [chapterIndex, rawChapter] of pkg.structure.chapters.entries()) {
    const chapter = record(rawChapter, 'CHAPTER') as { chapterRef: string; title: string; lessons: Lesson[] }
    const chapterRef = text(chapter.chapterRef, 'CHAPTER_REF', 160)
    if (chapterRefs.has(chapterRef)) invalid('CHAPTER_DUPLICATE')
    chapterRefs.add(chapterRef); text(chapter.title, 'CHAPTER_TITLE', 240)
    if (!Array.isArray(chapter.lessons) || chapter.lessons.length === 0) invalid('CHAPTER_LESSONS')
    const canonicalChapter = canonicalOutline?.[chapterIndex]
    if (canonicalChapter && (heading(chapter.title) !== heading(canonicalChapter.title) || canonicalChapter.lessons.length !== chapter.lessons.length)) invalid('STRUCTURE_OUTLINE_CHAPTER_LINK')
    for (const [lessonIndex, rawLesson] of chapter.lessons.entries()) {
      const lesson = record(rawLesson, 'LESSON') as unknown as Lesson
      text(lesson.lessonRef, 'LESSON_REF', 160); text(lesson.sectionCode, 'LESSON_CODE', 80); text(lesson.title, 'LESSON_TITLE', 240)
      const lessonPageRefs = strings(lesson.sourcePageRefs, 'LESSON_PAGES')
      lessonPageRefs.forEach(ref => { if (!sourcePages.some(page => page.sourcePageRef === ref)) invalid('LESSON_PAGE_REF') })
      const canonicalLesson = canonicalChapter?.lessons[lessonIndex]
      if (canonicalChapter && (!canonicalLesson
        || heading(lesson.title) !== heading(canonicalLesson.title)
        || !lessonPageRefs.includes(pageRef(canonicalLesson.pageStart))
        || lessonPageRefs.some(ref => {
          const pageNumber = sourcePageNumberByRef.get(ref)!
          return pageNumber < canonicalChapter.pageStart || pageNumber > canonicalChapter.pageEnd
            || pageNumber < canonicalLesson.pageStart || pageNumber > canonicalLesson.pageEnd
        }))) invalid('LESSON_OUTLINE_LINK')
      // The package still carries the display code for audit readability, but
      // retrieval always uses the reviewed directory's stable section code.
      const normalizedLesson = canonicalLesson ? { ...lesson, sectionCode: canonicalLesson.sectionCode } : lesson
      if (!normalizedLesson.originalTextbookContent || !normalizedLesson.thinkingAndExercises || !Array.isArray(normalizedLesson.knowledgePoints)) invalid('LESSON_STRUCTURE')
      strings(normalizedLesson.originalTextbookContent.allSourceBlockRefs, 'LESSON_BLOCKS').forEach(ref => {
        const block = sourceBlockMap.get(ref)
        if (!block || block.lessonRef !== normalizedLesson.lessonRef) invalid('LESSON_BLOCK_REF')
      })
      optionalStrings(normalizedLesson.thinkingAndExercises.questionRefs, 'LESSON_QUESTIONS')
      optionalStrings(normalizedLesson.thinkingAndExercises.exerciseBlockRefs, 'LESSON_EXERCISES').forEach(ref => {
        const block = sourceBlockMap.get(ref)
        if (!block || block.lessonRef !== normalizedLesson.lessonRef) invalid('LESSON_EXERCISE_REF')
      })
      lessons.push(normalizedLesson)
      for (const rawPoint of normalizedLesson.knowledgePoints) {
        const point = record(rawPoint, 'KNOWLEDGE_POINT') as unknown as KnowledgePoint
        text(point.knowledgePointRef, 'KNOWLEDGE_POINT_REF', 200); text(point.name, 'KNOWLEDGE_POINT_NAME', 300); text(point.textbookDefinition, 'KNOWLEDGE_POINT_DEFINITION')
        if (point.lessonRef !== normalizedLesson.lessonRef
          || !['source_checked', 'lesson_source_checked_semantic_mapping_pending'].includes(point.sourceGroundingState)
          || point.reviewState !== 'pending') invalid('KNOWLEDGE_POINT_STATE')
        const pointBlockRefs = strings(point.sourceBlockRefs, 'KNOWLEDGE_POINT_BLOCKS')
        if (pointBlockRefs.length === 0) invalid('KNOWLEDGE_POINT_BLOCKS')
        const pointBlocks = pointBlockRefs.map(ref => {
          const block = sourceBlockMap.get(ref)
          if (!block || block.lessonRef !== normalizedLesson.lessonRef) invalid('KNOWLEDGE_POINT_BLOCK_REF')
          return block
        })
        // The field keeps its v2 name for wire compatibility, but it is an
        // exact textbook excerpt, not an AI paraphrase.  This prevents a
        // generated definition from being displayed under an original-text
        // heading merely because a knowledge-point record exists.
        if (!pointBlocks.some(block => block.originalText.includes(point.textbookDefinition))) invalid('KNOWLEDGE_POINT_DEFINITION_LINK')
        optionalStrings(point.figureRefs, 'KNOWLEDGE_POINT_FIGURES').forEach(ref => {
          if (!figures.has(ref)) invalid('KNOWLEDGE_POINT_FIGURE_REF')
          if (!pointBlocks.some(block => block.figureRefs?.includes(ref))) invalid('KNOWLEDGE_POINT_FIGURE_BLOCK_LINK')
        })
        if (!point.aiExplanation || point.aiExplanation.label !== 'AI整理' || point.aiExplanation.reviewState !== 'pending_human_review') invalid('KNOWLEDGE_POINT_AI_STATE')
        text(point.aiExplanation.article, 'KNOWLEDGE_POINT_AI_ARTICLE'); text(point.aiExplanation.learningGoal, 'KNOWLEDGE_POINT_AI_GOAL', 1_000); text(point.aiExplanation.provenance, 'KNOWLEDGE_POINT_AI_PROVENANCE', 1_000)
        knowledgePoints.push(point)
      }
    }
  }
  unique(lessons, lesson => lesson.lessonRef, 'LESSON_DUPLICATE')
  unique(knowledgePoints, point => point.knowledgePointRef, 'KNOWLEDGE_POINT_DUPLICATE')
  if (sourceBlocks.some(block => !lessons.some(lesson => lesson.lessonRef === block.lessonRef))) invalid('SOURCE_BLOCK_ORPHAN')
  // The block's lesson field alone is untrusted package input.  Reconcile it
  // with the lesson's declared complete block set and source-page set before
  // constructing retrieval metadata, so a block cannot be moved across a
  // chapter/lesson merely by rewriting its lessonRef.
  for (const lesson of lessons) {
    const declaredBlockRefs = strings(lesson.originalTextbookContent.allSourceBlockRefs, 'LESSON_BLOCKS').sort()
    const actualBlocks = sourceBlocks.filter(block => block.lessonRef === lesson.lessonRef)
    const actualBlockRefs = actualBlocks.map(block => block.sourceBlockRef).sort()
    if (!sameStrings(declaredBlockRefs, actualBlockRefs)) invalid('LESSON_BLOCK_SET')
    const lessonPageRefs = new Set(strings(lesson.sourcePageRefs, 'LESSON_PAGES'))
    if (actualBlocks.some(block => !lessonPageRefs.has(block.sourcePageRefs[0]))) invalid('LESSON_BLOCK_PAGE_LINK')
  }
  return { pkg, lessons, knowledgePoints, sourceBlocks, figures, sourcePages }
}

function knowledgePointContent(point: KnowledgePoint) {
  return [
    `【AI整理｜知识点】${point.name}`,
    '【教材依据（原文摘录）】', point.textbookDefinition,
    '【学习目标】', point.aiExplanation.learningGoal,
    '【AI整理说明】', point.aiExplanation.article,
    '【复核状态】', point.aiExplanation.reviewState,
  ].join('\n')
}

function questionCardContent(card: QuestionCard) {
  const options = card.display.options.map(option => `${option.key}. ${option.text}`)
  const parts = card.display.parts.map(part => part.label ? `${part.label}. ${part.text}` : part.text)
  return [
    `【教材原题】${card.display.sourceColumn} ${card.display.sequenceLabel}`,
    card.display.stem,
    ...parts,
    ...options,
  ].filter(Boolean).join('\n')
}

function lessonModuleContent(module: LessonModule) {
  const nodes = module.nodes.map(node => `${node.order}. ${node.kind}: ${node.entityRef}`)
  return [
    `【教材模块】${module.title}`,
    `【模块类型】${module.role}`,
    `【课时】${module.lessonRef}`,
    '【内容节点】',
    ...(nodes.length ? nodes : ['（本课时没有此类教材节点）']),
  ].join('\n')
}

export async function readStructuredTextbookPackageV2(input: {
  bookPackagePath: string
  questionCardsPath: string
  source: SourceIdentity
  pageTexts: string[]
  reviewedOutline?: ReviewedOutline[]
}): Promise<StructuredTextbookPackageV2> {
  // The package's own chapter/lesson declarations are untrusted.  A reviewed
  // directory is the external source that prevents a source block from being
  // reassigned to a different lesson by a crafted sidecar.
  if (!input.reviewedOutline?.length) invalid('REVIEWED_OUTLINE')
  const [book, questions] = await Promise.all([
    json(input.bookPackagePath, 'BOOK_READ'),
    json(input.questionCardsPath, 'QUESTION_READ'),
  ])
  const { pkg, lessons, knowledgePoints, sourceBlocks, figures, sourcePages } = normalizePackage(book.value, input.source, input.pageTexts, input.reviewedOutline)
  const cardPackage = record(questions.value, 'QUESTION_OBJECT') as unknown as QuestionCardPackage
  if (cardPackage.schemaVersion !== 'xiangyang.textbook-question-cards/v2' || cardPackage.packageRef !== pkg.textbook.textbookRef || cardPackage.sourceSha256 !== input.source.sha256 || !Array.isArray(cardPackage.cards)) invalid('QUESTION_SCHEMA')
  const lessonMap = unique(lessons, lesson => lesson.lessonRef, 'LESSON_DUPLICATE')
  const pointMap = unique(knowledgePoints, point => point.knowledgePointRef, 'KNOWLEDGE_POINT_DUPLICATE')
  const blockMap = unique(sourceBlocks, block => block.sourceBlockRef, 'SOURCE_BLOCK_DUPLICATE')
  const sourcePageNumberByRef = new Map(sourcePages.map(page => [page.sourcePageRef, page.physicalPageNumber]))
  const cards = cardPackage.cards.map(raw => {
    const card = record(raw, 'QUESTION_CARD') as unknown as QuestionCard
    text(card.questionRef, 'QUESTION_REF', 200); text(card.lessonRef, 'QUESTION_LESSON', 160); text(card.display?.stem, 'QUESTION_STEM')
    if (!lessonMap.has(card.lessonRef) || !card.display || !card.classification || !card.interaction || !card.bindings || !card.scoring) invalid('QUESTION_SHAPE')
    text(card.display.sequenceLabel, 'QUESTION_SEQUENCE', 120); text(card.display.sourceColumn, 'QUESTION_SOURCE_COLUMN', 240)
    if (!Array.isArray(card.display.parts) || card.display.parts.length > 100 || card.display.parts.some(part => {
      if (!part || typeof part !== 'object' || Array.isArray(part)) return true
      const value = part as { partRef?: unknown; label?: unknown; text?: unknown }
      return !text(value.partRef, 'QUESTION_PART_REF', 240)
        || (value.label !== undefined && !text(value.label, 'QUESTION_PART_LABEL', 120))
        || !text(value.text, 'QUESTION_PART_TEXT', 20_000)
    })) invalid('QUESTION_PARTS')
    const partRefs = card.display.parts.map(part => part.partRef)
    if (new Set(partRefs).size !== partRefs.length) invalid('QUESTION_PART_DUPLICATE')
    const displayFigureRefs = optionalStrings(card.display.figureRefs, 'QUESTION_DISPLAY_FIGURES', 200)
    displayFigureRefs.forEach(ref => { if (!figures.has(ref)) invalid('QUESTION_DISPLAY_FIGURE') })
    if (!Array.isArray(card.display.options) || card.display.options.some(option => !option || typeof option !== 'object' || !text((option as any).key, 'QUESTION_OPTION_KEY', 30) || !text((option as any).text, 'QUESTION_OPTION_TEXT', 2_000))) invalid('QUESTION_OPTIONS')
    const optionKeys = card.display.options.map(option => option.key)
    if (new Set(optionKeys).size !== optionKeys.length) invalid('QUESTION_OPTION_DUPLICATE')
    const sourceBlockRefs = strings(card.bindings.sourceBlockRefs, 'QUESTION_BLOCKS', 500)
    if (sourceBlockRefs.length === 0) invalid('QUESTION_BLOCKS')
    sourceBlockRefs.forEach(ref => { if (!blockMap.has(ref)) invalid('QUESTION_BLOCK_REF') })
    if (sourceBlockRefs.some(ref => blockMap.get(ref)!.lessonRef !== card.lessonRef)) invalid('QUESTION_BLOCK_LESSON_LINK')
    const sourcePageRefs = strings(card.bindings.sourcePageRefs, 'QUESTION_PAGES', 100)
    if (sourcePageRefs.length === 0) invalid('QUESTION_PAGES')
    const cardPages = sourcePageRefs.map(ref => {
      const page = sourcePageNumberByRef.get(ref)
      if (page === undefined) invalid('QUESTION_PAGE_REF')
      return page
    })
    const cardPageSet = new Set(cardPages)
    const boundBlockPages = [...new Set(sourceBlockRefs.flatMap(ref => blockMap.get(ref)!.physicalPageNumbers))].sort((left, right) => left - right)
    if (!samePages([...cardPageSet].sort((left, right) => left - right), boundBlockPages)) invalid('QUESTION_BLOCK_PAGE_LINK')
    const sourceText = sourcePageRefs.map(ref => sourcePages[sourcePageNumberByRef.get(ref)! - 1].originalText).join('\n')
    const questionTexts = [card.display.stem, ...card.display.parts.map(part => part.text), ...card.display.options.map(option => option.text)]
    if (questionTexts.some(value => !sourceText.includes(value))) invalid('QUESTION_TEXT_LINK')
    const boundSourceText = sourceBlockRefs.map(ref => blockMap.get(ref)!.originalText).join('\n')
    if (questionTexts.some(value => !boundSourceText.includes(value))) invalid('QUESTION_BLOCK_TEXT_LINK')
    // A lesson is the stable calling module for every source question.  It is
    // intentionally distinct from an optional knowledge-point relation:
    // review sections and integrated practice keep their original directory
    // identity instead of being fabricated into semantic knowledge points.
    if (text(card.bindings.moduleRef, 'QUESTION_MODULE_REF', 160) !== card.lessonRef) invalid('QUESTION_MODULE_LINK')
    const knowledgePointRefs = strings(card.bindings.knowledgePointRefs, 'QUESTION_KNOWLEDGE_POINTS', 100)
    const knowledgePoints = knowledgePointRefs.map(ref => {
      const point = pointMap.get(ref)
      if (!point) invalid('QUESTION_KNOWLEDGE_POINT_REF')
      if (point.lessonRef !== card.lessonRef) invalid('QUESTION_KNOWLEDGE_POINT_LESSON_LINK')
      return point
    })
    const figureRefs = optionalStrings(card.bindings.figureRefs, 'QUESTION_FIGURES', 200)
    if (!sameStrings([...displayFigureRefs].sort(), [...figureRefs].sort())) invalid('QUESTION_FIGURE_LINK')
    const questionFigureTokens = new Set(questionTexts.flatMap(figureTokens))
    figureRefs.forEach(ref => {
      const figure = figures.get(ref)
      if (!figure) invalid('QUESTION_FIGURE_REF')
      if (!cardPageSet.has(figure.physicalPageNumber)) invalid('QUESTION_FIGURE_PAGE_LINK')
      if (!sourceBlockRefs.some(blockRef => blockMap.get(blockRef)!.figureRefs?.includes(ref))) invalid('QUESTION_FIGURE_BLOCK_LINK')
      if (!figure.printedFigureTokens?.some(token => questionFigureTokens.has(token))) invalid('QUESTION_FIGURE_EXPLICIT_LINK')
    })
    if (!['source_checked', 'needs_review'].includes(card.bindings.knowledgePointBindingState)) invalid('QUESTION_BINDING_STATE')
    if (card.bindings.knowledgePointBindingState === 'source_checked'
      && knowledgePoints.some(point => !point.sourceBlockRefs.some(ref => sourceBlockRefs.includes(ref)))) invalid('QUESTION_KNOWLEDGE_POINT_BLOCK_LINK')
    if (!['knowledge_point_ready', 'source_ready_knowledge_point_pending_review'].includes(card.availability)) invalid('QUESTION_AVAILABILITY')
    // A question can have source-checked knowledge-point references while
    // still await editorial review (for example when it spans two lessons).
    // Only a ready card may claim the stronger ready availability.
    if (card.availability === 'knowledge_point_ready' && card.bindings.knowledgePointBindingState !== 'source_checked') invalid('QUESTION_AVAILABILITY_STATE')
    if (card.scoring.answerKey !== null || !Array.isArray(card.scoring.sourceSolutionBlockRefs)) invalid('QUESTION_SCORING')
    card.scoring.sourceSolutionBlockRefs.forEach(ref => {
      const block = blockMap.get(ref)
      if (!block) invalid('QUESTION_SOLUTION_REF')
      if (block.lessonRef !== card.lessonRef) invalid('QUESTION_SOLUTION_LESSON_LINK')
      if (block.physicalPageNumbers.some(page => !cardPageSet.has(page))) invalid('QUESTION_SOLUTION_PAGE_LINK')
    })
    return card
  })
  const cardMap = unique(cards, card => card.questionRef, 'QUESTION_DUPLICATE')
  for (const lesson of lessons) {
    const declared = optionalStrings(lesson.thinkingAndExercises.questionRefs, 'LESSON_QUESTIONS')
    if (!sameStrings([...declared].sort(), [...new Set(cards.filter(card => card.lessonRef === lesson.lessonRef).map(card => card.questionRef))].sort())) invalid('LESSON_QUESTION_SET')
  }
  const modules = lessonModules({ lessons, knowledgePoints, cards, sourceBlocks, sourcePageNumberByRef })

  const pointKeysByBlock = new Map<string, string[]>()
  // A lesson-level candidate is visible to reviewers but has not yet earned a
  // semantic point-to-block relation for retrieval metadata.
  for (const point of knowledgePoints) {
    if (point.sourceGroundingState !== 'source_checked') continue
    for (const blockRef of point.sourceBlockRefs) pointKeysByBlock.set(blockRef, [...new Set([...(pointKeysByBlock.get(blockRef) || []), point.knowledgePointRef])])
  }
  const lessonChapter = new Map<string, { chapterRef: string; chapterTitle: string }>()
  for (const chapter of pkg.structure.chapters) for (const lesson of chapter.lessons) lessonChapter.set(lesson.lessonRef, { chapterRef: chapter.chapterRef, chapterTitle: chapter.title })
  const contents: ParsedDocumentContentCandidate[] = [
    ...sourceBlocks.map(block => {
      const lesson = lessonMap.get(block.lessonRef)!
      const chapter = lessonChapter.get(block.lessonRef)!
      return {
        type: 'TEXTBOOK_SOURCE_BLOCK', pageNumber: block.physicalPageNumbers[0], title: lesson.title,
        content: block.originalText,
        metadata: {
          textbookBlockKey: block.sourceBlockRef, knowledgePointKeys: pointKeysByBlock.get(block.sourceBlockRef) || [], contentRole: block.category,
          sourcePages: block.physicalPageNumbers, chapterPath: chapter.chapterTitle, sectionPath: lesson.title, sectionCode: lesson.sectionCode,
          structuredKind: 'source_block', textbookRef: pkg.textbook.textbookRef, chapterRef: chapter.chapterRef, lessonRef: lesson.lessonRef,
          figureRefs: block.figureRefs || [],
          sourceBlock: block,
        },
      }
    }),
    ...knowledgePoints.map(point => {
      const lesson = lessonMap.get(point.lessonRef)!
      const chapter = lessonChapter.get(point.lessonRef)!
      const pages = [...new Set(point.sourceBlockRefs.flatMap(ref => blockMap.get(ref)!.physicalPageNumbers))].sort((left, right) => left - right)
      return {
        type: 'TEXTBOOK_KNOWLEDGE_POINT', pageNumber: pages[0], title: point.name, content: knowledgePointContent(point),
        metadata: {
          textbookBlockKey: `knowledge-point:${point.knowledgePointRef}`, knowledgePointKeys: [point.knowledgePointRef], contentRole: 'knowledge_point_ai_summary', sourcePages: pages,
          chapterPath: chapter.chapterTitle, sectionPath: lesson.title, sectionCode: lesson.sectionCode,
          structuredKind: 'knowledge_point', textbookRef: pkg.textbook.textbookRef, chapterRef: chapter.chapterRef, lessonRef: lesson.lessonRef,
          sourceBlockRefs: point.sourceBlockRefs, figureRefs: point.figureRefs, sourceGroundingState: point.sourceGroundingState,
          reviewState: point.reviewState,
          ...(point.sourceGroundingState === 'source_checked' ? {} : { ragEligible: false }),
          knowledgePoint: point,
        },
      }
    }),
    ...cards.map(card => {
      const lesson = lessonMap.get(card.lessonRef)!
      const chapter = lessonChapter.get(card.lessonRef)!
      // The sidecar's source-page order is untrusted.  The normalized page
      // set was matched to actual blocks above, so derive a stable primary
      // page and metadata from those blocks rather than client ordering.
      const pages = [...new Set(card.bindings.sourceBlockRefs.flatMap(ref => blockMap.get(ref)!.physicalPageNumbers))].sort((left, right) => left - right)
      return {
        type: 'TEXTBOOK_QUESTION_CARD', pageNumber: pages[0], title: `${lesson.title} · ${card.display.sequenceLabel}`, content: questionCardContent(card),
        metadata: {
          textbookBlockKey: `question-card:${card.questionRef}`, knowledgePointKeys: card.bindings.knowledgePointRefs, contentRole: 'question_card', sourcePages: pages,
          chapterPath: chapter.chapterTitle, sectionPath: lesson.title, sectionCode: lesson.sectionCode,
          structuredKind: 'question_card', textbookRef: pkg.textbook.textbookRef, chapterRef: chapter.chapterRef, lessonRef: lesson.lessonRef,
          questionRef: card.questionRef, moduleRef: card.bindings.moduleRef, sourceBlockRefs: card.bindings.sourceBlockRefs, figureRefs: card.bindings.figureRefs,
          availability: card.availability, knowledgePointBindingState: card.bindings.knowledgePointBindingState, ragEligible: false,
          questionCard: card,
        },
      }
    }),
    ...modules.map(module => {
      const lesson = lessonMap.get(module.lessonRef)!
      const chapter = lessonChapter.get(module.lessonRef)!
      return {
        type: 'TEXTBOOK_LESSON_MODULE', pageNumber: module.sourcePageNumbers[0], title: `${lesson.title} · ${module.title}`, content: lessonModuleContent(module),
        metadata: {
          textbookBlockKey: `lesson-module:${module.moduleRef}`, knowledgePointKeys: module.nodes.filter(node => node.kind === 'knowledge_point').map(node => node.entityRef),
          contentRole: 'lesson_module_index', sourcePages: module.sourcePageNumbers,
          chapterPath: chapter.chapterTitle, sectionPath: lesson.title, sectionCode: lesson.sectionCode,
          structuredKind: 'lesson_module', textbookRef: pkg.textbook.textbookRef, chapterRef: chapter.chapterRef, lessonRef: lesson.lessonRef,
          moduleRef: module.moduleRef, lessonModuleRole: module.role, ragEligible: false,
          lessonModule: { schemaVersion: 'xiangyang.textbook-lesson-module-index/v1', ...module },
        },
      }
    }),
  ]
  const availability = cards.reduce<Record<string, number>>((counts, card) => ({ ...counts, [card.availability]: (counts[card.availability] || 0) + 1 }), {})
  return {
    contents,
    artifactMetadata: {
      structuredTextbook: {
        schemaVersion: 'xiangyang.structured-textbook-rag/v1', textbookRef: pkg.textbook.textbookRef,
        packageSha256: hash(book.raw), questionCardsSha256: hash(questions.raw), packageScope: pkg.packageScope,
        counts: { sourcePages: sourcePages.length, sourceBlocks: sourceBlocks.length, figures: figures.size, lessons: lessons.length, lessonModules: modules.length, knowledgePoints: knowledgePoints.length, questionCards: cards.length, questionAvailability: availability },
        figures: [...figures.values()],
        sourceReview: 'approved_physical_pages', knowledgePointReview: 'pending_human_review',
        questionCardRule: pkg.contracts.aiCoach.questionCardRule,
      },
    },
  }
}

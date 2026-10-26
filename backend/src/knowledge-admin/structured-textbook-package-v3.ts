import { createHash } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import type { OutlineEntry } from '../outline/outline.service'
import type { ParsedDocumentContentCandidate } from './document-version-artifact-compiler'
import sharp = require('sharp')

// This decoder is deliberately independent of v2: a verified figure need not
// have a printed number, and a review exercise can use earlier lessons' points.
type Row = Record<string, any>
type Span = { physicalPageNumber: number; start: number; end: number }
type Input = { bookPackagePath: string; questionCardsPath: string; source: { sha256: string; pageCount: number }; pageTexts: string[]; reviewedOutline?: Array<Pick<OutlineEntry, 'chapterLabel' | 'chapterTitle' | 'pageStart' | 'pageEnd' | 'sections'>> }
const digest = (value: string | Buffer) => createHash('sha256').update(value).digest('hex')
const normalized = (text: string) => text.replace(/\s+/gu, '')
function fail(code: string): never { throw new Error(`STRUCTURED_TEXTBOOK_V3_${code}`) }
function object(value: unknown): Row {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('OBJECT')
  return value as Row
}
function array(value: unknown, limit = 10_000): any[] {
  if (!Array.isArray(value) || value.length > limit) fail('ARRAY')
  return value
}
function text(value: unknown, empty = false): string {
  if (typeof value !== 'string' || (!empty && !value.trim()) || value.length > 200_000) fail('TEXT')
  return value
}
function refs(value: unknown): string[] {
  const values = array(value, 1_000).map(item => text(item))
  if (new Set(values).size !== values.length) fail('DUPLICATE_REFERENCE')
  return values
}
function index(values: Row[], field: string): Map<string, Row> {
  const result = new Map<string, Row>()
  for (const value of values) {
    const ref = text(value[field])
    if (ref.length > 240 || result.has(ref)) fail('DUPLICATE_ID')
    result.set(ref, value)
  }
  return result
}
function partList(parts: Row[], depth = 0): Row[] {
  if (depth > 3) fail('PART_DEPTH')
  return array(parts, 100).flatMap(p => {
    const part = object(p); text(part.partRef); text(part.text)
    return [part, ...partList(part.subparts || [], depth + 1)]
  })
}
const moduleRoles = [
  ['knowledge', '知识点'], ['thinking_exchange', '思考与交流'], ['worked_example', '例题与原解'], ['practice', '练习与复习'],
] as const

export async function readStructuredTextbookPackageV3(input: Input) {
  const read = async (path: string, maxBytes = 16 * 1024 * 1024) => {
    if ((await stat(path)).size > maxBytes) fail('FILE_SIZE')
    const raw = await readFile(path)
    if (raw.length > maxBytes) fail('FILE_SIZE')
    return { raw, value: object(JSON.parse(raw.toString('utf8'))) }
  }
  // Whole-book lossless figures share the existing 64 MiB multipart limit.
  // Question cards retain their smaller bound; all semantic checks stay intact.
  const [bookFile, questionFile] = await Promise.all([read(input.bookPackagePath, 64 * 1024 * 1024), read(input.questionCardsPath)])
  const book = bookFile.value; const questionPackage = questionFile.value
  if (book.schemaVersion !== 'xiangyang.textbook-local-review/v3' || questionPackage.schemaVersion !== 'xiangyang.textbook-question-cards/local-v3') fail('SCHEMA')
  if (book.sourceSha256 !== input.source.sha256 || book.textbook?.sourceSha256 !== input.source.sha256
    || questionPackage.sourceSha256 !== input.source.sha256 || book.textbook?.physicalPageCount !== input.source.pageCount) fail('SOURCE_IDENTITY')
  for (const flag of ['humanApproval', 'runtimeImported', 'embeddingsGenerated', 'studentAiCoachValidated', 'productionEnabled']) {
    if (book.limits?.[flag] !== false) fail('REVIEW_STATE')
  }
  const pages = array(book.sourceCatalog?.sourcePages)
  if (pages.length !== input.source.pageCount || input.pageTexts.length !== pages.length) fail('PAGES')
  pages.forEach((page, i) => {
    if (page.physicalPageNumber !== i + 1 || page.originalText !== input.pageTexts[i]
      || page.sourcePageRef !== `source-page:${String(i + 1).padStart(3, '0')}`) fail('PAGE_TEXT')
  })
  const slice = (span: Span) => {
    if (!Number.isSafeInteger(span.physicalPageNumber) || span.physicalPageNumber < 1 || span.physicalPageNumber > pages.length) fail('SPAN_PAGE')
    const chars = Array.from(text(pages[span.physicalPageNumber - 1].originalText, true))
    if (!Number.isSafeInteger(span.start) || !Number.isSafeInteger(span.end) || span.start < 0 || span.end <= span.start || span.end > chars.length) fail('SPAN_RANGE')
    return chars.slice(span.start, span.end).join('')
  }
  const sourceText = (spans: Span[]) => {
    if (!array(spans, 100).length) fail('MISSING_SPANS')
    return spans.map(slice).join('\n')
  }
  const chapters = array(book.structure?.chapters, 100).map(object)
  const outline = input.reviewedOutline
  if (!outline?.length || chapters.length !== outline.length) fail('OUTLINE')
  const lessons: Row[] = []
  const pointRows: Row[] = []
  const lessonChapter = new Map<string, Row>()
  const heading = (s: string) => normalized(s).replace(/^\d+[.、．)）-]*/, '')
  chapters.forEach((chapter, ci) => {
    text(chapter.chapterRef); text(chapter.title)
    const expected = outline[ci]
    const title = heading(expected.chapterLabel) === heading(expected.chapterTitle) ? expected.chapterTitle : `${expected.chapterLabel} ${expected.chapterTitle}`
    if (heading(chapter.title) !== heading(title)) fail('CHAPTER_OUTLINE')
    const chapterLessons = array(chapter.lessons, 100)
    if (chapterLessons.length !== expected.sections.length) fail('LESSON_SET')
    chapterLessons.forEach((lesson, li) => {
      text(lesson.lessonRef); text(lesson.title); text(lesson.sectionCode)
      const section = expected.sections[li]
      const first = section.pageNumber || expected.pageStart || 1
      const last = expected.sections[li + 1]?.pageNumber || expected.pageEnd || pages.length
      if (lesson.sectionCode !== section.sectionCode || heading(lesson.title) !== heading(section.sectionTitle)) fail('LESSON_OUTLINE')
      const lessonPages = refs(lesson.sourcePageRefs).map(ref => Number(ref.replace(/^source-page:/, '')))
      if (!lessonPages.includes(first) || lessonPages.some(n => !Number.isSafeInteger(n) || n < first || n > last)) fail('LESSON_PAGES')
      lessons.push(lesson); lessonChapter.set(lesson.lessonRef, chapter)
      pointRows.push(...array(lesson.knowledgePoints, 200).map(k => {
        if (k.lessonRef !== lesson.lessonRef) fail('POINT_LESSON')
        return object(k)
      }))
    })
  })
  index(chapters, 'chapterRef')
  const lessonMap = index(lessons, 'lessonRef')
  const points = index(pointRows, 'knowledgePointRef')
  const cards = index(array(questionPackage.cards).map(object), 'questionRef')
  const figures = index(array(book.sourceCatalog?.figures).map(object), 'figureRef')
  const assets = index(array(book.deliveryAssets || []).map(object), 'figureRef')
  if (assets.size !== figures.size) fail('FIGURE_ASSET_SET')
  const figureRows: Row[] = []
  for (const [ref, figure] of figures) {
    const n = figure.physicalPageNumber; const box = figure.normalizedLTRB
    if (!Number.isSafeInteger(n) || n < 1 || n > pages.length || !Array.isArray(box) || box.length !== 4
      || !box.every((v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1)
      || box[0] >= box[2] || box[1] >= box[3] || (box[2] - box[0]) * (box[3] - box[1]) > .85) fail('FIGURE_REGION')
    const asset = assets.get(ref)
    if (!asset || !/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(asset.dataUrl)) fail('FIGURE_ASSET')
    const encoded = asset.dataUrl.slice('data:image/webp;base64,'.length)
    const bytes = Buffer.from(encoded, 'base64')
    if (bytes.toString('base64') !== encoded || bytes.length > 2 * 1024 * 1024 || bytes.subarray(0, 4).toString() !== 'RIFF'
      || bytes.subarray(8, 12).toString() !== 'WEBP' || digest(bytes) !== asset.sha256 || asset.encoding !== 'lossless_webp') fail('FIGURE_BYTES')
    if (figure.imageSha256 && figure.imageSha256 !== asset.originalPngSha256) fail('FIGURE_ORIGINAL_HASH')
    const decoded = await sharp(bytes, { limitInputPixels: 16_000_000 }).metadata().catch(() => fail('FIGURE_DECODE'))
    if (decoded.format !== 'webp' || !decoded.width || !decoded.height || (decoded.pages || 1) !== 1) fail('FIGURE_DECODE')
    await sharp(bytes, { limitInputPixels: 16_000_000 }).raw().toBuffer().catch(() => fail('FIGURE_DECODE'))
    figureRows.push({ ...figure, imageDataUrl: asset.dataUrl, deliveryImageSha256: asset.sha256, originalPngSha256: asset.originalPngSha256 })
    for (const owner of [...refs(figure.ownerQuestionRefs || []), ...refs(figure.solutionOwnerQuestionRefs || [])]) if (!cards.has(owner)) fail('FIGURE_OWNER')
    for (const point of refs(figure.knowledgePointRefs || [])) if (!points.has(point)) fail('FIGURE_POINT')
    for (const point of refs(figure.sourceDeclaredKnowledgePointRefs || [])) if (!points.has(point)) fail('FIGURE_POINT')
  }
  const checkFigures = (values: unknown, owner: string, solution = false) => {
    return refs(values).map(ref => {
      const figure = figures.get(ref)
      if (!figure) fail('FIGURE_REFERENCE')
      const owners = solution ? figure.solutionOwnerQuestionRefs || [] : figure.ownerQuestionRefs || []
      if (!owners.includes(owner) || (!solution && figure.usage === 'solution')) fail('FIGURE_OWNER_LINK')
      return ref
    })
  }
  const contents: ParsedDocumentContentCandidate[] = []
  const normalizedPoints = new Map<string, Row>()
  const normalizedCards = new Map<string, Row>()
  const blocks = (owner: string, lessonRef: string, spans: Span[], role: string, figureRefs: string[], ragEligible = false) => {
    sourceText(spans)
    return spans.map(span => {
      const key = `v3:source:${digest(owner).slice(0, 16)}:p${span.physicalPageNumber}:${span.start}-${span.end}:${role}`
      contents.push({ type: 'TEXTBOOK_SOURCE_BLOCK', pageNumber: span.physicalPageNumber, content: slice(span), metadata: {
        textbookBlockKey: key, contentRole: role, structuredKind: 'source_block', lessonRef, sourcePages: [span.physicalPageNumber],
        sectionCode: lessonMap.get(lessonRef)!.sectionCode, sectionPath: lessonMap.get(lessonRef)!.title,
        chapterPath: lessonChapter.get(lessonRef)!.title, sourceSpan: span, figureRefs: figureRefs.filter(ref => figures.get(ref)!.physicalPageNumber === span.physicalPageNumber),
        ragEligible, ...(!ragEligible ? { sourceOnly: true } : {}), knowledgePointKeys: points.has(owner) ? [owner] : [],
      } })
      return key
    })
  }
  for (const [ref, point] of points) {
    text(point.name); text(point.textbookDefinition)
    if (point.reviewState !== 'pending_human_review' || point.aiExplanation?.reviewState !== 'pending_human_review'
      || point.aiExplanation?.label !== 'AI整理') fail('POINT_REVIEW')
    const spans = array(point.definitionSourceSpans, 100) as Span[]
    const textbookDefinition = sourceText(spans)
    if (normalized(textbookDefinition) !== normalized(point.textbookDefinition)) fail('POINT_SOURCE_TEXT')
    // Application and review points can cite an earlier definition in this
    // same immutable textbook. Their exact source spans remain mandatory.
    const figureRefs = refs(point.figureRefs)
    figureRefs.forEach(f => { if (!figures.has(f) || !(figures.get(f)!.knowledgePointRefs || []).includes(ref)) fail('POINT_FIGURE_LINK') })
    const a = object(point.aiExplanation); text(a.article); text(a.learningGoal)
    array(a.sections || [], 40).forEach(s => { text(s.title); text(s.body) })
    const sourceBlockRefs = blocks(ref, point.lessonRef, spans, 'explanation', figureRefs, true)
    const value = { ...point, textbookDefinition, sourceBlockRefs }
    normalizedPoints.set(ref, value)
    contents.push({ type: 'TEXTBOOK_KNOWLEDGE_POINT', title: point.name, pageNumber: spans[0].physicalPageNumber,
      content: `【AI整理】${point.name}\n${a.learningGoal}\n${a.article}\n${(a.sections || []).filter((s: Row) => !normalized(a.article).includes(normalized(s.body))).map((s: Row) => `${s.title}\n${s.body}`).join('\n')}`, metadata: {
        textbookBlockKey: `knowledge-point:${ref}`, contentRole: 'knowledge_point_ai_summary', structuredKind: 'knowledge_point',
        knowledgePointKeys: [ref], lessonRef: point.lessonRef, sectionCode: lessonMap.get(point.lessonRef)!.sectionCode,
        chapterPath: lessonChapter.get(point.lessonRef)!.title, sourcePages: [...new Set(spans.map(s => s.physicalPageNumber))],
        sourceBlockRefs, figureRefs, knowledgePoint: value, reviewState: 'pending_human_review',
      } })
  }
  for (const [ref, q] of cards) {
    if (!lessonMap.has(q.lessonRef) || !['activity', 'example', 'exercise', 'review'].includes(q.role)) fail('QUESTION_LESSON_ROLE')
    if (q.answerKey !== null || q.scoring?.answerKey !== null || q.scoring?.mode !== 'unscored'
      || q.reviewState !== 'pending_human_review') fail('QUESTION_REVIEW_SCORING')
    text(q.stem, true); text(q.sourceColumn); text(q.mappingRationale)
    const parts = partList(q.parts)
    if (!q.stem.trim() && !parts.length) fail('QUESTION_EMPTY')
    index(parts, 'partRef')
    const spans = array(q.sourceSpans, 100) as Span[]
    const original = sourceText(spans)
    if (q.originalText !== undefined && normalized(text(q.originalText)) !== normalized(original)) fail('QUESTION_ORIGINAL_TEXT')
    const texts = [q.stem, ...parts.map(p => p.text), ...array(q.options, 50).map(o => text(typeof o === 'string' ? o : o.text))]
    if (texts.some(t => !normalized(original).includes(normalized(t)))) fail('QUESTION_DISPLAY_TEXT')
    // Keep the verified full body whenever the structured fragments omit even
    // a source prefix/label. The original tree remains available in JSON.
    const displayText = texts.join('\n').replace(/[\r\n]/g, '')
    const displayMode = displayText === original.replace(/[\r\n]/g, '') ? 'structured' : 'original_text'
    const allowedPages = new Set(lessonMap.get(q.lessonRef)!.sourcePageRefs.map((r: string) => Number(r.split(':').pop())))
    if (spans.some(span => !allowedPages.has(span.physicalPageNumber))) fail('QUESTION_SOURCE_LESSON')
    parts.forEach(p => { if (p.sourceSpans) { const originalPart = sourceText(p.sourceSpans); if (normalized(originalPart) !== normalized(p.text)) fail('PART_SOURCE_TEXT'); p.text = originalPart } })
    refs(q.knowledgePointRefs).forEach(point => { if (!points.has(point)) fail('QUESTION_POINT') })
    const figureRefs = checkFigures(q.figureRefs, ref)
    const sourceBlockRefs = blocks(ref, q.lessonRef, spans, q.role, figureRefs)
    const contextQuestionRefs = refs(q.contextQuestionRefs || [])
    contextQuestionRefs.forEach(c => { if (!cards.has(c) || c === ref) fail('QUESTION_CONTEXT') })
    const contextSourceSpans = array(q.contextSourceSpans || [], 100) as Span[]
    const contextText = contextSourceSpans.length ? sourceText(contextSourceSpans) : ''
    if (normalized(q.contextText || '') !== normalized(contextText)) fail('CONTEXT_SOURCE_TEXT')
    let sourceSolution: Row | null = null
    if (q.sourceSolution) {
      const solution = object(q.sourceSolution)
      const solutionText = sourceText(solution.sourceSpans)
      if (normalized(solutionText) !== normalized(text(solution.text))) fail('SOLUTION_SOURCE_TEXT')
      if (spans.some(questionSpan => solution.sourceSpans.some((solutionSpan: Span) => questionSpan.physicalPageNumber === solutionSpan.physicalPageNumber
        && Math.max(questionSpan.start, solutionSpan.start) < Math.min(questionSpan.end, solutionSpan.end)))) fail('SOLUTION_OVERLAP')
      const solutionFigures = checkFigures(solution.figureRefs || [], ref, true)
      sourceSolution = { ...solution, text: solutionText, figureRefs: solutionFigures, sourceBlockRefs: blocks(ref + ':solution', q.lessonRef, solution.sourceSpans, 'solution', solutionFigures) }
    }
    const value = { ...q, originalText: original, displayMode, sourceBlockRefs, sourceSolution, contextQuestionRefs, contextText, ragEligible: false }
    normalizedCards.set(ref, value)
    contents.push({ type: 'TEXTBOOK_QUESTION_CARD', title: q.sourceColumn, pageNumber: spans[0].physicalPageNumber,
      content: original, metadata: {
        textbookBlockKey: `question-card:${ref}`, structuredKind: 'question_card', contentRole: 'question_card', ragEligible: false,
        knowledgePointKeys: q.knowledgePointRefs, lessonRef: q.lessonRef, sectionCode: lessonMap.get(q.lessonRef)!.sectionCode,
        chapterPath: lessonChapter.get(q.lessonRef)!.title, sourcePages: [...new Set(spans.map(s => s.physicalPageNumber))],
        figureRefs, sourceBlockRefs, questionRef: ref, questionCard: value,
      } })
  }
  // Validate both directions, separately for question, hidden solution and
  // knowledge-point article images. Merely knowing an owner exists is not enough.
  for (const [ref, figure] of figures) {
    for (const owner of refs(figure.ownerQuestionRefs || [])) if (!normalizedCards.get(owner)!.figureRefs.includes(ref)) fail('FIGURE_REVERSE_LINK')
    for (const owner of refs(figure.solutionOwnerQuestionRefs || [])) if (!normalizedCards.get(owner)!.sourceSolution?.figureRefs.includes(ref)) fail('FIGURE_REVERSE_LINK')
    for (const owner of refs(figure.knowledgePointRefs || [])) if (!normalizedPoints.get(owner)!.figureRefs.includes(ref)) fail('FIGURE_REVERSE_LINK')
  }
  const done = new Set<string>(); const visiting = new Set<string>()
  const visit = (ref: string) => {
    if (visiting.has(ref)) fail('CONTEXT_CYCLE')
    if (done.has(ref)) return
    visiting.add(ref); normalizedCards.get(ref)!.contextQuestionRefs.forEach(visit); visiting.delete(ref); done.add(ref)
  }
  cards.forEach((_, ref) => visit(ref))
  for (const lesson of lessons) {
    const declared = refs(lesson.questionRefs).sort()
    const actual = [...cards.values()].filter(q => q.lessonRef === lesson.lessonRef).map(q => q.questionRef).sort()
    if (JSON.stringify(declared) !== JSON.stringify(actual)) fail('LESSON_QUESTION_SET')
    moduleRoles.forEach(([role, title], order) => {
      const nodes = role === 'knowledge'
        ? [...normalizedPoints.values()].filter(p => p.lessonRef === lesson.lessonRef).map(p => ({ kind: 'knowledge_point', entityRef: p.knowledgePointRef }))
        : [...normalizedCards.values()].filter(q => q.lessonRef === lesson.lessonRef && (role === 'thinking_exchange' ? q.role === 'activity' : role === 'worked_example' ? q.role === 'example' : ['exercise', 'review'].includes(q.role))).map(q => ({ kind: 'question_card', entityRef: q.questionRef }))
      const moduleRef = `${lesson.lessonRef}:module:${role}`
      const moduleNodes = nodes.map((node, index) => {
        const entity = node.kind === 'knowledge_point' ? normalizedPoints.get(node.entityRef)! : normalizedCards.get(node.entityRef)!
        return { ...node, nodeRef: `${moduleRef}:node:${index + 1}`, order: index + 1, sourceBlockRefs: entity.sourceBlockRefs, figureRefs: entity.figureRefs }
      })
      contents.push({ type: 'TEXTBOOK_LESSON_MODULE', title, content: title, metadata: {
        textbookBlockKey: `${lesson.lessonRef}:module:${role}`, structuredKind: 'lesson_module', ragEligible: false,
        lessonRef: lesson.lessonRef, lessonModuleRole: role, lessonModule: { moduleRef, lessonRef: lesson.lessonRef, role, title, order: order + 1, nodes: moduleNodes },
      } })
    })
  }
  return { contents, artifactMetadata: { structuredTextbook: {
    schemaVersion: 'xiangyang.structured-textbook-rag/v3', textbookRef: book.textbook.textbookRef,
    packageSha256: digest(bookFile.raw), questionCardsSha256: digest(questionFile.raw), revision: book.revision,
    chapters: chapters.map(c => ({ chapterRef: c.chapterRef, title: c.title, lessons: c.lessons.map((l: Row) => ({ lessonRef: l.lessonRef, title: l.title, sectionCode: l.sectionCode })) })),
    figures: figureRows, counts: { sourcePages: pages.length, sourceBlocks: contents.filter(c => c.type === 'TEXTBOOK_SOURCE_BLOCK').length,
      lessons: lessons.length, lessonModules: lessons.length * 4, knowledgePoints: points.size, questionCards: cards.size, figures: figures.size },
    knowledgePointReview: 'pending_human_review', humanApproved: false,
  } } }
}

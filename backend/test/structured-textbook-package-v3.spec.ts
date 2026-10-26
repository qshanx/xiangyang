import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, rm, writeFile, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import sharp = require('sharp')
import { VerifiedTextbookImportService } from '../src/knowledge-admin/verified-textbook-import.service'
import { readStructuredTextbookPackageV3 } from '../src/knowledge-admin/structured-textbook-package-v3'

const sha256 = 'a'.repeat(64)
const pageTexts = ['🔺三角形定义。观察图形。比较。说明。解：略。填写（    ）并说明。', '回顾练习。填写（    ）并说明。']
function span(page: number, value: string) {
  const chars = Array.from(pageTexts[page - 1]); const start = chars.join('').indexOf(value)
  // Convert the JS UTF-16 offset to the source contract's codepoint offset.
  const offset = Array.from(chars.join('').slice(0, start)).length
  return { physicalPageNumber: page, start: offset, end: offset + Array.from(value).length }
}
const reviewedOutline = [{ chapterLabel: '', chapterTitle: '第一章', pageStart: 1, pageEnd: 2, sections: [
  { sectionNo: '1', sectionCode: '1-1', sectionTitle: '定义', pageNumber: 1 },
  { sectionNo: '2', sectionCode: '1-2', sectionTitle: '回顾', pageNumber: 2 },
] }]
async function fixture(mutate?: (book: any, questions: any) => void, consume?: (root: string, book: any) => Promise<any>) {
  const bytes = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#fff' } }).webp({ lossless: true }).toBuffer()
  const point = { knowledgePointRef: 'point:1', lessonRef: 'lesson:1', name: '三角形', textbookDefinition: '三角形定义。', definitionSourceSpans: [span(1, '三角形定义。')], figureRefs: ['figure:1'], reviewState: 'pending_human_review', aiExplanation: { label: 'AI整理', reviewState: 'pending_human_review', learningGoal: '认识三角形', article: '三角形的定义。', sections: [{ title: '边界', body: '不能把两条线段当作三角形。' }] } }
  const question = { questionRef: 'q:1', lessonRef: 'lesson:1', role: 'activity', sourceColumn: '思考与交流', stem: '', parts: [{ partRef: 'part:1', text: '比较。', subparts: [{ partRef: 'part:2', text: '说明。' }] }], options: [], originalText: '观察图形。比较。说明。', sourceSpans: [span(1, '观察图形。比较。说明。')], figureRefs: ['figure:1'], knowledgePointRefs: ['point:1'], mappingRationale: '比较三角形', reviewState: 'pending_human_review', answerKey: null, scoring: { mode: 'unscored', answerKey: null }, sourceSolution: { text: '解：略。', sourceSpans: [span(1, '解：略。')], figureRefs: [] } }
  const review = { ...question, questionRef: 'q:2', lessonRef: 'lesson:2', role: 'review', stem: '回顾练习。', parts: [], originalText: '回顾练习。', sourceSpans: [span(2, '回顾练习。')], figureRefs: [], sourceSolution: null, contextQuestionRefs: ['q:1'] }
  const questions = { schemaVersion: 'xiangyang.textbook-question-cards/local-v3', sourceSha256: sha256, cards: [question, review] }
  const book = { schemaVersion: 'xiangyang.textbook-local-review/v3', sourceSha256: sha256, revision: 'v18', textbook: { sourceSha256: sha256, physicalPageCount: 2, textbookRef: 'book:1' }, limits: { humanApproval: false, runtimeImported: false, embeddingsGenerated: false, studentAiCoachValidated: false, productionEnabled: false }, sourceCatalog: { sourcePages: pageTexts.map((originalText, i) => ({ originalText, physicalPageNumber: i + 1, sourcePageRef: `source-page:00${i + 1}` })), figures: [{ figureRef: 'figure:1', physicalPageNumber: 1, normalizedLTRB: [.1, .1, .5, .5], ownerQuestionRefs: ['q:1'], knowledgePointRefs: ['point:1'] }] }, structure: { chapters: [{ chapterRef: 'chapter:1', title: '第一章', lessons: [
    { lessonRef: 'lesson:1', sectionCode: '1-1', title: '定义', sourcePageRefs: ['source-page:001'], knowledgePoints: [point], questionRefs: ['q:1'] },
    { lessonRef: 'lesson:2', sectionCode: '1-2', title: '回顾', sourcePageRefs: ['source-page:002'], knowledgePoints: [], questionRefs: ['q:2'] },
  ] }] }, deliveryAssets: [{ figureRef: 'figure:1', dataUrl: 'data:image/webp;base64,' + bytes.toString('base64'), sha256: createHash('sha256').update(bytes).digest('hex'), originalPngSha256: 'b'.repeat(64), encoding: 'lossless_webp' }] }
  mutate?.(book, questions)
  const root = await mkdtemp(join(tmpdir(), 'textbook-v3-'))
  await Promise.all([writeFile(join(root, 'book.json'), JSON.stringify(book)), writeFile(join(root, 'cards.json'), JSON.stringify(questions))])
  try { if (consume) return await consume(root, book); return await readStructuredTextbookPackageV3({ bookPackagePath: join(root, 'book.json'), questionCardsPath: join(root, 'cards.json'), source: { sha256, pageCount: 2 }, pageTexts, reviewedOutline }) }
  finally { await rm(root, { recursive: true, force: true }) }
}
test('native v3 preserves cross-lesson points, unnumbered figures, nested parts, source solutions and Unicode spans', async () => {
  const result = await fixture()
  const metadata: any = result.artifactMetadata.structuredTextbook
  assert.deepEqual({ ...metadata.counts, sourceBlocks: undefined }, { sourcePages: 2, sourceBlocks: undefined, lessons: 2, lessonModules: 8, knowledgePoints: 1, questionCards: 2, figures: 1 })
  const cards: any[] = result.contents.filter(c => c.type === 'TEXTBOOK_QUESTION_CARD')
  assert.equal(cards[0].metadata.questionCard.parts[0].subparts[0].text, '说明。')
  assert.equal(cards[0].metadata.questionCard.displayMode, 'original_text', 'uncovered source instructions require the complete original body')
  assert.equal(cards[0].content, '观察图形。比较。说明。')
  assert.deepEqual(cards[1].metadata.questionCard.contextQuestionRefs, ['q:1'])
  assert.deepEqual(cards[1].metadata.knowledgePointKeys, ['point:1'])
  assert(cards.every(c => c.metadata.ragEligible === false))
  assert(result.contents.filter(c => c.metadata?.contentRole === 'solution').every(c => c.metadata?.ragEligible === false))
  assert(result.contents.find(c => c.type === 'TEXTBOOK_KNOWLEDGE_POINT')!.content.includes('不能把两条线段'))
  assert.equal(metadata.humanApproved, false)
  const modules: any[] = result.contents.filter(c => c.type === 'TEXTBOOK_LESSON_MODULE')
  assert.deepEqual(modules.slice(0, 4).map(c => c.metadata.lessonModuleRole), ['knowledge', 'thinking_exchange', 'worked_example', 'practice'])
  assert(modules[0].metadata.lessonModule.nodes[0].sourceBlockRefs.length > 0)
  assert.equal(modules[0].metadata.lessonModule.nodes[0].order, 1)
})
test('native v3 uses the original body when structured fragments lose fill-in spaces', async () => {
  for (const stem of ['填写（）并说明。', '填写（ ）并说明。']) {
    const result = await fixture((_book, q) => { Object.assign(q.cards[1], { stem, originalText: '填写（    ）并说明。', sourceSpans: [span(2, '填写（    ）并说明。')] }) })
    const card: any = result.contents.find(c => c.metadata?.questionRef === 'q:2')!.metadata!.questionCard
    assert.equal(card.displayMode, 'original_text', 'meaningful fill-in spaces must not be normalized away')
    assert.equal(card.originalText, '填写（    ）并说明。')
  }
})
test('native v3 reconstructs definition and original solution spaces from source spans', async () => {
  const result = await fixture((book, q) => {
    Object.assign(book.structure.chapters[0].lessons[0].knowledgePoints[0], { textbookDefinition: '填写（）并说明。', definitionSourceSpans: [span(1, '填写（    ）并说明。')] })
    Object.assign(q.cards[0].sourceSolution, { text: '填写（）并说明。', sourceSpans: [span(1, '填写（    ）并说明。')] })
    Object.assign(q.cards[1], { stem: '', originalText: '填写（    ）并说明。', sourceSpans: [span(2, '填写（    ）并说明。')], parts: [{ partRef: 'fill', text: '填写（）并说明。', sourceSpans: [span(2, '填写（    ）并说明。')] }] })
  })
  const point: any = result.contents.find(c => c.type === 'TEXTBOOK_KNOWLEDGE_POINT')!.metadata!.knowledgePoint
  const card: any = result.contents.find(c => c.metadata?.questionRef === 'q:1')!.metadata!.questionCard
  assert.equal(point.textbookDefinition, '填写（    ）并说明。')
  assert.equal(card.sourceSolution.text, '填写（    ）并说明。')
  const partCard: any = result.contents.find(c => c.metadata?.questionRef === 'q:2')!.metadata!.questionCard
  assert.equal(partCard.parts[0].text, '填写（    ）并说明。')
})
test('native v3 rejects forged source text and wrong point ownership', async () => {
  await assert.rejects(fixture((b, q) => { q.cards[0].originalText = '编造的原文' }), /QUESTION_ORIGINAL_TEXT/)
  await assert.rejects(fixture((b, q) => { q.cards[1].knowledgePointRefs = ['unknown'] }), /QUESTION_POINT/)
  await assert.rejects(fixture((b) => { b.structure.chapters[0].lessons[0].knowledgePoints[0].definitionSourceSpans[0].start = 0 }), /POINT_SOURCE_TEXT/)
})
test('native v3 rejects corrupted or external images and missing ownership', async () => {
  await assert.rejects(fixture(b => { b.deliveryAssets[0].sha256 = 'c'.repeat(64) }), /FIGURE_BYTES/)
  await assert.rejects(fixture(b => { b.deliveryAssets[0].dataUrl = 'https://external.invalid/figure.webp' }), /FIGURE_ASSET/)
  await assert.rejects(fixture(b => { b.sourceCatalog.figures[0].ownerQuestionRefs = [] }), /FIGURE_OWNER_LINK/)
})
test('native v3 rejects missing reverse question, solution and article figure ownership', async () => {
  await assert.rejects(fixture((_b, q) => { q.cards[0].figureRefs = [] }), /FIGURE_REVERSE_LINK/)
  await assert.rejects(fixture(b => { b.sourceCatalog.figures[0].solutionOwnerQuestionRefs = ['q:1'] }), /FIGURE_REVERSE_LINK/)
  await assert.rejects(fixture(b => { b.structure.chapters[0].lessons[0].knowledgePoints[0].figureRefs = [] }), /FIGURE_REVERSE_LINK/)
})
test('native v3 rejects a question span that includes its hidden original solution', async () => {
  await assert.rejects(fixture((_b, q) => { q.cards[0].sourceSpans.push(span(1, '解：略。')); delete q.cards[0].originalText }), /SOLUTION_OVERLAP/)
})
test('native v3 rejects circular context, scoring and fabricated approval', async () => {
  await assert.rejects(fixture((b, q) => { q.cards[0].contextQuestionRefs = ['q:2'] }), /CONTEXT_CYCLE/)
  await assert.rejects(fixture((b, q) => { q.cards[0].answerKey = 'A' }), /QUESTION_REVIEW_SCORING/)
  await assert.rejects(fixture(b => { b.limits.humanApproval = true }), /REVIEW_STATE/)
})
test('native v3 rejects incomplete lesson inventories and a different source', async () => {
  await assert.rejects(fixture(b => { b.structure.chapters[0].lessons[1].questionRefs = [] }), /LESSON_QUESTION_SET/)
  await assert.rejects(fixture(b => { b.sourceSha256 = 'c'.repeat(64) }), /SOURCE_IDENTITY/)
})
test('native v3 accepts whole-book payloads above 16 MiB while bounding book and card files separately', async () => {
  const result = await fixture(book => { book.padding = 'x'.repeat(17 * 1024 * 1024) })
  assert.equal(result.artifactMetadata.structuredTextbook.counts.questionCards, 2)
  await assert.rejects(fixture(book => { book.padding = 'x'.repeat(64 * 1024 * 1024) }), /STRUCTURED_TEXTBOOK_V3_FILE_SIZE/)
  await assert.rejects(fixture((_book, questions) => { questions.padding = 'x'.repeat(16 * 1024 * 1024) }), /STRUCTURED_TEXTBOOK_V3_FILE_SIZE/)
})

test('verified import prepare accepts a whole-book v3 package through the real ingress size checks', async () => {
  let accepted = 0
  const prepared = await fixture(book => { book.padding = 'x'.repeat(17 * 1024 * 1024) }, async (root, book) => {
    const manifestPath = join(root, 'manifest.json'), sourcePath = join(root, 'source.pdf')
    await writeFile(sourcePath, '%PDF-synthetic-size-boundary')
    await writeFile(manifestPath, JSON.stringify({ schemaVersion: 1, source: { sha256, pageCount: 2, grade: 8, subject: 'math', volume: 'upper' }, review: { status: 'approved', checkedPageNumbers: [1, 2], failedPageNumbers: [] }, pages: pageTexts.map((text, i) => ({ pageNumber: i + 1, text })), outline: reviewedOutline.map(o => ({ ...o, chapterNo: 1, chapterLabel: '第一章', confidence: 'high' })) }))
    const upload = async (path: string, originalname: string) => ({ path, originalname, size: (await stat(path)).size } as Express.Multer.File)
    const service = new VerifiedTextbookImportService({ acceptVerifiedTextbook: async () => { accepted++; return { documentId: 1, status: 'building' } } } as any)
    return service.prepare({ knowledgeBaseId: 56, actorId: 1, source: await upload(sourcePath, 'source.pdf'), manifest: await upload(manifestPath, 'manifest.json'), bookPackage: await upload(join(root, 'book.json'), 'book.json'), questionCards: await upload(join(root, 'cards.json'), 'cards.json') })
  })
  assert.equal(accepted, 1)
  assert.equal(prepared.candidate.artifactMetadata.structuredTextbook.counts.questionCards, 2)
})

import * as assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { readStructuredTextbookPackageV2 } from '../src/knowledge-admin/structured-textbook-package-v2'

const SOURCE_HASH = 'a'.repeat(64)
const pageTexts = ['第 1 页教材正文 如图1-1，教材正文', '第 2 页教材正文']
const reviewedOutline = [{
  chapterNo: 1,
  chapterLabel: '',
  chapterTitle: '第一章',
  pageStart: 1,
  pageEnd: 2,
  confidence: 'high' as const,
  sections: [{ sectionNo: '1', sectionCode: '1-1', sectionTitle: '第一节', pageNumber: 1 }],
}]

function bookPackage(sourcePageRefs: string[]) {
  return {
    schemaVersion: 'xiangyang.textbook-knowledge-package/v2',
    packageScope: 'local_structured_candidate_only',
    textbook: { textbookRef: 'grade7-math-upper', sourceSha256: SOURCE_HASH, physicalPageCount: 2, sourceReview: { allPhysicalPagesVisuallyReviewed: true } },
    limits: { humanApproval: false, runtimeImported: false, embeddingsGenerated: false, studentAiCoachValidated: false, productionEnabled: false },
    contracts: { aiCoach: { questionCardRule: '题卡仅供后续受控调用' }, wrongBook: { textbookQuestionImmutable: true, noGeneratedAnswerKey: true } },
    sourceCatalog: {
      sourcePages: pageTexts.map((originalText, index) => ({ physicalPageNumber: index + 1, sourcePageRef: `source-page:${String(index + 1).padStart(3, '0')}`, originalText })),
      figures: [],
      sourceBlocks: [{
        sourceBlockRef: 'source-block:1', lessonRef: 'lesson:1', physicalPageNumbers: [1], sourcePageRefs,
        category: 'explanation', originalText: pageTexts[0], figureRefs: [],
      }],
    },
    structure: { chapters: [{
      chapterRef: 'chapter:1', title: '第一章', lessons: [{
        lessonRef: 'lesson:1', sectionCode: '1-1', title: '第一节', sourcePageRefs: ['source-page:001'], sourceReviewState: 'source_checked',
        originalTextbookContent: { allSourceBlockRefs: ['source-block:1'] }, knowledgePoints: [],
        thinkingAndExercises: { questionRefs: [], exerciseBlockRefs: [], sourceQuestionCount: 0 },
      }],
    }] },
  }
}

async function read(sourcePageRefs: string[], input: { mutateBook?: (book: any) => void; cards?: any[]; reviewedOutline?: typeof reviewedOutline | null } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'structured-textbook-package-'))
  const bookPath = join(root, 'book.json')
  const questionPath = join(root, 'questions.json')
  const book = bookPackage(sourcePageRefs)
  input.mutateBook?.(book)
  await writeFile(bookPath, JSON.stringify(book))
  await writeFile(questionPath, JSON.stringify({ schemaVersion: 'xiangyang.textbook-question-cards/v2', packageRef: 'grade7-math-upper', sourceSha256: SOURCE_HASH, cards: input.cards || [] }))
  return {
    root,
    result: () => readStructuredTextbookPackageV2({ bookPackagePath: bookPath, questionCardsPath: questionPath, source: { sha256: SOURCE_HASH, pageCount: 2 }, pageTexts, reviewedOutline: input.reviewedOutline === null ? undefined : input.reviewedOutline || reviewedOutline }),
  }
}

test('structured textbook package requires each source block page reference to match its physical page', async () => {
  const valid = await read(['source-page:001'])
  const mismatch = await read(['source-page:002'])
  try {
    const parsed = await valid.result()
    assert.equal(parsed.contents[0].pageNumber, 1)
    await assert.rejects(mismatch.result(), /STRUCTURED_TEXTBOOK_PACKAGE_SOURCE_BLOCK_PAGE_LINK/)
  } finally {
    await Promise.all([rm(valid.root, { recursive: true, force: true }), rm(mismatch.root, { recursive: true, force: true })])
  }
})

test('structured textbook package derives the four ordered lesson modules from source roles and question cards', async () => {
  const question = {
    questionRef: 'question:1', lessonRef: 'lesson:1',
    display: { sequenceLabel: '练习 1', sourceColumn: '练习', stem: pageTexts[0], parts: [], options: [], figureRefs: [] },
    classification: { kind: 'exercise', questionType: 'short_answer', originalQuestion: true },
    interaction: { answerMode: 'text', requiresFigure: false, allowAiCoachFollowUp: true, allowWrongBookAttempt: true },
    bindings: { moduleRef: 'lesson:1', sourceBlockRefs: ['source-block:exercise'], sourcePageRefs: ['source-page:001'], knowledgePointRefs: [], figureRefs: [], knowledgePointBindingState: 'needs_review' },
    availability: 'source_ready_knowledge_point_pending_review',
    scoring: { mode: 'unscored', originalAnswerState: 'not_recorded', answerKey: null, sourceSolutionBlockRefs: [], aiAnswerState: 'not_generated' },
  }
  const valid = await read(['source-page:001'], { mutateBook: book => {
    const lesson = book.structure.chapters[0].lessons[0]
    book.sourceCatalog.sourceBlocks.push(
      { sourceBlockRef: 'source-block:activity', lessonRef: 'lesson:1', physicalPageNumbers: [1], sourcePageRefs: ['source-page:001'], category: 'activity', originalText: pageTexts[0], figureRefs: [] },
      { sourceBlockRef: 'source-block:example', lessonRef: 'lesson:1', physicalPageNumbers: [1], sourcePageRefs: ['source-page:001'], category: 'example', originalText: pageTexts[0], figureRefs: [] },
      { sourceBlockRef: 'source-block:solution', lessonRef: 'lesson:1', physicalPageNumbers: [1], sourcePageRefs: ['source-page:001'], category: 'solution', originalText: pageTexts[0], figureRefs: [] },
      { sourceBlockRef: 'source-block:exercise', lessonRef: 'lesson:1', physicalPageNumbers: [1], sourcePageRefs: ['source-page:001'], category: 'exercise', originalText: pageTexts[0], figureRefs: [] },
    )
    lesson.originalTextbookContent.allSourceBlockRefs.push('source-block:activity', 'source-block:example', 'source-block:solution', 'source-block:exercise')
    lesson.knowledgePoints = [{
      knowledgePointRef: 'knowledge-point:1', lessonRef: 'lesson:1', name: '教材知识点', textbookDefinition: pageTexts[0], sourceBlockRefs: ['source-block:1'], figureRefs: [],
      sourceGroundingState: 'source_checked', reviewState: 'pending',
      aiExplanation: { label: 'AI整理', article: '只依据教材原文整理。', learningGoal: '理解教材知识点。', reviewState: 'pending_human_review', provenance: '逐页来源校验。' },
    }]
    lesson.thinkingAndExercises = { questionRefs: ['question:1'], exerciseBlockRefs: ['source-block:exercise'], sourceQuestionCount: 1 }
  }, cards: [question] })
  try {
    const parsed = await valid.result()
    const modules = parsed.contents.filter(content => content.type === 'TEXTBOOK_LESSON_MODULE')
    assert.equal(modules.length, 4)
    assert.deepEqual(modules.map(module => module.metadata?.lessonModuleRole), ['knowledge', 'thinking_exchange', 'worked_example', 'practice'])
    assert.ok(modules.every(module => module.metadata?.ragEligible === false))
    assert.deepEqual((modules[0].metadata?.lessonModule as any).nodes.map((node: any) => node.entityRef), ['knowledge-point:1'])
    assert.deepEqual((modules[1].metadata?.lessonModule as any).nodes.map((node: any) => node.entityRef), ['source-block:activity'])
    assert.deepEqual((modules[2].metadata?.lessonModule as any).nodes.map((node: any) => node.entityRef), ['source-block:example', 'source-block:solution'])
    assert.deepEqual((modules[3].metadata?.lessonModule as any).nodes.map((node: any) => node.entityRef), ['source-block:exercise', 'question:1'])
  } finally {
    await rm(valid.root, { recursive: true, force: true })
  }
})

test('structured textbook package rejects source block text that is not on its declared page', async () => {
  const mismatch = await read(['source-page:001'], { mutateBook: book => { book.sourceCatalog.sourceBlocks[0].originalText = pageTexts[1] } })
  try {
    await assert.rejects(mismatch.result(), /STRUCTURED_TEXTBOOK_PACKAGE_SOURCE_BLOCK_TEXT_LINK/)
  } finally {
    await rm(mismatch.root, { recursive: true, force: true })
  }
})

test('structured textbook package requires a source block to be split at physical-page boundaries', async () => {
  const mismatch = await read(['source-page:001', 'source-page:002'], { mutateBook: book => {
    book.sourceCatalog.sourceBlocks[0].physicalPageNumbers = [1, 2]
    book.sourceCatalog.sourceBlocks[0].originalText = pageTexts[0]
  } })
  try {
    await assert.rejects(mismatch.result(), /STRUCTURED_TEXTBOOK_PACKAGE_SOURCE_BLOCK_SINGLE_PAGE/)
  } finally {
    await rm(mismatch.root, { recursive: true, force: true })
  }
})

test('structured textbook package rejects a block outside its lesson page set or omitted from that lesson block set', async () => {
  const wrongPage = await read(['source-page:002'], { mutateBook: book => {
    book.sourceCatalog.sourceBlocks[0].physicalPageNumbers = [2]
    book.sourceCatalog.sourceBlocks[0].originalText = pageTexts[1]
  } })
  const omitted = await read(['source-page:001'], { mutateBook: book => {
    book.structure.chapters[0].lessons[0].originalTextbookContent.allSourceBlockRefs = []
  } })
  try {
    await assert.rejects(wrongPage.result(), /STRUCTURED_TEXTBOOK_PACKAGE_LESSON_BLOCK_PAGE_LINK/)
    await assert.rejects(omitted.result(), /STRUCTURED_TEXTBOOK_PACKAGE_LESSON_BLOCK_SET/)
  } finally {
    await Promise.all([rm(wrongPage.root, { recursive: true, force: true }), rm(omitted.root, { recursive: true, force: true })])
  }
})

test('structured textbook package keeps source-block figure references and rejects inconsistent question bindings', async () => {
  const question = {
    questionRef: 'question:1', lessonRef: 'lesson:1',
    display: { sequenceLabel: '例 1', sourceColumn: '例题', stem: '题干', parts: [], options: [], figureRefs: ['figure:1'] },
    classification: { kind: 'example', questionType: 'short_answer', originalQuestion: true },
    interaction: { answerMode: 'text', requiresFigure: true, allowAiCoachFollowUp: true, allowWrongBookAttempt: true },
    bindings: { moduleRef: 'lesson:1', sourceBlockRefs: ['source-block:1'], sourcePageRefs: ['source-page:002'], knowledgePointRefs: [], figureRefs: ['figure:1'], knowledgePointBindingState: 'needs_review' },
    availability: 'source_ready_knowledge_point_pending_review',
    scoring: { mode: 'unscored', originalAnswerState: 'not_recorded', answerKey: null, sourceSolutionBlockRefs: [], aiAnswerState: 'not_generated' },
  }
  const figure = { figureRef: 'figure:1', physicalPageNumber: 1, printedFigureTokens: ['图1-1'] }
  const valid = await read(['source-page:001'], { mutateBook: book => {
    book.sourceCatalog.figures = [figure]
    book.sourceCatalog.sourceBlocks[0].figureRefs = ['figure:1']
  } })
  const cardMismatch = await read(['source-page:001'], { mutateBook: book => {
    book.sourceCatalog.figures = [figure]
    book.sourceCatalog.sourceBlocks[0].figureRefs = ['figure:1']
    book.structure.chapters[0].lessons[0].thinkingAndExercises.questionRefs = ['question:1']
  }, cards: [question] })
  try {
    const parsed = await valid.result()
    assert.deepEqual(parsed.contents[0].metadata?.figureRefs, ['figure:1'])
    await assert.rejects(cardMismatch.result(), /STRUCTURED_TEXTBOOK_PACKAGE_QUESTION_BLOCK_PAGE_LINK/)
  } finally {
    await Promise.all([rm(valid.root, { recursive: true, force: true }), rm(cardMismatch.root, { recursive: true, force: true })])
  }
})

test('structured textbook package requires a reviewed directory and an explicitly named figure for a question', async () => {
  const noOutline = await read(['source-page:001'], { reviewedOutline: null })
  const question = {
    questionRef: 'question:1', lessonRef: 'lesson:1',
    display: { sequenceLabel: '例 1', sourceColumn: '例题', stem: '如图1-1，教材正文', parts: [], options: [], figureRefs: ['figure:1'] },
    classification: { kind: 'example', questionType: 'short_answer', originalQuestion: true },
    interaction: { answerMode: 'text', requiresFigure: true, allowAiCoachFollowUp: true, allowWrongBookAttempt: true },
    bindings: { moduleRef: 'lesson:1', sourceBlockRefs: ['source-block:1'], sourcePageRefs: ['source-page:001'], knowledgePointRefs: [], figureRefs: ['figure:1'], knowledgePointBindingState: 'needs_review' },
    availability: 'source_ready_knowledge_point_pending_review',
    scoring: { mode: 'unscored', originalAnswerState: 'not_recorded', answerKey: null, sourceSolutionBlockRefs: [], aiAnswerState: 'not_generated' },
  }
  const named = await read(['source-page:001'], { mutateBook: book => {
    book.sourceCatalog.figures = [{ figureRef: 'figure:1', physicalPageNumber: 1, printedFigureTokens: ['图1-1'] }]
    book.sourceCatalog.sourceBlocks[0].figureRefs = ['figure:1']
    book.structure.chapters[0].lessons[0].thinkingAndExercises.questionRefs = ['question:1']
  }, cards: [question] })
  const unnamed = await read(['source-page:001'], { mutateBook: book => {
    book.sourceCatalog.figures = [{ figureRef: 'figure:1', physicalPageNumber: 1, printedFigureTokens: ['图1-1'] }]
    book.sourceCatalog.sourceBlocks[0].figureRefs = ['figure:1']
    book.structure.chapters[0].lessons[0].thinkingAndExercises.questionRefs = ['question:1']
  }, cards: [{ ...question, display: { ...question.display, stem: '教材正文' } }] })
  try {
    await assert.rejects(noOutline.result(), /STRUCTURED_TEXTBOOK_PACKAGE_REVIEWED_OUTLINE/)
    const parsed = await named.result()
    assert.equal(parsed.contents.find(content => content.type === 'TEXTBOOK_QUESTION_CARD')?.pageNumber, 1)
    await assert.rejects(unnamed.result(), /STRUCTURED_TEXTBOOK_PACKAGE_QUESTION_FIGURE_EXPLICIT_LINK/)
  } finally {
    await Promise.all([rm(noOutline.root, { recursive: true, force: true }), rm(named.root, { recursive: true, force: true }), rm(unnamed.root, { recursive: true, force: true })])
  }
})

test('structured textbook package rejects question text that cannot be read on its declared source page', async () => {
  const question = {
    questionRef: 'question:1', lessonRef: 'lesson:1',
    display: { sequenceLabel: '练习 1', sourceColumn: '练习', stem: '教材页中不存在的题干', parts: [], options: [], figureRefs: [] },
    classification: { kind: 'exercise', questionType: 'short_answer', originalQuestion: true },
    interaction: { answerMode: 'text', requiresFigure: false, allowAiCoachFollowUp: true, allowWrongBookAttempt: true },
    bindings: { moduleRef: 'lesson:1', sourceBlockRefs: ['source-block:1'], sourcePageRefs: ['source-page:001'], knowledgePointRefs: [], figureRefs: [], knowledgePointBindingState: 'needs_review' },
    availability: 'source_ready_knowledge_point_pending_review',
    scoring: { mode: 'unscored', originalAnswerState: 'not_recorded', answerKey: null, sourceSolutionBlockRefs: [], aiAnswerState: 'not_generated' },
  }
  const mismatch = await read(['source-page:001'], { mutateBook: book => { book.structure.chapters[0].lessons[0].thinkingAndExercises.questionRefs = ['question:1'] }, cards: [question] })
  try {
    await assert.rejects(mismatch.result(), /STRUCTURED_TEXTBOOK_PACKAGE_QUESTION_TEXT_LINK/)
  } finally {
    await rm(mismatch.root, { recursive: true, force: true })
  }
})

test('structured textbook package rejects unnecessary source pages on a question', async () => {
  const question = {
    questionRef: 'question:1', lessonRef: 'lesson:1',
    display: { sequenceLabel: '练习 1', sourceColumn: '练习', stem: pageTexts[1], parts: [], options: [], figureRefs: [] },
    classification: { kind: 'exercise', questionType: 'short_answer', originalQuestion: true },
    interaction: { answerMode: 'text', requiresFigure: false, allowAiCoachFollowUp: true, allowWrongBookAttempt: true },
    bindings: { moduleRef: 'lesson:1', sourceBlockRefs: ['source-block:1'], sourcePageRefs: ['source-page:001', 'source-page:002'], knowledgePointRefs: [], figureRefs: [], knowledgePointBindingState: 'needs_review' },
    availability: 'source_ready_knowledge_point_pending_review',
    scoring: { mode: 'unscored', originalAnswerState: 'not_recorded', answerKey: null, sourceSolutionBlockRefs: [], aiAnswerState: 'not_generated' },
  }
  const mismatch = await read(['source-page:001'], { mutateBook: book => { book.structure.chapters[0].lessons[0].thinkingAndExercises.questionRefs = ['question:1'] }, cards: [question] })
  try {
    await assert.rejects(mismatch.result(), /STRUCTURED_TEXTBOOK_PACKAGE_QUESTION_BLOCK_PAGE_LINK/)
  } finally {
    await rm(mismatch.root, { recursive: true, force: true })
  }
})

test('structured textbook package rejects question text that is not in its bound source blocks', async () => {
  const question = {
    questionRef: 'question:1', lessonRef: 'lesson:1',
    display: { sequenceLabel: '练习 1', sourceColumn: '练习', stem: '教材正文', parts: [], options: [], figureRefs: [] },
    classification: { kind: 'exercise', questionType: 'short_answer', originalQuestion: true },
    interaction: { answerMode: 'text', requiresFigure: false, allowAiCoachFollowUp: true, allowWrongBookAttempt: true },
    bindings: { moduleRef: 'lesson:1', sourceBlockRefs: ['source-block:1'], sourcePageRefs: ['source-page:001'], knowledgePointRefs: [], figureRefs: [], knowledgePointBindingState: 'needs_review' },
    availability: 'source_ready_knowledge_point_pending_review',
    scoring: { mode: 'unscored', originalAnswerState: 'not_recorded', answerKey: null, sourceSolutionBlockRefs: [], aiAnswerState: 'not_generated' },
  }
  const mismatch = await read(['source-page:001'], { mutateBook: book => {
    book.sourceCatalog.sourceBlocks[0].originalText = '第 1 页'
    book.structure.chapters[0].lessons[0].thinkingAndExercises.questionRefs = ['question:1']
  }, cards: [question] })
  try {
    await assert.rejects(mismatch.result(), /STRUCTURED_TEXTBOOK_PACKAGE_QUESTION_BLOCK_TEXT_LINK/)
  } finally {
    await rm(mismatch.root, { recursive: true, force: true })
  }
})

test('source questions retain their original lesson module when no knowledge-point relation is proven', async () => {
  const question = {
    questionRef: 'question:1', lessonRef: 'lesson:1',
    display: { sequenceLabel: '复习题 1', sourceColumn: '复习题', stem: pageTexts[0], parts: [], options: [], figureRefs: [] },
    classification: { kind: 'exercise', questionType: 'short_answer', originalQuestion: true },
    interaction: { answerMode: 'text', requiresFigure: false, allowAiCoachFollowUp: false, allowWrongBookAttempt: false },
    bindings: { moduleRef: 'lesson:1', sourceBlockRefs: ['source-block:1'], sourcePageRefs: ['source-page:001'], knowledgePointRefs: [], figureRefs: [], knowledgePointBindingState: 'needs_review' },
    availability: 'source_ready_knowledge_point_pending_review',
    scoring: { mode: 'unscored', originalAnswerState: 'not_recorded', answerKey: null, sourceSolutionBlockRefs: [], aiAnswerState: 'not_generated' },
  }
  const valid = await read(['source-page:001'], { mutateBook: book => {
    book.structure.chapters[0].lessons[0].thinkingAndExercises.questionRefs = ['question:1']
  }, cards: [question] })
  const mismatch = await read(['source-page:001'], { mutateBook: book => {
    book.structure.chapters[0].lessons[0].thinkingAndExercises.questionRefs = ['question:1']
  }, cards: [{ ...question, bindings: { ...question.bindings, moduleRef: 'lesson:other' } }] })
  try {
    const parsed = await valid.result()
    const card = parsed.contents.find(content => content.type === 'TEXTBOOK_QUESTION_CARD')
    assert.equal(card?.metadata?.moduleRef, 'lesson:1')
    assert.deepEqual(card?.metadata?.knowledgePointKeys, [])
    await assert.rejects(mismatch.result(), /STRUCTURED_TEXTBOOK_PACKAGE_QUESTION_MODULE_LINK/)
  } finally {
    await Promise.all([rm(valid.root, { recursive: true, force: true }), rm(mismatch.root, { recursive: true, force: true })])
  }
})

test('source questions reject a cross-lesson block or a source-checked point without a shared source block', async () => {
  const question = {
    questionRef: 'question:1', lessonRef: 'lesson:1',
    display: { sequenceLabel: '练习 1', sourceColumn: '练习', stem: pageTexts[0], parts: [], options: [], figureRefs: [] },
    classification: { kind: 'exercise', questionType: 'short_answer', originalQuestion: true },
    interaction: { answerMode: 'text', requiresFigure: false, allowAiCoachFollowUp: false, allowWrongBookAttempt: false },
    bindings: { moduleRef: 'lesson:1', sourceBlockRefs: ['source-block:1'], sourcePageRefs: ['source-page:001'], knowledgePointRefs: ['knowledge-point:other-source'], figureRefs: [], knowledgePointBindingState: 'source_checked' },
    availability: 'knowledge_point_ready',
    scoring: { mode: 'unscored', originalAnswerState: 'not_recorded', answerKey: null, sourceSolutionBlockRefs: [], aiAnswerState: 'not_generated' },
  }
  const mismatchedPoint = await read(['source-page:001'], { mutateBook: book => {
    const lesson = book.structure.chapters[0].lessons[0]
    book.sourceCatalog.sourceBlocks.push({ sourceBlockRef: 'source-block:2', lessonRef: 'lesson:1', physicalPageNumbers: [1], sourcePageRefs: ['source-page:001'], category: 'explanation', originalText: pageTexts[0], figureRefs: [] })
    lesson.originalTextbookContent.allSourceBlockRefs.push('source-block:2')
    lesson.knowledgePoints = [{
      knowledgePointRef: 'knowledge-point:other-source', lessonRef: 'lesson:1', name: '另一段教材依据', textbookDefinition: pageTexts[0], sourceBlockRefs: ['source-block:2'], figureRefs: [],
      sourceGroundingState: 'source_checked', reviewState: 'pending',
      aiExplanation: { label: 'AI整理', article: '仅依据另一教材块。', learningGoal: '核对来源。', reviewState: 'pending_human_review', provenance: '逐页来源校验。' },
    }]
    lesson.thinkingAndExercises.questionRefs = ['question:1']
  }, cards: [question] })
  const crossLessonOutline = [{
    ...reviewedOutline[0],
    sections: [
      reviewedOutline[0].sections[0],
      { sectionNo: '2', sectionCode: '1-2', sectionTitle: '第二节', pageNumber: 2 },
    ],
  }]
  const crossLesson = await read(['source-page:001'], { mutateBook: book => {
    book.sourceCatalog.sourceBlocks.push({ sourceBlockRef: 'source-block:2', lessonRef: 'lesson:2', physicalPageNumbers: [2], sourcePageRefs: ['source-page:002'], category: 'exercise', originalText: pageTexts[1], figureRefs: [] })
    book.structure.chapters[0].lessons.push({
      lessonRef: 'lesson:2', sectionCode: '1-2', title: '第二节', sourcePageRefs: ['source-page:002'], sourceReviewState: 'source_checked',
      originalTextbookContent: { allSourceBlockRefs: ['source-block:2'] }, knowledgePoints: [],
      thinkingAndExercises: { questionRefs: [], exerciseBlockRefs: ['source-block:2'], sourceQuestionCount: 0 },
    })
    book.structure.chapters[0].lessons[0].thinkingAndExercises.questionRefs = ['question:1']
  }, cards: [{
    ...question,
    display: { ...question.display, stem: pageTexts[1] },
    bindings: { ...question.bindings, sourceBlockRefs: ['source-block:2'], sourcePageRefs: ['source-page:002'], knowledgePointRefs: [], knowledgePointBindingState: 'needs_review' },
  }], reviewedOutline: crossLessonOutline })
  const crossLessonSolution = await read(['source-page:001'], { mutateBook: book => {
    book.sourceCatalog.sourceBlocks.push({ sourceBlockRef: 'source-block:2', lessonRef: 'lesson:2', physicalPageNumbers: [1], sourcePageRefs: ['source-page:001'], category: 'exercise', originalText: pageTexts[0], figureRefs: [] })
    book.structure.chapters[0].lessons.push({
      lessonRef: 'lesson:2', sectionCode: '1-2', title: '第二节', sourcePageRefs: ['source-page:001'], sourceReviewState: 'source_checked',
      originalTextbookContent: { allSourceBlockRefs: ['source-block:2'] }, knowledgePoints: [],
      thinkingAndExercises: { questionRefs: [], exerciseBlockRefs: ['source-block:2'], sourceQuestionCount: 0 },
    })
    book.structure.chapters[0].lessons[0].thinkingAndExercises.questionRefs = ['question:1']
  }, cards: [{
    ...question,
    bindings: { ...question.bindings, knowledgePointRefs: [], knowledgePointBindingState: 'needs_review' },
    availability: 'source_ready_knowledge_point_pending_review',
    scoring: { ...question.scoring, sourceSolutionBlockRefs: ['source-block:2'] },
  }], reviewedOutline: [{
    ...reviewedOutline[0], sections: [
      reviewedOutline[0].sections[0],
      { sectionNo: '2', sectionCode: '1-2', sectionTitle: '第二节', pageNumber: 1 },
    ],
  }] })
  try {
    await assert.rejects(mismatchedPoint.result(), /STRUCTURED_TEXTBOOK_PACKAGE_QUESTION_KNOWLEDGE_POINT_BLOCK_LINK/)
    await assert.rejects(crossLesson.result(), /STRUCTURED_TEXTBOOK_PACKAGE_QUESTION_BLOCK_LESSON_LINK/)
    await assert.rejects(crossLessonSolution.result(), /STRUCTURED_TEXTBOOK_PACKAGE_QUESTION_SOLUTION_LESSON_LINK/)
  } finally {
    await Promise.all([rm(mismatchedPoint.root, { recursive: true, force: true }), rm(crossLesson.root, { recursive: true, force: true }), rm(crossLessonSolution.root, { recursive: true, force: true })])
  }
})

test('structured textbook package rejects a source block that links a figure from another physical page', async () => {
  const mismatch = await read(['source-page:001'], { mutateBook: book => {
    book.sourceCatalog.figures = [{ figureRef: 'figure:2', physicalPageNumber: 2 }]
    book.sourceCatalog.sourceBlocks[0].figureRefs = ['figure:2']
  } })
  try {
    await assert.rejects(mismatch.result(), /STRUCTURED_TEXTBOOK_PACKAGE_SOURCE_BLOCK_FIGURE_PAGE_LINK/)
  } finally {
    await rm(mismatch.root, { recursive: true, force: true })
  }
})

test('structured textbook package anchors chapter and lesson metadata to the reviewed outline', async () => {
  const valid = await read(['source-page:001'], { mutateBook: book => { book.structure.chapters[0].lessons[0].sectionCode = 'client-tampered-code' } })
  const mismatch = await read(['source-page:001'], { mutateBook: book => { book.structure.chapters[0].title = '第二章' } })
  try {
    const parsed = await valid.result()
    assert.equal(parsed.contents[0].metadata?.sectionCode, '1-1')
    await assert.rejects(mismatch.result(), /STRUCTURED_TEXTBOOK_PACKAGE_STRUCTURE_OUTLINE_CHAPTER_LINK/)
  } finally {
    await Promise.all([rm(valid.root, { recursive: true, force: true }), rm(mismatch.root, { recursive: true, force: true })])
  }
})

test('knowledge-point candidates keep an exact textbook excerpt and stay out of retrieval until semantic mapping is reviewed', async () => {
  const valid = await read(['source-page:001'], { mutateBook: book => {
    book.structure.chapters[0].lessons[0].knowledgePoints = [{
      knowledgePointRef: 'knowledge-point:1', lessonRef: 'lesson:1', name: '教材材料待归纳',
      textbookDefinition: pageTexts[0], sourceBlockRefs: ['source-block:1'], figureRefs: [],
      sourceGroundingState: 'lesson_source_checked_semantic_mapping_pending', reviewState: 'pending',
      aiExplanation: { label: 'AI整理', article: '待独立语义复核。', learningGoal: '核对教材依据。', reviewState: 'pending_human_review', provenance: '逐页来源校验。' },
    }]
  } })
  const mismatch = await read(['source-page:001'], { mutateBook: book => {
    book.structure.chapters[0].lessons[0].knowledgePoints = [{
      knowledgePointRef: 'knowledge-point:1', lessonRef: 'lesson:1', name: '教材材料待归纳',
      textbookDefinition: '不在教材依据中的概念解释', sourceBlockRefs: ['source-block:1'], figureRefs: [],
      sourceGroundingState: 'lesson_source_checked_semantic_mapping_pending', reviewState: 'pending',
      aiExplanation: { label: 'AI整理', article: '待独立语义复核。', learningGoal: '核对教材依据。', reviewState: 'pending_human_review', provenance: '逐页来源校验。' },
    }]
  } })
  try {
    const parsed = await valid.result()
    const point = parsed.contents.find(content => content.type === 'TEXTBOOK_KNOWLEDGE_POINT')
    assert.equal(point?.metadata?.ragEligible, false)
    assert.match(point?.content || '', /教材依据（原文摘录）/)
    await assert.rejects(mismatch.result(), /STRUCTURED_TEXTBOOK_PACKAGE_KNOWLEDGE_POINT_DEFINITION_LINK/)
  } finally {
    await Promise.all([rm(valid.root, { recursive: true, force: true }), rm(mismatch.root, { recursive: true, force: true })])
  }
})

test('source-grounded AI knowledge points are retrievable and mark their source blocks', async () => {
  const valid = await read(['source-page:001'], { mutateBook: book => {
    book.structure.chapters[0].lessons[0].knowledgePoints = [{
      knowledgePointRef: 'knowledge-point:1', lessonRef: 'lesson:1', name: '教材知识点',
      textbookDefinition: pageTexts[0], sourceBlockRefs: ['source-block:1'], figureRefs: [],
      sourceGroundingState: 'source_checked', reviewState: 'pending',
      aiExplanation: { label: 'AI整理', article: '仅依据关联教材原文的教学说明。', learningGoal: '说明教材知识点。', reviewState: 'pending_human_review', provenance: '逐页来源校验。' },
    }]
  } })
  try {
    const parsed = await valid.result()
    const source = parsed.contents.find(content => content.type === 'TEXTBOOK_SOURCE_BLOCK')
    const point = parsed.contents.find(content => content.type === 'TEXTBOOK_KNOWLEDGE_POINT')
    assert.deepEqual(source?.metadata?.knowledgePointKeys, ['knowledge-point:1'])
    assert.notEqual(point?.metadata?.ragEligible, false)
    assert.match(point?.content || '', /复核状态/)
  } finally {
    await rm(valid.root, { recursive: true, force: true })
  }
})

test('knowledge-point figures must be anchored in the point source blocks', async () => {
  const valid = await read(['source-page:001'], { mutateBook: book => {
    book.sourceCatalog.figures = [{ figureRef: 'figure:1', physicalPageNumber: 1, printedFigureTokens: ['图1-1'] }]
    book.sourceCatalog.sourceBlocks[0].figureRefs = ['figure:1']
    book.structure.chapters[0].lessons[0].knowledgePoints = [{
      knowledgePointRef: 'knowledge-point:1', lessonRef: 'lesson:1', name: '教材图形知识点',
      textbookDefinition: pageTexts[0], sourceBlockRefs: ['source-block:1'], figureRefs: ['figure:1'],
      sourceGroundingState: 'source_checked', reviewState: 'pending',
      aiExplanation: { label: 'AI整理', article: '只引用同一教材块中的图形。', learningGoal: '核对图形来源。', reviewState: 'pending_human_review', provenance: '逐页来源校验。' },
    }]
  } })
  const mismatch = await read(['source-page:001'], { mutateBook: book => {
    book.sourceCatalog.figures = [{ figureRef: 'figure:other-page', physicalPageNumber: 2, printedFigureTokens: ['图1-2'] }]
    book.structure.chapters[0].lessons[0].knowledgePoints = [{
      knowledgePointRef: 'knowledge-point:1', lessonRef: 'lesson:1', name: '教材图形知识点',
      textbookDefinition: pageTexts[0], sourceBlockRefs: ['source-block:1'], figureRefs: ['figure:other-page'],
      sourceGroundingState: 'source_checked', reviewState: 'pending',
      aiExplanation: { label: 'AI整理', article: '错误引用其他物理页图形。', learningGoal: '核对图形来源。', reviewState: 'pending_human_review', provenance: '逐页来源校验。' },
    }]
  } })
  try {
    const parsed = await valid.result()
    const point = parsed.contents.find(content => content.type === 'TEXTBOOK_KNOWLEDGE_POINT')
    assert.deepEqual(point?.metadata?.figureRefs, ['figure:1'])
    await assert.rejects(mismatch.result(), /STRUCTURED_TEXTBOOK_PACKAGE_KNOWLEDGE_POINT_FIGURE_BLOCK_LINK/)
  } finally {
    await Promise.all([rm(valid.root, { recursive: true, force: true }), rm(mismatch.root, { recursive: true, force: true })])
  }
})

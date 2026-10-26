import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { BadRequestException, ForbiddenException } from '@nestjs/common'
import { KnowledgeAdminController } from '../src/knowledge-admin/knowledge-admin.controller'
import { VerifiedTextbookImportService } from '../src/knowledge-admin/verified-textbook-import.service'
import { Grade9TeacherReviewableCourseSyncService, grade9TeacherReviewableProfile } from '../src/knowledge-admin/grade9-teacher-reviewable-course-sync.service'
import { grade9MathSourceBody, structureDraftHash } from '../src/knowledge-admin/grade9-math-structured-manifest'

const source = { sha256: 'a'.repeat(64), pageCount: 2, grade: 7 as const, subject: 'math' as const, volume: 'upper' as const }
const pages = [{ pageNumber: 1, text: '第一章' }, { pageNumber: 2, text: '第一节' }]
const systemFallbackLessonContent = '本课程已接入教材知识库，可直接向 AI 学习教练提问教材内容。章节目录正在整理中，暂不以此入口展示未校验的章节名称。'

function approved(review: unknown) {
  return { schemaVersion: 1, source, review, pages }
}

test('verified textbook import requires every physical page to be reviewed', () => {
  const service = new VerifiedTextbookImportService()
  assert.throws(() => (service as any).normalizeManifest(approved({ status: 'approved', checkedPageNumbers: [1], failedPageNumbers: [] })), BadRequestException)
})

test('verified textbook import rejects a failed physical page', () => {
  const service = new VerifiedTextbookImportService()
  assert.throws(() => (service as any).normalizeManifest(approved({ status: 'approved', checkedPageNumbers: [1, 2], failedPageNumbers: [2] })), BadRequestException)
})

test('verified math textbook requires an independent formula review for formula risk pages', () => {
  const service = new VerifiedTextbookImportService()
  const formulaPages = [{ pageNumber: 1, text: '求 √2 的值。' }, { pageNumber: 2, text: '第一节' }]
  const manifest = { ...approved({ status: 'approved', checkedPageNumbers: [1, 2], failedPageNumbers: [] }), pages: formulaPages }

  assert.throws(() => (service as any).normalizeManifest(manifest), BadRequestException)
  assert.doesNotThrow(() => (service as any).normalizeManifest({
    ...manifest,
    review: { status: 'approved', checkedPageNumbers: [1, 2], failedPageNumbers: [], formulaReview: { checkedPageNumbers: [1], failedPageNumbers: [] } },
  }))
})

test('verified math textbook rejects a formula review with failures', () => {
  const service = new VerifiedTextbookImportService()
  const manifest = {
    ...approved({ status: 'approved', checkedPageNumbers: [1, 2], failedPageNumbers: [] }),
    pages: [{ pageNumber: 1, text: '求 √2 的值。' }, { pageNumber: 2, text: '第一节' }],
    review: { status: 'approved', checkedPageNumbers: [1, 2], failedPageNumbers: [], formulaReview: { checkedPageNumbers: [1], failedPageNumbers: [1] } },
  }

  assert.throws(() => (service as any).normalizeManifest(manifest), BadRequestException)
})

test('grade 3 math textbook requires a reviewed outline and preserves it for compilation', () => {
  const service = new VerifiedTextbookImportService()
  const grade3Source = { ...source, grade: 3 as const }
  const outline = [{
    chapterNo: 1, chapterLabel: '第一单元', chapterTitle: '观察物体', pageStart: 1, pageEnd: 2, confidence: 'high' as const,
    sections: [{ sectionNo: '1.1', sectionTitle: '观察物体', pageNumber: 1 }],
  }]
  const manifest = { schemaVersion: 1, source: grade3Source, review: { status: 'approved', checkedPageNumbers: [1, 2], failedPageNumbers: [] }, pages, outline }

  assert.deepEqual((service as any).normalizeManifest(manifest).outline, outline)
  assert.throws(() => (service as any).normalizeManifest({ ...manifest, outline: undefined }), BadRequestException)
})

test('candidate textbook accepts a pending manifest only in candidate mode', () => {
  const service = new VerifiedTextbookImportService()
  assert.doesNotThrow(() => (service as any).normalizeManifest(approved({ status: 'pending', checkedPageNumbers: [], failedPageNumbers: [] }), 'candidate'))
  assert.throws(() => (service as any).normalizeManifest(approved({ status: 'pending', checkedPageNumbers: [], failedPageNumbers: [] })), BadRequestException)
})

test('Grade 9 all-in-one English can remain teacher-reviewable while the textbook source is usable', () => {
  const service = new VerifiedTextbookImportService()
  const grade9English = {
    ...approved({ status: 'pending', checkedPageNumbers: [], failedPageNumbers: [] }),
    source: { ...source, sha256: '383051f1fbed0db9898105940cb335b46c0b3fe2261ab1b874e39725aed73c81', grade: 9, subject: 'english', volume: 'all-in-one' },
  }
  assert.doesNotThrow(() => (service as any).normalizeManifest(grade9English, 'teacher_reviewable'))
  assert.throws(() => (service as any).normalizeManifest({ ...grade9English, source: { ...grade9English.source, sha256: 'b'.repeat(64) } }, 'teacher_reviewable'), BadRequestException)
  assert.throws(() => (service as any).normalizeManifest({ ...grade9English, source: { ...grade9English.source, volume: 'upper' } }, 'teacher_reviewable'), BadRequestException)
  assert.throws(() => (service as any).normalizeManifest({ ...grade9English, source: { ...grade9English.source, subject: 'math' } }, 'teacher_reviewable'), BadRequestException)
  assert.throws(() => (service as any).normalizeManifest(grade9English, 'approved'), BadRequestException)
})

test('Grade 9 upper math rejects a page-only upgrade instead of recreating source anchors', () => {
  const service = new VerifiedTextbookImportService()
  const grade9Math = {
    ...approved({ status: 'pending', checkedPageNumbers: [], failedPageNumbers: [] }),
    source: { ...source, sha256: '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75', grade: 9, subject: 'math', volume: 'upper' },
  }
  assert.throws(() => (service as any).normalizeManifest(grade9Math, 'teacher_reviewable'), /必须提供完整结构正文/)
  assert.throws(() => (service as any).normalizeManifest({ ...grade9Math, source: { ...grade9Math.source, volume: 'lower' } }, 'teacher_reviewable'), BadRequestException)
})

test('teacher-reviewable profile is locked to its approved knowledge base, course, and source hash', () => {
  const math = grade9TeacherReviewableProfile({ sha256: '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75', grade: 9, subject: 'math', volume: 'upper' })
  assert.deepEqual({ knowledgeBaseId: math?.knowledgeBaseId, courseId: math?.courseId, lessons: math?.lessons }, { knowledgeBaseId: 70, courseId: 78, lessons: 30 })
  assert.equal(grade9TeacherReviewableProfile({ sha256: 'f'.repeat(64), grade: 9, subject: 'math', volume: 'upper' }), null)
})

function grade9MathOutline() {
  return Array.from({ length: 5 }, (_, unitIndex) => ({
    chapterLabel: `第${unitIndex + 1}章`, chapterTitle: `单元${unitIndex + 1}`,
    pageStart: unitIndex * 6 + 1, pageEnd: unitIndex * 6 + 6,
    sections: Array.from({ length: 6 }, (_, lessonIndex) => ({ sectionTitle: `${unitIndex + 1}-${lessonIndex + 1}`, pageNumber: unitIndex * 6 + lessonIndex + 1 })),
  }))
}

function usePreflightFixtureProfile(service: Grade9TeacherReviewableCourseSyncService, outlines: ReturnType<typeof grade9MathOutline>) {
  const profile = grade9TeacherReviewableProfile({ sha256: '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75', grade: 9, subject: 'math', volume: 'upper' })!
  const outlineHash = createHash('sha256').update(JSON.stringify(outlines)).digest('hex')
  service.assertTarget = async () => ({ ...profile, outlineHash })
}

test('teacher-reviewable HTTP import requires course editing before calling any importer', () => {
  let writes = 0
  const controller = new KnowledgeAdminController({} as any, {} as any, undefined, undefined, undefined, {
    importTeacherReviewable: () => { writes += 1 }, import: () => { writes += 1 },
  } as any)
  const files = { source: [{} as Express.Multer.File], manifest: [{} as Express.Multer.File] }
  assert.throws(() => controller.importVerifiedTextbook(70, files, { user: { id: 7, permissions: ['knowledge_base:edit'], roles: ['teacher'] }, body: { reviewMode: 'teacher_reviewable' } }), ForbiddenException)
  assert.equal(writes, 0)
  controller.importVerifiedTextbook(70, files, { user: { id: 7, permissions: ['knowledge_base:edit', 'course:edit'], roles: ['teacher'] }, body: { reviewMode: 'teacher_reviewable' } })
  assert.equal(writes, 1)
  controller.importVerifiedTextbook(70, files, { user: { id: 7, permissions: ['knowledge_base:edit'], roles: ['teacher'] }, body: {} })
  assert.equal(writes, 2)
})

test('Grade 9 rejects a count-matching but altered source directory before reading the course', async () => {
  let reads = 0
  const service = new Grade9TeacherReviewableCourseSyncService({ course: { findUnique: async () => { reads += 1 } } } as any, {} as any)
  service.assertTarget = async () => grade9TeacherReviewableProfile({ sha256: '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75', grade: 9, subject: 'math', volume: 'upper' })!
  await assert.rejects(service.preflight(70, { sha256: '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75', grade: 9, subject: 'math', volume: 'upper' }, grade9MathOutline()), /原书目录不符合/)
  assert.equal(reads, 0)
})

test('Grade 9 preflight rejects an edited placeholder before a textbook version is promoted', async () => {
  const outlines = grade9MathOutline()
  const service = new Grade9TeacherReviewableCourseSyncService({
    knowledgeBase: { findUnique: async () => ({ id: 70, name: '【教材】九年级上册数学鲁教版（五·四学制）', isActive: 1, grade: { code: 'grade_9' }, subject: { code: 'math' } }) },
    course: { findUnique: async () => ({
      defaultKnowledgeBaseId: 70, templateType: 'whole_book', grade: { code: 'grade_9' }, subject: { code: 'math' }, chapters: [
        { id: 1, type: 'unit', parentId: null, sortOrder: 0, title: '教材知识库', content: null, lessonContent: null, contentScopeBindings: [], knowledgePoints: [] },
        { id: 2, type: 'lesson', parentId: 1, sortOrder: 0, title: '教材导学', content: systemFallbackLessonContent, lessonContent: null, contentScopeBindings: [], knowledgePoints: [{ id: 3, name: '教材导学', description: '教师已编辑', questions: [], textbookReview: null, children: [] }] },
      ],
    }) },
  } as any, {} as any)
  usePreflightFixtureProfile(service, outlines)
  await assert.rejects(
    service.preflight(70, { sha256: '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75', grade: 9, subject: 'math', volume: 'upper' }, outlines),
  )
})

test('Grade 9 accepts the exact system fallback lesson content before promotion', async () => {
  const outlines = grade9MathOutline()
  const course = { defaultKnowledgeBaseId: 70, templateType: 'whole_book', grade: { code: 'grade_9' }, subject: { code: 'math' }, chapters: [
    { id: 1, type: 'unit', parentId: null, sortOrder: 0, title: '教材知识库', content: null, lessonContent: null, contentScopeBindings: [], knowledgePoints: [] },
    { id: 2, type: 'lesson', parentId: 1, sortOrder: 0, title: '教材导学', content: systemFallbackLessonContent, lessonContent: null, contentScopeBindings: [], knowledgePoints: [{ id: 3, name: '教材导学', description: '由教材目录生成的学习主题。', questions: [], textbookReview: null, children: [] }] },
  ] }
  const service = new Grade9TeacherReviewableCourseSyncService({ course: { findUnique: async () => course } } as any, {} as any)
  usePreflightFixtureProfile(service, outlines)
  await assert.doesNotReject(service.preflight(70, { sha256: '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75', grade: 9, subject: 'math', volume: 'upper' }, outlines))
})

test('Grade 9 preserves changed or teacher-authored placeholder content', async () => {
  for (const saved of [
    { unitContent: null, content: systemFallbackLessonContent.replace('暂不', '暂且'), lessonContent: null },
    { unitContent: null, content: `${systemFallbackLessonContent}教师补充。`, lessonContent: null },
    { unitContent: '教师保存的单元正文', content: systemFallbackLessonContent, lessonContent: null },
    { unitContent: null, content: systemFallbackLessonContent, lessonContent: { explanation: '教师保存的讲解' } },
  ]) {
    const outlines = grade9MathOutline()
    const course = { defaultKnowledgeBaseId: 70, templateType: 'whole_book', grade: { code: 'grade_9' }, subject: { code: 'math' }, chapters: [
      { id: 1, type: 'unit', parentId: null, sortOrder: 0, title: '教材知识库', contentScopeBindings: [], knowledgePoints: [], content: saved.unitContent, lessonContent: null },
      { id: 2, type: 'lesson', parentId: 1, sortOrder: 0, title: '教材导学', contentScopeBindings: [], knowledgePoints: [{ id: 3, name: '教材导学', description: '由教材目录生成的学习主题。', questions: [], textbookReview: null, children: [] }], content: saved.content, lessonContent: saved.lessonContent },
    ] }
    const before = JSON.stringify(course)
    const service = new Grade9TeacherReviewableCourseSyncService({ course: { findUnique: async () => course } } as any, {} as any)
    usePreflightFixtureProfile(service, outlines)
    await assert.rejects(service.preflight(70, { sha256: '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75', grade: 9, subject: 'math', volume: 'upper' }, outlines), /课程目录不符合/)
    assert.equal(JSON.stringify(course), before)
  }
})

function grade9PreflightFixture() {
  const outlines = grade9MathOutline()
  const source = { sha256: '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75', grade: 9 as const, subject: 'math' as const, volume: 'upper' as const }
  const chapters: any[] = []
  outlines.forEach((outline, unitIndex) => {
    const unitId = unitIndex + 1
    chapters.push({ id: unitId, type: 'unit', parentId: null, sortOrder: unitIndex, title: `${outline.chapterLabel} ${outline.chapterTitle}`, contentScopeBindings: [], knowledgePoints: [] })
    outline.sections.forEach((section, index) => chapters.push({
      id: 100 + unitIndex * 10 + index, type: 'lesson', parentId: unitId, sortOrder: index, title: section.sectionTitle, knowledgePoints: [],
      contentScopeBindings: [{ id: 200 + unitIndex * 10 + index,
        documentVersion: { versionRef: 'document-version:70:1', status: 'ready', sourceFileHash: source.sha256, document: { knowledgeBaseId: 70 } },
        outlineVersion: { chapterLabel: outline.chapterLabel, chapterTitle: outline.chapterTitle, pageStart: outline.pageStart, pageEnd: outline.pageEnd, sortOrder: unitIndex },
        sectionVersion: { sectionTitle: section.sectionTitle, pageNumber: section.pageNumber, sortOrder: index },
      }],
    }))
  })
  const service = new Grade9TeacherReviewableCourseSyncService({ course: { findUnique: async () => ({ defaultKnowledgeBaseId: 70, templateType: 'whole_book', grade: { code: 'grade_9' }, subject: { code: 'math' }, chapters }) } } as any, {} as any)
  usePreflightFixtureProfile(service, outlines)
  return { service, source, outlines, chapters }
}

test('Grade 9 refuses source page and chapter range drift with unchanged directory titles', async () => {
  for (const change of [(outlines: any[]) => { outlines[0].sections[0].pageNumber += 1 }, (outlines: any[]) => { outlines[0].pageEnd += 1 }]) {
    const { service, source, outlines } = grade9PreflightFixture()
    change(outlines)
    await assert.rejects(service.preflight(70, source, outlines), /原书目录不符合/)
  }
})

test('Grade 9 verifies existing binding source and precise section even without knowledge points', async () => {
  const valid = grade9PreflightFixture()
  await valid.service.preflight(70, valid.source, valid.outlines)
  for (const change of [
    (binding: any) => { binding.documentVersion.sourceFileHash = 'f'.repeat(64) },
    (binding: any) => { binding.documentVersion.document.knowledgeBaseId = 73 },
    (binding: any) => { binding.documentVersion.status = 'building' },
    (binding: any) => { binding.sectionVersion.sectionTitle = '另一小节' },
    (binding: any) => { binding.sectionVersion.pageNumber += 1 },
    (binding: any) => { binding.sectionVersion.sortOrder += 1 },
    (binding: any) => { binding.outlineVersion.chapterTitle = '另一章节' },
    (binding: any) => { binding.outlineVersion.pageEnd += 1 },
  ]) {
    const { service, source, outlines, chapters } = grade9PreflightFixture()
    change(chapters.find(chapter => chapter.type === 'lesson').contentScopeBindings[0])
    const before = JSON.stringify(chapters)
    await assert.rejects(service.preflight(70, source, outlines), /现有绑定原书或小节范围不匹配/)
    assert.equal(JSON.stringify(chapters), before)
  }
})

test('Grade 9 preflight refuses to overwrite a teacher-authored lesson knowledge point', async () => {
  const outlines = grade9MathOutline()
  const chapters: any[] = []
  for (const [unitIndex, outline] of outlines.entries()) {
    const unitId = unitIndex + 1
    chapters.push({ id: unitId, type: 'unit', parentId: null, sortOrder: unitIndex, title: `${outline.chapterLabel} ${outline.chapterTitle}`, contentScopeBindings: [], knowledgePoints: [] })
    for (const [lessonIndex, section] of outline.sections.entries()) {
      chapters.push({ id: 100 + unitIndex * 10 + lessonIndex, type: 'lesson', parentId: unitId, sortOrder: lessonIndex, title: section.sectionTitle, contentScopeBindings: [], knowledgePoints: [{
        id: 200 + unitIndex * 10 + lessonIndex,
        name: section.sectionTitle,
        description: unitIndex === 0 && lessonIndex === 0 ? '教师编写的知识点' : '[教材来源锚点]\\n教材正文已接入 AI 教练',
        questions: [], textbookReview: null, children: [],
      }] })
    }
  }
  const service = new Grade9TeacherReviewableCourseSyncService({
    knowledgeBase: { findUnique: async () => ({ id: 70, name: '【教材】九年级上册数学鲁教版（五·四学制）', isActive: 1, grade: { code: 'grade_9' }, subject: { code: 'math' } }) },
    course: { findUnique: async () => ({ defaultKnowledgeBaseId: 70, templateType: 'whole_book', grade: { code: 'grade_9' }, subject: { code: 'math' }, chapters }) },
  } as any, {} as any)
  usePreflightFixtureProfile(service, outlines)
  await assert.rejects(
    service.preflight(70, { sha256: '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75', grade: 9, subject: 'math', volume: 'upper' }, outlines),
  )
})

test('Grade 9 updates its generated section body but preserves teacher edits and reviews', async () => {
  const { service, source, outlines, chapters } = grade9PreflightFixture()
  const lesson = chapters.find(chapter => chapter.type === 'lesson')
  const binding = lesson.contentScopeBindings[0]
  binding.documentVersionId = 70
  binding.outlineVersion.chapterNo = 1
  binding.sectionVersion.sectionNo = '1'
  const draft: any = { schemaVersion: 1, batchId: 'synthetic', sectionCode: '1-1', title: lesson.title, status: 'pending_human_review',
    blocks: [{ key: '1-1:block:definition', pageNumber: 1, role: 'explanation', column: '定义', text: '合成教材定义正文。', sourceText: '合成原文', figureKeys: [], state: 'needs_review' }],
    figures: [], questions: [], issues: [], knowledgePoints: [{ key: '1-1:kp:definition', name: '合成概念', state: 'pending', blockKeys: ['1-1:block:definition'] }] }
  const metadata = { textbookStructureDraft: draft, structureDraftHash: structureDraftHash(draft) }
  ;(service as any).prisma.documentVersionContent = { findFirst: async ({ where }: any) => {
    assert.equal(where.documentVersionId, 70)
    return { metadata }
  } }
  const point = { id: 500, name: lesson.title, description: grade9MathSourceBody(metadata)!, questions: [], children: [], textbookReview: null as any }
  lesson.knowledgePoints.push(point)
  await assert.doesNotReject(service.preflight(70, source, outlines))
  point.description += '\n教师补充。'
  await assert.rejects(service.preflight(70, source, outlines), /不可替换/)
  point.description = grade9MathSourceBody(metadata)!
  point.textbookReview = { status: 'pending', revision: 1 }
  await assert.rejects(service.preflight(70, source, outlines), /不可替换/)
})

test('teacher-reviewable import compiles then synchronizes only its locked Grade 9 course', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'verified-textbook-grade9-sync-'))
  const manifestPath = join(directory, 'manifest.json')
  const sourcePath = join(directory, 'textbook.pdf')
  const grade9English = {
    schemaVersion: 1,
    source: { sha256: '383051f1fbed0db9898105940cb335b46c0b3fe2261ab1b874e39725aed73c81', pageCount: 2, grade: 9 as const, subject: 'english' as const, volume: 'all-in-one' as const },
    review: { status: 'pending' as const, checkedPageNumbers: [], failedPageNumbers: [] },
    pages,
    outline: [{ chapterNo: 1, chapterLabel: 'Unit 1', chapterTitle: 'Here and Now', pageStart: 1, pageEnd: 2, confidence: 'high' as const,
      sections: [{ sectionNo: '1-A', sectionTitle: 'Section A', pageNumber: 1 }] }],
  }
  const raw = JSON.stringify(grade9English)
  await writeFile(manifestPath, raw)
  await writeFile(sourcePath, '%PDF-fixture')
  const calls: any[] = []
  const service = new VerifiedTextbookImportService({
    acceptVerifiedTextbook: async () => ({ commandRef: 'grade9-receipt', documentId: 73, status: 'accepted', duplicate: false, sourceHash: grade9English.source.sha256 }),
    hasReadyVerifiedTextbookReplay: async () => false,
    compileVerifiedTextbook: async (_ref: string, _parsed: any, promotionWork: any) => {
      await promotionWork({}, 'document-version:73:4')
      return { status: 'ready', versionRef: 'document-version:73:4' }
    },
  } as any, undefined, {
    preflight: async (knowledgeBaseId: number, source: any, outlines: any[]) => calls.push({ type: 'preflight', knowledgeBaseId, source, outlines }),
    sync: async (input: any) => { calls.push({ type: 'sync', input }); return { courseId: 81, units: 20, lessons: 20, bindings: 20, knowledgePoints: { total: 20 } } },
    syncInTransaction: async (_tx: any, input: any) => { calls.push({ type: 'syncInTransaction', input }); return { courseId: 81, units: 20, lessons: 20, bindings: 20, knowledgePoints: { total: 20 } } },
  } as any)

  try {
    const result = await service.importTeacherReviewable({
      knowledgeBaseId: 73, actorId: 7,
      source: { path: sourcePath, originalname: 'textbook.pdf' } as Express.Multer.File,
      manifest: { path: manifestPath, originalname: 'manifest.json', size: Buffer.byteLength(raw) } as Express.Multer.File,
    })
    assert.equal(result.status, 'ready')
    assert.deepEqual(result.course, { courseId: 81, units: 20, lessons: 20, bindings: 20, knowledgePoints: { total: 20 } })
    assert.deepEqual(calls.map(call => call.type), ['preflight', 'syncInTransaction'])
    assert.equal(calls[0].knowledgeBaseId, 73)
    assert.equal(calls[1].input.versionRef, 'document-version:73:4')
    assert.equal(calls[1].input.source.sha256, grade9English.source.sha256)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('current ready teacher-reviewable replay reconciles projection without course preflight, sync or compilation', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'verified-textbook-current-replay-'))
  const manifestPath = join(directory, 'manifest.json'), sourcePath = join(directory, 'textbook.pdf')
  await writeFile(manifestPath, '{}'); await writeFile(sourcePath, 'fixture')
  const source = { sha256: '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75', pageCount: 1, grade: 9 as const, subject: 'math' as const, volume: 'upper' as const }
  const receipt = { commandRef: 'ready-receipt', documentId: 519, status: 'ready', duplicate: true, sourceHash: source.sha256, versionRef: 'document-version:519:4' }
  const calls: string[] = []
  const service = new VerifiedTextbookImportService({
    hasReadyVerifiedTextbookReplay: async () => { calls.push('classify'); return true },
    acceptVerifiedTextbook: async (input: any) => { assert.equal(input.targetDocumentId, 519); calls.push('verify-bytes-and-receipt'); return receipt },
    reconcileReadyVerifiedTextbook: async (accepted: any, context: any) => { assert.deepEqual(accepted, receipt); assert.deepEqual(context, { knowledgeBaseId: 70, actorId: 7 }); calls.push('reconcile') },
    compileVerifiedTextbook: async () => { throw Error('ready replay must not compile') },
  } as any, undefined, {
    assertTarget: async () => { calls.push('target') },
    preflight: async () => { throw Error('ready replay must not inspect replaceability') },
    sync: async () => { throw Error('ready replay must not resynchronise teacher records') },
  } as any)
  ;(service as any).readCandidate = async () => ({ source, sourceHash: source.sha256, reviewFingerprint: 'a'.repeat(64), candidate: {} })
  try {
    const result = await service.importTeacherReviewable({ knowledgeBaseId: 70, actorId: 7, targetDocumentId: 519, source: { path: sourcePath, originalname: 'fixture.pdf', size: 7 } as any, manifest: { path: manifestPath, size: 2 } as any })
    assert.deepEqual(calls, ['classify', 'target', 'verify-bytes-and-receipt', 'reconcile'])
    assert.deepEqual(result.course, { courseId: 78, reused: true })
    assert.equal(result.versionRef, receipt.versionRef)
  } finally { await rm(directory, { recursive: true, force: true }) }
})

function grade9AnchorFixture() {
  const writes: any[] = []
  const chapters = [
    { id: 1, type: 'unit', parentId: null, sortOrder: 0, title: '第一章', knowledgePoints: [] },
    { id: 2, type: 'unit', parentId: null, sortOrder: 1, title: '第二章', knowledgePoints: [] },
    { id: 11, type: 'lesson', parentId: 1, sortOrder: 0, title: 'A', knowledgePoints: [] },
    { id: 21, type: 'lesson', parentId: 2, sortOrder: 0, title: 'C', knowledgePoints: [] },
    { id: 12, type: 'lesson', parentId: 1, sortOrder: 1, title: 'B', knowledgePoints: [] },
    { id: 22, type: 'lesson', parentId: 2, sortOrder: 1, title: 'D', knowledgePoints: [] },
  ]
  for (const chapter of chapters.filter(row => row.type === 'lesson')) {
    (chapter as any).contentScopeBindings = [{ documentVersionId: 70, outlineVersionId: chapter.parentId, sectionVersionId: chapter.id }]
  }
  const prisma = {
    $transaction: async (callback: any) => callback({
      knowledgeDocumentVersion: { findUnique: async () => ({ id: 70, outlines: [
        { id: 1, chapterLabel: '第一章', chapterTitle: '甲', sections: [{ id: 11, sectionTitle: 'A', pageNumber: 1 }, { id: 12, sectionTitle: 'B', pageNumber: 2 }] },
        { id: 2, chapterLabel: '第二章', chapterTitle: '乙', sections: [{ id: 21, sectionTitle: 'C', pageNumber: 3 }, { id: 22, sectionTitle: 'D', pageNumber: 4 }] },
      ] }) },
      course: { findUnique: async () => ({ chapters }) },
      knowledgePoint: { create: async ({ data }: any) => { writes.push(data); return data } },
    }),
  }
  const service = new Grade9TeacherReviewableCourseSyncService(prisma as any, {} as any)
  return { service, chapters, writes }
}

test('Grade 9 math anchors follow unit order before each unit lesson order', async () => {
  const { service, writes } = grade9AnchorFixture()
  const result = await (service as any).syncAnchors({ courseId: 78, lessons: 4 }, { actorId: 7, versionRef: 'document-version:70:2' })
  assert.deepEqual(result, { total: 4, created: 4, updated: 0 })
  assert.deepEqual(writes.map(write => [write.chapterId, write.name]), [[11, 'A'], [12, 'B'], [21, 'C'], [22, 'D']])
})

test('Grade 9 math synchronization cannot report success or replace points without structured bodies', async () => {
  const { service, writes } = grade9AnchorFixture()
  await assert.rejects((service as any).syncAnchors({ courseId: 78, subjectCode: 'math', lessons: 4 },
    { actorId: 7, versionRef: 'document-version:70:2' }, new Map()), /缺少有效结构正文/)
  assert.equal(writes.length, 0)
})

test('Grade 9 synchronization preserves the previous complete description against a hashed formatted-title draft', async () => {
  const { service, chapters, writes } = grade9AnchorFixture()
  const previousBody = '已有完整正文：三角函数的定义、公式、探究和例题解答。'
  const lesson = chapters.find(chapter => chapter.type === 'lesson')!
  const point: any = { id: 500, name: lesson.title, description: previousBody, questions: [], children: [], textbookReview: null }
  ;(lesson.knowledgePoints as any[]).push(point)
  const draft: any = { schemaVersion: 1, batchId: 'synthetic', sectionCode: '1-1', title: lesson.title, status: 'pending_human_review',
    blocks: [{ key: '1-1:block:definition', pageNumber: 1, role: 'explanation', column: '定义', text: `## **1-1 ${lesson.title}**`, sourceText: `1-1 ${lesson.title}`, figureKeys: [], state: 'needs_review' }],
    figures: [], questions: [], issues: [], knowledgePoints: [{ key: '1-1:kp:definition', name: '合成概念', state: 'pending', blockKeys: ['1-1:block:definition'] }] }
  const prisma = (service as any).prisma
  const transaction = prisma.$transaction
  let sourceReads = 0
  prisma.$transaction = (callback: any) => transaction((tx: any) => callback({ ...tx,
    knowledgeDocumentVersion: { findUnique: async (input: any) => {
      const version = await tx.knowledgeDocumentVersion.findUnique(input)
      version.outlines.forEach((outline: any, index: number) => {
        outline.chapterNo = index + 1
        outline.sections.forEach((section: any, sectionIndex: number) => { section.sectionNo = String(sectionIndex + 1) })
      })
      return version
    } },
    documentVersionContent: { findFirst: async () => { sourceReads += 1; return { metadata: { textbookStructureDraft: draft, structureDraftHash: structureDraftHash(draft) } } } },
    knowledgePoint: { ...tx.knowledgePoint, update: async (input: any) => { writes.push(input); point.description = input.data.description } },
  }))
  for (const [code, role, text] of [['1-1', 'explanation', `## **1-1 ${lesson.title}**`], ['1-review', 'review', `1-review ${lesson.title}`],
    ['2-project', 'activity', `2-project ${lesson.title}`], ['5-total-review', 'review', `5-total-review ${lesson.title}`],
    ['1-1', 'explanation', `${lesson.title}\n===`], ['1-review', 'review', `1-review ${lesson.title}\n---`],
    ['1-1', 'explanation', `## 1-1 ${lesson.title}\n\nPDF 第 9 页`], ['1-1', 'explanation', `## ${lesson.title}\n\n原书 PDF 页：9`],
    ['1-1', 'explanation', `## ${lesson.title}\n\n来源版本：document-version:519:3`],
    ['1-1', 'explanation', `## 1-1 ${lesson.title}\n\nPDF 第9页、第10页`], ['1-1', 'explanation', `一、${lesson.title}`]]) {
    draft.sectionCode = code
    draft.blocks[0] = { ...draft.blocks[0], key: `${code}:block:definition`, role, text, sourceText: text }
    draft.knowledgePoints[0].key = `${code}:kp:definition`
    draft.knowledgePoints[0].blockKeys = [draft.blocks[0].key]
    await assert.rejects((service as any).syncAnchors({ courseId: 78, subjectCode: 'math', lessons: 4 },
      { actorId: 7, versionRef: 'document-version:70:2' }, new Map([[point.id, previousBody]])), /缺少有效结构正文/)
    assert.equal(writes.length, 0)
    assert.equal(point.description, previousBody)
  }
  assert.equal(sourceReads, 11)
})

test('Grade 9 refuses retired replay, duplicate or wrong-version bindings before rebuilding anchors', async () => {
  for (const change of [
    (lesson: any) => { lesson.contentScopeBindings = [] },
    (lesson: any) => { lesson.contentScopeBindings.push({ ...lesson.contentScopeBindings[0] }) },
    (lesson: any) => { lesson.contentScopeBindings[0].documentVersionId += 1 },
    (lesson: any) => { lesson.contentScopeBindings[0].outlineVersionId += 1 },
    (lesson: any) => { lesson.contentScopeBindings[0].sectionVersionId += 1 },
  ]) {
    const { service, chapters, writes } = grade9AnchorFixture()
    change(chapters.find(chapter => chapter.type === 'lesson'))
    await assert.rejects((service as any).syncAnchors({ courseId: 78, lessons: 4 }, { actorId: 7, versionRef: 'document-version:70:2' }), /唯一有效绑定/)
    assert.equal(writes.length, 0)
  }
})

test('Grade 9 validates both knowledge-base and course grade and subject codes', async () => {
  for (const subject of ['math', 'english'] as const) {
    const source = subject === 'math'
      ? { sha256: '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75', grade: 9 as const, subject, volume: 'upper' as const }
      : { sha256: '383051f1fbed0db9898105940cb335b46c0b3fe2261ab1b874e39725aed73c81', grade: 9 as const, subject, volume: 'all-in-one' as const }
    const profile = grade9TeacherReviewableProfile(source)!
    const kb = { id: profile.knowledgeBaseId, name: profile.knowledgeBaseName, isActive: 1, grade: { code: 'grade_9' }, subject: { code: subject as string } }
    const service = new Grade9TeacherReviewableCourseSyncService({ knowledgeBase: { findUnique: async () => kb } } as any, {} as any)
    assert.equal((await service.assertTarget(profile.knowledgeBaseId, source)).courseId, profile.courseId)
    for (const field of ['grade', 'subject'] as const) {
      const old = kb[field].code
      kb[field].code = field === 'grade' ? 'grade_8' : 'chinese'
      await assert.rejects(service.assertTarget(profile.knowledgeBaseId, source), /知识库身份不匹配/)
      kb[field].code = old
    }
  }
  for (const field of ['grade', 'subject'] as const) {
    const { service, source, outlines } = grade9PreflightFixture()
    const originalFind = (service as any).prisma.course.findUnique
    ;(service as any).prisma.course.findUnique = async () => {
      const course = await originalFind()
      course[field].code = field === 'grade' ? 'grade_8' : 'english'
      return course
    }
    await assert.rejects(service.preflight(70, source, outlines), /课程身份不匹配/)
  }
})

test('candidate textbook keeps a reviewer-supplied outline for RAG compilation', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'verified-textbook-candidate-outline-'))
  const path = join(directory, 'manifest.json')
  const outline = [{
    chapterNo: 1, chapterLabel: '第一章', chapterTitle: '三角形', pageStart: 1, pageEnd: 2, confidence: 'high' as const,
    sections: [{ sectionNo: '1', sectionCode: '1-1', sectionTitle: '认识三角形', pageNumber: 1 }],
  }]
  await writeFile(path, JSON.stringify({ ...approved({ status: 'pending', checkedPageNumbers: [], failedPageNumbers: [] }), outline }))
  try {
    const parsed = await (new VerifiedTextbookImportService() as any).readCandidate(path, 'candidate')
    assert.deepEqual(parsed.candidate.reviewedOutline, outline)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('page-reviewed manifest stays knowledge-point-pending and supports an explicit in-place root target', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'verified-textbook-in-place-'))
  const manifestPath = join(directory, 'manifest.json')
  const sourcePath = join(directory, 'book.pdf')
  const value = {
    ...approved({ status: 'approved', checkedPageNumbers: [1, 2], failedPageNumbers: [] }),
    knowledgePointReview: { status: 'pending' as const },
    outline: [{ chapterNo: 1, chapterLabel: '第一章', chapterTitle: '因式分解', pageStart: 1, pageEnd: 2, confidence: 'high' as const,
      sections: [{ sectionNo: '1-1', sectionTitle: '提公因式法', pageNumber: 1 }] }],
  }
  const raw = JSON.stringify(value)
  await writeFile(manifestPath, raw)
  await writeFile(sourcePath, '%PDF-fixture')
  let accepted: any
  const service = new VerifiedTextbookImportService({
    acceptVerifiedTextbook: async (input: any) => {
      accepted = input
      return { commandRef: 'receipt', documentId: 392, status: 'accepted', duplicate: false, sourceHash: source.sha256 }
    },
  } as any)

  try {
    const legacy = await (service as any).readCandidate(manifestPath, 'approved')
    const prepared = await service.prepare({
      knowledgeBaseId: 56, actorId: 7, targetDocumentId: 392,
      source: { path: sourcePath, originalname: 'book.pdf' } as Express.Multer.File,
      manifest: { path: manifestPath, originalname: 'manifest.json', size: Buffer.byteLength(raw) } as Express.Multer.File,
    }, 'approved')
    assert.equal(accepted.targetDocumentId, 392)
    assert.equal(prepared.receipt.documentId, 392)
    assert.equal(prepared.candidate.parserVersion, 'codex-page-reviewed-textbook/v1')
    assert.equal(prepared.candidate.contents[0].metadata?.knowledgePointReviewStatus, 'pending')
    assert.equal(prepared.candidate.reviewedOutline?.length, 1)
    assert.equal(accepted.reviewFingerprint, legacy.reviewFingerprint, 'existing receipt identity must remain replay-compatible after generation metadata is added')
    assert.equal(prepared.candidate.artifactMetadata?.verifiedTextbook?.reviewFingerprint, legacy.reviewFingerprint)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('lesson-module projection retains the pre-module verified receipt fingerprint', () => {
  const service = new VerifiedTextbookImportService()
  const sourceContent = { type: 'TEXTBOOK_SOURCE_BLOCK', pageNumber: 1, content: '教材原文', metadata: { structuredKind: 'source_block' } }
  const legacyCandidate = {
    fullText: '--- 第 1 页 ---\n教材原文',
    contents: [sourceContent],
    pageCount: 1,
    documentType: 'textbook' as const,
    parserVersion: 'codex-structured-textbook-rag/v2',
    artifactMetadata: {
      structuredTextbook: {
        schemaVersion: 'xiangyang.structured-textbook-rag/v1',
        counts: { sourcePages: 1, sourceBlocks: 1, figures: 0, lessons: 1, knowledgePoints: 1, questionCards: 0 },
      },
    },
  }
  const moduleContent = {
    type: 'TEXTBOOK_LESSON_MODULE', pageNumber: 1, content: '【教材模块】知识点',
    metadata: { structuredKind: 'lesson_module', ragEligible: false },
  }
  const upgradedCandidate = {
    ...legacyCandidate,
    fullText: `${legacyCandidate.fullText}\n\n--- 第 1 页 ---\n${moduleContent.content}`,
    contents: [...legacyCandidate.contents, moduleContent],
    artifactMetadata: {
      structuredTextbook: {
        ...legacyCandidate.artifactMetadata.structuredTextbook,
        counts: { ...legacyCandidate.artifactMetadata.structuredTextbook.counts, lessonModules: 4 },
      },
    },
  }

  assert.equal((service as any).reviewFingerprint(upgradedCandidate), createHash('sha256').update(JSON.stringify(legacyCandidate)).digest('hex'))
})

test('candidate textbook rejects an active knowledge base before reading files', async () => {
  const service = new VerifiedTextbookImportService({} as any, { knowledgeBase: { findUnique: async () => ({ isActive: 1 }) } } as any)
  await assert.rejects(service.importCandidate({ knowledgeBaseId: 3, actorId: 7, source: { originalname: 'textbook.pdf' } as Express.Multer.File, manifest: { originalname: 'manifest.json', size: 1 } as Express.Multer.File }), BadRequestException)
})

test('RAG-only import stores the reviewed manifest rather than the source PDF and keeps its SHA in page metadata', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'verified-textbook-rag-only-'))
  const path = join(directory, 'manifest.json')
  const manifest = approved({ status: 'approved', checkedPageNumbers: [1, 2], failedPageNumbers: [] })
  const raw = JSON.stringify(manifest)
  await writeFile(path, raw)
  let accepted: any
  const service = new VerifiedTextbookImportService({
    acceptVerifiedTextbook: async (input: any) => {
      accepted = input
      return { commandRef: 'receipt', documentId: 7, status: 'ready', duplicate: true, sourceHash: input.expectedSourceHash }
    },
    reconcileReadyVerifiedTextbook: async () => undefined,
  } as any)

  try {
    const parsed = await (service as any).readCandidate(path, 'approved')
    assert.equal(parsed.candidate.contents[0].metadata.sourceSha256, source.sha256)
    const result = await service.importRagOnly({ knowledgeBaseId: 51, actorId: 1, manifest: { path, size: Buffer.byteLength(raw) } as Express.Multer.File })
    assert.equal(result.ragOnly, true)
    assert.equal(accepted.fileType, 'json')
    assert.equal(accepted.expectedSourceHash, createHash('sha256').update(raw).digest('hex'))
    assert.notEqual(accepted.expectedSourceHash, source.sha256)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('RAG-only import derives a reviewed outline from page section paths when one is absent', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'verified-textbook-section-paths-'))
  const path = join(directory, 'manifest.json')
  const manifest = {
    ...approved({ status: 'approved', checkedPageNumbers: [1, 2], failedPageNumbers: [] }),
    pages: [
      { pageNumber: 1, text: '第一章正文', sectionPath: ['第一章 三角形', '1-1 认识三角形'] },
      { pageNumber: 2, text: '第一节正文', sectionPath: ['第一章 三角形', '1-2 图形的全等'] },
    ],
  }
  await writeFile(path, JSON.stringify(manifest))
  try {
    const parsed = await (new VerifiedTextbookImportService() as any).readCandidate(path, 'approved')
    assert.deepEqual(parsed.candidate.reviewedOutline, [{
      chapterNo: 1, chapterLabel: '第一章', chapterTitle: '三角形', pageStart: 1, pageEnd: 2,
      sourceText: '第一章 三角形', confidence: 'high',
      sections: [{ sectionNo: '1', sectionTitle: '1-1 认识三角形', pageNumber: 1 }, { sectionNo: '2', sectionTitle: '1-2 图形的全等', pageNumber: 2 }],
    }])
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('reviewed manifest splits same-page sections before RAG compilation', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'verified-textbook-same-page-sections-'))
  const path = join(directory, 'manifest.json')
  const manifest = {
    schemaVersion: 1,
    source: { ...source, pageCount: 1 },
    review: { status: 'approved', checkedPageNumbers: [1], failedPageNumbers: [] },
    pages: [{ pageNumber: 1, text: '回顾与思考\n回顾内容。\n复习题\n复习内容。' }],
    outline: [{
      chapterNo: 1, chapterLabel: '第一章', chapterTitle: '三角形', pageStart: 1, pageEnd: 1, confidence: 'high' as const,
      sections: [
        { sectionNo: '回顾', sectionCode: '1-6', sectionTitle: '回顾与思考', pageNumber: 1 },
        { sectionNo: '复习题', sectionCode: '1-7', sectionTitle: '复习题', pageNumber: 1 },
      ],
    }],
  }
  await writeFile(path, JSON.stringify(manifest))
  try {
    const parsed = await (new VerifiedTextbookImportService() as any).readCandidate(path, 'approved')
    assert.equal(parsed.candidate.contents.length, 2)
    assert.deepEqual(parsed.candidate.contents.map((content: any) => ({
      pageNumber: content.pageNumber,
      sectionIndex: content.sectionIndex,
      sectionCode: content.metadata.sectionCode,
      sectionPath: content.metadata.sectionPath,
    })), [
      { pageNumber: 1, sectionIndex: 1, sectionCode: '1-6', sectionPath: '第一章 三角形 / 回顾 回顾与思考' },
      { pageNumber: 1, sectionIndex: 2, sectionCode: '1-7', sectionPath: '第一章 三角形 / 复习题 复习题' },
    ])
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('eight-grade native import adds only its scoped retrieval policy to the receipt identity', async () => {
  const captured: any[] = []
  const cutover: any = { acceptVerifiedTextbook: async (input: any) => { captured.push(input); return { documentId: input.targetDocumentId, status: 'accepted', duplicate: false } } }
  const sut = new VerifiedTextbookImportService(cutover)
  const candidate: any = { parserVersion: 'codex-structured-textbook-rag/v3', contents: [] }
  ;(sut as any).readCandidate = async () => ({ candidate, sourceHash: 'aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7', reviewFingerprint: 'a'.repeat(64), source: {} })
  const base: any = { knowledgeBaseId: 56, actorId: 7, targetDocumentId: 392,
    source: { path: '/tmp/issue1117-synthetic-absent-source', originalname: 'fixture.pdf', size: 12 },
    manifest: { path: '/tmp/issue1117-synthetic-absent-manifest', size: 12 } }
  await sut.prepare(base)
  await sut.prepare(base)
  await sut.prepare({ ...base, targetDocumentId: 390 })
  const oldContentFingerprint = (sut as any).attachRevisionFingerprint(candidate, 'a'.repeat(64))
  assert.equal(captured[0].reviewFingerprint, captured[1].reviewFingerprint, 'same scope replay stays idempotent')
  assert.notEqual(captured[0].reviewFingerprint, oldContentFingerprint, 'vector policy must not reuse a lexical receipt')
  assert.equal(captured[2].reviewFingerprint, oldContentFingerprint, 'other books retain their original identity')
})

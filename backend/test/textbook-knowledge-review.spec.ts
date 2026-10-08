import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { BadRequestException, ConflictException, Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { TextbookKnowledgeReviewService } from '../src/courses-admin/textbook-knowledge-review.service'
import { TextbookKnowledgeReviewController } from '../src/courses-admin/textbook-knowledge-review.controller'
import { CoursesAdminController } from '../src/courses-admin/courses-admin.controller'
import { CoursesAdminModule } from '../src/courses-admin/courses-admin.module'
import { DOCUMENT_VERSION_SOURCE_STORAGE } from '../src/knowledge-admin/document-versioning.ports'
import { PassThrough, Readable } from 'node:stream'
import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LocalDocumentVersionSourceStorage } from '../src/knowledge-admin/local-document-version-source-storage'
import { structureDraftHash } from '../src/knowledge-admin/grade9-math-structured-manifest'

const scope = { gradeId: 7, subjectId: 2, textbookId: 4 }
const fixtureSourceHash = createHash('sha256').update('%PDF').digest('hex')
const fixtureSourceRef = `sha256/${fixtureSourceHash.slice(0, 2)}/${fixtureSourceHash}`

async function privateCandidateSourceFixture(root: string, pdfHash: string, manifestHash: string) {
  const assets = join(root, 'candidate-source-fixtures')
  await mkdir(assets, { recursive: true })
  const pdfPath = join(assets, 'source.pdf')
  const manifestPath = join(assets, 'manifest.json')
  const writePdf = async (bytes = Buffer.from('%PDF-1.7\nprivate textbook source\n')) => writeFile(pdfPath, bytes)
  const writeManifest = async (sourceHash = pdfHash) => writeFile(manifestPath, JSON.stringify({ source: { sha256: sourceHash } }))
  await writePdf(); await writeManifest()
  const pdfRef = `sha256/${pdfHash.slice(0, 2)}/${pdfHash}`
  const manifestRef = `sha256/${manifestHash.slice(0, 2)}/${manifestHash}`
  return {
    storage: { resolveImmutablePath: async (ref: string) => {
      if (ref === pdfRef) return { trustedPath: pdfPath, sizeBytes: (await stat(pdfPath)).size }
      if (ref === manifestRef) return { trustedPath: manifestPath, sizeBytes: (await stat(manifestPath)).size }
      throw new Error('immutable object missing')
    } },
    writePdf, writeManifest,
  }
}

function fixture() {
  const point = { id: 31, name: '知识点', chapterId: 21, description: '教材知识点正文', chapter: { id: 21, parentId: 20, type: 'lesson', course: { id: 12, ...scope, defaultKnowledgeBaseId: 55 } } }
  const binding = { id: 41, lessonId: 21, status: 'active', sectionVersionId: 81, documentVersionId: 71,
    documentVersion: { id: 71, versionRef: 'document-version:91:1', status: 'ready', sourceFileHash: fixtureSourceHash,
      source: { storageObjectRef: fixtureSourceRef, fileNameSnapshot: '原书.pdf', mediaType: 'application/pdf', sizeBytes: 4, sha256: fixtureSourceHash }, document: {
      id: 91, knowledgeBaseId: 55, currentReadyVersionId: 71, knowledgeBase: scope,
    } }, sectionVersion: { id: 81, sectionRef: 'document-section-version:document-outline-version:document-version:91:1:1:1.1', pageNumber: 17 } }
  const state: { row: any; events: any[]; bindings: any[]; permissions: any[]; roles: any[] } = {
    row: null, events: [], bindings: [binding], permissions: [{ id: 1 }], roles: [{ roleId: 1, role: { name: 'admin_super', permissions: [] } }],
  }
  const tx: any = {
    $queryRawUnsafe: async () => [{ id: point.id }],
    knowledgePoint: { findUnique: async () => point },
    chapter: { findMany: async () => [{ id: 20, parentId: null, title: '第一章', type: 'unit' }, { id: 21, parentId: 20, title: '第一节', type: 'lesson' }],
      findUnique: async ({ where }: any) => where.id === 21 ? { id: 21, parentId: 20, type: 'lesson', courseId: 12 } : { id: 20, parentId: null, type: 'unit', courseId: 12 } },
    courseContentScopeBinding: { findMany: async () => state.bindings },
    userRole: { findMany: async () => state.roles },
    knowledgeBasePermission: { findMany: async ({ where }: any) => state.permissions.filter(permission =>
      (!Number.isSafeInteger(where.knowledgeBaseId) || permission.knowledgeBaseId === undefined || permission.knowledgeBaseId === where.knowledgeBaseId)
      && (!permission.permissionLevel || where.permissionLevel.in.includes(permission.permissionLevel))
      && (!permission.grantType || where.OR.some((grant: any) => grant.grantType === permission.grantType
        && (grant.grantId === permission.grantId || grant.grantId?.in?.includes(permission.grantId))))) },
    knowledgePointTextbookReview: {
      findUnique: async () => state.row,
      create: async ({ data }: any) => { state.row = { ...data }; return state.row },
      updateMany: async ({ where, data }: any) => {
        if (!state.row || state.row.revision !== where.revision) return { count: 0 }
        state.row = { ...state.row, ...data, revision: state.row.revision + 1 }; return { count: 1 }
      },
    },
    knowledgePointTextbookReviewEvent: { create: async ({ data }: any) => { state.events.push(data) } },
  }
  const db: any = { $transaction: async (work: any) => work(tx) }
  const storage = { resolveImmutablePath: async (_storageObjectRef: string) => ({ trustedPath: '/private/source.pdf', sizeBytes: 4 }) }
  return { point, binding, state, tx, db, storage, service: new TextbookKnowledgeReviewService(db, storage as any) }
}
const command = { actorId: 1, activeRole: 'admin_super', knowledgePointId: 31, expectedRevision: 0, decision: 'pass' as const, note: '', confirmedBindingId: 41 }

test('historical RAG topic placeholder is missing body and cannot be approved', async () => {
  const { service, point, state } = fixture()
  point.description = ' 本课历史教材 RAG 的学习主题，用于定位学习轮次和可保存答题卡。\n'
  const detail = await service.getPointDetail(31, 1, 'admin_super')
  assert.equal(detail.bodyState, 'missing')
  assert.equal(detail.canPass, false)
  assert.equal(detail.description, point.description)
  await assert.rejects(service.reviewKnowledgePoint(command), { status: 400 })
  assert.equal(state.events.length, 0)
})

test('legacy placeholder passes become needs_re_review in detail and list, while problem remains recordable', async () => {
  const { service, point, state, tx } = fixture()
  await service.reviewKnowledgePoint(command)
  point.description = '本课历史教材 RAG 的学习主题，用于定位学习轮次和可保存答题卡。'
  // Simulate a pass recorded by the old non-empty-only implementation.
  state.row.contentHash = createHash('sha256').update(point.description).digest('hex')
  tx.course = { count: async () => 1, findMany: async () => [{
    ...point.chapter.course, name: '八年级上册数学', chapters: [{ id: 21, type: 'lesson', parentId: null,
      title: '提公因式法', sortOrder: 0, knowledgePoints: [{ ...point, textbookReview: state.row }] }],
  }] }
  assert.equal((await service.getReviewStatus(31, 1, 'admin_super')).status, 'needs_re_review')
  assert.equal((await service.getPointDetail(31, 1, 'admin_super')).review.status, 'needs_re_review')
  const book = (await service.listBooks(1, 'admin_super')).items[0]
  assert.equal(book.counts.missingBody, 1)
  assert.equal(book.counts.pass, 0)
  assert.equal(book.counts.needsReReview, 1)
  assert.equal(book.chapters[0].knowledgePoints[0].bodyState, 'missing')
  await service.reviewKnowledgePoint({ ...command, expectedRevision: 1, decision: 'problem', note: '历史占位正文' })
  assert.equal((await service.getReviewStatus(31, 1, 'admin_super')).status, 'problem')
})

test('short real teaching text remains reviewable and a late placeholder replacement is rejected', async () => {
  const { service, point } = fixture()
  point.description = '公因式是各项共有的因式。'
  assert.equal((await service.getPointDetail(31, 1, 'admin_super')).bodyState, 'present')
  assert.equal((await service.reviewKnowledgePoint(command)).status, 'pass')
  const changed = fixture()
  changed.storage.resolveImmutablePath = async () => {
    changed.point.description = '本课历史教材 RAG 的学习主题，用于定位学习轮次和可保存答题卡。'
    return { trustedPath: '/private/source.pdf', sizeBytes: 4 }
  }
  await assert.rejects(changed.service.reviewKnowledgePoint(command), { status: 400 })
  assert.equal(changed.state.events.length, 0)
})

test('pass records explicitly confirmed current source and an immutable transition', async () => {
  const { service, state } = fixture()
  const result = await service.reviewKnowledgePoint(command)
  assert.equal(result.status, 'pass')
  assert.equal(result.revision, 1)
  assert.match(result.contentHash!, /^[a-f0-9]{64}$/)
  assert.equal(result.documentVersionRef, 'document-version:91:1')
  assert.equal(state.events.length, 1)
  assert.equal(state.events[0].newBindingId, 41)
})

test('pass rejects missing text, binding, ambiguity, confirmation, wrong base and stale version', async () => {
  for (const kind of ['empty', 'missing', 'duplicate', 'confirmation', 'wrongConfirmation', 'wrongBase', 'oldVersion'] as const) {
    const { service, point, binding, state } = fixture()
    if (kind === 'empty') point.description = '  '
    if (kind === 'missing') state.bindings = []
    if (kind === 'duplicate') state.bindings.push({ ...binding, id: 42 })
    if (kind === 'wrongBase') binding.documentVersion.document.knowledgeBaseId = 56
    if (kind === 'oldVersion') binding.documentVersion.document.currentReadyVersionId = 72
    const input = kind === 'confirmation' ? { ...command, confirmedBindingId: undefined }
      : kind === 'wrongConfirmation' ? { ...command, confirmedBindingId: 99 } : command
    await assert.rejects(service.reviewKnowledgePoint(input), /.+/, kind)
    assert.equal(state.events.length, 0, kind)
  }
})

test('problem needs a reason; stale revision and unauthorized actor cannot write', async () => {
  const { service, state } = fixture()
  await assert.rejects(service.reviewKnowledgePoint({ ...command, decision: 'problem', note: ' ' }))
  await service.reviewKnowledgePoint({ ...command, decision: 'problem', note: '说明来源错位', confirmedBindingId: undefined })
  await assert.rejects(service.reviewKnowledgePoint(command), { status: 409 })
  state.roles = []
  await assert.rejects(service.reviewKnowledgePoint({ ...command, expectedRevision: 1 }), { status: 403 })
  assert.equal(state.events.length, 1)
})

test('an authorized administrator still needs the document knowledge-base grant', async () => {
  const { service, state } = fixture()
  state.roles = [{ roleId: 2, role: { name: 'admin_authorized', permissions: ['course:view', 'course:edit', 'knowledge_base:view'].map(code => ({ permission: { code } })) } }]
  state.permissions = []
  await assert.rejects(service.reviewKnowledgePoint({ ...command, activeRole: 'admin_authorized' }), { status: 403 })
  state.permissions = [{ id: 1 }]
  assert.equal((await service.reviewKnowledgePoint({ ...command, activeRole: 'admin_authorized' })).status, 'pass')
})

test('a view-only knowledge-base grant needs course:edit before writing a course review', async () => {
  const { service, state } = fixture()
  const codes = ['course:view', 'knowledge_base:view']
  state.roles = [{ roleId: 2, role: { name: 'admin_authorized', permissions: codes.map(code => ({ permission: { code } })) } }]
  state.permissions = [{ id: 1, permissionLevel: 'view' }]
  await assert.rejects(service.reviewKnowledgePoint({ ...command, activeRole: 'admin_authorized' }), { status: 403 })
  state.roles[0].role.permissions.push({ permission: { code: 'course:edit' } })
  assert.equal((await service.reviewKnowledgePoint({ ...command, activeRole: 'admin_authorized' })).status, 'pass')
})

test('PDF verification runs outside read and write transactions; changed snapshots cannot pass', async () => {
  const { service, db, tx, storage, binding, point, state } = fixture()
  let transactionActive = false
  db.$transaction = async (work: any) => {
    transactionActive = true
    try { return await work(tx) } finally { transactionActive = false }
  }
  storage.resolveImmutablePath = async () => {
    assert.equal(transactionActive, false, 'full PDF verification must run outside a database transaction')
    return { trustedPath: '/private/source.pdf', sizeBytes: 4 }
  }
  await service.getPointDetail(31, 1, 'admin_super')
  await service.getReviewStatus(31, 1, 'admin_super')
  assert.equal((await service.reviewKnowledgePoint(command)).status, 'pass')
  state.row = null
  state.events = []
  storage.resolveImmutablePath = async () => {
    assert.equal(transactionActive, false)
    point.description = '验证期间修改的正文'
    return { trustedPath: '/private/source.pdf', sizeBytes: 4 }
  }
  await assert.rejects(service.reviewKnowledgePoint(command), { status: 409 })
  assert.equal(state.events.length, 0)
  point.description = '教材知识点正文'
  storage.resolveImmutablePath = async () => {
    assert.equal(transactionActive, false)
    binding.documentVersion.versionRef = 'document-version:91:2'
    return { trustedPath: '/private/source.pdf', sizeBytes: 4 }
  }
  await assert.rejects(service.reviewKnowledgePoint(command), { status: 409 })
  assert.equal(state.events.length, 0)
  binding.documentVersion.versionRef = 'document-version:91:1'
  storage.resolveImmutablePath = async () => {
    assert.equal(transactionActive, false)
    state.roles = []
    return { trustedPath: '/private/source.pdf', sizeBytes: 4 }
  }
  await assert.rejects(service.reviewKnowledgePoint(command), { status: 403 })
  assert.equal(state.events.length, 0)
})

test('stored pass becomes ineffective when text, binding or current ready version changes', async () => {
  for (const kind of ['text', 'binding', 'version'] as const) {
    const { service, point, binding, state } = fixture()
    await service.reviewKnowledgePoint(command)
    if (kind === 'text') point.description = '正文修改后'
    if (kind === 'binding') binding.id = 42
    if (kind === 'version') binding.documentVersion.document.currentReadyVersionId = 72
    assert.equal((await service.getReviewStatus(31, 1, 'admin_super')).status, 'needs_re_review', kind)
    assert.equal(state.row.status, 'pass', kind)
    assert.equal(state.events.length, 1, kind)
  }
})

test('detail returns the complete body, a lesson-level candidate, and current review state', async () => {
  const { service, point, binding } = fixture()
  point.description = `首段\n${'完整正文'.repeat(1000)}\n末段`
  binding.sectionVersion.pageNumber = 17
  const detail = await service.getPointDetail(31, 1, 'admin_super')
  assert.equal(detail.description, point.description)
  assert.equal(detail.bodyState, 'present')
  assert.equal(detail.sourcePrecision, 'lesson_candidate')
  assert.equal(detail.canPass, true)
  assert.ok(detail.source)
  assert.equal(detail.source.bindingId, 41)
  assert.equal(detail.source.documentId, 91)
  assert.equal(detail.source.pageNumber, 17)
  assert.equal(detail.review.revision, 0)
})

test('a Grade 9 structure persisted on the active version reads the same immutable PDF without a manifest object', async () => {
  const root = await mkdtemp(join(tmpdir(), 'textbook-review-persisted-grade9-'))
  const pdfBytes = Buffer.from('%PDF-1.7\npersisted Grade 9 source\n')
  const textBytes = Buffer.alloc(pdfBytes.length, 0x78)
  const pdfPath = join(root, 'source.pdf')
  const textPath = join(root, 'not-a-pdf.txt')
  await writeFile(pdfPath, pdfBytes)
  await writeFile(textPath, textBytes)
  const grade9Hash = '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75'
  const manifestHash = 'a'.repeat(64)
  const pdfRef = `sha256/${grade9Hash.slice(0, 2)}/${grade9Hash}`
  const manifestRef = `sha256/${manifestHash.slice(0, 2)}/${manifestHash}`
  const draft = {
    schemaVersion: 1 as const, batchId: 'grade9-persisted-public-read', sectionCode: '1-1', title: '反比例函数', status: 'pending_human_review' as const,
    blocks: [{ key: '1-1:block:definition', role: 'explanation' as const, column: '教材正文', pageNumber: 1,
      text: '一般地，形如 y = k/x（k 为常数，k ≠ 0）的函数叫做反比例函数。', sourceText: '一般地，形如 y = k/x（k 为常数，k ≠ 0）的函数叫做反比例函数。', state: 'source_checked' as const, figureKeys: [] }],
    figures: [], knowledgePoints: [{ key: '1-1:kp:definition', name: '反比例函数的定义', blockKeys: ['1-1:block:definition'], state: 'pending' as const }], questions: [], issues: [],
  }
  const version = { id: 90010, versionRef: 'document-version:grade9-public-read:1', status: 'ready', sourceFileHash: grade9Hash, sourceFileType: 'pdf',
    source: { storageObjectRef: pdfRef, fileNameSnapshot: '九年级上册数学.pdf', mediaType: 'application/pdf', sizeBytes: pdfBytes.length, sha256: grade9Hash },
    document: { id: 90009, knowledgeBaseId: 70, currentReadyVersionId: 90010, knowledgeBase: { gradeId: 9, subjectId: 1, textbookId: 2 } },
  }
  const binding = { id: 90012, lessonId: 90021, status: 'active', sectionVersionId: 90011, documentVersionId: version.id,
    outlineVersion: { chapterNo: 1 }, sectionVersion: { id: 90011, sectionNo: '1', sectionTitle: draft.title, sectionRef: 'section-version:grade9-public-read:1', pageNumber: 1 }, documentVersion: version }
  const point = { id: 90022, name: '反比例函数', chapterId: binding.lessonId, description: '一般地，形如 y = k/x 的函数叫做反比例函数。',
    chapter: { id: binding.lessonId, parentId: null, type: 'lesson', course: { id: 90008, gradeId: 9, subjectId: 1, textbookId: 2, defaultKnowledgeBaseId: 70 } } }
  let state: 'ready' | 'missing' | 'tampered' | 'not_pdf' = 'ready'
  const reads: string[] = []
  const storage = { resolveImmutablePath: async (storageObjectRef: string) => {
    reads.push(storageObjectRef)
    if (storageObjectRef !== pdfRef || state === 'missing' || state === 'tampered') throw new Error('immutable PDF unavailable')
    return { trustedPath: state === 'not_pdf' ? textPath : pdfPath, sizeBytes: pdfBytes.length }
  } }
  const tx: any = {
    knowledgePoint: { findUnique: async () => point },
    chapter: { findMany: async () => [{ id: binding.lessonId, parentId: null, title: draft.title, type: 'lesson' }] },
    courseContentScopeBinding: { findMany: async () => [binding] },
    userRole: { findMany: async () => [{ roleId: 1, role: { name: 'admin_super', permissions: [] } }] },
    knowledgePointTextbookReview: { findUnique: async () => null },
    documentVersionContent: { findFirst: async () => ({ metadata: { textbookStructureDraft: draft, structureDraftHash: structureDraftHash(draft), structureManifestHash: manifestHash } }) },
    knowledgeDocument: { findUnique: async () => ({ id: version.document.id, knowledgeBaseId: 70, fileType: 'pdf', fileHash: grade9Hash }) },
    knowledgeDocumentVersion: { findUnique: async () => version },
  }
  const service = new TextbookKnowledgeReviewService({ $transaction: async (work: any) => work(tx) } as never, storage as never)
  try {
    const detail = await service.getPointDetail(point.id, 1, 'admin_super')
    assert.equal(detail.structure?.status, 'pending_human_review')
    assert.equal(detail.structure?.source.bindingDocumentVersionRef, version.versionRef)
    const sourceFile = await service.getStructuredSourceFile(point.id, 1, 'admin_super', draft.batchId)
    assert.deepEqual(sourceFile, { versionRef: version.versionRef, storageObjectRef: pdfRef, sizeBytes: pdfBytes.length, fileName: `${draft.title}.pdf`, mediaType: 'application/pdf' })
    assert.equal(reads.includes(manifestRef), false, 'the deleted upload manifest is not a source object for version-persisted structures')

    state = 'missing'
    assert.equal((await service.getPointDetail(point.id, 1, 'admin_super')).structure, null)
    await assert.rejects(service.getStructuredSourceFile(point.id, 1, 'admin_super', draft.batchId), { status: 404 })

    state = 'tampered'
    assert.equal((await service.getPointDetail(point.id, 1, 'admin_super')).structure, null)
    await assert.rejects(service.getStructuredSourceFile(point.id, 1, 'admin_super', draft.batchId), { status: 404 })

    state = 'not_pdf'
    assert.equal((await service.getPointDetail(point.id, 1, 'admin_super')).structure, null)
    await assert.rejects(service.getStructuredSourceFile(point.id, 1, 'admin_super', draft.batchId), { status: 404 })

    state = 'ready'
    version.document.currentReadyVersionId = version.id + 1
    assert.equal((await service.getPointDetail(point.id, 1, 'admin_super')).structure, null)
    await assert.rejects(service.getStructuredSourceFile(point.id, 1, 'admin_super', draft.batchId), { status: 404 })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('missing body and ambiguous lesson bindings cannot pass', async () => {
  const { service, point, binding, state } = fixture()
  point.description = null as any
  const missing = await service.getPointDetail(31, 1, 'admin_super')
  assert.equal(missing.description, null)
  assert.equal(missing.bodyState, 'missing')
  assert.equal(missing.canPass, false)
  point.description = '正文'
  state.bindings.push({ ...binding, id: 42 })
  const ambiguous = await service.getPointDetail(31, 1, 'admin_super')
  assert.equal(ambiguous.sourcePrecision, 'ambiguous')
  assert.equal(ambiguous.sourceReason, 'multiple_bindings')
  assert.equal(ambiguous.source, null)
  assert.equal(ambiguous.canPass, false)
})

test('each detail and file read rechecks the actor and selected knowledge base', async () => {
  const { service, state, binding } = fixture()
  state.roles = [{ roleId: 2, role: { name: 'admin_authorized', permissions: ['course:view', 'knowledge_base:view'].map(code => ({ permission: { code } })) } }]
  const file = await service.getSourceFile(31, 1, 'admin_authorized', 'document-version:91:1')
  assert.equal(file.versionRef, 'document-version:91:1')
  assert.equal(file.storageObjectRef, fixtureSourceRef)
  state.permissions = []
  await assert.rejects(service.getPointDetail(31, 1, 'admin_authorized'), { status: 403 })
  await assert.rejects(service.getSourceFile(31, 1, 'admin_authorized', 'document-version:91:1'), { status: 403 })
  state.permissions = [{ id: 1 }]
  binding.documentVersion.document.knowledgeBaseId = 56
  await assert.rejects(service.getSourceFile(31, 1, 'admin_authorized', 'document-version:91:1'), { status: 404 })
  binding.documentVersion.document.knowledgeBaseId = 55
  binding.documentVersion.document.currentReadyVersionId = 72
  await assert.rejects(service.getSourceFile(31, 1, 'admin_authorized', 'document-version:91:1'), { status: 404 })
  state.roles = []
  await assert.rejects(service.getPointDetail(31, 1, 'admin_authorized'), { status: 403 })
})

test('list pages real course books with complete chapter tree and counts inside the accessible base', async () => {
  const { service, state, tx } = fixture()
  state.roles = [{ roleId: 2, role: { name: 'admin_authorized', permissions: ['course:view', 'knowledge_base:view'].map(code => ({ permission: { code } })) } }]
  state.permissions = [{ knowledgeBaseId: 55 }]
  let queriedWhere: any
  const course = { id: 12, name: '七年级数学上册', ...scope, defaultKnowledgeBaseId: 55,
    grade: { name: '七年级' }, subject: { name: '数学' }, textbook: { name: '人教版' }, chapters: [
      { id: 20, parentId: null, title: '第一章', type: 'unit', sortOrder: 1, knowledgePoints: [
        { id: 30, parentId: null, name: '章级知识点', sortOrder: 1, description: '正文', textbookReview: null },
      ] },
      { id: 21, parentId: 20, title: '第一节', type: 'lesson', sortOrder: 1, knowledgePoints: [
        { id: 31, parentId: null, name: '知识点', sortOrder: 1, description: '正文', textbookReview: null },
      ] },
      { id: 22, parentId: 21, title: '小节', type: 'section', sortOrder: 1, knowledgePoints: [
        { id: 32, parentId: null, name: '小节知识点', sortOrder: 1, description: '正文', textbookReview: null },
      ] },
    ] }
  tx.course = { count: async ({ where }: any) => { queriedWhere = where; return 2 }, findMany: async () => [course] }
  const result = await service.listBooks(1, 'admin_authorized', { gradeId: 7, subjectId: 2, page: 1, pageSize: 1 })
  assert.deepEqual(queriedWhere.defaultKnowledgeBaseId, { in: [55] })
  assert.equal(queriedWhere.gradeId, 7)
  assert.equal(result.total, 2)
  assert.equal(result.hasMore, true)
  assert.equal(result.items[0].counts.total, 3)
  assert.equal(result.items[0].counts.pending, 3)
  assert.equal(result.items[0].chapters[0].knowledgePoints[0].id, 30)
  assert.equal(result.items[0].chapters[0].children[0].knowledgePoints[0].id, 31)
  assert.equal(result.items[0].chapters[0].children[0].children[0].knowledgePoints[0].id, 32)
  state.roles = []
  await assert.rejects(service.listBooks(1, 'admin_authorized'), { status: 403 })
})

test('teacher reads only a granted textbook scope and cannot save a legacy knowledge-point review', async () => {
  const { service, point, state, tx } = fixture()
  state.roles = [{ roleId: 3, role: { name: 'teacher', permissions: ['course:view', 'knowledge_base:view'].map(code => ({ permission: { code } })) } }]
  state.permissions = [{ id: 1, knowledgeBaseId: 55, permissionLevel: 'view', grantType: 'role', grantId: 3 }]
  const course = { ...point.chapter.course, name: '七年级数学上册', grade: { name: '七年级' }, subject: { name: '数学' }, textbook: { name: '人教版' }, chapters: [{ id: 21, parentId: null, title: '第一节', type: 'lesson', sortOrder: 1, knowledgePoints: [{ ...point, textbookReview: null }] }] }
  let listWhere: any
  tx.course = {
    count: async ({ where }: any) => { listWhere = where; return 1 },
    findMany: async () => [course],
  }

  assert.equal((await service.listBooks(1, 'teacher')).items[0].courseId, 12)
  assert.deepEqual(listWhere.defaultKnowledgeBaseId, { in: [55] })
  assert.equal((await service.getPointDetail(31, 1, 'teacher')).source?.documentVersionRef, 'document-version:91:1')
  assert.equal((await service.getSourceFile(31, 1, 'teacher', 'document-version:91:1')).storageObjectRef, fixtureSourceRef)
  await assert.rejects(service.reviewKnowledgePoint({ ...command, activeRole: 'teacher' }), { status: 403 })
  assert.equal(state.events.length, 0)

  state.permissions = [{ id: 2, knowledgeBaseId: 56, permissionLevel: 'view' }]
  await assert.rejects(service.getPointDetail(31, 1, 'teacher'), { status: 403 })
  await assert.rejects(service.getSourceFile(31, 1, 'teacher', 'document-version:91:1'), { status: 403 })
  state.permissions = [{ id: 3, knowledgeBaseId: 55, permissionLevel: 'view', grantType: 'role', grantId: 4 }]
  await assert.rejects(service.getPointDetail(31, 1, 'teacher'), { status: 403 })
  state.permissions = [{ id: 1, knowledgeBaseId: 55, permissionLevel: 'view', grantType: 'role', grantId: 3 }]
  state.roles[0].role.permissions = [{ permission: { code: 'course:view' } }]
  await assert.rejects(service.listBooks(1, 'teacher'), { status: 403 })
  state.roles = [{ roleId: 4, role: { name: 'admin_regular', permissions: ['course:view', 'knowledge_base:view'].map(code => ({ permission: { code } })) } }]
  await assert.rejects(service.getPointDetail(31, 1, 'admin_regular'), { status: 403 })
})

test('textbook review access is pinned to the active role and its knowledge-base grant', async () => {
  const { service, point, state, tx } = fixture()
  const readCodes = ['course:view', 'knowledge_base:view']
  state.roles = [
    { roleId: 3, role: { name: 'teacher', permissions: readCodes.map(code => ({ permission: { code } })) } },
    { roleId: 2, role: { name: 'admin_authorized', permissions: [...readCodes, 'course:edit'].map(code => ({ permission: { code } })) } },
    { roleId: 1, role: { name: 'admin_super', permissions: [] } },
  ]
  state.permissions = [{ id: 1, knowledgeBaseId: 55, permissionLevel: 'view', grantType: 'role', grantId: 2 }]
  const course = { ...point.chapter.course, name: '七年级数学上册', grade: { name: '七年级' }, subject: { name: '数学' }, textbook: { name: '人教版' }, chapters: [] }
  const visible = (where: any) => !where.defaultKnowledgeBaseId || where.defaultKnowledgeBaseId.in.includes(55)
  tx.course = {
    findUnique: async () => point.chapter.course,
    count: async ({ where }: any) => visible(where) ? 1 : 0,
    findMany: async ({ where }: any) => visible(where) ? [course] : [],
  }

  assert.deepEqual((await service.listBooks(1, 'teacher')).items, [])
  await assert.rejects(service.getReviewStatus(31, 1, 'teacher'), { status: 403 })
  await assert.rejects(service.getPointDetail(31, 1, 'teacher'), { status: 403 })
  await assert.rejects(service.getSourceFile(31, 1, 'teacher', 'document-version:91:1'), { status: 403 })
  await assert.rejects(service.getStructuredSourceFile(31, 1, 'teacher', 'unavailable'), { status: 403 })
  await assert.rejects(service.getOfflineSection(12, '1-6', 1, 'teacher'), { status: 403 })
  await assert.rejects(service.reviewKnowledgePoint({ ...command, activeRole: 'teacher' }), { status: 403 })

  assert.equal((await service.getPointDetail(31, 1, 'admin_authorized')).source?.documentVersionRef, 'document-version:91:1')
  assert.equal((await service.getSourceFile(31, 1, 'admin_authorized', 'document-version:91:1')).storageObjectRef, fixtureSourceRef)
  assert.equal((await service.listBooks(1, 'admin_authorized')).items[0].courseId, 12)
  assert.equal((await service.reviewKnowledgePoint({ ...command, activeRole: 'admin_authorized' })).status, 'pass')

  assert.equal((await service.getPointDetail(31, 1, 'admin_super')).source?.documentVersionRef, 'document-version:91:1')
  assert.equal((await service.getSourceFile(31, 1, 'admin_super', 'document-version:91:1')).storageObjectRef, fixtureSourceRef)
  assert.equal((await service.listBooks(1, 'admin_super')).items[0].courseId, 12)
})

test('review source-file controller opens only the authorized immutable version source', async () => {
  let openedRef: string | null = null
  const activeRoles: string[] = []
  const reviews = { getSourceFile: async (_pointId: number, actorId: number, activeRole: string, expectedVersionRef: string) => {
    activeRoles.push(activeRole)
    if (actorId !== 1) throw Object.assign(new Error('forbidden'), { status: 403 })
    if (!expectedVersionRef?.trim()) throw Object.assign(new Error('missing version'), { status: 400 })
    if (expectedVersionRef !== 'document-version:91:1') throw Object.assign(new Error('stale version'), { status: 409 })
    return { versionRef: 'document-version:91:1', storageObjectRef: 'immutable/91/1.pdf', fileName: '原书.pdf', mediaType: 'application/pdf', sizeBytes: 4 }
  } }
  const storage = { openImmutableRead: async (ref: string) => {
    openedRef = ref
    return { stream: Readable.from([Buffer.from('%PDF')]), sizeBytes: 4 }
  } }
  const controller = new TextbookKnowledgeReviewController(reviews as any, storage as any)
  const response = new PassThrough() as any
  const headers: Record<string, string> = {}
  response.setHeader = (key: string, value: string) => { headers[key] = value }
  response.type = () => {}
  await assert.rejects(controller.sourceFile(31, { user: { id: 2, activeRole: 'admin_authorized' } }, response as any, 'document-version:91:1'), { status: 403 })
  assert.equal(openedRef, null)
  await assert.rejects(controller.sourceFile(31, { user: { id: 1, activeRole: 'admin_authorized' } }, response as any, undefined), { status: 400 })
  await assert.rejects(controller.sourceFile(31, { user: { id: 1, activeRole: 'admin_authorized' } }, response as any, 'document-version:old'), { status: 409 })
  assert.equal(openedRef, null)
  await controller.sourceFile(31, { user: { id: 1, activeRole: 'admin_authorized' } }, response as any, 'document-version:91:1')
  const chunks: Buffer[] = []
  for await (const chunk of response) chunks.push(chunk)
  assert.equal(Buffer.concat(chunks).toString(), '%PDF')
  assert.equal(openedRef, 'immutable/91/1.pdf')
  assert.equal(headers['X-Document-Version-Ref'], 'document-version:91:1')
  assert.deepEqual(activeRoles, ['admin_authorized', 'admin_authorized', 'admin_authorized', 'admin_authorized'])
  storage.openImmutableRead = async () => ({ stream: Readable.from([Buffer.from('%PDF')]), sizeBytes: 3 })
  await assert.rejects(controller.sourceFile(31, { user: { id: 1, activeRole: 'admin_authorized' } }, new PassThrough() as any, 'document-version:91:1'), { status: 404 })
  storage.openImmutableRead = async () => { throw new Error('immutable object missing') }
  await assert.rejects(controller.sourceFile(31, { user: { id: 1, activeRole: 'admin_authorized' } }, new PassThrough() as any, 'document-version:91:1'), { status: 404 })
})

test('review controller denies a teacher active role even when the account also has administrator membership', async () => {
  const calls: any[] = []
  const controller = new TextbookKnowledgeReviewController({ reviewKnowledgePoint: async (input: any) => { calls.push(input); return { status: 'pending' } } } as any, {} as any)
  const body = { decision: 'pending' as const, note: '', expectedRevision: 0 }

  assert.throws(() => controller.review(31, { user: { id: 1, activeRole: 'teacher', roles: ['teacher', 'admin_authorized'], permissions: ['course:view', 'course:edit', 'knowledge_base:view'] } }, body), { status: 403 })
  assert.equal(calls.length, 0)
  await controller.review(31, { user: { id: 1, activeRole: 'admin_authorized', roles: ['teacher', 'admin_authorized'], permissions: ['course:view', 'course:edit', 'knowledge_base:view'] } }, body)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].activeRole, 'admin_authorized')
})

test('detail explains missing, stale, unrelated, unsectioned and unavailable sources', async () => {
  for (const [kind, reason] of [
    ['missing', 'no_binding'], ['stale', 'stale_version'], ['wrongBase', 'wrong_knowledge_base'],
    ['noSection', 'no_section'], ['noFile', 'source_file_missing'],
  ] as const) {
    const { service, binding, state } = fixture()
    if (kind === 'missing') state.bindings = []
    if (kind === 'stale') binding.documentVersion.document.currentReadyVersionId = 72
    if (kind === 'wrongBase') binding.documentVersion.document.knowledgeBaseId = 56
    if (kind === 'noSection') binding.sectionVersionId = null as any
    if (kind === 'noFile') binding.documentVersion.source = null as any
    const detail = await service.getPointDetail(31, 1, 'admin_super')
    assert.equal(detail.sourceReason, reason, kind)
    assert.equal(detail.canPass, false, kind)
    await assert.rejects(service.getSourceFile(31, 1, 'admin_super', 'document-version:91:1'), { status: 404 }, kind)
  }
})

test('source file read requires the displayed version and rejects a stale version before storage access', async () => {
  const { service, binding, storage } = fixture()
  let inspected = 0
  storage.resolveImmutablePath = async () => { inspected++; return { trustedPath: '/private/source.pdf', sizeBytes: 4 } }
  await assert.rejects(service.getSourceFile(31, 1, 'admin_super', undefined as any), { status: 400 })
  await assert.rejects(service.getSourceFile(31, 1, 'admin_super', '  '), { status: 400 })
  await assert.rejects(service.getSourceFile(31, 1, 'admin_super', 'document-version:old'), { status: 409 })
  assert.equal(inspected, 0)
  binding.documentVersion.versionRef = 'document-version:91:2'
  await assert.rejects(service.getSourceFile(31, 1, 'admin_super', 'document-version:91:1'), { status: 409 })
  assert.equal(inspected, 0)
  assert.equal((await service.getSourceFile(31, 1, 'admin_super', 'document-version:91:2')).versionRef, 'document-version:91:2')
  assert.equal(inspected, 0, 'controller opens and verifies the immutable PDF once')
})

test('pass and detail verify the actual immutable PDF object before trusting source metadata', async () => {
  for (const kind of ['missingObject', 'wrongSize', 'nonPdf'] as const) {
    const { service, binding, state, storage } = fixture()
    if (kind === 'missingObject') storage.resolveImmutablePath = async () => { throw new Error('ENOENT') }
    if (kind === 'wrongSize') storage.resolveImmutablePath = async () => ({ trustedPath: '/private/source.pdf', sizeBytes: 3 })
    if (kind === 'nonPdf') binding.documentVersion.source.mediaType = 'text/plain'
    const detail = await service.getPointDetail(31, 1, 'admin_super')
    assert.equal(detail.sourceReason, 'source_file_missing', kind)
    assert.equal(detail.canPass, false, kind)
    await assert.rejects(service.reviewKnowledgePoint(command), { status: 400 }, kind)
    assert.equal(state.row, null, kind)
    assert.equal(state.events.length, 0, kind)
  }
  const { service, state } = fixture()
  assert.equal((await service.getPointDetail(31, 1, 'admin_super')).canPass, true)
  assert.equal((await service.reviewKnowledgePoint(command)).status, 'pass')
  assert.equal(state.events.length, 1)
})

test('source and version database digests must both match the immutable object reference', async () => {
  for (const kind of ['sourceDigest', 'versionDigest', 'bothDigests'] as const) {
    const { service, binding, state } = fixture()
    if (kind === 'sourceDigest' || kind === 'bothDigests') binding.documentVersion.source.sha256 = '0'.repeat(64)
    if (kind === 'versionDigest' || kind === 'bothDigests') binding.documentVersion.sourceFileHash = '0'.repeat(64)
    const detail = await service.getPointDetail(31, 1, 'admin_super')
    assert.equal(detail.sourceReason, 'source_file_missing', kind)
    assert.equal(detail.canPass, false, kind)
    await assert.rejects(service.reviewKnowledgePoint(command), { status: 400 }, kind)
    assert.equal(state.events.length, 0, kind)
  }
})

test('real immutable storage accepts complete PDF bytes and rejects deleted or corrupted objects', async () => {
  const root = await mkdtemp(join(tmpdir(), 'textbook-review-source-'))
  try {
    const bytes = Buffer.from('%PDF-1.7\nreview source\n')
    const sha = createHash('sha256').update(bytes).digest('hex')
    const ref = `sha256/${sha.slice(0, 2)}/${sha}`
    const path = join(root, ref)
    await mkdir(join(root, 'sha256', sha.slice(0, 2)), { recursive: true })
    await writeFile(path, bytes)
    const { db, binding, state, tx } = fixture()
    binding.documentVersion.source.storageObjectRef = ref
    binding.documentVersion.source.sizeBytes = bytes.length
    binding.documentVersion.source.sha256 = sha
    binding.documentVersion.sourceFileHash = sha
    const storage = new LocalDocumentVersionSourceStorage({ sourceRoot: root })
    let inspectedObjects = 0
    const originalResolve = storage.resolveImmutablePath.bind(storage)
    storage.resolveImmutablePath = async sourceRef => { inspectedObjects++; return originalResolve(sourceRef) }
    const service = new TextbookKnowledgeReviewService(db, storage)
    assert.equal((await service.getPointDetail(31, 1, 'admin_super')).canPass, true)
    assert.equal((await service.reviewKnowledgePoint(command)).status, 'pass')
    const listPoint = (id: number) => ({ id, parentId: null, name: `知识点${id}`, sortOrder: id, description: '教材知识点正文', textbookReview: { ...state.row } })
    tx.course = { count: async () => 1, findMany: async () => [{ id: 12, name: '教材', ...scope, defaultKnowledgeBaseId: 55,
      grade: { name: '七年级' }, subject: { name: '数学' }, textbook: { name: '人教版' }, chapters: [
        { id: 21, parentId: null, title: '第一节', type: 'lesson', sortOrder: 1, knowledgePoints: [listPoint(31), listPoint(32)] },
      ] }] }
    inspectedObjects = 0
    const healthyList = await service.listBooks(1, 'admin_super')
    assert.equal(healthyList.items[0].counts.pass, 2)
    assert.equal(inspectedObjects, 1, 'same version source is verified once per list request')
    await writeFile(path, Buffer.from('%PDF-1.7\ncorrupt source\n'))
    const detail = await service.getPointDetail(31, 1, 'admin_super')
    assert.equal(detail.sourceReason, 'source_file_missing')
    assert.equal(detail.review.status, 'needs_re_review')
    inspectedObjects = 0
    const corruptList = await service.listBooks(1, 'admin_super')
    assert.equal(corruptList.items[0].counts.pass, 0)
    assert.equal(corruptList.items[0].counts.needsReReview, 2)
    assert.equal(corruptList.items[0].chapters[0].knowledgePoints[0].status, detail.review.status)
    assert.equal(inspectedObjects, 1)
    await assert.rejects(service.reviewKnowledgePoint({ ...command, expectedRevision: 1 }), { status: 400 })
    assert.equal(state.events.length, 1)
    await rm(path)
    assert.equal((await service.getPointDetail(31, 1, 'admin_super')).sourceReason, 'source_file_missing')
    assert.equal((await service.listBooks(1, 'admin_super')).items[0].counts.needsReReview, 2)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('private structured candidates fail closed before detail returns them when either immutable original is missing, corrupt, or not a PDF', async () => {
  const root = await mkdtemp(join(tmpdir(), 'textbook-review-candidate-source-'))
  const before = process.env.DOCUMENT_VERSION_SOURCE_ROOT
  process.env.DOCUMENT_VERSION_SOURCE_ROOT = root
  try {
    const f = fixture()
    const storage = new LocalDocumentVersionSourceStorage({ sourceRoot: root })
    const service = new TextbookKnowledgeReviewService(f.db, storage)
    const writeImmutable = async (bytes: Buffer) => {
      const hash = createHash('sha256').update(bytes).digest('hex')
      const path = join(root, 'sha256', hash.slice(0, 2), hash)
      await mkdir(join(root, 'sha256', hash.slice(0, 2)), { recursive: true })
      await writeFile(path, bytes)
      return { hash, path }
    }
    let pdf = await writeImmutable(Buffer.from('%PDF-1.7\nstructured candidate\n'))
    let manifest = await writeImmutable(Buffer.from(JSON.stringify({ source: { sha256: pdf.hash } })))
    const candidateDirectory = join(root, 'teacher-structure-candidates', '12')
    await mkdir(candidateDirectory, { recursive: true })
    const candidatePath = join(candidateDirectory, '21.json')
    const writeCandidate = async () => {
      f.binding.documentVersion.sourceFileHash = pdf.hash
      f.binding.documentVersion.source = { storageObjectRef: `sha256/${pdf.hash.slice(0, 2)}/${pdf.hash}`, fileNameSnapshot: '原书.pdf', mediaType: 'application/pdf', sizeBytes: (await stat(pdf.path)).size, sha256: pdf.hash } as any
      ;(f.binding.documentVersion as any).sourceFileType = 'pdf'
      const payload = {
        schemaVersion: 1, batchId: 'candidate-source-check', sectionCode: '1.1', title: '认识三角形', status: 'pending_human_review',
        source: { pdfHash: pdf.hash, pdfDocumentId: 91, manifestHash: manifest.hash, contentDocumentVersionRef: f.binding.documentVersion.versionRef, bindingDocumentVersionRef: f.binding.documentVersion.versionRef, bindingSectionVersionRef: f.binding.sectionVersion.sectionRef, sourceMode: 'registered_pdf' },
        blocks: [{ key: 'overview', pageNumber: 1, role: 'explanation', column: '教材正文', text: '三角形由三条线段首尾顺次相接组成。', sourceText: '三角形由三条线段首尾顺次相接组成。', figureKeys: [], state: 'source_checked' }],
        figures: [], knowledgePoints: [], questions: [], issues: [],
      }
      await writeFile(candidatePath, JSON.stringify({ schemaVersion: 1, courseId: 12, lessonId: 21, payloadHash: createHash('sha256').update(JSON.stringify(payload)).digest('hex'), payload }))
    }
    f.tx.knowledgeDocument = { findUnique: async () => ({ id: 91, knowledgeBaseId: 55, fileType: 'pdf', fileHash: pdf.hash }) }
    f.tx.knowledgeDocumentVersion = { findUnique: async () => f.binding.documentVersion }
    await writeCandidate()
    const healthy = await service.getPointDetail(31, 1, 'admin_super')
    assert.equal(healthy.structure?.status, 'pending_human_review')
    assert.equal((await service.getStructuredSourceFile(31, 1, 'admin_super', 'candidate-source-check')).storageObjectRef, `sha256/${pdf.hash.slice(0, 2)}/${pdf.hash}`)

    await rm(pdf.path)
    assert.equal((await service.getPointDetail(31, 1, 'admin_super')).structure, null, 'missing PDF hides the candidate before response')
    pdf = await writeImmutable(Buffer.from('%PDF-1.7\nrestored candidate\n'))
    manifest = await writeImmutable(Buffer.from(JSON.stringify({ source: { sha256: pdf.hash } })))
    await writeCandidate()

    await rm(manifest.path)
    assert.equal((await service.getPointDetail(31, 1, 'admin_super')).structure, null, 'missing manifest hides the candidate before response')
    await assert.rejects(service.getStructuredSourceFile(31, 1, 'admin_super', 'candidate-source-check'), { status: 404 })

    manifest = await writeImmutable(Buffer.from(JSON.stringify({ source: { sha256: pdf.hash } })))
    await writeCandidate()
    await writeFile(pdf.path, Buffer.from('%PDF-1.7\ntampered candidate\n'))
    assert.equal((await service.getPointDetail(31, 1, 'admin_super')).structure, null, 'SHA-mismatched PDF hides the candidate before response')

    pdf = await writeImmutable(Buffer.from('%PDF-1.7\nrestored candidate\n'))
    manifest = await writeImmutable(Buffer.from(JSON.stringify({ source: { sha256: '0'.repeat(64) } })))
    await writeCandidate()
    assert.equal((await service.getPointDetail(31, 1, 'admin_super')).structure, null, 'a hash-valid manifest with the wrong PDF identity cannot expose the candidate')

    pdf = await writeImmutable(Buffer.from('plain text, not a PDF'))
    manifest = await writeImmutable(Buffer.from(JSON.stringify({ source: { sha256: pdf.hash } })))
    await writeCandidate()
    assert.equal((await service.getPointDetail(31, 1, 'admin_super')).structure, null, 'a hash-valid non-PDF cannot be exposed as a textbook source')
  } finally {
    if (before === undefined) delete process.env.DOCUMENT_VERSION_SOURCE_ROOT
    else process.env.DOCUMENT_VERSION_SOURCE_ROOT = before
    await rm(root, { recursive: true, force: true })
  }
})

test('existing textbook course appears with zero knowledge points', async () => {
  const { service, tx } = fixture()
  let where: any
  tx.course = { count: async (args: any) => { where = args.where; return 1 }, findMany: async () => [{
    id: 12, name: '空教材', ...scope, defaultKnowledgeBaseId: 55, grade: { name: '七年级' }, subject: { name: '数学' }, textbook: { name: '人教版' }, chapters: [],
  }] }
  const result = await service.listBooks(1, 'admin_super')
  assert.equal(where.chapters, undefined)
  assert.equal(result.items[0].counts.total, 0)
  assert.deepEqual(result.items[0].chapters, [])
})

test('section knowledge points remain visible and use a proven ancestor lesson only', async () => {
  const { service, point, state, tx } = fixture()
  point.chapterId = 22
  point.chapter.type = 'section'
  point.chapter.id = 22
  point.chapter.parentId = 21
  tx.chapter.findUnique = async ({ where }: any) => where.id === 21 ? { id: 21, parentId: 20, type: 'lesson', courseId: 12 } : null
  tx.chapter.findMany = async () => [
    { id: 20, parentId: null, title: '第一章', type: 'unit' },
    { id: 21, parentId: 20, title: '第一节', type: 'lesson' },
    { id: 22, parentId: 21, title: '小节', type: 'section' },
  ]
  const detail = await service.getPointDetail(31, 1, 'admin_super')
  assert.equal(detail.sourcePrecision, 'lesson_candidate')
  assert.equal(detail.path.length, 3)
  assert.equal((await service.reviewKnowledgePoint(command)).status, 'pass')
  point.chapter.parentId = 20
  const noLesson = await service.getPointDetail(31, 1, 'admin_super')
  assert.equal(noLesson.sourcePrecision, 'missing')
  assert.equal(noLesson.canPass, false)
  assert.equal((await service.reviewKnowledgePoint({ ...command, expectedRevision: 1, decision: 'problem', note: '无法定位课时' })).status, 'problem')
  assert.equal(state.events.length, 2)
})

test('Nest routes textbook review list before the generic course id route', async () => {
  const controllers = Reflect.getMetadata('controllers', CoursesAdminModule) as any[]
  const dependencies = [...new Set(controllers.flatMap(controller => Reflect.getMetadata('design:paramtypes', controller) ?? []))]
  let opened = 0
  const reviews = { listBooks: async () => ({ route: 'textbook-reviews' }), getSourceFile: async (_id: number, _actorId: number, _activeRole: string, expectedVersionRef: string) => {
    if (!expectedVersionRef?.trim()) throw new BadRequestException('expectedVersionRef required')
    if (expectedVersionRef !== 'document-version:91:2') throw new ConflictException('source version changed')
    return { versionRef: 'document-version:91:2', storageObjectRef: fixtureSourceRef, fileName: '原书.pdf', mediaType: 'application/pdf', sizeBytes: 4 }
  } }
  const providers = dependencies.map(token => ({ provide: token, useValue: token === TextbookKnowledgeReviewService
    ? reviews
    : { findOne: () => { throw new Error('generic course id route matched') } } }))
  const storage = { openImmutableRead: async () => { opened++; return { stream: Readable.from([Buffer.from('%PDF')]), sizeBytes: 4 } } }
  @Module({ controllers, providers: [...providers, { provide: DOCUMENT_VERSION_SOURCE_STORAGE, useValue: storage }] })
  class RouteModule {}
  const app = await NestFactory.create(RouteModule, { logger: false })
  app.use((req: any, _res: any, next: any) => { req.user = { id: 1, activeRole: 'admin_super' }; next() })
  await app.listen(0, '127.0.0.1')
  try {
    assert.ok(controllers.indexOf(TextbookKnowledgeReviewController) < controllers.indexOf(CoursesAdminController))
    const response = await fetch(`${await app.getUrl()}/courses-admin/textbook-reviews`)
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { route: 'textbook-reviews' })
    const fileUrl = `${await app.getUrl()}/courses-admin/textbook-reviews/points/31/source-file`
    assert.equal((await fetch(fileUrl)).status, 400)
    assert.equal((await fetch(`${fileUrl}?expectedVersionRef=`)).status, 400)
    assert.equal((await fetch(`${fileUrl}?expectedVersionRef=document-version%3A91%3A1`)).status, 409)
    assert.equal(opened, 0)
    const file = await fetch(`${fileUrl}?expectedVersionRef=document-version%3A91%3A2`)
    assert.equal(file.status, 200)
    assert.equal(file.headers.get('x-document-version-ref'), 'document-version:91:2')
    assert.equal(await file.text(), '%PDF')
    assert.equal(opened, 1)
  } finally { await app.close() }
})

test('unbound teacher recaps require course permission, same course anchor and current source version',async()=>{
 const f=fixture(),root=await mkdtemp(join(tmpdir(),'offline-recap-service-')),before=process.env.DOCUMENT_VERSION_SOURCE_ROOT;process.env.DOCUMENT_VERSION_SOURCE_ROOT=root
 try{
  const courseId=701,grade7PdfHash='6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea',grade7ManifestHash='f6292a9131afe9c84ea77a278048607157c9768a6c67e8ca2066a7084494b29f'
  const privateSource=await privateCandidateSourceFixture(root,grade7PdfHash,grade7ManifestHash);f.storage.resolveImmutablePath=privateSource.storage.resolveImmutablePath
  f.point.chapter.course.id=courseId
  f.tx.chapter.findUnique=async()=>({id:21,courseId,type:'lesson'})
  f.tx.course={findUnique:async()=>f.point.chapter.course}
  f.tx.knowledgeDocument={findUnique:async()=>({id:92,knowledgeBaseId:55,fileType:'pdf',fileHash:fixtureSourceHash})}
  f.tx.knowledgeDocumentVersion={findUnique:async()=>({...f.binding.documentVersion,document:f.binding.documentVersion.document})}
  const recapCodes=['1-6','2-5','3-4','5-4'] as const
  const payload=(pdfHash:string,sectionCode='1-6',manifestHash=fixtureSourceHash)=>({schemaVersion:1,sectionCode,title:'回顾与思考',batchId:`recap:${sectionCode}`,status:'pending_human_review',source:{pdfHash,pdfDocumentId:92,manifestHash,contentDocumentVersionRef:f.binding.documentVersion.versionRef,bindingDocumentVersionRef:f.binding.documentVersion.versionRef,bindingSectionVersionRef:f.binding.sectionVersion.sectionRef,bindingScope:'course_source_anchor'},blocks:[{key:'b',pageNumber:46,role:'review',column:'回顾与思考',text:'1. 什么是全等？',figureKeys:[],sourceText:'1. 什么是全等？',state:'source_checked'}],figures:[],knowledgePoints:[],questions:[],issues:[]})
  const envelope=(candidate:any)=>({schemaVersion:1,courseId,lessonId:null,sectionCode:candidate.sectionCode,anchorLessonId:21,payloadHash:createHash('sha256').update(JSON.stringify(candidate)).digest('hex'),payload:candidate})
  const directory=join(root,'teacher-structure-candidates',String(courseId));await mkdir(directory,{recursive:true});const candidateFile=join(directory,'offline-1-6.json')
  await writeFile(candidateFile,JSON.stringify(envelope(payload(fixtureSourceHash))));await assert.rejects(f.service.getOfflineSection(courseId,'1-6',1,'admin_super'),{status:404})
  const accepted=payload(grade7PdfHash,'1-6',grade7ManifestHash);f.binding.documentVersion.sourceFileHash=grade7ManifestHash;f.binding.documentVersion.source.sha256=grade7ManifestHash;f.binding.documentVersion.source.storageObjectRef=`sha256/${grade7ManifestHash.slice(0,2)}/${grade7ManifestHash}`;f.binding.documentVersion.source.mediaType='application/json';f.binding.documentVersion.source.fileNameSnapshot='manifest.json';f.tx.knowledgeDocument={findUnique:async()=>({id:92,knowledgeBaseId:55,fileType:'pdf',fileHash:grade7PdfHash})};const committed=recapCodes.map(sectionCode=>{
   const bytes=Buffer.from(JSON.stringify(envelope(payload(grade7PdfHash,sectionCode,grade7ManifestHash))))
   return {sectionCode,bytes}
  });for(const item of committed)await writeFile(join(directory,`offline-${item.sectionCode}.json`),item.bytes)
  const {grade7RecapCommitFilename}=await import('../src/courses-admin/textbook-structure-candidate-storage');await writeFile(join(directory,grade7RecapCommitFilename),JSON.stringify({schemaVersion:1,action:'grade7_math_recaps_review_candidate_commit',packageRef:'grade7-upper-math-recaps-review-candidate-v1',courseId,anchorLessonId:21,source:{pdfSha256:grade7PdfHash,manifestSha256:grade7ManifestHash,contentDocumentVersionRef:f.binding.documentVersion.versionRef,bindingDocumentVersionRef:f.binding.documentVersion.versionRef,bindingSectionVersionRef:f.binding.sectionVersion.sectionRef,sourceMode:'manifest'},entries:committed.map(item=>({sectionCode:item.sectionCode,candidateFilename:`offline-${item.sectionCode}.json`,envelopeSha256:createHash('sha256').update(item.bytes).digest('hex')}))}))
  assert.equal((await f.service.getOfflineSection(courseId,'1-6',1,'admin_super')).bindingState,'unbound_course_source_anchor')
  f.state.roles=[{roleId:3,role:{name:'teacher',permissions:['course:view','knowledge_base:view'].map(code=>({permission:{code}}))}}];f.state.permissions=[{id:1,knowledgeBaseId:55,permissionLevel:'view'}]
  assert.equal((await f.service.getOfflineSection(courseId,'1-6',1,'teacher')).structure.status,'pending_human_review')
  assert.equal((await f.service.getStructuredSourceFile(courseId,1,'teacher','recap:1-6','1-6')).storageObjectRef,`sha256/${grade7PdfHash.slice(0,2)}/${grade7PdfHash}`)
  f.state.permissions=[];await assert.rejects(f.service.getOfflineSection(courseId,'1-6',1,'teacher'),{status:403});f.state.roles=[{role:{name:'admin_super'}}];f.state.permissions=[{id:1}]
  await privateSource.writePdf(Buffer.from('not a PDF'));await assert.rejects(f.service.getOfflineSection(courseId,'1-6',1,'admin_super'),{status:404});await privateSource.writePdf()
  await privateSource.writeManifest('0'.repeat(64));await assert.rejects(f.service.getOfflineSection(courseId,'1-6',1,'admin_super'),{status:404});await privateSource.writeManifest()
  f.tx.course={findUnique:async()=>f.point.chapter.course,count:async()=>1,findMany:async()=>[{...f.point.chapter.course,name:'七年级上册数学',grade:{name:'七年级'},subject:{name:'数学'},textbook:{name:'鲁教版（五·四学制）'},chapters:[{id:21,parentId:null,title:'认识三角形',type:'lesson',sortOrder:1,knowledgePoints:[]}]}]}
  assert.deepEqual((await f.service.listBooks(1, 'admin_super')).items[0].offlineSections.map((section:any)=>section.sectionCode),recapCodes)
  await writeFile(join(directory,'offline-5-4.json'),'{')
  assert.deepEqual((await f.service.listBooks(1, 'admin_super')).items[0].offlineSections,[],'one invalid recap sidecar hides the whole directory group')
  await writeFile(join(directory,'offline-5-4.json'),committed.find(item=>item.sectionCode==='5-4')!.bytes)
  const originalGetOfflineSection=f.service.getOfflineSection.bind(f.service)
  ;(f.service as any).getOfflineSection=async()=>{throw new Error('目录不应逐段读取独立候选')}
  try{assert.deepEqual((await f.service.listBooks(1, 'admin_super')).items[0].offlineSections.map((section:any)=>section.sectionCode),recapCodes)}finally{;(f.service as any).getOfflineSection=originalGetOfflineSection}
  f.state.roles=[];await assert.rejects(f.service.getOfflineSection(courseId,'1-6',1,'admin_super'),{status:403});f.state.roles=[{role:{name:'admin_super'}}]
  f.binding.documentVersion.versionRef='changed';await assert.rejects(f.service.getOfflineSection(courseId,'1-6',1,'admin_super'),{status:404});f.binding.documentVersion.versionRef=accepted.source.bindingDocumentVersionRef
  f.tx.chapter.findUnique=async()=>({id:21,courseId:99,type:'lesson'});await assert.rejects(f.service.getOfflineSection(courseId,'1-6',1,'admin_super'),{status:404});assert.equal(f.state.events.length,0)

}finally{if(before===undefined)delete process.env.DOCUMENT_VERSION_SOURCE_ROOT;else process.env.DOCUMENT_VERSION_SOURCE_ROOT=before;await rm(root,{recursive:true,force:true})}
})

test('grade-eight independent original nodes retain PDF identity and reject stale anchors or missing permission',async()=>{
 const f=fixture(),root=await mkdtemp(join(tmpdir(),'grade8-private-service-')),before=process.env.DOCUMENT_VERSION_SOURCE_ROOT;process.env.DOCUMENT_VERSION_SOURCE_ROOT=root
 try{
  const grade8PdfHash='aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7'
  const privateSource=await privateCandidateSourceFixture(root,grade8PdfHash,'b'.repeat(64));f.storage.resolveImmutablePath=privateSource.storage.resolveImmutablePath
  f.point.chapter.course.id=58;f.tx.course={findUnique:async()=>f.point.chapter.course};f.tx.chapter.findUnique=async()=>({id:21,courseId:58,type:'lesson'});(f.binding.documentVersion as any).sourceFileType='pdf';f.binding.documentVersion.sourceFileHash=grade8PdfHash;f.binding.documentVersion.source.sha256=grade8PdfHash;f.binding.documentVersion.source.storageObjectRef=`sha256/${grade8PdfHash.slice(0,2)}/${grade8PdfHash}`
  f.tx.knowledgeDocument={findUnique:async()=>({id:92,knowledgeBaseId:55,fileType:'pdf',fileHash:grade8PdfHash})};f.tx.knowledgeDocumentVersion={findUnique:async()=>f.binding.documentVersion}
  const payload={schemaVersion:1,sectionCode:'TOTAL-1',title:'总复习题',batchId:'grade8',status:'pending_human_review',source:{pdfHash:grade8PdfHash,pdfDocumentId:92,manifestHash:'b'.repeat(64),contentDocumentVersionRef:f.binding.documentVersion.versionRef,bindingDocumentVersionRef:f.binding.documentVersion.versionRef,bindingSectionVersionRef:f.binding.sectionVersion.sectionRef,bindingScope:'course_source_anchor',sourceMode:'registered_pdf'},blocks:[{key:'b',pageNumber:188,role:'review',column:'总复习',text:'原题完整正文',figureKeys:[],sourceText:'原题完整正文',state:'source_checked'}],figures:[],knowledgePoints:[],questions:[],issues:[]}
  const dir=join(root,'teacher-structure-candidates','58');await mkdir(dir,{recursive:true});await writeFile(join(dir,'offline-TOTAL-1.json'),JSON.stringify({schemaVersion:1,courseId:58,lessonId:null,sectionCode:'TOTAL-1',anchorLessonId:21,payloadHash:createHash('sha256').update(JSON.stringify(payload)).digest('hex'),payload}))
  const readback=await f.service.getOfflineSection(58,'TOTAL-1',1,'admin_super');assert.equal(readback.bindingState,'unbound_course_source_anchor');assert.equal(readback.structure.source.bindingScope,'course_source_anchor')
  f.state.roles=[];await assert.rejects(f.service.getOfflineSection(58,'TOTAL-1',1,'admin_super'),{status:403});f.state.roles=[{role:{name:'admin_super'}}]
  f.binding.documentVersion.document.currentReadyVersionId=72;await assert.rejects(f.service.getOfflineSection(58,'TOTAL-1',1,'admin_super'),{status:404});assert.equal(f.state.events.length,0)
 }finally{if(before===undefined)delete process.env.DOCUMENT_VERSION_SOURCE_ROOT;else process.env.DOCUMENT_VERSION_SOURCE_ROOT=before;await rm(root,{recursive:true,force:true})}
})

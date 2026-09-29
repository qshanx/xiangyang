import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { TextbookKnowledgeReviewService } from '../src/courses-admin/textbook-knowledge-review.service'
import { TextbookKnowledgeReviewController } from '../src/courses-admin/textbook-knowledge-review.controller'

const scope = { gradeId: 7, subjectId: 2, textbookId: 4 }
function fixture() {
  const point = { id: 31, name: '知识点', chapterId: 21, description: '教材知识点正文', chapter: { id: 21, type: 'lesson', course: { id: 12, ...scope, defaultKnowledgeBaseId: 55 } } }
  const binding = { id: 41, lessonId: 21, status: 'active', sectionVersionId: 81, documentVersionId: 71,
    documentVersion: { id: 71, versionRef: 'document-version:91:1', status: 'ready', document: {
      id: 91, knowledgeBaseId: 55, currentReadyVersionId: 71, knowledgeBase: scope,
    } }, sectionVersion: { id: 81, sectionRef: 'document-section-version:document-outline-version:document-version:91:1:1:1.1', pageNumber: 17 } }
  const state: { row: any; events: any[]; bindings: any[]; permissions: any[]; roles: any[] } = {
    row: null, events: [], bindings: [binding], permissions: [{ id: 1 }], roles: [{ roleId: 1, role: { name: 'admin_super', permissions: [] } }],
  }
  const tx: any = {
    $queryRawUnsafe: async () => [{ id: point.id }],
    knowledgePoint: { findUnique: async () => point },
    chapter: { findMany: async () => [{ id: 20, parentId: null, title: '第一章', type: 'unit' }, { id: 21, parentId: 20, title: '第一节', type: 'lesson' }] },
    courseContentScopeBinding: { findMany: async () => state.bindings },
    userRole: { findMany: async () => state.roles },
    knowledgeBasePermission: { findMany: async () => state.permissions },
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
  return { point, binding, state, tx, service: new TextbookKnowledgeReviewService(db) }
}
const command = { actorId: 1, knowledgePointId: 31, expectedRevision: 0, decision: 'pass' as const, note: '', confirmedBindingId: 41 }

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
  await assert.rejects(service.reviewKnowledgePoint(command), { status: 403 })
  state.permissions = [{ id: 1 }]
  assert.equal((await service.reviewKnowledgePoint(command)).status, 'pass')
})

test('stored pass becomes ineffective when text, binding or current ready version changes', async () => {
  for (const kind of ['text', 'binding', 'version'] as const) {
    const { service, point, binding, state } = fixture()
    await service.reviewKnowledgePoint(command)
    if (kind === 'text') point.description = '正文修改后'
    if (kind === 'binding') binding.id = 42
    if (kind === 'version') binding.documentVersion.document.currentReadyVersionId = 72
    assert.equal((await service.getReviewStatus(31, 1)).status, 'needs_re_review', kind)
    assert.equal(state.row.status, 'pass', kind)
    assert.equal(state.events.length, 1, kind)
  }
})

test('detail returns the complete body, a lesson-level candidate, and current review state', async () => {
  const { service, point, binding } = fixture()
  point.description = `首段\n${'完整正文'.repeat(1000)}\n末段`
  binding.sectionVersion.pageNumber = 17
  const detail = await service.getPointDetail(31, 1)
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

test('missing body and ambiguous lesson bindings cannot pass', async () => {
  const { service, point, binding, state } = fixture()
  point.description = null as any
  const missing = await service.getPointDetail(31, 1)
  assert.equal(missing.description, null)
  assert.equal(missing.bodyState, 'missing')
  assert.equal(missing.canPass, false)
  point.description = '正文'
  state.bindings.push({ ...binding, id: 42 })
  const ambiguous = await service.getPointDetail(31, 1)
  assert.equal(ambiguous.sourcePrecision, 'ambiguous')
  assert.equal(ambiguous.source, null)
  assert.equal(ambiguous.canPass, false)
})

test('each detail and file read rechecks the actor and selected knowledge base', async () => {
  const { service, state, binding } = fixture()
  state.roles = [{ roleId: 2, role: { name: 'admin_authorized', permissions: ['course:view', 'knowledge_base:view'].map(code => ({ permission: { code } })) } }]
  const file = await service.getSourceFileDocumentId(31, 1)
  assert.equal(file, 91)
  state.permissions = []
  await assert.rejects(service.getPointDetail(31, 1), { status: 403 })
  await assert.rejects(service.getSourceFileDocumentId(31, 1), { status: 403 })
  state.permissions = [{ id: 1 }]
  binding.documentVersion.document.knowledgeBaseId = 56
  await assert.rejects(service.getSourceFileDocumentId(31, 1), { status: 404 })
  binding.documentVersion.document.knowledgeBaseId = 55
  binding.documentVersion.document.currentReadyVersionId = 72
  await assert.rejects(service.getSourceFileDocumentId(31, 1), { status: 404 })
  state.roles = []
  await assert.rejects(service.getPointDetail(31, 1), { status: 403 })
})

test('list pages real course books with complete chapter tree and counts inside the accessible base', async () => {
  const { service, state, tx } = fixture()
  state.roles = [{ roleId: 2, role: { name: 'admin_authorized', permissions: ['course:view', 'knowledge_base:view'].map(code => ({ permission: { code } })) } }]
  state.permissions = [{ knowledgeBaseId: 55 }]
  let queriedWhere: any
  const course = { id: 12, name: '七年级数学上册', ...scope, defaultKnowledgeBaseId: 55,
    grade: { name: '七年级' }, subject: { name: '数学' }, textbook: { name: '人教版' }, chapters: [
      { id: 20, parentId: null, title: '第一章', type: 'unit', sortOrder: 1, knowledgePoints: [] },
      { id: 21, parentId: 20, title: '第一节', type: 'lesson', sortOrder: 1, knowledgePoints: [
        { id: 31, parentId: null, name: '知识点', sortOrder: 1, description: '正文', textbookReview: null },
      ] },
    ] }
  tx.course = { count: async ({ where }: any) => { queriedWhere = where; return 2 }, findMany: async () => [course] }
  const result = await service.listBooks(1, { gradeId: 7, subjectId: 2, page: 1, pageSize: 1 })
  assert.deepEqual(queriedWhere.defaultKnowledgeBaseId, { in: [55] })
  assert.equal(queriedWhere.gradeId, 7)
  assert.equal(result.total, 2)
  assert.equal(result.hasMore, true)
  assert.equal(result.items[0].counts.total, 1)
  assert.equal(result.items[0].counts.pending, 1)
  assert.equal(result.items[0].chapters[0].children[0].knowledgePoints[0].id, 31)
  state.roles = []
  await assert.rejects(service.listBooks(1), { status: 403 })
})

test('review source-file controller resolves the point before calling document storage', async () => {
  let requestedDocument: number | null = null
  const reviews = { getSourceFileDocumentId: async (_pointId: number, actorId: number) => {
    if (actorId !== 1) throw Object.assign(new Error('forbidden'), { status: 403 })
    return 91
  } }
  const documents = { getDocumentFile: async (id: number) => {
    requestedDocument = id
    return { fileName: '原书.pdf', fileType: 'pdf', filePath: __filename }
  } }
  const controller = new TextbookKnowledgeReviewController(reviews as any, documents as any)
  const response = { setHeader: () => {}, type: () => {}, sendFile: (path: string) => path }
  await assert.rejects(controller.sourceFile(31, { user: { id: 2 } }, response as any), { status: 403 })
  assert.equal(requestedDocument, null)
  assert.equal(await controller.sourceFile(31, { user: { id: 1 } }, response as any), __filename)
  assert.equal(requestedDocument, 91)
})

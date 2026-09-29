import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { TextbookKnowledgeReviewService } from '../src/courses-admin/textbook-knowledge-review.service'

const scope = { gradeId: 7, subjectId: 2, textbookId: 4 }
function fixture() {
  const point = { id: 31, chapterId: 21, description: '教材知识点正文', chapter: { id: 21, type: 'lesson', course: { id: 12, ...scope, defaultKnowledgeBaseId: 55 } } }
  const binding = { id: 41, lessonId: 21, status: 'active', sectionVersionId: 81, documentVersionId: 71,
    documentVersion: { id: 71, versionRef: 'document-version:91:1', status: 'ready', document: {
      id: 91, knowledgeBaseId: 55, currentReadyVersionId: 71, knowledgeBase: scope,
    } }, sectionVersion: { id: 81, sectionRef: 'document-section-version:document-outline-version:document-version:91:1:1:1.1' } }
  const state: { row: any; events: any[]; bindings: any[]; permissions: any[]; roles: any[] } = {
    row: null, events: [], bindings: [binding], permissions: [{ id: 1 }], roles: [{ roleId: 1, role: { name: 'admin_super', permissions: [] } }],
  }
  const tx: any = {
    $queryRawUnsafe: async () => [{ id: point.id }],
    knowledgePoint: { findUnique: async () => point },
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
  return { point, binding, state, service: new TextbookKnowledgeReviewService(db) }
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

import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { reconcileCandidateBodies } from '../scripts/import-grade7-upper-english-review-candidate'

const input = { courseId: 7, knowledgeBaseId: 9, documentVersionId: 11, documentVersionRef: 'document-version:3:1', actorId: 2, manifestSha256: 'b'.repeat(64) }
const manifestPages = new Map(Array.from({ length: 37 }, (_, i) => [i + 1, `page-${i + 1}`]))
const placeholder = (id: number, description: string | null = null) => ({ id, name: 'Section 1', description, updatedAt: new Date('2026-10-01'), textbookReview: null })

function fixture() {
  const state: any = { audits: [], nextId: 100, isActive: 0, course: { id: 7, status: 0, defaultKnowledgeBaseId: 9, chapters: Array.from({ length: 37 }, (_, i) => ({
    id: i + 1, title: `Section ${i + 1}`, knowledgePoints: [], contentScopeBindings: [{ documentVersionId: 11, sectionVersion: { pageNumber: i + 1 }, outlineVersion: { id: 1, pageEnd: 37 } }],
  })) } }
  let failAudit = false
  let beforeUpdate: (() => void) | undefined
  const prisma = { $transaction: async (callback: (tx: any) => Promise<any>, options: any) => {
    assert.equal(options.isolationLevel, 'Serializable')
    const saved = structuredClone(state)
    const tx = {
      $executeRawUnsafe: async () => 1,
      knowledgeBase: { findUnique: async () => ({ isActive: state.isActive }) },
      course: { findFirst: async ({ where }: any) => state.course.status === where.status && state.course.defaultKnowledgeBaseId === where.defaultKnowledgeBaseId ? structuredClone(state.course) : null },
      knowledgePoint: {
        create: async ({ data }: any) => {
          const point = { ...data, id: state.nextId++, updatedAt: new Date(), textbookReview: null }
          state.course.chapters.find((row: any) => row.id === data.chapterId).knowledgePoints.push(point)
          return point
        },
        updateMany: async ({ where, data }: any) => {
          beforeUpdate?.()
          const point = state.course.chapters.find((row: any) => row.id === where.chapterId).knowledgePoints.find((row: any) => row.id === where.id)
          assert.deepEqual(where.textbookReview, { is: null })
          if (!point || point.name !== where.name || point.description !== where.description || +point.updatedAt !== +where.updatedAt || point.textbookReview) return { count: 0 }
          Object.assign(point, data, { updatedAt: new Date() })
          return { count: 1 }
        },
      },
      auditLog: { create: async ({ data }: any) => { if (failAudit && data.afterValue.lessonId === 37) throw new Error('last lesson failed'); state.audits.push(data) } },
    }
    try { return await callback(tx) } catch (error) { Object.assign(state, saved); throw error }
  } }
  return { state, failLast: (value: boolean) => { failAudit = value }, beforeUpdate: (fn: () => void) => { beforeUpdate = fn }, run: (pages = manifestPages) => reconcileCandidateBodies(prisma, input, pages) }
}

test('first import is auditable and an identical rerun performs no writes', async () => {
  const f = fixture()
  const first = await f.run()
  assert.equal(first.created, 37)
  assert.equal(first.bodyImportStatus, 'candidate_prepared')
  assert.equal(f.state.audits.length, 37)
  assert.equal(f.state.audits[0].afterValue.documentVersionRef, input.documentVersionRef)
  assert.match(f.state.audits[0].afterValue.generatedBodySha256, /^[a-f0-9]{64}$/)
  const snapshot = structuredClone(f.state)
  const rerun = await f.run()
  assert.equal(rerun.reused, 37)
  assert.equal(rerun.created + rerun.filled, 0)
  assert.deepEqual(f.state, snapshot)
  assert.equal(f.state.course.status, 0)
})

test('rerun preserves manual corrections and changed OCR candidates', async () => {
  const f = fixture()
  await f.run()
  f.state.course.chapters[0].knowledgePoints[0].description = '管理员已修正的正文'
  const result = await f.run(new Map([...manifestPages].map(([page, text]) => [page, `${text}-changed`])))
  assert.equal(result.filled, 0)
  assert.equal(result.preserved.length, 37)
  assert.equal(result.bodyImportStatus, 'needs_review')
  assert.equal(f.state.course.chapters[0].knowledgePoints[0].description, '管理员已修正的正文')
  assert.equal(f.state.audits.length, 37)
})

test('multiple points keep their identity and never receive one lesson body', async () => {
  const f = fixture()
  const points = [{ ...placeholder(42), name: '语法', description: '语法已核对' }, { ...placeholder(43), name: '词汇', description: '' }]
  f.state.course.chapters[0].knowledgePoints = structuredClone(points)
  const result = await f.run()
  assert.deepEqual(f.state.course.chapters[0].knowledgePoints, points)
  assert.deepEqual(result.preserved, [{ lessonId: 1, reason: 'multiple_knowledge_points' }])
  assert.equal(result.created, 36)
})

test('fills an unreviewed placeholder but preserves named or reviewed points', async () => {
  const f = fixture()
  f.state.course.chapters[0].knowledgePoints = [placeholder(42, '由教材目录生成的学习主题。')]
  f.state.course.chapters[1].knowledgePoints = [{ ...placeholder(43), name: '词汇' }]
  f.state.course.chapters[2].knowledgePoints = [{ ...placeholder(44), name: 'Section 3', textbookReview: { knowledgePointId: 44 } }]
  const result = await f.run()
  assert.equal(result.filled, 1)
  assert.match(f.state.course.chapters[0].knowledgePoints[0].description, /page-1$/)
  assert.deepEqual(result.preserved, [{ lessonId: 2, reason: 'named_point' }, { lessonId: 3, reason: 'reviewed_point' }])
  assert.equal(f.state.course.chapters[1].knowledgePoints[0].description, null)
  assert.equal(f.state.course.chapters[2].knowledgePoints[0].description, null)
})

test('CAS preserves an administrator edit made after the import read', async () => {
  const f = fixture()
  f.state.course.chapters[0].knowledgePoints = [placeholder(42)]
  f.beforeUpdate(() => { f.state.course.chapters[0].knowledgePoints[0].description = '并发人工修改' })
  const result = await f.run()
  assert.equal(result.filled, 0)
  assert.deepEqual(result.preserved, [{ lessonId: 1, reason: 'concurrent_change' }])
  assert.equal(f.state.course.chapters[0].knowledgePoints[0].description, '并发人工修改')
  assert.equal(f.state.audits.length, 36)
})

test('last lesson failure rolls back all writes and can be safely retried', async () => {
  const f = fixture()
  f.failLast(true)
  await assert.rejects(f.run(), /last lesson failed/)
  assert.equal(f.state.audits.length, 0)
  assert.ok(f.state.course.chapters.every((row: any) => row.knowledgePoints.length === 0))
  f.failLast(false)
  await f.run()
  f.state.course.chapters[0].knowledgePoints[0].description = '失败恢复后人工校对'
  await f.run()
  assert.equal(f.state.course.chapters[0].knowledgePoints[0].description, '失败恢复后人工校对')
  assert.equal(f.state.audits.length, 37)
})

test('missing final page, non-draft course or enabled KB refuses body writes', async () => {
  const f = fixture()
  const missing = new Map(manifestPages)
  missing.delete(37)
  await assert.rejects(f.run(missing), /BODY_MISSING/)
  assert.equal(f.state.audits.length, 0)
  f.state.course.status = 1
  await assert.rejects(f.run(), /BINDING_INVALID/)
  f.state.course.status = 0
  f.state.isActive = 1
  await assert.rejects(f.run(), /NOT_DISABLED/)
  assert.equal(f.state.audits.length, 0)
})

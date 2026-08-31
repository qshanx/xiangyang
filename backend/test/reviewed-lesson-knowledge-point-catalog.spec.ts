import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { ReviewedLessonKnowledgePointCatalog } from '../src/courses-admin/reviewed-lesson-knowledge-point-catalog'
import { assertReviewedKnowledgePointCatalogGate } from '../scripts/apply-reviewed-lesson-knowledge-point-catalog'

function harness(sectionRef = 'document-section-version:document-outline-version:document-version:459:1:3:1') {
  const points: any[] = []
  const audits: any[] = []
  const tx: any = {
    $executeRawUnsafe: async () => undefined,
    chapter: { findUnique: async () => ({ id: 31, type: 'lesson' }) },
    courseContentScopeBinding: { findFirst: async () => ({ id: 201, sectionVersion: { sectionRef } }) },
    knowledgePoint: {
      findFirst: async ({ where }: any) => points.find(point => point.chapterId === where.chapterId && point.name === where.name) ?? null,
      create: async ({ data }: any) => { const point = { id: points.length + 801, ...data }; points.push(point); return point },
    },
    auditLog: { create: async ({ data }: any) => audits.push(data) },
  }
  return { catalog: new ReviewedLessonKnowledgePointCatalog({ $transaction: async (work: any) => work(tx) } as any), points, audits }
}

const entry = {
  lessonId: 31,
  sectionVersionRef: 'document-section-version:document-outline-version:document-version:459:1:3:1',
  name: '勾股定理及其表达式',
  description: '在直角三角形中，两条直角边的平方和等于斜边的平方。',
  difficulty: 1 as const,
  sortOrder: 0,
}

test('an explicitly approved textbook catalog creates a lesson-scoped knowledge point and records its source scope in audit', async () => {
  const f = harness()
  const first = await f.catalog.apply({ actorId: 7, approvalRef: 'approval:pythagorean-v1', entries: [entry] })
  const replay = await f.catalog.apply({ actorId: 7, approvalRef: 'approval:pythagorean-v1', entries: [entry] })

  assert.deepEqual(first, [{ knowledgePointRef: 'knowledge-point:801', lessonRef: 'lesson:31', sectionVersionRef: entry.sectionVersionRef }])
  assert.deepEqual(replay, first)
  assert.equal(f.points.length, 1)
  assert.equal(f.audits.length, 1)
  assert.equal(f.audits[0].auditType, 'textbook_kp_review')
  assert.ok(f.audits[0].auditType.length <= 30)
  assert.equal(f.audits[0].action, 'reviewed_textbook_knowledge_point_created')
  assert.equal(f.audits[0].afterValue.afterValue.approvalRef, 'approval:pythagorean-v1')
})

test('a catalog entry whose source section is not the active lesson binding is rejected before it can create a knowledge point', async () => {
  const f = harness('document-section-version:document-outline-version:document-version:459:1:3:2')
  await assert.rejects(f.catalog.apply({ actorId: 7, approvalRef: 'approval:pythagorean-v1', entries: [entry] }), { message: 'REVIEWED_KNOWLEDGE_POINT_SCOPE_INVALID' })
  assert.equal(f.points.length, 0)
  assert.equal(f.audits.length, 0)
})

test('the reviewed catalog apply script remains default-off and requires an explicit operator approval reference', () => {
  const input = { manifestFile: '/tmp/review.json', lessonId: '31', actorId: '7', approvalRef: 'approval:pythagorean-v1' }
  assert.throws(() => assertReviewedKnowledgePointCatalogGate(input, {}), { message: 'REVIEWED_KNOWLEDGE_POINT_CATALOG_DISABLED' })
  assert.throws(() => assertReviewedKnowledgePointCatalogGate({ ...input, approvalRef: '' }, { REVIEWED_KNOWLEDGE_POINT_CATALOG_ENABLED: 'true' }), { message: 'REVIEWED_KNOWLEDGE_POINT_CATALOG_ARGUMENT_REQUIRED' })
  assert.doesNotThrow(() => assertReviewedKnowledgePointCatalogGate(input, { REVIEWED_KNOWLEDGE_POINT_CATALOG_ENABLED: 'true' }))
})

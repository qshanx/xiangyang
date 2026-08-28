import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { CourseContentBindingService } from '../src/courses-admin/course-content-binding.service'

const context = { requestId: 'request-108', correlationId: 'correlation-108' }
const bindingRef = 'course-content-binding:11111111-1111-4111-8111-111111111111'
function binding(overrides: any = {}) { return { id: 21, bindingRef, lessonId: 7, generation: 1, status: 'active', stateVersion: 1, createdAt: new Date(), retiredAt: null, retireReason: null, documentVersion: { versionRef: 'document-version:11:2' }, outlineVersion: { outlineRef: 'document-outline-version:document-version:11:2:12' }, sectionVersion: { sectionRef: 'document-section-version:document-outline-version:document-version:11:2:12:1' }, supersedes: null, ...overrides } }
function harness(receipt?: any) {
  const writes: any[] = []; const locks: string[] = []
  const tx: any = {
    $queryRawUnsafe: async (query: string) => { locks.push(query); return [] },
    courseContentScopeBindingIdempotency: { findUnique: async () => receipt ?? null, create: async (input: any) => writes.push(['receipt', input]) },
    chapter: { findUnique: async () => ({ id: 7, type: 'lesson' }) },
    knowledgeDocumentVersion: { findUnique: async () => ({ id: 11, versionRef: 'document-version:11:2', status: 'ready' }) },
    documentOutlineVersion: { findUnique: async () => ({ id: 12, outlineRef: 'document-outline-version:document-version:11:2:12', documentVersionId: 11 }) },
    documentSectionVersion: { findUnique: async () => ({ id: 13, sectionRef: 'document-section-version:document-outline-version:document-version:11:2:12:1', outlineVersionId: 12, documentVersionId: 11 }) },
    courseContentScopeBinding: { aggregate: async () => ({ _max: { generation: null } }), create: async ({ data }: any) => binding(data), findUnique: async () => binding(), update: async ({ data }: any) => binding(data), findMany: async () => [binding()] },
    knowledgePoint: { findUnique: async () => ({ id: 4, chapterId: 2, updatedAt: new Date('2026-08-29T00:00:00.000Z') }), updateMany: async () => ({ count: 1 }) },
    knowledgePointLessonReassignment: { findUnique: async () => null, create: async ({ data }: any) => ({ id: 3, createdAt: new Date(), ...data }) },
    auditLog: { create: async (input: any) => writes.push(['audit', input]) },
  }
  return { service: new CourseContentBindingService({ $transaction: async (fn: any) => fn(tx) } as any), writes, locks }
}
const command = { lessonId: 7, documentVersionRef: 'document-version:11:2', outlineVersionRef: 'document-outline-version:document-version:11:2:12', sectionVersionRef: 'document-section-version:document-outline-version:document-version:11:2:12:1', idempotencyKey: 'key-108', context }

test('uses stable refs externally, has an actor/key lock before ordered range locks, and whitelists binding output', async () => {
  const { service, locks } = harness()
  const result: any = await service.create(command, 99)
  assert.deepEqual(Object.keys(result).sort(), ['bindingRef', 'createdAt', 'documentVersionRef', 'generation', 'lessonRef', 'outlineVersionRef', 'sectionVersionRef', 'stateVersion', 'status'])
  assert.equal(result.documentVersionRef, 'document-version:11:2')
  assert.match(locks[0], /pg_advisory_xact_lock/)
  assert.match(locks[1], /chapters/)
  assert.match(locks[2], /course_content_scope_bindings/)
  assert.match(locks[3], /knowledge_document_versions/)
})

test('same actor/key serial replay path reads the durable receipt after its advisory lock', async () => {
  const row = binding()
  const fingerprint = (harness().service as any).fingerprint('create', command)
  const { service, locks } = harness({ commandFingerprint: fingerprint, binding: row })
  const result: any = await service.create(command, 99)
  assert.equal(result.bindingRef, bindingRef)
  assert.equal(locks.length, 1)
  assert.match(locks[0], /pg_advisory_xact_lock/)
})

test('knowledge point audit has its own target type and trace context, without historical publication writes', async () => {
  const { service, writes } = harness()
  await service.reassignKnowledgePoint(4, { lessonId: 7, expectedUpdatedAt: '2026-08-29T00:00:00.000Z', reason: ' 调整 ', idempotencyKey: 'reassign-108', context }, 99)
  const audit = writes.find(([kind]: any[]) => kind === 'audit')[1].data
  assert.equal(audit.targetType, 'knowledge_point')
  assert.deepEqual(audit.afterValue.context, context)
  assert.equal(audit.afterValue.afterValue.reason, '调整')
})

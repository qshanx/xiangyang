import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaContentCatalog } from '../src/learning-core/content/adapters/prisma-content-catalog'
import { InMemoryTeacherTaskScopeResolver } from '../src/learning-core/content/adapters/in-memory-teacher-task-scope-resolver'
import { LearningCoreError } from '../src/learning-core/public/v1'
import { createHash } from 'node:crypto'

const context = { requestId: 'request-23', correlationId: 'correlation-23', occurredAt: '2026-08-29T00:00:00.000Z' }
const selection = { kind: 'versioned' as const, documentVersionRef: 'document-version:5:1', outlineVersionRef: 'document-outline-version:7' }
const target = { knowledgePointRef: 'knowledge-point:11', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111' }
function fingerprint(input: { actor: unknown; classRef: string; contentSelection: unknown; targets: unknown }) {
  const canonical = (value: any): string => Array.isArray(value) ? `[${value.map(canonical).join(',')}]` : value && typeof value === 'object'
    ? `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}` : JSON.stringify(value)
  return createHash('sha256').update(canonical({ contract: 'teacher_task_scope_resolution.v2', ...input })).digest('hex')
}

function catalog(resolver: InMemoryTeacherTaskScopeResolver) {
  return new PrismaContentCatalog({} as any, {} as any, {
    listAuthorizedClasses: async () => assert.fail('scope resolution must not call LearningAccess'),
  } as any, undefined, undefined, {}, resolver)
}

test('teacher task scope resolution issues and globally replays a versioned knowledge target without LearningAccess', async () => {
  const resolver = new InMemoryTeacherTaskScopeResolver({
    versionedContent: [{ documentRef: 'document:5', documentVersionRef: 'document-version:5:1', documentTitle: '五年级数学.pdf', outlineVersionRef: 'document-outline-version:7' }],
    bindings: [{
      bindingRef: target.bindingRef,
      bindingVersion: 3,
      status: 'active',
      documentRef: 'document:5',
      documentVersionRef: 'document-version:5:1',
      documentTitle: '五年级数学.pdf',
      outlineVersionRef: 'document-outline-version:7',
      knowledgePoints: [{ knowledgePointRef: target.knowledgePointRef, displayName: '分数的意义' }],
      lessonRef: 'lesson:9',
      lessonTitle: '分数的意义',
    }],
  }, () => new Date('2026-08-29T00:00:00.000Z'))
  const contentCatalog = catalog(resolver)
  const command = {
    actor: { actorId: 'teacher:7', role: 'teacher' as const }, classRef: 'class:8', contentSelection: selection, targets: [target], idempotencyKey: 'scope-23-key',
    requestFingerprintV2: fingerprint({ actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:8', contentSelection: selection, targets: [target] }), context,
  }

  const issued = await contentCatalog.resolveTeacherTaskScope(command)
  const replayed = await contentCatalog.resolveTeacherTaskScope({ ...command, context: { ...context, requestId: 'another-request' } })

  assert.equal(issued.kind, 'knowledge_targets')
  assert.equal(issued.expiresAt, '2026-08-29T00:15:00.000Z')
  assert.deepEqual(issued.contentSnapshot, {
    documentRef: 'document:5', documentVersionRef: 'document-version:5:1', outlineVersionRef: 'document-outline-version:7', displayTitleSnapshot: '五年级数学.pdf',
  })
  assert.deepEqual(issued.targets, [{
    knowledgePointRef: 'knowledge-point:11', knowledgePointDisplayNameSnapshot: '分数的意义', lessonRef: 'lesson:9', lessonDisplayNameSnapshot: '分数的意义', bindingRef: target.bindingRef, bindingVersion: 3,
  }])
  assert.deepEqual(replayed, issued)
  await assert.rejects(() => contentCatalog.resolveTeacherTaskScope({
    ...command, targets: [], requestFingerprintV2: fingerprint({ actor: command.actor, classRef: command.classRef, contentSelection: selection, targets: [] }),
  }), (error: any) => error instanceof LearningCoreError && error.code === 'idempotency_conflict')
})

test('content-only receipts may have no targets, are re-issued after 15 minutes, and claim once under its global key', async () => {
  let now = new Date('2026-08-29T00:00:00.000Z')
  const resolver = new InMemoryTeacherTaskScopeResolver({
    versionedContent: [{ documentRef: 'document:5', documentVersionRef: 'document-version:5:1', documentTitle: '五年级数学.pdf' }],
  }, () => now)
  const contentCatalog = catalog(resolver)
  const command = {
    actor: { actorId: 'teacher:7', role: 'teacher' as const }, classRef: 'class:8', contentSelection: { kind: 'versioned' as const, documentVersionRef: 'document-version:5:1' }, targets: [], idempotencyKey: 'content-only-23',
    requestFingerprintV2: fingerprint({ actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:8', contentSelection: { kind: 'versioned', documentVersionRef: 'document-version:5:1' }, targets: [] }), context,
  }
  const first = await contentCatalog.resolveTeacherTaskScope(command)
  assert.equal(first.kind, 'content_only')
  assert.deepEqual(first.targets, [])

  now = new Date('2026-08-29T00:16:00.000Z')
  const reissued = await contentCatalog.resolveTeacherTaskScope(command)
  assert.equal(reissued.resolutionRef, first.resolutionRef)
  assert.equal(reissued.expiresAt, '2026-08-29T00:31:00.000Z')

  const claimed = await contentCatalog.claimTeacherTaskScopeResolution({
    resolutionRef: reissued.resolutionRef, idempotencyKey: command.idempotencyKey, requestFingerprintV2: command.requestFingerprintV2,
  })
  assert.deepEqual(claimed, reissued)
  assert.deepEqual(await contentCatalog.claimTeacherTaskScopeResolution({
    resolutionRef: reissued.resolutionRef, idempotencyKey: command.idempotencyKey, requestFingerprintV2: command.requestFingerprintV2,
  }), reissued)
  await assert.rejects(() => contentCatalog.claimTeacherTaskScopeResolution({
    resolutionRef: reissued.resolutionRef, idempotencyKey: 'another-global-key', requestFingerprintV2: command.requestFingerprintV2,
  }), (error: any) => error instanceof LearningCoreError && error.code === 'idempotency_conflict')
})

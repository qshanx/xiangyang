import assert from 'node:assert/strict'
import test from 'node:test'
import type { LearningAccess } from '../src/learning-core/access/public/v1'
import type { ContentCatalog } from '../src/learning-core/content/public/v1'
import { ReviewedWholePaperAuthorizedReader } from '../src/learning-core/implementation/reviewed-whole-paper-authorized-reader'
import type { ReviewedWholePaperHandler } from '../src/learning-core/implementation/reviewed-whole-paper-handler'
import type { ReviewedWholePaperAggregate, ReviewedWholePaperAttemptScopeStore } from '../src/learning-core/implementation/reviewed-whole-paper-store'
import { LearningCoreError } from '../src/learning-core/public/v1/errors'

const attemptRef = 'reviewed-whole-paper:11111111-1111-1111-1111-111111111111'
const command = {
  actor: { actorId: 'teacher:1', role: 'teacher' as const },
  attemptRef,
  context: { requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-30T12:00:00.000Z' },
}
const scope = {
  attemptRef, privacyOwnerRef: 'teacher:1' as const, learnerRef: 'student:2' as const,
  classRef: 'class:3' as const, courseRef: 'course:4' as const,
  bindingRef: 'course-content-binding:11111111-1111-1111-1111-111111111111' as const, attemptVersion: 7,
}
const draft: ReviewedWholePaperAggregate = {
  attemptRef, privacyOwnerRef: 'teacher:1', state: 'review_required', attemptVersion: 7,
  activeRevision: 0, ocrGeneration: 1, items: [], revisions: [], pageBlocks: [],
}

function reader(input: {
  classes?: boolean[]
  learner?: boolean[]
  pages?: Array<{ items: Array<{ courseRef: string, bindingRef: string }>, nextCursor?: string }>
  events?: string[]
  fullReads?: { count: number }
} = {}) {
  const events = input.events || []
  const fullReads = input.fullReads || { count: 0 }
  const classes = input.classes || [true, true]
  const learners = input.learner || [true, true]
  const pages = input.pages || [
    { items: [{ courseRef: 'course:4', bindingRef: scope.bindingRef }] },
    { items: [{ courseRef: 'course:4', bindingRef: scope.bindingRef }] },
  ]
  let classCalls = 0
  let learnerCalls = 0
  let contentCalls = 0
  const contentQueries: any[] = []
  const scopes: ReviewedWholePaperAttemptScopeStore = {
    readAttemptScope: async value => { events.push('scope'); assert.deepEqual(value, { attemptRef, privacyOwnerRef: 'teacher:1' }); return scope },
  }
  const access = {
    listAuthorizedClasses: async () => { events.push('classes'); return { classes: classes[classCalls++] === false ? [] : [{ classRef: 'class:3', displayName: '三班', learnerCount: 1, accessScope: { role: 'head_teacher' as const, coverage: 'class_summary' as const } }], auditRef: 'audit:class' } },
    listAuthorizedLearners: async () => { events.push('learners'); return { learners: learners[learnerCalls++] === false ? [] : [{ learnerRef: 'student:2', displayName: '学生', assignments: [{ classRef: 'class:3', className: '三班' }] }], auditRef: 'audit:learner' } },
  } as unknown as Pick<LearningAccess, 'listAuthorizedClasses' | 'listAuthorizedLearners'>
  const content = {
    listTeacherAssignableScopes: async (query: unknown) => { events.push('content'); contentQueries.push(query); return pages[contentCalls++] || { items: [] } },
  } as unknown as Pick<ContentCatalog, 'listTeacherAssignableScopes'>
  const drafts = {
    readDraft: async value => { fullReads.count += 1; events.push('draft'); assert.deepEqual(value, { actor: command.actor, attemptRef }); return draft },
  } as unknown as Pick<ReviewedWholePaperHandler, 'readDraft'>
  return { reader: new ReviewedWholePaperAuthorizedReader(scopes, access, content, drafts), events, fullReads, contentQueries }
}

test('授权读先取得最小 owner scope，复核当前班级、学生、课程与绑定后才读取私有草稿', async () => {
  const fixture = reader()
  assert.equal(await fixture.reader.read(command), draft)
  assert.equal(fixture.events[0], 'scope')
  assert.ok(fixture.events.indexOf('draft') > 0)
  assert.ok(fixture.events.lastIndexOf('content') > fixture.events.indexOf('draft'))
  assert.equal(fixture.fullReads.count, 1)
})

test('班级、学生或教材绑定的当前授权失效时不读取私有草稿', async () => {
  for (const input of [
    { classes: [false] },
    { learner: [false] },
    { pages: [{ items: [] }] },
  ]) {
    const fixture = reader(input)
    await assert.rejects(
      () => fixture.reader.read(command),
      error => error instanceof LearningCoreError && error.code === 'access_revoked',
    )
    assert.equal(fixture.fullReads.count, 0)
  }
})

test('后验授权撤销时丢弃已经读取的完整草稿', async () => {
  const fixture = reader({ classes: [true, false] })
  await assert.rejects(
    () => fixture.reader.read(command),
    error => error instanceof LearningCoreError && error.code === 'access_revoked',
  )
  assert.equal(fixture.fullReads.count, 1)
})

test('内容授权完整遍历后页，后页的精确 course/binding 匹配可读取草稿', async () => {
  const fixture = reader({ pages: [
    { items: [{ courseRef: 'course:9', bindingRef: 'course-content-binding:99999999-9999-9999-9999-999999999999' }], nextCursor: 'cursor:2' },
    { items: [{ courseRef: 'course:4', bindingRef: scope.bindingRef }] },
    { items: [{ courseRef: 'course:4', bindingRef: scope.bindingRef }] },
  ] })
  assert.equal(await fixture.reader.read(command), draft)
  assert.equal(fixture.fullReads.count, 1)
  assert.deepEqual(fixture.contentQueries.map(query => (query as { cursor?: string }).cursor), [undefined, 'cursor:2', undefined])
})

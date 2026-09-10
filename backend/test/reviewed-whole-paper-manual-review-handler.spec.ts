import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { ReviewedWholePaperManualReviewHandler } from '../src/learning-core/implementation/reviewed-whole-paper-manual-review-handler'
import { createReviewedWholePaperManualRevision, createReviewedWholePaperManualSourceFromOcr } from '../src/learning-core/implementation/reviewed-whole-paper-manual-revision'
import type { ReviewedWholePaperManualRevisionStore } from '../src/learning-core/implementation/reviewed-whole-paper-manual-revision-store'
import { createReviewedWholePaperPageBlocks } from '../src/learning-core/implementation/reviewed-whole-paper-state'
import { LearningCoreError } from '../src/learning-core/public/v1/errors'

const attemptRef = 'reviewed-whole-paper:11111111-1111-1111-1111-111111111111'
const assetRef = '22222222-2222-2222-2222-222222222222'
const assetContentHash = 'a'.repeat(64)

function fixture() {
  const blocks = createReviewedWholePaperPageBlocks({ assetContentHash, ocrGeneration: 1, pages: [{ pageNumber: 1, text: '甲乙丙丁' }] })
  const source = createReviewedWholePaperManualSourceFromOcr({ attemptRef, assetRef, assetContentHash, attemptVersion: 3, blocks })
  const saved = new Map<string, ReturnType<typeof createReviewedWholePaperManualRevision>>()
  const sourceReads: unknown[] = []
  const store: ReviewedWholePaperManualRevisionStore = {
    readSource: async input => {
      sourceReads.push(input)
      if (input.privacyOwnerRef !== 'teacher:1') throw new LearningCoreError('not_found', '整卷批改不存在')
      return source
    },
    append: async input => {
      const existing = saved.get(input.revision.revisionRef)
      if (existing) return { revision: existing, replayed: true }
      saved.set(input.revision.revisionRef, input.revision)
      return { revision: input.revision, replayed: false }
    },
    findLatest: async () => undefined,
  }
  const command = {
    actor: { actorId: 'teacher:1', role: 'teacher' as const }, attemptRef,
    expectedSourceRevision: source.sourceRevision, expectedSourceAttemptVersion: source.sourceAttemptVersion,
    expectedInputHash: source.inputHash,
    operations: [{ kind: 'split' as const, segmentRef: source.pages[0].segmentRefs[0], offset: 2 }],
  }
  return { handler: new ReviewedWholePaperManualReviewHandler(store), command, saved, sourceReads }
}

test('人工复核 apply 从可信教师 owner 的 fence 构造不可变 revision，并稳定重放', async () => {
  const { handler, command, saved, sourceReads } = fixture()
  const first = await handler.apply(command)
  const replay = await handler.apply(command)
  assert.equal(first.replayed, false)
  assert.equal(replay.replayed, true)
  assert.equal(saved.size, 1)
  assert.deepEqual(sourceReads, [
    { attemptRef, privacyOwnerRef: 'teacher:1', sourceRevision: 0, sourceAttemptVersion: 3 },
    { attemptRef, privacyOwnerRef: 'teacher:1', sourceRevision: 0, sourceAttemptVersion: 3 },
  ])
})

test('人工复核 apply 对错误 owner 与过期 fence 失败关闭', async () => {
  const { handler, command, saved } = fixture()
  await assert.rejects(
    () => handler.apply({ ...command, actor: { actorId: 'teacher:2', role: 'teacher' } }),
    error => error instanceof LearningCoreError && error.code === 'not_found',
  )
  await assert.rejects(
    () => handler.apply({ ...command, expectedInputHash: 'b'.repeat(64) }),
    error => error instanceof LearningCoreError && error.code === 'invalid_state',
  )
  await assert.rejects(
    () => handler.apply({ ...command, expectedSourceAttemptVersion: 4 }),
    error => error instanceof LearningCoreError && error.code === 'invalid_state',
  )
  assert.equal(saved.size, 0)
})

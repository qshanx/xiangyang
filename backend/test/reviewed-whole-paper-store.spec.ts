process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET ||= 'test-learning-evidence-source-version-secret'
import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { InMemoryReviewedWholePaperStore } from '../src/learning-core/adapters/in-memory/in-memory-reviewed-whole-paper-store'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import { createReviewedWholePaperPageBlocks, type ReviewedWholePaperAttemptCreation, type ReviewedWholePaperItemState, type ReviewedWholePaperRevisionState } from '../src/learning-core/implementation/reviewed-whole-paper-state'
import { LearningCoreError } from '../src/learning-core/public/v1'

const UUID = '11111111-1111-1111-1111-111111111111'
const attemptRef = `reviewed-whole-paper:${UUID}`

function item(version = 1): ReviewedWholePaperItemState {
  return {
    itemRef: `reviewed-whole-paper-item:${UUID}`,
    ordinal: 1,
    state: 'active',
    itemVersion: version,
    maxPointsCenti: 100,
    earnedPointsCenti: 80,
    followUpDisposition: 'follow_up',
    questionText: '题面',
    studentAnswer: 'B',
    snapshotBinding: {
      questionRef: 'question:1', snapshotRef: 'question-snapshot:1:2', snapshotVersion: 2, snapshotHash: 'a'.repeat(64),
      answerRuleHash: 'b'.repeat(64), lessonRef: 'lesson:1', knowledgePointRef: 'knowledge-point:1', answerIsCorrect: false,
    },
  }
}

function revision(number: number, items: ReviewedWholePaperItemState[]): ReviewedWholePaperRevisionState {
  return {
    revision: number,
    privacyOwnerRef: 'teacher:1',
    itemCount: 1,
    totalMaxPointsCenti: 100,
    totalEarnedPointsCenti: 80,
    followUpItemCount: 1,
    snapshotHash: createHash('sha256').update(JSON.stringify({ schemaVersion: 1, items })).digest('hex'),
  }
}

function store(
  state: 'created' | 'confirmed' | 'grading' | 'ready_to_confirm' | 'publishing' | 'review_required' = 'created',
  pageBlocks = [] as ReturnType<typeof createReviewedWholePaperPageBlocks>,
) {
  return new InMemoryReviewedWholePaperStore([{ attempt: {
    attemptRef, operatorRef: 'teacher:1', privacyOwnerRef: 'teacher:1', learnerRef: 'student:2',
    classRef: 'class:3', bindingRef: `course-content-binding:${UUID}`, courseRef: 'course:4',
    assetRef: UUID, assetContentHash: 'b'.repeat(64), state, attemptVersion: 1, activeRevision: 0, ocrGeneration: pageBlocks.length ? 1 : 0,
  }, items: [], revisions: [], pageBlocks }])
}

function creation(overrides: Partial<ReviewedWholePaperAttemptCreation> = {}): ReviewedWholePaperAttemptCreation {
  return {
    attemptRef, operatorRef: 'teacher:1', privacyOwnerRef: 'teacher:1', learnerRef: 'student:2',
    classRef: 'class:3', bindingRef: `course-content-binding:${UUID}`, courseRef: 'course:4',
    assetRef: UUID, assetContentHash: 'b'.repeat(64), ...overrides,
  }
}

test('createAttempt 固定 created 初态，并按完整创建 fingerprint 重放或冲突', async () => {
  const owner = new InMemoryReviewedWholePaperStore()
  const input = creation()
  const created = await owner.createAttempt(input)
  assert.equal(created.replayed, false)
  assert.equal(created.attempt.state, 'created')
  assert.equal(created.attempt.attemptVersion, 1)
  assert.equal(created.attempt.activeRevision, 0)
  assert.equal((await owner.createAttempt(input)).replayed, true)
  await assert.rejects(() => owner.createAttempt(creation({ assetContentHash: 'c'.repeat(64) })), /创建引用已被其他请求使用/)
})

test('appendRevision CAS 固定题目总分并保留不可变 revision', async () => {
  const owner = store('review_required', createReviewedWholePaperPageBlocks({
    assetContentHash: 'b'.repeat(64), ocrGeneration: 1, pages: [{ pageNumber: 1, text: '题面' }],
  }))
  const first = item()
  const saved = await owner.appendRevision({ attemptRef, expectedAttemptVersion: 1, revision: revision(1, [first]), items: [first] })
  assert.equal(saved.state, 'ready_to_confirm')
  assert.equal(saved.attemptVersion, 2)
  assert.equal(saved.activeRevision, 1)
  assert.equal(saved.revisions.length, 1)
  const second = item(2)
  const next = await owner.appendRevision({ attemptRef, expectedAttemptVersion: 2, revision: revision(2, [second]), items: [second] })
  assert.equal(next.revisions.length, 2)
  assert.equal(next.revisions[0].snapshotHash, saved.revisions[0].snapshotHash)
  await assert.rejects(() => owner.appendRevision({ attemptRef, expectedAttemptVersion: 1, revision: revision(2, [item(2)]), items: [item(2)] }), /内容已更新/)
})

test('findAttempt 仅向匹配的 privacy owner 返回私有快照', async () => {
  const owner = store()
  const found = await owner.findAttempt({ attemptRef, privacyOwnerRef: 'teacher:1' })
  assert.equal(found?.privacyOwnerRef, 'teacher:1')
  await assert.rejects(
    () => owner.findAttempt({ attemptRef, privacyOwnerRef: 'teacher:9' }),
    error => error instanceof LearningCoreError && error.code === 'not_found',
  )
})

test('readAttemptScope 仅返回当前授权复核所需的 owner、班级、学生和教材绑定', async () => {
  const owner = store()
  assert.deepEqual(await owner.readAttemptScope({ attemptRef, privacyOwnerRef: 'teacher:1' }), {
    attemptRef, privacyOwnerRef: 'teacher:1', learnerRef: 'student:2', classRef: 'class:3',
    courseRef: 'course:4', bindingRef: `course-content-binding:${UUID}`, attemptVersion: 1,
  })
  await assert.rejects(
    () => owner.readAttemptScope({ attemptRef, privacyOwnerRef: 'teacher:9' }),
    error => error instanceof LearningCoreError && error.code === 'not_found',
  )
})

test('reservePublication 同键重放而同键异载荷冲突', async () => {
  const owner = store('review_required', createReviewedWholePaperPageBlocks({
    assetContentHash: 'b'.repeat(64), ocrGeneration: 1, pages: [{ pageNumber: 1, text: '题面' }],
  }))
  const first = item()
  await owner.appendRevision({ attemptRef, expectedAttemptVersion: 1, revision: revision(1, [first]), items: [first] })
  const request = { attemptRef, revision: 1, expectedAttemptVersion: 2, idempotencyKey: 'publish-1', commandFingerprint: 'c'.repeat(64), privacyOwnerRef: 'teacher:1' as const }
  const created = await owner.reservePublication(request)
  const replayed = await owner.reservePublication(request)
  assert.equal(created.replayed, false)
  assert.equal(replayed.replayed, true)
  assert.equal(replayed.receiptRef, created.receiptRef)
  await assert.rejects(() => owner.reservePublication({ ...request, commandFingerprint: 'd'.repeat(64) }), /幂等键冲突/)
})

test('pending publishing receipt 只能生成无原文的私有 evidence work item', async () => {
  const first = item()
  const review = revision(1, [first])
  const currentExtra = {
    ...first, itemRef: 'reviewed-whole-paper-item:22222222-2222-2222-2222-222222222222', ordinal: 2,
    snapshotBinding: { ...first.snapshotBinding!, knowledgePointRef: 'knowledge-point:2' },
  }
  const receiptRef = '22222222-2222-2222-2222-222222222222'
  const blocks = createReviewedWholePaperPageBlocks({ assetContentHash: 'b'.repeat(64), ocrGeneration: 1, pages: [{ pageNumber: 1, text: '不应进入工作项' }] })
  const owner = new InMemoryReviewedWholePaperStore([{ attempt: {
    attemptRef, operatorRef: 'teacher:1', privacyOwnerRef: 'teacher:1', learnerRef: 'student:2',
    classRef: 'class:3', bindingRef: `course-content-binding:${UUID}`, courseRef: 'course:4',
    assetRef: UUID, assetContentHash: 'b'.repeat(64), state: 'publishing', attemptVersion: 2, activeRevision: 1, ocrGeneration: 1,
  }, items: [first, currentExtra], revisions: [{ state: review, items: [first] }], pageBlocks: blocks, receipts: [{
    receiptRef, publicationKey: `whole-paper:${attemptRef}:1`, state: 'pending', replayed: false,
    idempotencyKey: 'publish-1', commandFingerprint: 'c'.repeat(64), privacyOwnerRef: 'teacher:1',
  }] }])
  const work = await owner.preparePublicationCompletion({ attemptRef, receiptRef, privacyOwnerRef: 'teacher:1' })
  assert.deepEqual(work, {
    kind: 'paper_assessment_submitted', receiptRef, attemptRef, publicationKey: `whole-paper:${attemptRef}:1`,
    learnerRef: 'student:2', revision: 1, itemCount: 1, totalMaxPointsCenti: 100,
    totalEarnedPointsCenti: 80, followUpItemCount: 1, knowledgePointRefs: ['knowledge-point:1'],
    evidenceIdempotencyKey: `reviewed-whole-paper-publication:${receiptRef}`,
  })
  await assert.rejects(
    () => owner.preparePublicationCompletion({ attemptRef, receiptRef, privacyOwnerRef: 'teacher:2' }),
    error => error instanceof LearningCoreError && error.code === 'not_found',
  )
})

test('pending receipt 同事务收口为一条整卷 evidence，重放不重复且锚定 revision 快照', async () => {
  const first = item()
  const review = revision(1, [first])
  const currentExtra = {
    ...first, itemRef: 'reviewed-whole-paper-item:22222222-2222-2222-2222-222222222222', ordinal: 2,
    snapshotBinding: { ...first.snapshotBinding!, knowledgePointRef: 'knowledge-point:2' },
  }
  const receiptRef = '22222222-2222-2222-2222-222222222222'
  const blocks = createReviewedWholePaperPageBlocks({ assetContentHash: 'b'.repeat(64), ocrGeneration: 1, pages: [{ pageNumber: 1, text: '已复核' }] })
  const evidence = new InMemoryLearningEvidence()
  const owner = new InMemoryReviewedWholePaperStore([{ attempt: {
    attemptRef, operatorRef: 'teacher:1', privacyOwnerRef: 'teacher:1', learnerRef: 'student:2',
    classRef: 'class:3', bindingRef: `course-content-binding:${UUID}`, courseRef: 'course:4',
    assetRef: UUID, assetContentHash: 'b'.repeat(64), state: 'publishing', attemptVersion: 2, activeRevision: 1, ocrGeneration: 1,
  }, items: [first, currentExtra], revisions: [{ state: review, items: [first] }], pageBlocks: blocks, receipts: [{
    receiptRef, publicationKey: `whole-paper:${attemptRef}:1`, state: 'pending', replayed: false,
    idempotencyKey: 'publish-1', commandFingerprint: 'c'.repeat(64), privacyOwnerRef: 'teacher:1',
  }] }], evidence)
  assert.deepEqual(await owner.listPendingPublicationRecoveries({ limit: 20 }), [{
    attemptRef, privacyOwnerRef: 'teacher:1', expectedAttemptVersion: 2, receiptRef,
  }])
  const input = {
    attemptRef, receiptRef, expectedAttemptVersion: 2, privacyOwnerRef: 'teacher:1' as const,
    finalizedByRef: 'system:reviewed_whole_paper_publication', occurredAt: '2026-08-30T09:00:00.000Z',
    requestId: 'request-1', correlationId: 'correlation-1',
  }
  const finalized = await owner.finalizePublication(input)
  assert.deepEqual(finalized, { receiptRef, evidenceRef: 'learning-evidence:1', state: 'published', replayed: false })
  assert.deepEqual(await owner.finalizePublication(input), { ...finalized, replayed: true })
  assert.deepEqual(await owner.reservePublication({
    attemptRef, revision: 1, expectedAttemptVersion: 2, idempotencyKey: 'publish-1',
    commandFingerprint: 'c'.repeat(64), privacyOwnerRef: 'teacher:1',
  }), { receiptRef, publicationKey: `whole-paper:${attemptRef}:1`, state: 'published', replayed: true })
  const saved = await owner.findAttempt({ attemptRef, privacyOwnerRef: 'teacher:1' })
  assert.equal(saved?.state, 'confirmed')
  assert.equal(saved?.attemptVersion, 3)
  assert.deepEqual(await owner.listPendingPublicationRecoveries({ limit: 20 }), [])
  const records = await evidence.query({ learnerRef: 'student:2', behaviorTypes: ['paper_assessment_submitted'] })
  assert.equal(records.records.length, 1)
  assert.deepEqual(records.records[0]?.knowledgePointRefs, ['knowledge-point:1'])
  assert.deepEqual(records.records[0]?.result, {
    status: 'completed', stateVersion: 3, itemCount: 1,
    totalMaxPointsCenti: 100, totalEarnedPointsCenti: 80, followUpItemCount: 1,
  })
})

test('终态 attempt 禁止追加或保留发布收据', async () => {
  const owner = store('confirmed', createReviewedWholePaperPageBlocks({ assetContentHash: 'b'.repeat(64), ocrGeneration: 1, pages: [{ pageNumber: 1, text: '已识别' }] }))
  const first = item()
  await assert.rejects(() => owner.appendRevision({ attemptRef, expectedAttemptVersion: 1, revision: revision(1, [first]), items: [first] }), /已终结/)
})

test('识别以 CAS 固定逐页 block，空页保留且同输入可重放', async () => {
  const owner = store()
  const recognizing = await owner.beginRecognition({ attemptRef, expectedAttemptVersion: 1, privacyOwnerRef: 'teacher:1' })
  assert.equal(recognizing.state, 'recognizing')
  assert.equal(recognizing.ocrGeneration, 1)
  assert.equal(recognizing.attemptVersion, 2)

  const input = {
    attemptRef, expectedAttemptVersion: 2, ocrGeneration: 1, privacyOwnerRef: 'teacher:1' as const,
    pages: [{ pageNumber: 2, text: '第二页\r\n正文' }, { pageNumber: 1, text: '  \r\n  ' }],
  }
  const completed = await owner.completeRecognition(input)
  assert.equal(completed.replayed, false)
  assert.equal(completed.attempt.state, 'review_required')
  assert.equal(completed.attempt.attemptVersion, 3)
  assert.deepEqual(completed.blocks.map(block => [block.pageNumber, block.normalizedText]), [[1, ''], [2, '第二页\n正文']])
  assert.equal(completed.attempt.items.length, 0)
  assert.equal(completed.attempt.revisions.length, 0)
  const replayed = await owner.completeRecognition(input)
  assert.equal(replayed.replayed, true)
  assert.deepEqual(replayed.blocks, completed.blocks)
  await assert.rejects(() => owner.completeRecognition({ ...input, pages: [{ pageNumber: 1, text: '变化' }] }), /识别结果已变化/)
  await assert.rejects(() => owner.completeRecognition({ ...input, pages: [{ pageNumber: 2, text: '缺第一页' }] }), /state_invalid/)
})

test('识别失败只允许 recognizing generation 的 CAS 转换', async () => {
  const owner = store()
  await owner.beginRecognition({ attemptRef, expectedAttemptVersion: 1, privacyOwnerRef: 'teacher:1' })
  const failed = await owner.failRecognition({ attemptRef, expectedAttemptVersion: 2, ocrGeneration: 1, privacyOwnerRef: 'teacher:1' })
  assert.equal(failed.state, 'recognition_failed')
  assert.equal(failed.attemptVersion, 3)
  assert.equal(failed.pageBlocks.length, 0)
  await assert.rejects(() => owner.completeRecognition({ attemptRef, expectedAttemptVersion: 2, ocrGeneration: 1, privacyOwnerRef: 'teacher:1', pages: [{ pageNumber: 1, text: '不会写入' }] }), /无法完成识别/)
})

test('page blocks 在后续评分状态保留，终结时点仅 abandoned/expired 可为空', async () => {
  const blocks = createReviewedWholePaperPageBlocks({ assetContentHash: 'b'.repeat(64), ocrGeneration: 1, pages: [{ pageNumber: 1, text: '第一页' }] })
  for (const state of ['grading', 'ready_to_confirm', 'publishing', 'confirmed'] as const) {
    assert.equal((await store(state, blocks).findAttempt({ attemptRef, privacyOwnerRef: 'teacher:1' }))?.pageBlocks.length, 1)
  }
  assert.throws(() => store('created', blocks), /识别记录损坏/)
})

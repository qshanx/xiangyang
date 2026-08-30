import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { ReviewedWholePaperHandler } from '../src/learning-core/implementation/reviewed-whole-paper-handler'
import type { ReviewedWholePaperAggregate, ReviewedWholePaperStore } from '../src/learning-core/implementation/reviewed-whole-paper-store'
import type { ReviewedWholePaperItemState, ReviewedWholePaperRevisionState } from '../src/learning-core/implementation/reviewed-whole-paper-state'
import { LearningCoreError } from '../src/learning-core/public/v1/errors'

const attemptRef = 'reviewed-whole-paper:11111111-1111-1111-1111-111111111111'

function aggregate(): ReviewedWholePaperAggregate {
  return { attemptRef, privacyOwnerRef: 'teacher:1', state: 'review_required', attemptVersion: 1, activeRevision: 0, ocrGeneration: 1, items: [], revisions: [], pageBlocks: [] }
}

const recognitionStore = {
  readAttemptScope: async () => ({
    attemptRef, privacyOwnerRef: 'teacher:1' as const, learnerRef: 'student:2' as const,
    classRef: 'class:3' as const, courseRef: 'course:4' as const,
    bindingRef: 'course-content-binding:11111111-1111-1111-1111-111111111111' as const, attemptVersion: 1,
  }),
  beginRecognition: async () => aggregate(),
  completeRecognition: async () => ({ attempt: aggregate(), blocks: [], replayed: false }),
  failRecognition: async () => aggregate(),
  abandon: async () => ({ ...aggregate(), state: 'abandoned' as const, attemptVersion: 2 }),
  preparePublicationCompletion: async () => ({
    kind: 'paper_assessment_submitted' as const, receiptRef: '11111111-1111-1111-1111-111111111111', attemptRef,
    publicationKey: `whole-paper:${attemptRef}:1`, learnerRef: 'student:2' as const, revision: 1,
    itemCount: 1, totalMaxPointsCenti: 100, totalEarnedPointsCenti: 80, followUpItemCount: 1,
    knowledgePointRefs: ['knowledge-point:1'], evidenceIdempotencyKey: 'reviewed-whole-paper-publication:11111111-1111-1111-1111-111111111111',
  }),
  finalizePublication: async () => ({ receiptRef: '11111111-1111-1111-1111-111111111111', evidenceRef: 'learning-evidence:1', state: 'published' as const, replayed: false }),
  listPendingPublicationRecoveries: async () => [],
}

test('教师只能读取自己的整卷批改草稿', async () => {
  let received: unknown
  const store: ReviewedWholePaperStore = {
    ...recognitionStore,
    createAttempt: async () => ({ attempt: aggregate(), replayed: false }),
    findAttempt: async input => { received = input; return aggregate() },
    appendRevision: async () => aggregate(),
    reservePublication: async () => ({ receiptRef: '11111111-1111-1111-1111-111111111111', publicationKey: 'whole-paper:reviewed-whole-paper:11111111-1111-1111-1111-111111111111:1', state: 'pending', replayed: false }),
  }
  const handler = new ReviewedWholePaperHandler(store)
  const draft = await handler.readDraft({ actor: { actorId: 'teacher:1', role: 'teacher' }, attemptRef })
  assert.equal(draft.privacyOwnerRef, 'teacher:1')
  assert.deepEqual(received, { attemptRef, privacyOwnerRef: 'teacher:1' })
})

test('错误 owner 与未知 attempt 都以 not_found 失败关闭', async () => {
  const store: ReviewedWholePaperStore = {
    ...recognitionStore,
    createAttempt: async () => ({ attempt: aggregate(), replayed: false }),
    findAttempt: async input => input.attemptRef === attemptRef && input.privacyOwnerRef === 'teacher:1' ? aggregate() : undefined,
    appendRevision: async () => aggregate(),
    reservePublication: async () => ({ receiptRef: '11111111-1111-1111-1111-111111111111', publicationKey: 'whole-paper:reviewed-whole-paper:11111111-1111-1111-1111-111111111111:1', state: 'pending', replayed: false }),
  }
  const handler = new ReviewedWholePaperHandler(store)
  for (const input of [
    { actor: { actorId: 'teacher:2', role: 'teacher' as const }, attemptRef },
    { actor: { actorId: 'teacher:1', role: 'teacher' as const }, attemptRef: 'reviewed-whole-paper:22222222-2222-2222-2222-222222222222' },
  ]) {
    await assert.rejects(
      () => handler.readDraft(input),
      error => error instanceof LearningCoreError && error.code === 'not_found',
    )
  }
})

test('提交时由教师 actor 覆盖客户端伪造的 privacy owner', async () => {
  let submitted: Parameters<ReviewedWholePaperStore['appendRevision']>[0] | undefined
  const store: ReviewedWholePaperStore = {
    ...recognitionStore,
    createAttempt: async () => ({ attempt: aggregate(), replayed: false }),
    findAttempt: async () => aggregate(),
    appendRevision: async input => {
      submitted = input
      return { ...aggregate(), attemptVersion: 2, activeRevision: 1, revisions: [input.revision] }
    },
    reservePublication: async () => ({ receiptRef: '11111111-1111-1111-1111-111111111111', publicationKey: 'whole-paper:reviewed-whole-paper:11111111-1111-1111-1111-111111111111:1', state: 'pending', replayed: false }),
  }
  const handler = new ReviewedWholePaperHandler(store)
  const revision: Omit<ReviewedWholePaperRevisionState, 'privacyOwnerRef'> = {
    revision: 1, itemCount: 1, totalMaxPointsCenti: 100, totalEarnedPointsCenti: 80, followUpItemCount: 1, snapshotHash: 'a'.repeat(64),
  }
  await handler.submitRevision({
    actor: { actorId: 'teacher:1', role: 'teacher' }, attemptRef, expectedAttemptVersion: 1,
    revision: { ...revision, privacyOwnerRef: 'teacher:999' } as typeof revision,
    items: [] as ReviewedWholePaperItemState[],
  })
  assert.equal(submitted?.revision.privacyOwnerRef, 'teacher:1')
})

test('发布预留先校验 owner，并将幂等语义留给 Store', async () => {
  const events: string[] = []
  const reservations: Parameters<ReviewedWholePaperStore['reservePublication']>[0][] = []
  const store: ReviewedWholePaperStore = {
    ...recognitionStore,
    createAttempt: async () => ({ attempt: aggregate(), replayed: false }),
    findAttempt: async input => {
      events.push(`read:${input.privacyOwnerRef}`)
      return input.privacyOwnerRef === 'teacher:1' ? aggregate() : undefined
    },
    appendRevision: async () => aggregate(),
    reservePublication: async input => {
      events.push(`reserve:${input.privacyOwnerRef}`)
      reservations.push(input)
      return {
        receiptRef: '11111111-1111-1111-1111-111111111111',
        publicationKey: 'whole-paper:reviewed-whole-paper:11111111-1111-1111-1111-111111111111:1',
        state: 'pending', replayed: reservations.length > 1,
      }
    },
  }
  const handler = new ReviewedWholePaperHandler(store)
  const command: Parameters<ReviewedWholePaperHandler['reservePublication']>[0] = {
    actor: { actorId: 'teacher:1', role: 'teacher' as const }, attemptRef, revision: 1,
    expectedAttemptVersion: 2, idempotencyKey: 'publish-1', commandFingerprint: 'a'.repeat(64),
  }
  assert.equal((await handler.reservePublication(command)).replayed, false)
  assert.equal((await handler.reservePublication(command)).replayed, true)
  assert.deepEqual(events, ['read:teacher:1', 'reserve:teacher:1', 'read:teacher:1', 'reserve:teacher:1'])
  assert.deepEqual(reservations[0], {
    attemptRef, revision: 1, expectedAttemptVersion: 2,
    idempotencyKey: 'publish-1', commandFingerprint: 'a'.repeat(64), privacyOwnerRef: 'teacher:1',
  })
  await assert.rejects(
    () => handler.reservePublication({ ...command, actor: { actorId: 'teacher:2', role: 'teacher' } }),
    error => error instanceof LearningCoreError && error.code === 'not_found',
  )
  assert.equal(reservations.length, 2)
})

test('发布完成工作项只从可信教师 actor 注入 owner', async () => {
  const calls: unknown[] = []
  const store: ReviewedWholePaperStore = {
    ...recognitionStore,
    createAttempt: async () => ({ attempt: aggregate(), replayed: false }),
    findAttempt: async () => aggregate(),
    appendRevision: async () => aggregate(),
    reservePublication: async () => ({ receiptRef: '11111111-1111-1111-1111-111111111111', publicationKey: `whole-paper:${attemptRef}:1`, state: 'pending', replayed: false }),
    preparePublicationCompletion: async input => {
      calls.push(input)
      if (input.privacyOwnerRef !== 'teacher:1') throw new LearningCoreError('not_found', '整卷批改不存在')
      return recognitionStore.preparePublicationCompletion()
    },
  }
  const handler = new ReviewedWholePaperHandler(store)
  await handler.preparePublicationCompletion({ actor: { actorId: 'teacher:1', role: 'teacher' }, attemptRef, receiptRef: '11111111-1111-1111-1111-111111111111' })
  assert.deepEqual(calls, [{ attemptRef, receiptRef: '11111111-1111-1111-1111-111111111111', privacyOwnerRef: 'teacher:1' }])
  await assert.rejects(
    () => handler.preparePublicationCompletion({ actor: { actorId: 'teacher:2', role: 'teacher' }, attemptRef, receiptRef: '11111111-1111-1111-1111-111111111111' }),
    error => error instanceof LearningCoreError && error.code === 'not_found',
  )
})

test('publication finalize 固定系统完成者并把 owner 交给私有 Store', async () => {
  const calls: unknown[] = []
  const store: ReviewedWholePaperStore = {
    ...recognitionStore,
    createAttempt: async () => ({ attempt: aggregate(), replayed: false }),
    findAttempt: async () => aggregate(), appendRevision: async () => aggregate(),
    reservePublication: async () => ({ receiptRef: '11111111-1111-1111-1111-111111111111', publicationKey: `whole-paper:${attemptRef}:1`, state: 'pending', replayed: false }),
    finalizePublication: async input => { calls.push(input); return recognitionStore.finalizePublication() },
  }
  const handler = new ReviewedWholePaperHandler(store)
  await handler.finalizePublication({
    actor: { actorId: 'teacher:1', role: 'teacher' }, attemptRef,
    receiptRef: '11111111-1111-1111-1111-111111111111', expectedAttemptVersion: 2,
    occurredAt: '2026-08-30T09:00:00.000Z', requestId: 'request-1', correlationId: 'correlation-1',
  })
  assert.deepEqual(calls, [{
    attemptRef, receiptRef: '11111111-1111-1111-1111-111111111111', expectedAttemptVersion: 2,
    privacyOwnerRef: 'teacher:1', finalizedByRef: 'system:reviewed_whole_paper_publication',
    occurredAt: '2026-08-30T09:00:00.000Z', requestId: 'request-1', correlationId: 'correlation-1',
  }])
})

test('confirmPublication 自行固定 fingerprint，先 reserve 再 finalize，并稳定重放', async () => {
  const reservations: unknown[] = []
  const finalizations: unknown[] = []
  const store: ReviewedWholePaperStore = {
    ...recognitionStore,
    createAttempt: async () => ({ attempt: aggregate(), replayed: false }),
    findAttempt: async () => aggregate(), appendRevision: async () => aggregate(),
    reservePublication: async input => {
      reservations.push(input)
      return { receiptRef: '11111111-1111-1111-1111-111111111111', publicationKey: `whole-paper:${attemptRef}:1`, state: 'pending', replayed: reservations.length > 1 }
    },
    finalizePublication: async input => {
      finalizations.push(input)
      return { receiptRef: input.receiptRef, evidenceRef: 'learning-evidence:1', state: 'published', replayed: finalizations.length > 1 }
    },
  }
  const handler = new ReviewedWholePaperHandler(store)
  const command: Parameters<ReviewedWholePaperHandler['confirmPublication']>[0] = {
    actor: { actorId: 'teacher:1', role: 'teacher' }, attemptRef,
    expectedAttemptVersion: 2, expectedRevision: 1,
    context: { idempotencyKey: 'confirm-1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-30T10:00:00.000Z' },
  }
  assert.equal((await handler.confirmPublication(command)).replayed, false)
  assert.equal((await handler.confirmPublication(command)).replayed, true)
  const fingerprint = createHash('sha256').update(JSON.stringify({
    type: 'confirm_reviewed_whole_paper_publication', attemptRef,
    expectedRevision: 1, expectedAttemptVersion: 2, privacyOwnerRef: 'teacher:1',
  })).digest('hex')
  assert.deepEqual(reservations, [
    { attemptRef, revision: 1, expectedAttemptVersion: 2, idempotencyKey: 'confirm-1', commandFingerprint: fingerprint, privacyOwnerRef: 'teacher:1' },
    { attemptRef, revision: 1, expectedAttemptVersion: 2, idempotencyKey: 'confirm-1', commandFingerprint: fingerprint, privacyOwnerRef: 'teacher:1' },
  ])
  assert.deepEqual(finalizations, [
    { attemptRef, receiptRef: '11111111-1111-1111-1111-111111111111', expectedAttemptVersion: 2,
      privacyOwnerRef: 'teacher:1', finalizedByRef: 'system:reviewed_whole_paper_publication',
      occurredAt: '2026-08-30T10:00:00.000Z', requestId: 'request-1', correlationId: 'correlation-1' },
    { attemptRef, receiptRef: '11111111-1111-1111-1111-111111111111', expectedAttemptVersion: 2,
      privacyOwnerRef: 'teacher:1', finalizedByRef: 'system:reviewed_whole_paper_publication',
      occurredAt: '2026-08-30T10:00:00.000Z', requestId: 'request-1', correlationId: 'correlation-1' },
  ])
})

test('confirmPublication finalize 失败后保留已 reserve receipt 给 recovery', async () => {
  const calls: string[] = []
  const store: ReviewedWholePaperStore = {
    ...recognitionStore,
    createAttempt: async () => ({ attempt: aggregate(), replayed: false }),
    findAttempt: async () => aggregate(), appendRevision: async () => aggregate(),
    reservePublication: async () => { calls.push('reserve'); return { receiptRef: '11111111-1111-1111-1111-111111111111', publicationKey: `whole-paper:${attemptRef}:1`, state: 'pending', replayed: false } },
    finalizePublication: async () => { calls.push('finalize'); throw new LearningCoreError('dependency_unavailable', '暂不可完成') },
  }
  const handler = new ReviewedWholePaperHandler(store)
  await assert.rejects(() => handler.confirmPublication({
    actor: { actorId: 'teacher:1', role: 'teacher' }, attemptRef,
    expectedAttemptVersion: 2, expectedRevision: 1,
    context: { idempotencyKey: 'confirm-1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-30T10:00:00.000Z' },
  }), error => error instanceof LearningCoreError && error.code === 'dependency_unavailable')
  assert.deepEqual(calls, ['reserve', 'finalize'])
})

test('创建 attempt 只从教师 actor 注入 owner，并复用上游 server-owned canonical ref', async () => {
  let created: Parameters<ReviewedWholePaperStore['createAttempt']>[0] | undefined
  let calls = 0
  const store: ReviewedWholePaperStore = {
    ...recognitionStore,
    createAttempt: async input => {
      created = input
      calls += 1
      return { attempt: { ...aggregate(), attemptRef: input.attemptRef, state: 'created' }, replayed: calls > 1 }
    },
    findAttempt: async () => aggregate(),
    appendRevision: async () => aggregate(),
    reservePublication: async () => ({ receiptRef: '11111111-1111-1111-1111-111111111111', publicationKey: 'whole-paper:reviewed-whole-paper:11111111-1111-1111-1111-111111111111:1', state: 'pending', replayed: false }),
  }
  const handler = new ReviewedWholePaperHandler(store)
  const command: Parameters<ReviewedWholePaperHandler['createAttempt']>[0] = {
    actor: { actorId: 'teacher:1', role: 'teacher' as const }, attemptRef,
    learnerRef: 'student:2', classRef: 'class:3',
    bindingRef: 'course-content-binding:11111111-1111-1111-1111-111111111111', courseRef: 'course:4',
    assetRef: '11111111-1111-1111-1111-111111111111', assetContentHash: 'b'.repeat(64),
  }
  const result = await handler.createAttempt(command)
  assert.equal((await handler.createAttempt(command)).replayed, true)
  assert.equal(created?.attemptRef, attemptRef)
  assert.equal(created?.operatorRef, 'teacher:1')
  assert.equal(created?.privacyOwnerRef, 'teacher:1')
  assert.equal(result.attempt.state, 'created')
})

test('识别命令从可信教师 actor 注入 owner，错误 owner 不调用 Store', async () => {
  const calls: unknown[] = []
  const store: ReviewedWholePaperStore = {
    ...recognitionStore,
    createAttempt: async () => ({ attempt: aggregate(), replayed: false }),
    findAttempt: async input => input.privacyOwnerRef === 'teacher:1' ? aggregate() : undefined,
    appendRevision: async () => aggregate(),
    reservePublication: async () => ({ receiptRef: '11111111-1111-1111-1111-111111111111', publicationKey: 'whole-paper:reviewed-whole-paper:11111111-1111-1111-1111-111111111111:1', state: 'pending', replayed: false }),
    beginRecognition: async input => { calls.push(input); return { ...aggregate(), state: 'recognizing', attemptVersion: 2 } },
    completeRecognition: async () => ({ attempt: aggregate(), blocks: [], replayed: false }),
    failRecognition: async () => aggregate(),
  }
  const handler = new ReviewedWholePaperHandler(store)
  await handler.beginRecognition({ actor: { actorId: 'teacher:1', role: 'teacher' }, attemptRef, expectedAttemptVersion: 1 })
  assert.deepEqual(calls, [{ attemptRef, expectedAttemptVersion: 1, privacyOwnerRef: 'teacher:1' }])
  await assert.rejects(
    () => handler.beginRecognition({ actor: { actorId: 'teacher:2', role: 'teacher' }, attemptRef, expectedAttemptVersion: 1 }),
    error => error instanceof LearningCoreError && error.code === 'not_found',
  )
  assert.equal(calls.length, 1)
})

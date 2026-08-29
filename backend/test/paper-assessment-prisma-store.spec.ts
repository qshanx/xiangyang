import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaPaperAssessmentAttemptStore } from '../src/learning-core/adapters/prisma/prisma-paper-assessment-attempt-store'

function row() {
  return {
    id: 1,
    operatorId: 8,
    operatorRole: 'student',
    learnerId: 8,
    lessonId: 41,
    source: 'student_self_upload',
    authorizationScope: 'self',
    uploadKey: 'paper.pdf',
    uploadFileName: 'paper.pdf',
    uploadMimeType: 'application/pdf',
    contentHash: 'a'.repeat(64),
    state: 'ocr_completed',
    ocrCandidates: [],
    idempotencyKey: 'upload-1',
    payloadHash: 'b'.repeat(64),
    confirmationIdempotencyKey: null as string | null,
    confirmationPayloadHash: null as string | null,
    confirmationState: null as string | null,
    confirmedByRef: null as string | null,
    confirmationOutcome: null,
  }
}

test('Prisma paper confirmation lets only one different concurrent claim proceed', async () => {
  const persisted = row()
  let initialReads = 0
  let releaseInitialReads!: () => void
  const bothRead = new Promise<void>(resolve => { releaseInitialReads = resolve })
  const store = new PrismaPaperAssessmentAttemptStore({
    paperAssessmentAttempt: {
      findUnique: async () => {
        if (initialReads < 2) {
          initialReads += 1
          if (initialReads === 2) releaseInitialReads()
          await bothRead
          return { ...persisted, confirmationIdempotencyKey: null, confirmationPayloadHash: null, confirmationState: null, confirmedByRef: null }
        }
        return { ...persisted }
      },
      create: async () => persisted,
      update: async () => persisted,
      updateMany: async ({ data }: any) => {
        if (persisted.confirmationIdempotencyKey) return { count: 0 }
        Object.assign(persisted, data)
        return { count: 1 }
      },
    },
  })

  const results = await Promise.allSettled([
    store.claimConfirmation({ attemptRef: 'paper-assessment:1', idempotencyKey: 'claim-a', payloadHash: 'a'.repeat(64), confirmedByRef: 'student:8' }),
    store.claimConfirmation({ attemptRef: 'paper-assessment:1', idempotencyKey: 'claim-b', payloadHash: 'c'.repeat(64), confirmedByRef: 'student:8' }),
  ])
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1)
  const rejected = results.find(result => result.status === 'rejected') as PromiseRejectedResult
  assert.equal(rejected.reason.code, 'idempotency_conflict')
})

test('Prisma legacy paper confirmation claims only an unselected OCR-completed attempt', async () => {
  const persisted = row()
  let capturedWhere: any
  const store = new PrismaPaperAssessmentAttemptStore({
    paperAssessmentAttempt: {
      findUnique: async () => ({ ...persisted }),
      create: async () => persisted,
      update: async () => persisted,
      updateMany: async ({ where, data }: any) => {
        capturedWhere = where
        Object.assign(persisted, data)
        return { count: 1 }
      },
    },
  })

  await store.claimConfirmation({ attemptRef: 'paper-assessment:1', idempotencyKey: 'claim-a', payloadHash: 'a'.repeat(64), confirmedByRef: 'student:8' })
  assert.deepEqual(capturedWhere, { id: 1, state: 'ocr_completed', confirmationIdempotencyKey: null })
})

test('Prisma legacy paper confirmation rejects a reviewed selection before writing a claim', async () => {
  const persisted = Object.assign(row(), {
    state: 'selection_ready',
    ocrCandidates: {
      candidates: [], candidateVersion: 1, candidateReviewReceipts: [],
      reviewedSelection: {
        selectionRef: `question-selection:${'a'.repeat(40)}`,
        responses: [{ candidateRef: 'ocr-candidate:1', questionRef: 'question:1', answer: 'A' }],
        knowledgePointRefs: ['knowledge-point:3'], candidateVersion: 1,
      },
    },
  })
  const store = new PrismaPaperAssessmentAttemptStore({
    paperAssessmentAttempt: {
      findUnique: async () => ({ ...persisted }),
      create: async () => persisted,
      update: async () => persisted,
      updateMany: async () => { throw new Error('legacy claim must not write') },
    },
  })

  await assert.rejects(
    () => store.claimConfirmation({ attemptRef: 'paper-assessment:1', idempotencyKey: 'claim-a', payloadHash: 'a'.repeat(64), confirmedByRef: 'student:8' }),
    { message: '已选择安全三题的试卷只能使用安全确认入口' },
  )
})

test('Prisma paper confirmation finalizes only its matching claim', async () => {
  const persisted = Object.assign(row(), {
    confirmationIdempotencyKey: 'claim-a',
    confirmationPayloadHash: 'a'.repeat(64),
    confirmationState: 'claimed',
    confirmedByRef: 'student:8',
  })
  const store = new PrismaPaperAssessmentAttemptStore({
    paperAssessmentAttempt: {
      findUnique: async () => ({ ...persisted }),
      create: async () => persisted,
      update: async ({ data }: any) => Object.assign(persisted, data),
      updateMany: async ({ where, data }: any) => {
        if (where.confirmationIdempotencyKey !== persisted.confirmationIdempotencyKey
          || where.confirmationPayloadHash !== persisted.confirmationPayloadHash) return { count: 0 }
        Object.assign(persisted, data)
        return { count: 1 }
      },
    },
  })

  await assert.rejects(
    () => store.finalizeConfirmation({ attemptRef: 'paper-assessment:1', idempotencyKey: 'claim-b', payloadHash: 'c'.repeat(64), outcome: {} as any }),
    (error: any) => error?.code === 'idempotency_conflict',
  )
  assert.equal(persisted.confirmationState, 'claimed')
})

test('Prisma confirmed paper rows fail closed when their confirmation receipt is incomplete', async () => {
  const persisted = Object.assign(row(), {
    state: 'confirmed',
    confirmationIdempotencyKey: 'claim-a',
    confirmationPayloadHash: 'a'.repeat(64),
    confirmationState: 'claimed',
    confirmedByRef: 'student:8',
    confirmationOutcome: null,
  })
  const store = new PrismaPaperAssessmentAttemptStore({
    paperAssessmentAttempt: {
      findUnique: async () => ({ ...persisted }),
      create: async () => persisted,
      update: async () => persisted,
      updateMany: async () => ({ count: 0 }),
    },
  })

  await assert.rejects(
    () => store.find('paper-assessment:1'),
    (error: any) => error?.code === 'invalid_state' && error?.message === '试卷确认回执不完整',
  )
})

test('Prisma paper attempt decoder rejects a claimed receipt on an OCR-failed attempt', async () => {
  const persisted = Object.assign(row(), {
    state: 'ocr_failed',
    confirmationIdempotencyKey: 'claim-a',
    confirmationPayloadHash: 'a'.repeat(64),
    confirmationState: 'claimed',
    confirmedByRef: 'student:8',
  })
  const store = new PrismaPaperAssessmentAttemptStore({
    paperAssessmentAttempt: {
      findUnique: async () => ({ ...persisted }),
      create: async () => persisted,
      update: async () => persisted,
      updateMany: async () => ({ count: 0 }),
    },
  })

  await assert.rejects(
    () => store.find('paper-assessment:1'),
    (error: any) => error?.code === 'invalid_state' && error?.message === '试卷确认回执不完整',
  )
})

test('Prisma paper confirmation maps a uniqueness race to a stable conflict', async () => {
  const persisted = row()
  const store = new PrismaPaperAssessmentAttemptStore({
    paperAssessmentAttempt: {
      findUnique: async () => ({ ...persisted }),
      create: async () => persisted,
      update: async () => persisted,
      updateMany: async () => { throw { code: 'P2002' } },
    },
  })

  await assert.rejects(
    () => store.claimConfirmation({ attemptRef: 'paper-assessment:1', idempotencyKey: 'claim-a', payloadHash: 'a'.repeat(64), confirmedByRef: 'student:8' }),
    (error: any) => error?.code === 'idempotency_conflict',
  )
})

test('Prisma reviewed claim CAS binds selection_ready and the exact candidate snapshot', async () => {
  const selection = {
    selectionRef: `question-selection:${'a'.repeat(40)}`,
    responses: [{ candidateRef: 'ocr-candidate:1', questionRef: 'question:1', answer: 'A' }],
    knowledgePointRefs: ['knowledge-point:3'], candidateVersion: 2,
  }
  const persisted = Object.assign(row(), {
    state: 'selection_ready',
    ocrCandidates: { candidates: [{ candidateRef: 'ocr-candidate:1', text: '题目' }], candidateVersion: 2, candidateReviewReceipts: [], reviewedSelection: selection },
  })
  const originalSnapshot = structuredClone(persisted.ocrCandidates)
  let capturedWhere: any
  const store = new PrismaPaperAssessmentAttemptStore({
    paperAssessmentAttempt: {
      findUnique: async () => ({ ...persisted }),
      create: async () => persisted,
      update: async () => persisted,
      updateMany: async ({ where, data }: any) => { capturedWhere = where; Object.assign(persisted, data); return { count: 1 } },
    },
  })
  await store.claimReviewedConfirmation({
    attemptRef: 'paper-assessment:1', expectedCandidateVersion: 2, expectedReviewedSelection: selection,
    idempotencyKey: 'reviewed-claim', payloadHash: 'a'.repeat(64), confirmedByRef: 'student:8',
    context: { requestId: 'reviewed-claim', idempotencyKey: 'reviewed-claim', correlationId: 'paper', occurredAt: '2026-08-29T00:00:00.000Z' }, claimedAt: '2026-08-29T00:00:00.000Z',
  })
  assert.deepEqual(capturedWhere, {
    id: 1, state: 'selection_ready', confirmationIdempotencyKey: null,
    ocrCandidates: { equals: originalSnapshot },
  })
})

test('Prisma reviewed recovery lease CAS binds the exact claimed snapshot', async () => {
  const selection = {
    selectionRef: `question-selection:${'b'.repeat(40)}`,
    responses: [{ candidateRef: 'ocr-candidate:1', questionRef: 'question:1', answer: 'A' }],
    knowledgePointRefs: ['knowledge-point:3'], candidateVersion: 1,
  }
  const context = { requestId: 'recover', idempotencyKey: 'recover', correlationId: 'paper', occurredAt: '2026-08-29T00:00:00.000Z' }
  const persisted = Object.assign(row(), {
    state: 'selection_ready',
    confirmationIdempotencyKey: 'reviewed-confirm', confirmationPayloadHash: 'c'.repeat(64), confirmationState: 'claimed', confirmedByRef: 'student:8',
    ocrCandidates: {
      candidates: [{ candidateRef: 'ocr-candidate:1', text: '题目' }], candidateVersion: 1, candidateReviewReceipts: [], reviewedSelection: selection,
      reviewedRecovery: { phase: 'validated', attempts: 0, retryAt: '2026-08-29T00:00:30.000Z', context },
    },
  })
  const originalSnapshot = structuredClone(persisted.ocrCandidates)
  let capturedWhere: any
  const store = new PrismaPaperAssessmentAttemptStore({
    paperAssessmentAttempt: {
      findUnique: async () => ({ ...persisted }),
      create: async () => persisted,
      update: async () => persisted,
      updateMany: async ({ where, data }: any) => { capturedWhere = where; Object.assign(persisted, data); return { count: 1 } },
    },
  })
  const leased = await store.claimReviewedRecoveryLease({
    attemptRef: 'paper-assessment:1', workerRef: 'worker:a', now: '2026-08-29T00:00:30.000Z', leaseUntil: '2026-08-29T00:01:00.000Z',
  })
  assert.equal(leased!.reviewedRecovery!.lease!.workerRef, 'worker:a')
  assert.deepEqual(capturedWhere, {
    id: 1, state: 'selection_ready', confirmationState: 'claimed',
    confirmationIdempotencyKey: 'reviewed-confirm', confirmationPayloadHash: 'c'.repeat(64),
    ocrCandidates: { equals: originalSnapshot },
  })
})

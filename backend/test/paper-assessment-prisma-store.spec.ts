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

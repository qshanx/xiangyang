import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  TutorQualityFeedbackDeletionParticipant,
} from '../src/learning-core/tutor-quality/implementation/tutor-quality-feedback-deletion-participant'
import { StudentChatSessionService } from '../src/student/student-chat-session.service'
import { StudentV2Service } from '../src/student-v2/student-v2.service'
import { PrismaTutorQualityFeedbackStore } from '../src/learning-core/tutor-quality/adapters/prisma-tutor-quality-feedback-store'

test('submit-first/delete-second linearizes by locking then clearing the canonical graph before its V2 identity', async () => {
  const calls: string[] = []
  const state = { receipts: 1, reviewReceipts: 1, revisions: 1, feedbacks: 1, identities: 1 }
  const participant = new TutorQualityFeedbackDeletionParticipant()
  const tx: any = {
    tutorAnswerIdentity: {
      findMany: async () => state.identities ? [{ id: 41 }] : [],
      updateMany: async () => { calls.push('identity.lock') },
      deleteMany: async () => { calls.push('identity'); state.identities = 0 },
    },
    tutorResponseFeedback: {
      findMany: async () => state.feedbacks ? [{ id: 31 }] : [],
      deleteMany: async () => { calls.push('aggregate'); state.feedbacks = 0 },
    },
    tutorResponseFeedbackSubmitReceipt: { deleteMany: async () => { calls.push('submit-receipt'); state.receipts = 0 } },
    tutorResponseFeedbackReviewReceipt: { deleteMany: async () => { calls.push('review-receipt'); state.reviewReceipts = 0 } },
    tutorResponseFeedbackRevision: { deleteMany: async () => { calls.push('revision'); state.revisions = 0 } },
  }

  await participant.hardDeleteV2Sessions(tx, { learnerId: 9, sessionIds: [7] })

  assert.deepEqual(calls, ['identity.lock', 'submit-receipt', 'review-receipt', 'revision', 'aggregate', 'identity'])
  assert.deepEqual(state, { receipts: 0, reviewReceipts: 0, revisions: 0, feedbacks: 0, identities: 0 })
})

test('soft V1 deletion preserves canonical feedback and only makes its identity unavailable', async () => {
  const calls: string[] = []
  let identityUpdate: any = null
  const participant = new TutorQualityFeedbackDeletionParticipant()
  const tx: any = {
    tutorAnswerIdentity: {
      findMany: async () => [{ id: 41 }],
      updateMany: async (args: any) => { identityUpdate = args; calls.push(`identity:${args.data.availability}`); return { count: 1 } },
    },
    tutorResponseFeedback: {
      findMany: async () => { throw new Error('must not read feedback') },
      deleteMany: async () => { throw new Error('must not delete feedback') },
    },
    tutorResponseFeedbackSubmitReceipt: { deleteMany: async () => { throw new Error('must not delete receipt') } },
    tutorResponseFeedbackReviewReceipt: { deleteMany: async () => { throw new Error('must not delete receipt') } },
    tutorResponseFeedbackRevision: { deleteMany: async () => { throw new Error('must not delete revision') } },
  }

  await participant.softDeleteV1Session(tx, { learnerId: 9, sessionId: 7 })

  assert.deepEqual(calls, ['identity:soft_deleted'])
  assert.deepEqual(identityUpdate.where, { learnerId: 9, v1SessionId: 7, availability: 'active' })
  assert.deepEqual(identityUpdate.data.identityVersion, { increment: 1 })
})

test('delete-first/submit-second linearizes by rejecting the feedback write before any feedback row is created', async () => {
  let feedbackCreates = 0
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    tutorAnswerIdentity: {
      updateMany: async (args: any) => {
        assert.deepEqual(args.where, {
          id: 41, learnerId: 9, availability: 'active', deletedAt: null, v1MessageId: 22,
        })
        return { count: 0 }
      },
    },
    tutorResponseFeedbackSubmitReceipt: { findUnique: async () => null },
    tutorResponseFeedback: {
      findUnique: async () => null,
      create: async () => { feedbackCreates++; throw new Error('must not create') },
    },
  }
  const store = new PrismaTutorQualityFeedbackStore(prisma)

  await assert.rejects(store.submit({
    learnerId: 9, answerIdentityId: 41, origin: 'v1', answerId: 22,
    rating: 'HELPFUL', category: null, detail: null, correction: null,
    idempotencyKey: 'feedback-1', fingerprint: 'a'.repeat(64),
  }), { code: 'not_found' })
  assert.equal(feedbackCreates, 0)
})

test('V1 soft delete and clearAll call the participant before changing chat rows', async () => {
  const calls: string[] = []
  const transaction: any = {
    chatSession: {
      findFirst: async () => ({ id: 7, userId: 9 }),
      findMany: async () => [{ id: 7 }, { id: 8 }],
      update: async (_args: any) => { calls.push('session.update') },
      deleteMany: async () => { calls.push('session.deleteMany') },
    },
    chatMessage: { deleteMany: async () => { calls.push('message.deleteMany') } },
  }
  const participant = {
    softDeleteV1Session: async (_tx: any, input: any) => { calls.push(`feedback.soft:${input.sessionId}`) },
    hardDeleteV1Sessions: async (_tx: any, input: any) => { calls.push(`feedback.hard:${input.sessionIds.join(',')}`) },
  }
  const stream = {
    invalidateConversation: async () => { calls.push('stream.invalidate') },
    assertClearAllSupported: async () => { calls.push('stream.assert') },
  }
  const service = new StudentChatSessionService({ $transaction: async (work: any) => work(transaction) } as any, stream as any, participant as any)

  await service.delete(7, 9)
  await service.clearAll(9)

  assert.deepEqual(calls, [
    'session.update', 'stream.invalidate', 'feedback.soft:7', 'session.update',
    'stream.assert', 'feedback.hard:7,8', 'message.deleteMany', 'session.deleteMany',
  ])
})

test('V2 clearAll only clears identities belonging to the caller-owned sessions', async () => {
  const calls: any[] = []
  const tx: any = {
    chatSessionV2: {
      findMany: async () => [{ id: 7 }],
      deleteMany: async (args: any) => { calls.push(['session.deleteMany', args]); return { count: 1 } },
    },
  }
  const service = new StudentV2Service(
    { $transaction: async (work: any) => work(tx) } as any,
    {} as any, {} as any, {} as any, {} as any,
    undefined, undefined, undefined, undefined,
    { hardDeleteV2Sessions: async (_tx: any, input: any) => calls.push(['feedback', input]) } as any,
  )

  assert.deepEqual(await service.clearAllSessions(9), { deleted: 1 })
  assert.deepEqual(calls, [
    ['feedback', { learnerId: 9, sessionIds: [7] }],
    ['session.deleteMany', { where: { id: { in: [7] }, userId: 9 } }],
  ])
})

test('participant failure aborts the deletion transaction before a V2 session is deleted', async () => {
  let sessionDeleteCalled = false
  const tx: any = {
    chatSessionV2: {
      findUnique: async () => ({ id: 7, userId: 9 }),
      delete: async () => { sessionDeleteCalled = true },
    },
  }
  const service = new StudentV2Service(
    { $transaction: async (work: any) => work(tx) } as any,
    {} as any, {} as any, {} as any, {} as any,
    undefined, undefined, undefined, undefined,
    { hardDeleteV2Sessions: async () => { throw new Error('receipt deletion failed') } } as any,
  )

  await assert.rejects(service.deleteSession(7, 9), /receipt deletion failed/)
  assert.equal(sessionDeleteCalled, false)
})

test('partial canonical deletion rolls back every feedback and identity mutation', async () => {
  const participant = new TutorQualityFeedbackDeletionParticipant()
  let committed = { receipts: 1, reviewReceipts: 1, revisions: 1, feedbacks: 1, identities: 1 }
  const transaction = async (work: (tx: any) => Promise<void>) => {
    const working = { ...committed }
    const tx: any = {
      tutorAnswerIdentity: {
        updateMany: async () => ({ count: working.identities }),
        findMany: async () => working.identities ? [{ id: 41 }] : [],
        deleteMany: async () => { working.identities = 0 },
      },
      tutorResponseFeedback: {
        findMany: async () => working.feedbacks ? [{ id: 31 }] : [],
        deleteMany: async () => { working.feedbacks = 0 },
      },
      tutorResponseFeedbackSubmitReceipt: { deleteMany: async () => { working.receipts = 0 } },
      tutorResponseFeedbackReviewReceipt: { deleteMany: async () => { working.reviewReceipts = 0 } },
      tutorResponseFeedbackRevision: { deleteMany: async () => { working.revisions = 0; throw new Error('revision delete failed') } },
    }
    await work(tx)
    committed = working
  }

  await assert.rejects(transaction(tx => participant.hardDeleteV2Sessions(tx, { learnerId: 9, sessionIds: [7] })), /revision delete failed/)
  assert.deepEqual(committed, { receipts: 1, reviewReceipts: 1, revisions: 1, feedbacks: 1, identities: 1 })
})

test('a session deletion failure rolls back an already-completed feedback participant', async () => {
  let committed = { feedbacks: 1, identities: 1, sessions: 1 }
  const service = new StudentV2Service(
    {
      $transaction: async (work: any) => {
        const working = { ...committed }
        const tx = {
          chatSessionV2: {
            findUnique: async () => ({ id: 7, userId: 9 }),
            delete: async () => { throw new Error('session delete failed') },
          },
          state: working,
        }
        const result = await work(tx)
        committed = working
        return result
      },
    } as any,
    {} as any, {} as any, {} as any, {} as any,
    undefined, undefined, undefined, undefined,
    { hardDeleteV2Sessions: async (tx: any) => { tx.state.feedbacks = 0; tx.state.identities = 0 } } as any,
  )

  await assert.rejects(service.deleteSession(7, 9), /session delete failed/)
  assert.deepEqual(committed, { feedbacks: 1, identities: 1, sessions: 1 })
})

test('cross-user V1 and V2 single deletion never calls the feedback participant', async () => {
  let calls = 0
  const participant = {
    softDeleteV1Session: async () => { calls++ },
    hardDeleteV2Sessions: async () => { calls++ },
  }
  const v1 = new StudentChatSessionService({
    $transaction: async (work: any) => work({ chatSession: { findFirst: async (args: any) => {
      assert.deepEqual(args.where, { id: 7, userId: 9 })
      return null
    } } }),
  } as any, {} as any, participant as any)
  const v2 = new StudentV2Service(
    { $transaction: async (work: any) => work({ chatSessionV2: { findUnique: async () => ({ id: 7, userId: 10 }) } }) } as any,
    {} as any, {} as any, {} as any, {} as any,
    undefined, undefined, undefined, undefined, participant as any,
  )

  await assert.rejects(v1.delete(7, 9))
  await assert.rejects(v2.deleteSession(7, 9))
  assert.equal(calls, 0)
})

test('feedback history and reviewer queue only query active answer identities after a V1 soft delete', async () => {
  let historyWhere: any = null
  let pendingWhere: any = null
  let detailWhere: any = null
  let reviewWhere: any = null
  const prisma: any = {
    $transaction: async (work: any) => work(prisma),
    user: {
      findUnique: async () => ({
        id: 7,
        status: 1,
        roles: [{ role: { name: 'admin_quality_reviewer', permissions: [{ permission: { code: 'tutor_feedback:review' } }] } }],
      }),
    },
    auditLog: { create: async () => ({}) },
    tutorResponseFeedback: {
      findMany: async (args: any) => {
        if (args.where.learnerId) historyWhere = args.where
        else pendingWhere = args.where
        return []
      },
      findFirst: async (args: any) => {
        if (args.where.stateVersion !== undefined) reviewWhere = args.where
        else detailWhere = args.where
        return null
      },
    },
    tutorResponseFeedbackReviewReceipt: { findUnique: async () => null },
    tutorResponseFeedbackRevision: { findFirst: async () => ({ publicId: '33333333-3333-4333-8333-333333333333' }) },
  }
  const store = new PrismaTutorQualityFeedbackStore(prisma)

  await store.history({ learnerId: 9, answerPublicIds: ['22222222-2222-4222-8222-222222222222'] })
  await store.listPending({ reviewerId: 7, requestId: 'request-1', limit: 20 })
  await assert.rejects(store.getPending({ reviewerId: 7, requestId: 'request-1', feedbackRef: 'tutor-quality-feedback:22222222-2222-4222-8222-222222222222' }), { code: 'not_found' })
  await assert.rejects(store.review({
    reviewerId: 7, requestId: 'request-1', idempotencyKey: 'review-1', fingerprint: 'a'.repeat(64),
    feedbackRef: 'tutor-quality-feedback:22222222-2222-4222-8222-222222222222',
    revisionRef: 'tutor-quality-feedback-revision:33333333-3333-4333-8333-333333333333',
    decision: 'accepted', expectedStateVersion: 1,
  }), { code: 'invalid_state' })

  assert.equal(historyWhere.answerIdentity.availability, 'active')
  assert.equal(pendingWhere.answerIdentity.availability, 'active')
  assert.equal(detailWhere.answerIdentity.availability, 'active')
  assert.equal(reviewWhere.answerIdentity.availability, 'active')
  assert.equal(historyWhere.answerIdentity.deletedAt, null)
  assert.equal(pendingWhere.answerIdentity.deletedAt, null)
  assert.equal(detailWhere.answerIdentity.deletedAt, null)
  assert.equal(reviewWhere.answerIdentity.deletedAt, null)
})

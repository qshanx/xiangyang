import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaTutorQualityFeedbackStore } from '../src/learning-core/tutor-quality/adapters/prisma-tutor-quality-feedback-store'

test('saved feedback history selects the identity required by canonical validation', async () => {
  const stored: any = { id: 31, publicId: '11111111-1111-4111-8111-111111111111', rating: 'not_helpful', category: 'OTHER', reviewStatus: 'pending', stateVersion: 1, updatedAt: new Date(), answerIdentity: { publicId: 'answer-id' }, currentRevision: { publicId: 'revision-id', detail: null, correction: null } };
  const store = new PrismaTutorQualityFeedbackStore({ tutorResponseFeedback: {
    findMany: async ({ select }: any) => [Object.fromEntries(Object.keys(select).map(key => [key, stored[key]]))],
  } } as any);
  const history = await store.history({ learnerId: 9, answerPublicIds: ['answer-id'] });
  assert.equal(history.get('answer-id')?.rating, 'NOT_HELPFUL');
});

test('first feedback creates its revision before selecting the required currentRevision relation', async () => {
  const calls: string[] = []
  const db: any = {
    $transaction: async (work: any) => work(db),
    tutorAnswerIdentity: { updateMany: async () => ({ count: 1 }) },
    tutorResponseFeedbackSubmitReceipt: {
      findUnique: async () => null,
      create: async () => { calls.push('receipt'); return {} },
    },
    chatMessage: {
      findUnique: async () => ({ id: 22, sessionId: 7, role: 'assistant', content: '先通分。', attachments: [], sources: [], sequence: 2, session: { userId: 9 } }),
      findFirst: async () => ({ content: '怎么算分数加法？', attachments: [] }),
    },
    tutorResponseFeedback: {
      findUnique: async () => null,
      create: async (args: any) => {
        assert.equal(args.select.currentRevision, undefined, 'Prisma rejects the required relation before the first revision exists');
        calls.push('feedback');
        return { id: 31, publicId: '11111111-1111-4111-8111-111111111111', ...args.data, stateVersion: 1, currentRevisionVersion: 1, updatedAt: new Date() };
      },
    },
    tutorResponseFeedbackRevision: { create: async () => { calls.push('revision'); return { publicId: 'revision-1' } } },
  }
  const result = await new PrismaTutorQualityFeedbackStore(db).submit({
    learnerId: 9, answerIdentityId: 41, origin: 'v1', answerId: 22,
    rating: 'HELPFUL', category: null, detail: null, correction: null,
    idempotencyKey: 'first-feedback', fingerprint: 'a'.repeat(64),
  });
  assert.deepEqual(calls, ['feedback', 'revision', 'receipt']);
  assert.equal(result.rating, 'HELPFUL');
  assert.equal(result.revisionRef, 'tutor-quality-feedback-revision:revision-1');
});

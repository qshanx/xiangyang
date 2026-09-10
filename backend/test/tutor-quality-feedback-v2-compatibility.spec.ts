import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { TutorQualityFeedbackV2Compatibility } from '../src/learning-core/tutor-quality/adapters/tutor-quality-feedback-v2-compatibility'

const answerRef = 'tutor-answer:11111111-1111-4111-8111-111111111111'

test('V2 HELPFUL compatibility drops legacy negative-only fields before the canonical owner', async () => {
  let command: any = null
  const adapter = new TutorQualityFeedbackV2Compatibility({
    findV2: async () => ({ answerRef, identityVersion: 1 }),
  } as any, {
    submit: async (value: any) => {
      command = value
      return { feedbackRef: 'tutor-quality-feedback:22222222-2222-4222-8222-222222222222', answerRef, rating: 'HELPFUL', category: null, detail: null, correction: null, reviewStatus: 'NOT_REQUIRED', revisionRef: 'tutor-quality-feedback-revision:33333333-3333-4333-8333-333333333333', stateVersion: 1, updatedAt: '2026-08-30T00:00:00.000Z' }
    },
  } as any)
  await adapter.submit({
    type: 'submit_tutor_quality_feedback', actor: { actorId: 'student:9', role: 'student' },
    context: { requestId: 'r', idempotencyKey: 'k', correlationId: 'c', occurredAt: '2026-08-30T00:00:00.000Z' },
    messageRef: 'student-v2-message:22', rating: 'HELPFUL', category: 'OTHER', detail: 'legacy', correction: 'legacy',
  } as any)
  assert.deepEqual(command, {
    type: 'submit_tutor_quality_feedback', actor: { actorId: 'student:9', role: 'student' },
    context: { requestId: 'r', idempotencyKey: 'k', correlationId: 'c', occurredAt: '2026-08-30T00:00:00.000Z' },
    messageRef: 'student-v2-message:22', rating: 'HELPFUL', answerRef,
  })
})

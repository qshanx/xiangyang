import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HEADERS_METADATA } from '@nestjs/common/constants'
import type { LearningUnit, WrongQuestionBook } from '../src/learning-core/public/v1'
import { StudentWrongQuestionLifecycleController } from '../src/student/student-wrong-question-lifecycle.controller'

test('canonical correction validates the source fence then delegates grading to LearningUnit', async () => {
  const calls: unknown[] = []
  const book: WrongQuestionBook = { readLifecycle: async () => ({ wrongQuestionRef: 'wrong-question:9', questionRef: 'question:2', contentRefs: ['lesson:41', 'question:2'], knowledgePointRefs: ['knowledge-point:12'], status: 'pending', stateVersion: 1, sourceVersion: 'a'.repeat(64), errorOccurrenceCount: 1, lastOccurredAt: '2026-08-30T00:00:00.000Z', title: '题目', question: { type: 'single_choice', stem: '题目', options: [] }, action: 'submit_correction' }) }
  const learningUnit: Pick<LearningUnit, 'execute'> = { execute: async command => { calls.push(command); return { state: 'checking' } as any } }
  const controller = new StudentWrongQuestionLifecycleController(book, learningUnit as LearningUnit)
  await controller.correct('wrong-question:9', { schemaVersion: 1, answer: 'A', expectedSourceVersion: 'a'.repeat(64), expectedStateVersion: 1, roundRef: 'learning-round:7', expectedRoundStateVersion: 3 }, { user: { id: 8, activeRole: 'student' }, headers: { 'idempotency-key': 'key' } })
  assert.deepEqual(calls.map((call: any) => ({ type: call.type, roundRef: call.roundRef, expectedRoundVersion: call.expectedRoundVersion, answer: call.answer })), [{ type: 'submit_learning_round_correction', roundRef: 'learning-round:7', expectedRoundVersion: 3, answer: 'A' }])
  for (const method of ['read', 'correct'] as const) {
    assert.deepEqual(
      Reflect.getMetadata(HEADERS_METADATA, controller[method]),
      [{ name: 'Cache-Control', value: 'private, no-store' }],
    )
  }
})

test('canonical correction rejects a stale lifecycle state before invoking the sole LearningUnit writer', async () => {
  let calls = 0
  const book: WrongQuestionBook = { readLifecycle: async () => ({ wrongQuestionRef: 'wrong-question:9', questionRef: 'question:2', contentRefs: ['lesson:41', 'question:2'], knowledgePointRefs: ['knowledge-point:12'], status: 'pending', stateVersion: 2, sourceVersion: 'a'.repeat(64), errorOccurrenceCount: 2, lastOccurredAt: '2026-08-30T00:00:00.000Z', title: '题目', question: { type: 'single_choice', stem: '题目', options: [] }, action: 'submit_correction' }) }
  const learningUnit: Pick<LearningUnit, 'execute'> = { execute: async () => { calls += 1; return { state: 'checking' } as any } }
  const controller = new StudentWrongQuestionLifecycleController(book, learningUnit as LearningUnit)

  await assert.rejects(() => controller.correct('wrong-question:9', { schemaVersion: 1, answer: 'A', expectedSourceVersion: 'a'.repeat(64), expectedStateVersion: 1, roundRef: 'learning-round:7', expectedRoundStateVersion: 3 }, { user: { id: 8, activeRole: 'student' }, headers: { 'idempotency-key': 'key' } }))
  assert.equal(calls, 0)
})

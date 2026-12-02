import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HttpException } from '@nestjs/common'
import { HEADERS_METADATA } from '@nestjs/common/constants'
import { LearningCoreError, type LearningUnit, type WrongQuestionBook } from '../src/learning-core/public/v1'
import { StudentController } from '../src/student/student.controller'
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

test('canonical correction rejects a retired history projection before invoking the sole LearningUnit writer', async () => {
  let calls = 0
  const book: WrongQuestionBook = { readLifecycle: async () => ({ wrongQuestionRef: 'wrong-question:9', questionRef: 'question:2', contentRefs: ['lesson:41', 'question:2'], knowledgePointRefs: ['knowledge-point:12'], status: 'pending', stateVersion: 2, sourceVersion: 'a'.repeat(64), errorOccurrenceCount: 2, lastOccurredAt: '2026-08-30T00:00:00.000Z', title: '题目', question: { type: 'single_choice', stem: '题目', options: [] }, action: 'none' }) }
  const learningUnit: Pick<LearningUnit, 'execute'> = { execute: async () => { calls += 1; return { state: 'checking' } as any } }
  const controller = new StudentWrongQuestionLifecycleController(book, learningUnit as LearningUnit)

  await assert.rejects(() => controller.correct('wrong-question:9', { schemaVersion: 1, answer: 'A', expectedSourceVersion: 'a'.repeat(64), expectedStateVersion: 2, roundRef: 'learning-round:7', expectedRoundStateVersion: 3 }, { user: { id: 8, activeRole: 'student' }, headers: { 'idempotency-key': 'key' } }))
  assert.equal(calls, 0)
})

test('wrong-question review maps the owner’s resource denial to HTTP 404', async () => {
  const learningUnit = {
    execute: async () => { throw new LearningCoreError('not_found', '错题不存在或无权访问') },
  } as unknown as LearningUnit
  const controller = new StudentController({} as any, {} as any, {} as any, {} as any, learningUnit, {} as any)

  await assert.rejects(
    controller.reviewWrongQuestion(9, { answer: 'A' }, { user: { id: 8 }, headers: {} }),
    (error: unknown) => {
      assert.ok(error instanceof HttpException)
      assert.equal(error.getStatus(), 404)
      assert.deepEqual(error.getResponse(), { code: 'not_found', message: '错题不存在或无权访问' })
      return true
    },
  )
})

import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  completeWrongQuestionLifecycleCoordination,
  factsCommittedWrongQuestionLifecycleCoordination,
  lifecycleCommittedWrongQuestionLifecycleCoordination,
  nextWrongQuestionLifecycleCoordinationAction,
  prepareWrongQuestionLifecycleCoordination,
  replayWrongQuestionLifecycleCoordination,
  type WrongQuestionLifecycleCoordinationIntent,
} from '../src/learning-core/correction/implementation/wrong-question-lifecycle-coordination'
import { LearningCoreError } from '../src/learning-core/public/v1/errors'

const occurrence: WrongQuestionLifecycleCoordinationIntent = {
  kind: 'occurrence',
  learnerRef: 'student:8',
  questionRef: 'question:2',
  source: { type: 'practice', ref: 'assessment:41' },
  idempotencyKey: 'micro-assessment:41:submit',
  occurredAt: '2026-08-30T00:01:00.000Z',
}

test('wrong-question coordination advances only after facts bind the actual row', () => {
  const prepared = prepareWrongQuestionLifecycleCoordination(occurrence)
  assert.deepEqual(nextWrongQuestionLifecycleCoordinationAction(prepared), { type: 'commit_facts' })
  assert.equal('wrongQuestionRef' in prepared, false)

  const facts = factsCommittedWrongQuestionLifecycleCoordination(prepared, 'wrong-question:9')
  assert.deepEqual(nextWrongQuestionLifecycleCoordinationAction(facts), {
    type: 'commit_lifecycle', wrongQuestionRef: 'wrong-question:9',
  })

  const lifecycle = lifecycleCommittedWrongQuestionLifecycleCoordination(facts)
  assert.deepEqual(nextWrongQuestionLifecycleCoordinationAction(lifecycle), {
    type: 'complete', wrongQuestionRef: 'wrong-question:9',
  })

  const completed = completeWrongQuestionLifecycleCoordination(lifecycle)
  assert.deepEqual(nextWrongQuestionLifecycleCoordinationAction(completed), {
    type: 'none', wrongQuestionRef: 'wrong-question:9',
  })
})

test('wrong-question coordination replays the same business input and rejects a different one', () => {
  const prepared = prepareWrongQuestionLifecycleCoordination({
    kind: 'correction',
    learnerRef: 'student:8',
    questionRef: 'question:2',
    source: { type: 'wrong_question', ref: 'wrong-question:9' },
    correct: true,
    idempotencyKey: 'correction:9:submit',
    occurredAt: '2026-08-30T00:01:00.000Z',
  })
  assert.equal(prepared.intent.kind, 'correction')
  if (prepared.intent.kind !== 'correction') assert.fail('expected correction intent')
  const intent = prepared.intent
  assert.deepEqual(replayWrongQuestionLifecycleCoordination(prepared, intent), prepared)
  assert.throws(
    () => replayWrongQuestionLifecycleCoordination(prepared, { ...intent, correct: false }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'idempotency_conflict',
  )
})

test('wrong-question coordination rejects a forged pre-facts row ref and skipped phase', () => {
  const prepared = prepareWrongQuestionLifecycleCoordination(occurrence)
  assert.throws(
    () => nextWrongQuestionLifecycleCoordinationAction({ ...prepared, wrongQuestionRef: 'wrong-question:9' }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state',
  )
  assert.throws(
    () => lifecycleCommittedWrongQuestionLifecycleCoordination(prepared),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state',
  )
})

test('wrong-question coordination rejects un-fingerprinted answer and raw receipt fields', () => {
  assert.throws(
    () => prepareWrongQuestionLifecycleCoordination({ ...occurrence, answer: 'sensitive' } as any),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
  )
  assert.throws(
    () => prepareWrongQuestionLifecycleCoordination({
      ...occurrence,
      source: { ...occurrence.source, raw: 'sensitive' },
    } as any),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
  )
  const prepared = prepareWrongQuestionLifecycleCoordination(occurrence)
  assert.throws(
    () => nextWrongQuestionLifecycleCoordinationAction({ ...prepared, raw: 'sensitive' } as any),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state',
  )
})

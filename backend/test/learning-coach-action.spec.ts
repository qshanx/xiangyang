import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import {
  InMemoryLearningCoachActionStore,
  LearningCoachActionHandler,
} from '../src/learning-core/coach-action/implementation/learning-coach-action-handler'

const actor = { actorId: 'student:8', role: 'student' as const }

const context = (id: string, occurredAt = '2026-08-28T09:00:00.000Z') => ({
  requestId: `request-${id}`,
  correlationId: `correlation-${id}`,
  idempotencyKey: `idem-${id}`,
  occurredAt,
})

test('completed lesson reflection creates one durable action, and today-learning reminds only after three missed scheduled days', async () => {
  const store = new InMemoryLearningCoachActionStore([
    { roundRef: 'learning-round:12', learnerRef: 'student:8', state: 'completed', lessonRef: 'lesson:55' },
  ])
  const coach = new LearningCoachActionHandler(store)

  const created = await coach.submitReflection({
    actor,
    context: context('reflection'),
    roundRef: 'learning-round:12',
    answers: {
      learned: '我会先找公因式，再写成乘积。',
      uncertain: '负号要不要先提出还不确定。',
    },
  })

  assert.equal(created.reflection.status, 'completed')
  assert.equal(created.action.status, 'needs_execution')
  assert.equal(created.action.missedStreak, 0)

  const beforeReminder = await coach.readTodayAction({ learnerRef: 'student:8', occurredAt: '2026-08-30T09:00:00.000Z' })
  assert.equal(beforeReminder?.missedStreak, 2)
  assert.equal(beforeReminder?.reminder, null)

  const reminder = await coach.readTodayAction({ learnerRef: 'student:8', occurredAt: '2026-08-31T09:00:00.000Z' })
  assert.equal(reminder?.missedStreak, 3)
  assert.equal(reminder?.reminder, '需要执行行动计划')

  await coach.completeAction({
    actor,
    context: context('action-complete', '2026-08-31T10:00:00.000Z'),
    actionRef: created.action.actionRef,
  })
  assert.equal(await coach.readTodayAction({ learnerRef: 'student:8', occurredAt: '2026-08-31T10:01:00.000Z' }), null)
  assert.equal(store.executionRecords.length, 1)
})

test('a reflection cannot be attached to another learner or an unfinished learning round', async () => {
  const store = new InMemoryLearningCoachActionStore([
    { roundRef: 'learning-round:12', learnerRef: 'student:9', state: 'completed', lessonRef: 'lesson:55' },
    { roundRef: 'learning-round:13', learnerRef: 'student:8', state: 'active', lessonRef: 'lesson:55' },
  ])
  const coach = new LearningCoachActionHandler(store)

  await assert.rejects(
    () => coach.submitReflection({ actor, context: context('wrong-owner'), roundRef: 'learning-round:12', answers: { learned: 'a', uncertain: 'b' } }),
    { code: 'not_found' },
  )
  await assert.rejects(
    () => coach.submitReflection({ actor, context: context('unfinished'), roundRef: 'learning-round:13', answers: { learned: 'a', uncertain: 'b' } }),
    { code: 'invalid_state' },
  )
})

import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryTeacherTaskFollowUpEngine } from '../src/learning-core/teacher-task/follow-up/in-memory-teacher-task-follow-up-engine'
import { LearningCoreError } from '../src/learning-core/public/v1'

test('TEST-TEACHER-TASK-FOLLOW-UP-001: each target/knowledge point owns an optimistic three-step attempt, restart, dependency recovery, and aggregate effect', () => {
  const engine = new InMemoryTeacherTaskFollowUpEngine(() => new Date('2026-08-29T00:00:00.000Z'))
  engine.start({ targetRef: 'teacher-task-target:7', knowledgePointRefs: ['knowledge-point:11', 'knowledge-point:12'], completedAt: '2026-08-29T00:00:00.000Z' })

  const a1 = engine.advance({ type: 'assessment', targetRef: 'teacher-task-target:7', knowledgePointRef: 'knowledge-point:11', expectedStateVersion: 1, total: 3, correct: 3, occurredAt: '2026-08-29T00:01:00.000Z' })
  const a2 = engine.advance({ type: 'teachback', targetRef: a1.targetRef, knowledgePointRef: 'knowledge-point:11', expectedStateVersion: a1.stateVersion, passed: true, occurredAt: '2026-08-29T00:02:00.000Z' })
  assert.deepEqual(a2.retestWindow, { startsAt: '2026-09-01T00:02:00.000Z', endsAt: '2026-09-05T00:02:00.000Z' })
  assert.throws(() => engine.advance({ type: 'retest', targetRef: a2.targetRef, knowledgePointRef: 'knowledge-point:11', expectedStateVersion: a2.stateVersion, total: 3, correct: 3, occurredAt: '2026-08-31T00:02:00.000Z' }), (error: any) => error instanceof LearningCoreError && error.code === 'invalid_state')
  const effective = engine.advance({ type: 'retest', targetRef: a2.targetRef, knowledgePointRef: 'knowledge-point:11', expectedStateVersion: a2.stateVersion, total: 3, correct: 3, occurredAt: '2026-09-01T00:02:00.000Z' })
  assert.equal(effective.effect, 'verified_effective')
  assert.equal(effective.step, 'finished')

  const b1 = engine.advance({ type: 'assessment', targetRef: 'teacher-task-target:7', knowledgePointRef: 'knowledge-point:12', expectedStateVersion: 1, total: 3, correct: 2, occurredAt: '2026-08-29T00:01:00.000Z' })
  assert.equal(b1.effect, 'needs_reinforcement')
  assert.equal(engine.aggregate('teacher-task-target:7'), 'needs_reinforcement')
  const restarted = engine.advance({ type: 'restart', targetRef: b1.targetRef, knowledgePointRef: 'knowledge-point:12', expectedStateVersion: b1.stateVersion, occurredAt: '2026-08-29T00:03:00.000Z' })
  assert.equal(restarted.attemptNumber, 2)
  assert.notEqual(restarted.cycleRef, b1.cycleRef)
  const unavailable = engine.advance({ type: 'dependency_unavailable', targetRef: restarted.targetRef, knowledgePointRef: 'knowledge-point:12', expectedStateVersion: restarted.stateVersion, occurredAt: '2026-08-29T00:04:00.000Z' })
  assert.equal(unavailable.effect, 'temporarily_unavailable')
  const resumed = engine.advance({ type: 'dependency_resumed', targetRef: unavailable.targetRef, knowledgePointRef: 'knowledge-point:12', expectedStateVersion: unavailable.stateVersion, occurredAt: '2026-08-29T00:05:00.000Z' })
  assert.equal(resumed.effect, 'in_progress')
  assert.equal(resumed.attemptNumber, 2)
  const b2 = engine.advance({ type: 'assessment', targetRef: resumed.targetRef, knowledgePointRef: 'knowledge-point:12', expectedStateVersion: resumed.stateVersion, total: 3, correct: 3, occurredAt: '2026-08-29T00:06:00.000Z' })
  const b3 = engine.advance({ type: 'teachback', targetRef: b2.targetRef, knowledgePointRef: 'knowledge-point:12', expectedStateVersion: b2.stateVersion, passed: true, occurredAt: '2026-08-29T00:07:00.000Z' })
  const expired = engine.advance({ type: 'retest', targetRef: b3.targetRef, knowledgePointRef: 'knowledge-point:12', expectedStateVersion: b3.stateVersion, total: 3, correct: 3, occurredAt: '2026-09-06T00:07:00.001Z' })
  assert.equal(expired.effect, 'incomplete_follow_up')
  assert.equal(engine.aggregate('teacher-task-target:7'), 'incomplete_follow_up')
})

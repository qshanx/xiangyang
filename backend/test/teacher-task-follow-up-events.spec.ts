import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryTeacherTaskFollowUpEngine } from '../src/learning-core/teacher-task/follow-up/in-memory-teacher-task-follow-up-engine'
import { TeacherTaskFollowUpEventsBridge } from '../src/learning-core/teacher-task/follow-up/teacher-task-follow-up-events-bridge'

test('teacher target completion starts independent knowledge-point cycles once and transitions become safe lifecycle events', () => {
  const bridge = new TeacherTaskFollowUpEventsBridge(new InMemoryTeacherTaskFollowUpEngine())
  const completed = {
    eventId: 'target-completed:1', eventType: 'teacher-task-target.completed.v1' as const,
    aggregateRef: 'teacher-task-target:7', stateVersion: 1, correlationId: 'correlation-23', occurredAt: '2026-08-29T00:00:00.000Z',
    payload: {
      schemaVersion: 1 as const, teacherTaskTargetRef: 'teacher-task-target:7', dailyTaskRef: 'daily-task:9', publicationRef: 'teacher-task-publication:4',
      knowledgePointTargets: [
        { knowledgePointRef: 'knowledge-point:11', lessonRef: 'lesson:3', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', bindingVersion: 1, documentVersionRef: 'document-version:5:1', resolutionRef: 'teacher-task-scope-resolution:11111111-1111-4111-8111-111111111111', contentHash: 'a'.repeat(64) },
        { knowledgePointRef: 'knowledge-point:12', lessonRef: 'lesson:3', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', bindingVersion: 1, documentVersionRef: 'document-version:5:1', resolutionRef: 'teacher-task-scope-resolution:11111111-1111-4111-8111-111111111111', contentHash: 'a'.repeat(64) },
      ],
    },
  }
  const started = bridge.consume(completed)
  assert.equal(started.length, 2)
  assert.deepEqual(bridge.consume(completed), [])
  assert.equal(started[0]?.eventType, 'teacher-task-follow-up.lifecycle.v1')
  assert.deepEqual(started.map(event => event.payload.transition), ['attempt_started', 'attempt_started'])

  const transitioned = bridge.advance({ type: 'assessment', targetRef: 'teacher-task-target:7', knowledgePointRef: 'knowledge-point:11', expectedStateVersion: 1, total: 3, correct: 3, occurredAt: '2026-08-29T00:01:00.000Z' }, { correlationId: 'correlation-23' })
  assert.equal(transitioned.payload.transition, 'step_changed')
  assert.equal(transitioned.payload.step, 'awaiting_teachback')
  assert.doesNotMatch(JSON.stringify(transitioned), /答案|讲解|备注|Evidence/)
})

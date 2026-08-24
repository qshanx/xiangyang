import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryIntervention } from '../src/learning-core/adapters/in-memory/in-memory-intervention'
import type { Intervention } from '../src/learning-core/public/v1'

test('TEST-INTERVENTION-001: a future Module can complete and replay a task through Intervention v1', async () => {
  const intervention: Intervention = new InMemoryIntervention([{
    taskRef: 'daily-task:77',
    learnerRef: 'student:8',
    taskType: 'review',
  }])
  const command = {
    type: 'complete_task' as const,
    actor: { actorId: 'student:8', role: 'student' as const },
    context: {
      requestId: 'request-task-1',
      idempotencyKey: 'complete-task-1',
      correlationId: 'cycle-task-1',
      occurredAt: '2026-08-24T08:30:00.000Z',
    },
    taskRef: 'daily-task:77',
  }

  const first = await intervention.dispatch(command)
  const replay = await intervention.dispatch({
    ...command,
    context: {
      ...command.context,
      requestId: 'request-task-retry',
      idempotencyKey: 'complete-task-retry',
      occurredAt: '2026-08-24T08:31:00.000Z',
    },
  })

  assert.deepEqual(first, {
    taskRef: 'daily-task:77',
    learnerRef: 'student:8',
    correlationId: 'cycle-task-1',
    stateVersion: 1,
    status: 'completed',
    completedAt: '2026-08-24T08:30:00.000Z',
    evidenceRefs: ['learning-evidence:1'],
  })
  assert.deepEqual(replay, first)
})

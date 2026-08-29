import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { InMemoryIntervention } from '../src/learning-core/adapters/in-memory/in-memory-intervention'
import { InMemoryDeviceFocusPort } from '../src/learning-core/focus/adapters/in-memory/in-memory-device-focus-port'
import { FocusSessionHandler } from '../src/learning-core/focus/implementation/focus-session-handler'
import type { FocusTimeoutScheduler } from '../src/learning-core/focus/implementation/focus-session-ports'
import { FutureFocusSupervisor } from './focus-session-future-supervisor.fixture'

const actor = { actorId: 'student:1', role: 'student' as const }
const context = {
  requestId: 'request:focus',
  idempotencyKey: 'focus-start:1',
  correlationId: 'correlation:focus',
  occurredAt: '2026-08-29T08:00:00.000Z',
}

class ControlledScheduler implements FocusTimeoutScheduler {
  private readonly callbacks: Array<() => Promise<void>> = []

  schedule(_expiresAt: string, callback: () => Promise<void>): () => void {
    this.callbacks.push(callback)
    return () => undefined
  }

  async run(index: number): Promise<void> {
    await this.callbacks[index]!()
  }
}

test('future supervisor starts, observes and ends an authorized personal focus session through public contracts', async () => {
  const intervention = new InMemoryIntervention([{
    taskRef: 'daily-task:7', learnerRef: 'student:1', taskType: 'practice', scheduledFor: '2026-08-29T00:00:00.000Z',
  }])
  const focus = new FocusSessionHandler(intervention, new InMemoryDeviceFocusPort(), new ControlledScheduler(), () => new Date('2026-08-29T08:00:00.000Z'))
  const supervisor = new FutureFocusSupervisor(intervention, focus)

  const started = await supervisor.startAndObserve(actor, context, 'daily-task:7', { kind: 'personal' })
  assert.equal(started.status, 'active')
  assert.equal((await supervisor.startAndObserve(actor, context, 'daily-task:7', { kind: 'personal' })).replayed, true)
  await assert.rejects(
    () => focus.start({ type: 'start_focus_session', actor, context: { ...context, idempotencyKey: 'focus-start:2' }, taskRef: 'daily-task:7', device: { kind: 'personal' }, timeoutSeconds: 60 }),
    { code: 'invalid_state' },
  )
  const signal = await focus.recordSignal({ type: 'record_focus_signal', actor, context, focusSessionRef: started.focusSessionRef, signal: 'offline' })
  assert.equal(signal.signals.offlineCount, 1)
  assert.equal(signal.signals.source, 'personal_device')
  const ended = await focus.end({ type: 'end_focus_session', actor, context, focusSessionRef: started.focusSessionRef })
  assert.equal(ended.status, 'ended')
  assert.equal((await focus.end({ type: 'end_focus_session', actor, context, focusSessionRef: started.focusSessionRef })).replayed, true)
  assert.equal((await supervisor.observe(actor, context, started.focusSessionRef)).signals.offlineCount, 1)
  assert.equal((await intervention.progress({ view: 'learner_today_tasks', actor, context })).tasks[0]?.status, 'pending')
  await assert.rejects(
    () => focus.start({ type: 'start_focus_session', actor, context: { ...context, idempotencyKey: 'focus-start:unknown-task' }, taskRef: 'daily-task:99', device: { kind: 'personal' }, timeoutSeconds: 60 }),
    { code: 'forbidden' },
  )
})

test('invalid context and signals fail before task or session ownership is accessed', async () => {
  const noOwnerCalls = {
    progress: async () => { throw new Error('task reader must not run') },
  } as any
  const focus = new FocusSessionHandler(noOwnerCalls, new InMemoryDeviceFocusPort(), new ControlledScheduler(), () => new Date('2026-08-29T08:00:00.000Z'))
  await assert.rejects(
    () => focus.start({ type: 'start_focus_session', actor, context: { ...context, idempotencyKey: '' }, taskRef: 'daily-task:7', device: { kind: 'personal' }, timeoutSeconds: 60 }),
    { code: 'invalid_command' },
  )
  await assert.rejects(
    () => focus.recordSignal({ type: 'record_focus_signal', actor, context, focusSessionRef: 'focus-session:not-a-number', signal: 'offline' } as any),
    { code: 'invalid_command' },
  )
  await assert.rejects(
    () => focus.recordSignal({ type: 'record_focus_signal', actor, context, focusSessionRef: 'focus-session:1', signal: 'unknown' } as any),
    { code: 'invalid_command' },
  )
})

test('managed device uses a TTL lease and retries a failed release after timeout', async () => {
  const intervention = new InMemoryIntervention([{
    taskRef: 'daily-task:8', learnerRef: 'student:1', taskType: 'practice', scheduledFor: '2026-08-29T00:00:00.000Z',
  }])
  const device = new InMemoryDeviceFocusPort()
  const scheduler = new ControlledScheduler()
  const focus = new FocusSessionHandler(intervention, device, scheduler, () => new Date('2100-08-29T08:00:00.000Z'))
  device.register('managed-device:ipad-1', 'student:1', true)

  const started = await focus.start({ type: 'start_focus_session', actor, context, taskRef: 'daily-task:8', device: { kind: 'managed', deviceRef: 'managed-device:ipad-1' }, timeoutSeconds: 60 })
  assert.equal(device.isLocked('managed-device:ipad-1'), true)
  device.failNextUnlock()
  await scheduler.run(0)
  assert.equal((await focus.read({ actor, context, focusSessionRef: started.focusSessionRef })).status, 'timed_out')
  assert.equal((await focus.read({ actor, context, focusSessionRef: started.focusSessionRef })).deviceRelease, 'retrying')
  await scheduler.run(1)
  assert.equal((await focus.read({ actor, context, focusSessionRef: started.focusSessionRef })).deviceRelease, 'released')
  assert.equal(device.isLocked('managed-device:ipad-1'), false)
  await assert.rejects(
    () => focus.start({ type: 'start_focus_session', actor, context: { ...context, idempotencyKey: 'focus-start:unknown-device' }, taskRef: 'daily-task:8', device: { kind: 'managed', deviceRef: 'managed-device:unknown' }, timeoutSeconds: 60 }),
    { code: 'forbidden' },
  )
})

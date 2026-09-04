import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentLearningCoachActionController } from '../src/student/student-learning-coach-action.controller'

function request(headers: Record<string, string> = {}) {
  return { user: { id: 8, roles: ['student'] }, headers }
}

test('coach action HTTP routes bind only the current student, opaque round/action refs and command context', async () => {
  const calls: any[] = []
  const controller = new StudentLearningCoachActionController({
    async submitReflection(command: any) { calls.push(command); return { reflection: { status: 'completed' }, action: { actionRef: 'action-card:12' } } },
    async completeAction(command: any) { calls.push(command); return { ...command, status: 'completed' } },
  } as any)

  await controller.submitReflection(12, { learned: '我会提取公因式', uncertain: '负号' }, request({ 'idempotency-key': 'reflection-key' }))
  assert.equal(calls[0].roundRef, 'learning-round:12')
  assert.deepEqual(calls[0].actor, { actorId: 'student:8', role: 'student' })
  assert.equal(calls[0].answers.learned, '我会提取公因式')
  assert.equal(calls[0].context.idempotencyKey, 'reflection-key')

  await controller.completeAction(12, request({ 'idempotency-key': 'action-key' }))
  assert.equal(calls[1].actionRef, 'action-card:12')
  assert.equal(calls[1].context.idempotencyKey, 'action-key')
})

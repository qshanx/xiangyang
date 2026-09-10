import { HttpException } from '@nestjs/common'
import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { InterventionHandler } from '../src/learning-core/implementation/intervention-handler'
import { TeacherTaskV2Controller } from '../src/teacher/teacher-task-v2.controller'
import { requireTeacherInterventionV2Mode } from '../src/learning-core/teacher-task/implementation/teacher-intervention-v2-mode'

test('teacher task v2 cancel fails closed through the HTTP adapter while the rollout mode is off', async () => {
  const previous = process.env.TEACHER_INTERVENTION_V2_MODE
  process.env.TEACHER_INTERVENTION_V2_MODE = 'off'
  try {
    const intervention = new InterventionHandler({
      complete: async () => ({
        stateVersion: 1,
        completedAt: '2026-08-29T00:00:00.000Z',
        taskType: 'daily',
        evidenceRefs: [],
        correlationId: 'unused',
      }),
    })
    const controller = new TeacherTaskV2Controller(intervention)
    await assert.rejects(
      () => controller.cancel(9, { reason: '课堂安排调整' }, {
        user: { id: 7, activeRole: 'teacher' },
        headers: { 'idempotency-key': 'cancel-9' },
      }),
      (error: unknown) => error instanceof HttpException
        && error.getStatus() === 404
        && (error.getResponse() as any).code === 'feature_disabled',
    )
  } finally {
    if (previous === undefined) delete process.env.TEACHER_INTERVENTION_V2_MODE
    else process.env.TEACHER_INTERVENTION_V2_MODE = previous
  }
})

test('teacher v2 HTTP maps recovery and private-note routes to their narrow Intervention commands', async () => {
  const calls: any[] = []
  const controller = new TeacherTaskV2Controller({
    progress: async (query: any) => { calls.push(query); return query },
    dispatch: async (command: any) => { calls.push(command); return command },
  } as any)
  const req = { user: { id: 7, activeRole: 'teacher' }, headers: { 'idempotency-key': 'note-1', 'x-request-id': 'request-1' } }
  await controller.recovery(41, req)
  await controller.note(41, { message: '仅教师可见', learnerId: 11 }, req)
  assert.deepEqual(calls.map(call => [call.view || call.type, call.publicationRef, call.learnerRef]), [
    ['teacher_task_recovery', 'teacher-task-publication:41', undefined],
    ['add_teacher_task_private_note', 'teacher-task-publication:41', 'student:11'],
  ])
})

test('teacher task v2 shadow mode allows only normalized actor refs in its dedicated allowlist', () => {
  const previousMode = process.env.TEACHER_INTERVENTION_V2_MODE
  const previousAllowlist = process.env.TEACHER_INTERVENTION_V2_SHADOW_ALLOWLIST
  try {
    process.env.TEACHER_INTERVENTION_V2_MODE = 'shadow'
    process.env.TEACHER_INTERVENTION_V2_SHADOW_ALLOWLIST = ' teacher:7,student:8 '
    assert.equal(requireTeacherInterventionV2Mode('teacher:7'), 'shadow')
    assert.equal(requireTeacherInterventionV2Mode('student:8'), 'shadow')
    assert.throws(() => requireTeacherInterventionV2Mode('teacher:70'), (error: any) => error?.code === 'feature_disabled')
    process.env.TEACHER_INTERVENTION_V2_MODE = 'enabled'
    assert.equal(requireTeacherInterventionV2Mode('teacher:70'), 'enabled')
  } finally {
    if (previousMode === undefined) delete process.env.TEACHER_INTERVENTION_V2_MODE
    else process.env.TEACHER_INTERVENTION_V2_MODE = previousMode
    if (previousAllowlist === undefined) delete process.env.TEACHER_INTERVENTION_V2_SHADOW_ALLOWLIST
    else process.env.TEACHER_INTERVENTION_V2_SHADOW_ALLOWLIST = previousAllowlist
  }
})

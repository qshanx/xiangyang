import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HttpException } from '@nestjs/common'
import { LearningCoreError } from '../src/learning-core/public/v1'
import { StudentController } from '../src/student/student.controller'

test('daily task completion dispatches one reusable Intervention command', async () => {
  const commands: any[] = []
  const service: any = {
    completeDailyTask: async () => assert.fail('Controller must not own task completion'),
  }
  const intervention = {
    dispatch: async (command: any) => {
      commands.push(command)
      return {
        taskRef: 'daily-task:77',
        learnerRef: 'student:8',
        correlationId: 'cycle-task-1',
        stateVersion: 1,
        status: 'completed',
        completedAt: '2026-08-24T08:30:00.000Z',
        evidenceRefs: ['learning-evidence:91'],
      }
    },
  }
  const controller = new (StudentController as any)(
    service,
    {} as any,
    {} as any,
    {} as any,
    intervention,
  ) as StudentController

  const result = await controller.completeDailyTask(77, {
    user: { id: 8 },
    headers: {
      'x-request-id': 'request-task-1',
      'idempotency-key': 'complete-task-1',
      'x-correlation-id': 'cycle-task-1',
    },
  })

  assert.deepEqual(commands, [{
    type: 'complete_task',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-task-1',
      idempotencyKey: 'complete-task-1',
      correlationId: 'cycle-task-1',
      occurredAt: commands[0].context.occurredAt,
    },
    taskRef: 'daily-task:77',
  }])
  assert.deepEqual(result, {
    message: '任务已完成',
    taskId: 77,
    completedAt: '2026-08-24T08:30:00.000Z',
  })
})

test('daily task completion keeps stable Learning Core errors at the HTTP adapter', async () => {
  const intervention = {
    dispatch: async () => {
      throw new LearningCoreError('not_found', '学习任务不存在')
    },
  }
  const controller = new (StudentController as any)(
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    intervention,
  ) as StudentController

  await assert.rejects(
    () => controller.completeDailyTask(77, { user: { id: 8 }, headers: {} }),
    (error: unknown) => {
      if (!(error instanceof HttpException)) return false
      assert.equal(error.getStatus(), 404)
      assert.deepEqual(error.getResponse(), {
        code: 'not_found',
        message: '学习任务不存在',
      })
      return true
    },
  )
})

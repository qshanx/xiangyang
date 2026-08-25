import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HttpException } from '@nestjs/common'
import { LearningCoreError } from '../src/learning-core/public/v1'
import { StudentController } from '../src/student/student.controller'

test('daily task list reads the reusable Intervention progress instead of StudentService', async () => {
  const progressQueries: any[] = []
  const controller = new (StudentController as any)(
    { getDailyTasks: async () => assert.fail('Controller must not read daily task tables') },
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {
      progress: async (query: any) => {
        progressQueries.push(query)
        return {
          view: 'learner_today_tasks',
          learnerRef: 'student:8',
          tasks: [{
            taskRef: 'daily-task:77',
            taskType: 'lesson',
            title: '阅读分数除法',
            description: '完成例题讲解',
            status: 'pending',
            scheduledFor: '2026-08-25T00:00:00.000Z',
          }],
        }
      },
    },
  ) as StudentController

  const result = await controller.getDailyTasks({
    user: { id: 8 },
    headers: {
      'x-request-id': 'request-tasks-1',
      'x-correlation-id': 'cycle-tasks-1',
    },
  })

  assert.deepEqual(progressQueries, [{
    view: 'learner_today_tasks',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-tasks-1',
      correlationId: 'cycle-tasks-1',
      occurredAt: progressQueries[0].context.occurredAt,
    },
  }])
  assert.deepEqual(result, [{
    id: 77,
    taskType: 'lesson',
    title: '阅读分数除法',
    description: '完成例题讲解',
    status: 'pending',
    taskDate: '2026-08-25T00:00:00.000Z',
  }])
})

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

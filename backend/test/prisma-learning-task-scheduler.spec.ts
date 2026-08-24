import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaLearningTaskScheduler } from '../src/learning-core/adapters/prisma/prisma-learning-task-scheduler'

test('initial mastery schedules a system-created spaced retest task', async () => {
  let upsertArgs: any
  const store: any = {
    chapter: {
      findUnique: async () => ({ id: 41, title: '代入消元法' }),
    },
    studyTasksDaily: {
      upsert: async (args: any) => {
        upsertArgs = args
        return { id: 77, taskDate: args.create.taskDate }
      },
    },
  }
  const scheduler = new PrismaLearningTaskScheduler(store)

  const result = await scheduler.schedule({
    learnerRef: 'student:8',
    unitRef: 'lesson:41',
    type: 'spaced_retest',
    dueAt: '2026-08-27T09:00:00.000Z',
  })

  assert.equal(result.taskRef, 'daily-task:77')
  assert.equal(result.dueAt, '2026-08-27T00:00:00.000Z')
  assert.deepEqual(upsertArgs.where, {
    userId_taskDate_sourceType_sourceId: {
      userId: 8,
      taskDate: new Date('2026-08-27T00:00:00.000Z'),
      sourceType: 'auto_generate',
      sourceId: 41,
    },
  })
  assert.equal(upsertArgs.create.title, '复测：代入消元法')
  assert.equal(upsertArgs.create.taskType, 'review')
})

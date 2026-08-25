import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaLearnerTodayTaskReader } from '../src/learning-core/adapters/prisma/prisma-learner-today-task-reader'

test('the Prisma task reader scopes today tasks to one learner and returns stable public refs', async () => {
  const queries: any[] = []
  const reader = new PrismaLearnerTodayTaskReader({
    studyTasksDaily: {
      findMany: async (query: any) => {
        queries.push(query)
        return [{
          id: 77,
          taskType: 'lesson',
          title: '阅读分数除法',
          description: '完成例题讲解',
          status: 'pending',
          taskDate: new Date('2026-08-25T00:00:00.000Z'),
          sourceType: null,
          sourceId: null,
        }]
      },
    },
  } as any)

  const tasks = await reader.listToday({
    learnerRef: 'student:8',
    scheduledFor: '2026-08-25T00:00:00.000Z',
  })

  assert.deepEqual(queries, [{
    where: {
      userId: 8,
      taskDate: {
        gte: new Date('2026-08-25T00:00:00.000Z'),
        lt: new Date('2026-08-26T00:00:00.000Z'),
      },
    },
    orderBy: [{ status: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      taskType: true,
      title: true,
      description: true,
      status: true,
      taskDate: true,
      sourceType: true,
      sourceId: true,
    },
  }])
  assert.deepEqual(tasks, [{
    taskRef: 'daily-task:77',
    taskType: 'lesson',
    title: '阅读分数除法',
    description: '完成例题讲解',
    status: 'pending',
    scheduledFor: '2026-08-25T00:00:00.000Z',
  }])
})

test('teacher-assigned tasks retain their trusted publication correlation and textbook scope', async () => {
  const reader = new PrismaLearnerTodayTaskReader({
    studyTasksDaily: {
      findMany: async () => [{
        id: 78,
        taskType: 'practice',
        title: '完成第一章练习',
        description: null,
        status: 'pending',
        taskDate: new Date('2026-08-25T00:00:00.000Z'),
        sourceType: 'teacher_assignment',
        sourceId: 11,
      }],
    },
    teacherTaskPublication: {
      findMany: async () => [{
        id: 11,
        correlationId: 'cycle-teacher-11',
        contentScope: {
          documentRef: 'document:382',
          chapterRef: 'document-outline:101',
        },
      }],
    },
  } as any)

  assert.deepEqual(await reader.listToday({
    learnerRef: 'student:8',
    scheduledFor: '2026-08-25T00:00:00.000Z',
  }), [{
    taskRef: 'daily-task:78',
    taskType: 'practice',
    title: '完成第一章练习',
    description: null,
    status: 'pending',
    scheduledFor: '2026-08-25T00:00:00.000Z',
    correlationId: 'cycle-teacher-11',
    contentScope: {
      documentRef: 'document:382',
      chapterRef: 'document-outline:101',
    },
  }])
})

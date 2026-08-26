import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaTeacherTaskStore } from '../src/learning-core/teacher-task/adapters/prisma-teacher-task-store'

test('Prisma teacher task store returns only stable task and completed-evidence identities for a worklist', async () => {
  const calls: any[] = []
  const store = new PrismaTeacherTaskStore({
    $transaction: async () => { throw new Error('not_used') },
    teacherTaskPublication: {} as any,
    teacherTaskFeedback: {} as any,
    studyTasksDaily: {
      findMany: async (query: any) => {
        calls.push(query)
        return [
          { id: 77, userId: 8, sourceId: 11, status: 'completed' },
          { id: 78, userId: 10, sourceId: 11, status: 'pending' },
        ]
      },
    },
    learningEvidenceRecord: {
      findMany: async (query: any) => {
        calls.push(query)
        return [{ id: 201, sourceRef: 'daily-task:77' }]
      },
    },
  } as any, () => { throw new Error('not_used') })

  assert.deepEqual(await store.listTasks({ publicationIds: [11], learnerIds: [8, 10] }), [
    { taskRef: 'daily-task:77', learnerRef: 'student:8', publicationId: 11, status: 'completed' },
    { taskRef: 'daily-task:78', learnerRef: 'student:10', publicationId: 11, status: 'pending' },
  ])
  assert.deepEqual(await store.listTaskCompletionEvidence({ taskRefs: ['daily-task:77'] }), [
    { taskRef: 'daily-task:77', evidenceRef: 'learning-evidence:201' },
  ])
  assert.deepEqual(calls, [
    {
      where: {
        userId: { in: [8, 10] },
        sourceType: 'teacher_assignment',
        sourceId: { in: [11] },
      },
      select: { id: true, userId: true, sourceId: true, status: true },
    },
    {
      where: {
        behaviorType: 'task_completed',
        sourceType: 'task',
        sourceRef: { in: ['daily-task:77'] },
      },
      select: { id: true, sourceRef: true },
      orderBy: { id: 'asc' },
    },
  ])
})

import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaTaskLearningContextResolver } from '../src/learning-core/teacher-task/adapters/prisma-task-learning-context-resolver'

const guidance = {
  reason: '巩固第一章基础',
  estimatedMinutes: 20,
  completionCriteria: '独立完成并提交',
  nextStep: '完成后进入微测',
}

function createResolver(overrides: Record<string, unknown> = {}) {
  return new PrismaTaskLearningContextResolver({
    studyTasksDaily: {
      findFirst: async () => ({ id: 77, status: 'pending', sourceType: 'teacher_assignment', sourceId: 11 }),
    },
    teacherTaskPublication: {
      findUnique: async () => ({
        id: 11,
        correlationId: 'teacher-cycle-11',
        contentScope: { documentRef: 'document:382', chapterRef: 'document-outline:101' },
        guidance,
      }),
    },
    knowledgeDocument: {
      findUnique: async () => ({ id: 382, knowledgeBaseId: 6 }),
    },
    ...overrides,
  } as any)
}

test('teacher task context is scoped to the assigned student and recovers its publication cycle', async () => {
  const calls: any[] = []
  const resolver = createResolver({
    studyTasksDaily: {
      findFirst: async (query: any) => {
        calls.push(query)
        return { id: 77, status: 'pending', sourceType: 'teacher_assignment', sourceId: 11 }
      },
    },
  })

  assert.deepEqual(await resolver.resolve({ actor: { actorId: 'student:8', role: 'student' }, taskRef: 'daily-task:77' }), {
    correlationId: 'teacher-cycle-11',
    causationId: 'teacher-task-publication:11',
    contentScope: { documentRef: 'document:382', chapterRef: 'document-outline:101' },
    knowledgeBaseRef: 'knowledge-base:6',
  })
  assert.deepEqual(calls, [{
    where: { id: 77, userId: 8 },
    select: { id: true, status: true, sourceType: true, sourceId: true },
  }])
})

test('task learning fails closed for a task outside the learner or without a teacher publication', async () => {
  const missing = createResolver({ studyTasksDaily: { findFirst: async () => null } })
  await assert.rejects(
    () => missing.resolve({ actor: { actorId: 'student:8', role: 'student' }, taskRef: 'daily-task:77' }),
    (error: any) => error?.code === 'not_found',
  )

  const nonTeacher = createResolver({
    studyTasksDaily: {
      findFirst: async () => ({ id: 77, status: 'pending', sourceType: 'practice', sourceId: 11 }),
    },
  })
  await assert.rejects(
    () => nonTeacher.resolve({ actor: { actorId: 'student:8', role: 'student' }, taskRef: 'daily-task:77' }),
    (error: any) => error?.code === 'invalid_state',
  )
})

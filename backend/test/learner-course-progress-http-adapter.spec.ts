import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HttpException } from '@nestjs/common'
import type { LearnerCourseProgress } from '../src/learning-core/public/v1'
import { StudentCourseProgressController } from '../src/student/student-course-progress.controller'

test('the student course-progress HTTP Adapter preserves create and update JSON while ignoring client course identity', async () => {
  const commands: any[] = []
  let completion: 'created' | 'updated' = 'created'
  const progress = {
    complete: async (command: any) => {
      commands.push(command)
      return {
        learnerRef: 'student:8',
        courseRef: 'course:3',
        lessonRef: 'lesson:21',
        correlationId: command.context.correlationId,
        stateVersion: 1,
        status: 'completed' as const,
        completion,
        completedAt: command.context.occurredAt,
        durationMinutes: command.durationMinutes,
        progress: { completedLessons: 1, totalLessons: 2, percent: 50 },
        nextLessonRef: 'lesson:22',
        evidenceRefs: ['learning-evidence:1'],
      }
    },
  } as LearnerCourseProgress
  const controller = new StudentCourseProgressController(progress)
  const request = {
    user: { id: 8, roles: ['student'] },
    headers: {
      'x-request-id': 'request-21',
      'idempotency-key': 'complete-21',
      'x-correlation-id': 'cycle-21',
    },
  }

  const created = await controller.createStudyRecord(
    { courseId: 999, lessonId: 21, durationMinutes: 0 },
    request,
  )
  completion = 'updated'
  const updated = await controller.createStudyRecord(
    { courseId: 1, lessonId: 21, durationMinutes: 18 },
    {
      ...request,
      headers: {
        ...request.headers,
        'x-request-id': 'request-repeat-21',
        'idempotency-key': 'repeat-21',
      },
    },
  )

  assert.deepEqual(created, {
    message: '学习记录已保存',
    progress: { completedLessons: 1, totalLessons: 2, percent: 50 },
    nextLessonId: 22,
  })
  assert.deepEqual(updated, {
    message: '学习记录已更新',
    existing: true,
    progress: { completedLessons: 1, totalLessons: 2, percent: 50 },
    nextLessonId: 22,
  })
  assert.equal(commands.length, 2)
  assert.deepEqual({ ...commands[0], context: { ...commands[0].context, occurredAt: '<iso>' } }, {
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-21',
      idempotencyKey: 'complete-21',
      correlationId: 'cycle-21',
      occurredAt: '<iso>',
    },
    lessonRef: 'lesson:21',
    durationMinutes: 15,
  })
  assert.equal(new Date(commands[0].context.occurredAt).toISOString(), commands[0].context.occurredAt)
  assert.equal(commands[1].durationMinutes, 18)
  assert.equal('courseRef' in commands[0], false)
  assert.equal('courseId' in commands[0], false)
})

test('the student course-progress HTTP Adapter rejects non-students before calling core', async () => {
  let calls = 0
  const controller = new StudentCourseProgressController({
    complete: async () => {
      calls += 1
      throw new Error('must not call core')
    },
  } as LearnerCourseProgress)

  await assert.rejects(
    controller.createStudyRecord(
      { courseId: 3, lessonId: 21, durationMinutes: 12 },
      { user: { id: 8, roles: ['parent'] }, headers: {} },
    ),
    (error: unknown) => error instanceof HttpException && error.getStatus() === 403,
  )
  assert.equal(calls, 0)
})

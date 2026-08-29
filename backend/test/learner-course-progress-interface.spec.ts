import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearnerCourseProgress } from '../src/learning-core/progress/adapters/in-memory-learner-course-progress'
import { LearnerCourseProgressHandler } from '../src/learning-core/progress/implementation/learner-course-progress-handler'
import { LearningCoreError } from '../src/learning-core/public/v1'

test('a future Module completes one authorized lesson through stable references', async () => {
  const progress = new InMemoryLearnerCourseProgress({
    'student:8': [{
      courseRef: 'course:3',
      lessonRefs: ['lesson:21', 'lesson:22'],
      completedLessonRefs: [],
    }],
  })

  const outcome = await progress.complete({
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-complete-21',
      idempotencyKey: 'complete-21',
      correlationId: 'cycle-21',
      occurredAt: '2026-08-25T08:00:00.000Z',
    },
    lessonRef: 'lesson:21',
    durationMinutes: 12,
  })

  assert.match(outcome.lessonSourceVersion, /^[a-f0-9]{64}$/)
  assert.match(outcome.progressVersion, /^[a-f0-9]{64}$/)
  assert.deepEqual({
    ...outcome,
    lessonSourceVersion: '<version>',
    progressVersion: '<version>',
  }, {
    learnerRef: 'student:8',
    courseRef: 'course:3',
    lessonRef: 'lesson:21',
    correlationId: 'cycle-21',
    stateVersion: 1,
    status: 'completed',
    completion: 'created',
    completedAt: '2026-08-25T08:00:00.000Z',
    durationMinutes: 12,
    lessonSourceVersion: '<version>',
    progressVersion: '<version>',
    progress: { completedLessons: 1, totalLessons: 2, percent: 50 },
    nextLessonRef: 'lesson:22',
    evidenceRefs: ['learning-evidence:1'],
  })
})

test('lesson completion rejects invalid actors, references, duration and context before writing', async () => {
  let writes = 0
  const progress = new LearnerCourseProgressHandler({
    complete: async () => {
      writes += 1
      throw new Error('must not write')
    },
  })
  const valid = {
    actor: { actorId: 'student:8', role: 'student' as const },
    context: {
      requestId: 'request-complete-21',
      idempotencyKey: 'complete-21',
      correlationId: 'cycle-21',
      occurredAt: '2026-08-25T08:00:00.000Z',
    },
    lessonRef: 'lesson:21',
    durationMinutes: 12,
  }
  const invalidCommands = [
    { ...valid, actor: { actorId: 'parent:8', role: 'parent' as const } },
    { ...valid, actor: { actorId: 'student:9007199254740992', role: 'student' as const } },
    { ...valid, actor: { actorId: 'student:+8', role: 'student' as const } },
    { ...valid, lessonRef: 'lesson:not-a-number' },
    { ...valid, lessonRef: 'lesson:01' },
    { ...valid, lessonRef: 'lesson:1e1' },
    { ...valid, durationMinutes: 0 },
    { ...valid, context: { ...valid.context, occurredAt: '25/08/2026' } },
  ]

  for (const command of invalidCommands) {
    await assert.rejects(
      () => progress.complete(command),
      (error: unknown) => error instanceof LearningCoreError
        && (error.code === 'forbidden' || error.code === 'invalid_command'),
    )
  }
  assert.equal(writes, 0)
})

test('lesson completion fails closed when an internal processor returns impossible progress', async () => {
  const progress = new LearnerCourseProgressHandler({
    complete: async request => ({
      learnerRef: request.learnerRef,
      courseRef: 'course:3',
      lessonRef: request.lessonRef,
      correlationId: request.context.correlationId,
      stateVersion: 1,
      completion: 'created',
      completedAt: request.context.occurredAt,
      durationMinutes: request.durationMinutes ?? 15,
      lessonSourceVersion: 'a'.repeat(64),
      progressVersion: 'b'.repeat(64),
      completedLessons: 0,
      totalLessons: 0,
      evidenceRefs: ['learning-evidence:1'],
    }),
  })

  await assert.rejects(
    progress.complete({
      actor: { actorId: 'student:8', role: 'student' },
      context: {
        requestId: 'request-impossible-progress',
        idempotencyKey: 'impossible-progress',
        correlationId: 'cycle-impossible-progress',
        occurredAt: '2026-08-25T08:00:00.000Z',
      },
      lessonRef: 'lesson:21',
      durationMinutes: 12,
    }),
    (error: unknown) => error instanceof LearningCoreError
      && error.code === 'dependency_unavailable',
  )
})

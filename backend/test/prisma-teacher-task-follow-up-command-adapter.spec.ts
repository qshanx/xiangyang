import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaTeacherTaskFollowUpCommandAdapter } from '../src/learning-core/teacher-task/follow-up/prisma-teacher-task-follow-up-command-adapter'

test('follow-up command persists an assessed cycle, projection, job, receipt, and safe lifecycle event', async () => {
  const store = new FollowUpStore()
  const adapter = new PrismaTeacherTaskFollowUpCommandAdapter(store as any, {
    assessment: async () => ({ total: 3, correct: 3 }),
    teachback: async () => ({ passed: true }),
    retest: async () => ({ total: 3, correct: 3 }),
  })

  const result = await adapter.advance(command())

  assert.deepEqual(result, {
    knowledgePointRef: 'knowledge-point:9', attemptRef: 'teacher-task-attempt:7', cycleRef: 'teacher-task-follow-up-cycle:7',
    stateVersion: 2, step: 'awaiting_teachback', effect: 'in_progress', allowedCommands: ['submit_teacher_task_teachback'], retestWindow: null,
  })
  assert.equal(store.cycle.stateVersion, 2)
  assert.equal(store.projection.sourceStateVersion, 2)
  assert.equal(store.jobs.length, 1)
  assert.equal(store.receipts.length, 1)
  assert.equal(store.events[0].eventType, 'teacher-task-follow-up.lifecycle.v1')
  assert.equal(store.events[0].payload.transition, 'step_changed')
  assert.doesNotMatch(JSON.stringify(store.events[0]), /答案|讲解|Evidence/)
})

test('an unavailable assessment dependency records temporarily_unavailable instead of a student failure', async () => {
  const store = new FollowUpStore()
  const adapter = new PrismaTeacherTaskFollowUpCommandAdapter(store as any, {
    assessment: async () => { throw new Error('question service unavailable') },
    teachback: async () => ({ passed: true }),
    retest: async () => ({ total: 3, correct: 3 }),
  })

  const result = await adapter.advance(command())

  assert.equal(result.effect, 'temporarily_unavailable')
  assert.equal(result.step, 'awaiting_assessment')
  assert.equal(store.events[0].payload.transition, 'dependency_exhausted')
  assert.notEqual(store.projection.effect, 'needs_reinforcement')
})

function command() {
  return {
    type: 'submit_teacher_task_assessment' as const,
    actor: { actorId: 'student:8', role: 'student' as const }, targetRef: 'teacher-task-target:31', knowledgePointRef: 'knowledge-point:9', expectedStateVersion: 1,
    context: { requestId: 'request-23', idempotencyKey: 'follow-up-23', correlationId: 'publication-cycle-19', occurredAt: '2026-08-29T08:30:00.000Z' },
  }
}

class FollowUpStore {
  cycle = {
    id: 7, cycleRef: 'teacher-task-follow-up-cycle:7', teacherTaskTargetRef: 'teacher-task-target:31', knowledgePointRef: 'knowledge-point:9',
    attemptRef: 'teacher-task-attempt:7', attemptNumber: 1, lessonRef: 'lesson:3', bindingRef: 'course-content-binding:7', bindingVersion: 2,
    documentVersionRef: 'document-version:8:2', resolutionRef: 'teacher-task-scope-resolution:4', contentHash: 'a'.repeat(64),
    state: 'awaiting_assessment', stateVersion: 1, retestWindowStartsAt: null, retestWindowEndsAt: null,
  }
  projection = { id: 5, targetId: 31, knowledgePointRef: 'knowledge-point:9', sourceCycleRef: this.cycle.cycleRef, sourceAttemptRef: this.cycle.attemptRef, sourceAttemptNumber: 1, sourceStateVersion: 1, followUpStep: 'awaiting_assessment', effect: 'in_progress', safeErrorCode: null }
  events: any[] = []
  jobs: any[] = []
  receipts: any[] = []
  async $transaction<T>(work: (tx: this) => Promise<T>): Promise<T> { return work(this) }
  teacherTaskTarget = { findUnique: async () => ({ id: 31, targetRef: 'teacher-task-target:31' }) }
  teacherTaskFollowUpCycle = {
    findFirst: async () => ({ ...this.cycle }),
    updateMany: async ({ where, data }: any) => {
      if (where.id !== this.cycle.id || where.stateVersion !== this.cycle.stateVersion) return { count: 0 }
      this.cycle = { ...this.cycle, ...data }; return { count: 1 }
    },
    create: async ({ data }: any) => ({ id: 8, ...data }),
  }
  teacherTaskFollowUpProjection = {
    findUnique: async () => ({ ...this.projection }),
    update: async ({ data }: any) => { this.projection = { ...this.projection, ...data }; return this.projection },
  }
  teacherTaskFollowUpJob = { upsert: async ({ create }: any) => { this.jobs.push(create); return create } }
  teacherTaskFollowUpCommandReceipt = {
    findUnique: async () => null,
    create: async ({ data }: any) => { this.receipts.push(data); return data },
  }
  learningEventOutbox = { createMany: async ({ data }: any) => { this.events.push(...data); return { count: data.length } } }
}

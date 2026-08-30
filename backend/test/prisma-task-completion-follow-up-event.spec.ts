import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaTaskCompletionProcessor } from '../src/learning-core/adapters/prisma/prisma-task-completion-processor'
import { PrismaLearningRoundTaskSourceResolver } from '../src/learning-core/intervention/adapters/prisma/prisma-learning-round-task-source-resolver'

test('a V2 teacher-task completion appends one safe target-completed event in the evidence transaction', async () => {
  const harness = new CompletionHarness()
  const processor = new PrismaTaskCompletionProcessor(harness as any, harness.evidence as any, () => harness.evidence as any)
  const request = {
    learnerRef: 'student:8', taskRef: 'daily-task:77',
    context: { requestId: 'request-23', idempotencyKey: 'complete-23', correlationId: 'browser-23', occurredAt: '2026-08-29T08:30:00.000Z' },
  }

  await processor.complete(request)
  await processor.complete({ ...request, context: { ...request.context, requestId: 'retry-23' } })

  assert.equal(harness.events.length, 2)
  assert.deepEqual(harness.events[0], {
    eventId: 'teacher-task-target.completed.v1:teacher-task-target:31:1',
    eventType: 'teacher-task-target.completed.v1',
    aggregateRef: 'teacher-task-target:31', stateVersion: 1,
    correlationId: 'publication-cycle-19', causationId: 'teacher-task-publication:19',
    occurredAt: new Date('2026-08-29T08:30:00.000Z'),
    payload: {
      schemaVersion: 1, teacherTaskTargetRef: 'teacher-task-target:31', dailyTaskRef: 'daily-task:77', publicationRef: 'teacher-task-publication:19',
      knowledgePointTargets: [{
        knowledgePointRef: 'knowledge-point:9', lessonRef: 'lesson:3',
        bindingRef: 'course-content-binding:7', bindingVersion: 2,
        documentVersionRef: 'document-version:8:2', resolutionRef: 'teacher-task-scope-resolution:4', contentHash: 'a'.repeat(64),
      }],
    },
  })
  assert.equal(harness.eventRecordedAfterEvidence, true)
  assert.deepEqual(harness.events[1], {
    eventId: 'teaching-review-input.changed.v1:teacher-task-target:31:task_completed:1',
    eventType: 'teaching-review-input.changed.v1',
    aggregateRef: 'teacher-task-target:31', stateVersion: 1,
    correlationId: 'publication-cycle-19', causationId: 'teacher-task-publication:19',
    occurredAt: new Date('2026-08-29T08:30:00.000Z'),
    payload: {
      schemaVersion: 1,
      eventRef: 'teaching-review-input.changed.v1:teacher-task-target:31:task_completed:1',
      classRef: 'class:6', changedAt: '2026-08-29T08:30:00.000Z',
      changeKind: 'task_completed', affectedAt: ['2026-08-29T08:30:00.000Z'],
    },
  })
})

test('a teacher-task target without knowledge points still emits a safe class-review input event', async () => {
  const harness = new CompletionHarness()
  harness.knowledgeTargets = []
  const processor = new PrismaTaskCompletionProcessor(harness as any, harness.evidence as any, () => harness.evidence as any)

  await processor.complete({
    learnerRef: 'student:8', taskRef: 'daily-task:77',
    context: { requestId: 'request-no-kp', idempotencyKey: 'complete-no-kp', correlationId: 'browser-23', occurredAt: '2026-08-29T08:30:00.000Z' },
  })

  assert.equal(harness.events.length, 1)
  assert.equal(harness.events[0].eventType, 'teaching-review-input.changed.v1')
})

test('a no-KP teacher task yields a sealed target and Intervention-owned durable confirmation receipt', async () => {
  let status = 'pending'
  const store = {
    studyTasksDaily: { findFirst: async () => ({ id: 77, userId: 8, sourceType: 'teacher_assignment', sourceId: 19, status, updatedAt: new Date('2026-08-29T08:30:00.000Z') }) },
    teacherTaskTarget: { findFirst: async () => ({
      targetRef: 'teacher-task-target:31', publicationId: 19, knowledgeTargets: [],
      publication: { classId: 6, stateVersion: 2, publicationStatus: 'published', cancelledAt: null },
    }) },
    learningEvidenceRecord: { findMany: async () => [{
      id: 1, behaviorType: 'task_completed', sourceRef: 'daily-task:77', contentRefs: [], knowledgePointRefs: [], result: { status: 'completed' },
      occurredAt: new Date('2026-08-29T08:31:00.000Z'), idempotencyKey: 'confirm-77', correlationId: 'corr-77', causationId: null,
    }] },
  }
  const resolver = new PrismaLearningRoundTaskSourceResolver(store as any, undefined, {
    complete: async () => { status = 'completed'; return { stateVersion: 1, completedAt: '2026-08-29T08:31:00.000Z', taskType: 'practice', evidenceRefs: ['learning-evidence:1'], correlationId: 'corr-77' } },
  })
  const source = await resolver.resolveTaskGoalSource({ actorRef: 'student:8', taskRef: 'daily-task:77', occurredAt: '2026-08-29T08:30:00.000Z' })
  assert.equal(source.sourceKind, 'teacher_task')
  if (source.sourceKind !== 'teacher_task') throw new Error('expected teacher task')
  assert.deepEqual({ sourceKind: source.sourceKind, targetKind: source.targetKind, completionPolicy: source.completionPolicy }, {
    sourceKind: 'teacher_task', targetKind: 'teacher_task', completionPolicy: 'student_confirmation',
  })
  if (source.targetKind !== 'teacher_task') throw new Error('expected no-KP target')
  const receipt = await resolver.completeTeacherTask!({
    actorRef: 'student:8', taskRef: 'daily-task:77', targetRef: source.targetRef, publicationRef: source.publicationRef,
    context: { requestId: 'request-77', idempotencyKey: 'confirm-77', correlationId: 'corr-77', occurredAt: '2026-08-29T08:31:00.000Z' },
  })
  assert.equal(receipt.effectRef, 'learning-evidence:1')
  assert.match(receipt.afterSourceRevision, /^[a-f0-9]{64}$/)
})

class CompletionHarness {
  task = { id: 77, userId: 8, taskType: 'practice', sourceType: 'teacher_assignment', sourceId: 19, status: 'pending', completedAt: null as Date | null }
  records: any[] = []
  events: any[] = []
  knowledgeTargets: any[] = [{
    knowledgePointRef: 'knowledge-point:9', lessonRef: 'lesson:3', bindingRef: 'course-content-binding:7', bindingVersion: 2,
    documentVersionRef: 'document-version:8:2', resolutionRef: 'teacher-task-scope-resolution:4', contentHash: 'a'.repeat(64),
  }]
  private inTransaction = false
  eventRecordedAfterEvidence = false
  evidence = {
    query: async (query: any) => ({ records: this.records.filter(row => (
      row.learnerRef === query.learnerRef
      && (!query.idempotencyKey || row.idempotencyKey === query.idempotencyKey)
      && (!query.sourceRef || row.source.ref === query.sourceRef)
    )).slice(0, query.limit) }),
    record: async (facts: any[]) => {
      assert.equal(this.inTransaction, true)
      this.records.push({ evidenceRef: 'learning-evidence:1', correlationId: 'publication-cycle-19', ...facts[0] })
      return { results: [{ status: 'recorded', evidenceRef: 'learning-evidence:1' }] }
    },
  }
  async $transaction<T>(work: (tx: this, raw: unknown) => Promise<T>): Promise<T> {
    this.inTransaction = true
    try { return await work(this, this) } finally { this.inTransaction = false }
  }
  studyTasksDaily = {
    findFirst: async () => ({ ...this.task }),
    updateMany: async ({ where, data }: any) => {
      if (this.task.status !== where.status || this.task.completedAt !== where.completedAt) return { count: 0 }
      this.task = { ...this.task, ...data }; return { count: 1 }
    },
  }
  teacherTaskPublication = { findUnique: async () => ({ id: 19, classId: 6, correlationId: 'publication-cycle-19', contentScope: null, guidance: {
    reason: '巩固', estimatedMinutes: 10, completionCriteria: '完成', nextStep: '复测',
  } }) }
  teacherTaskTarget = {
    findFirst: async () => ({ id: 31, publicationId: 19, learnerId: 8, dailyTaskId: 77, targetRef: 'teacher-task-target:31', knowledgeTargets: this.knowledgeTargets }),
  }
  learningEventOutbox = {
    createMany: async ({ data }: any) => {
      assert.equal(this.inTransaction, true)
      this.eventRecordedAfterEvidence = this.records.length === 1
      if (!this.events.some(event => event.eventId === data[0].eventId)) this.events.push(data[0])
      return { count: 1 }
    },
  }
}

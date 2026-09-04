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

test('Prisma teacher task store reads a bounded repeatable batch page with source fences', async () => {
  const createdAt = new Date('2026-08-29T07:00:00.000Z')
  const updatedAt = new Date('2026-08-29T09:00:00.000Z')
  const fence = {
    publicationCount: 2,
    targetCount: 2,
    followUpProjectionCount: 2,
    feedbackCount: 1,
    correctionRoundCount: 0,
    maxPublicationStateVersion: 3,
    updatedAt,
  }
  const store = new PrismaTeacherTaskStore({
    $transaction: async (callback: any) => callback({
      $queryRawUnsafe: async (query: string) => {
        if (query.includes('SELECT DISTINCT t."daily_task_id"')) return []
        if (query.includes('"publicationCount"')) return [fence]
        if (query.includes('"targetDenominator"')) return [{
          active: 1, needsAction: 1, ended: 0, targetDenominator: null, completeness: 'partial', updatedAt,
        }]
        return [{ id: 11 }, { id: 10 }]
      },
      teacherTaskPublication: {
        findMany: async () => [
          batchPublication(10, createdAt, updatedAt),
          batchPublication(11, createdAt, updatedAt),
        ],
      },
    }),
    teacherTaskPublication: {} as any,
    teacherTaskFeedback: {} as any,
    studyTasksDaily: {} as any,
    teacherTaskTarget: {} as any,
    learningEvidenceRecord: {} as any,
    user: {} as any,
    $queryRawUnsafe: async () => { throw new Error('not_used') },
  } as any, () => { throw new Error('not_used') })

  const page = await store.listBatchWorklistV2({ classId: 12, limit: 1 })
  assert.deepEqual(page.sourceFence, fence)
  assert.deepEqual(page.summary.batches, { active: 1, needsAction: 1, ended: 0 })
  assert.equal(page.summary.targetDenominator, null)
  assert.equal(page.summary.completeness, 'partial')
  assert.equal(page.summary.updatedAt, updatedAt)
  assert.deepEqual(page.summary.targets.pending, { denominator: null, values: { matching: 0, notMatching: 0 }, unknown: null, completeness: 'unavailable' })
  assert.equal(page.hasMore, true)
  assert.deepEqual(page.rows.map(row => row.id), [11])
  assert.equal(page.rows[0].updatedAt.toISOString(), updatedAt.toISOString())
})

test('Prisma teacher task store retains known summary lower bounds when a fixed-target card is partial', async () => {
  const createdAt = new Date('2026-08-29T07:00:00.000Z')
  const updatedAt = new Date('2026-08-29T09:00:00.000Z')
  const fence = {
    publicationCount: 1,
    targetCount: 3,
    followUpProjectionCount: 2,
    feedbackCount: 1,
    correctionRoundCount: 0,
    maxPublicationStateVersion: 3,
    updatedAt,
  }
  const store = new PrismaTeacherTaskStore({
    $transaction: async (callback: any) => callback({
      $queryRawUnsafe: async (query: string) => {
        if (query.includes('SELECT DISTINCT t."daily_task_id"')) return []
        if (query.includes('"publicationCount"')) return [fence]
        if (query.includes('"targetDenominator"')) return [{
          active: 0,
          needsAction: 1,
          ended: 0,
          targetDenominator: 3,
          pending: 2,
          followUpInProgress: 1,
          needsReinforcement: 0,
          incompleteFollowUp: 0,
          temporarilyUnavailable: 0,
          feedbackPending: 1,
          correctionPending: 1,
          projectionUnknown: 1,
          completeness: 'partial',
          updatedAt,
        }]
        return [{ id: 11 }]
      },
      teacherTaskPublication: {
        findMany: async () => [batchPublication(11, createdAt, updatedAt)],
      },
    }),
    teacherTaskPublication: {} as any,
    teacherTaskFeedback: {} as any,
    studyTasksDaily: {} as any,
    teacherTaskTarget: {} as any,
    learningEvidenceRecord: {} as any,
    user: {} as any,
    $queryRawUnsafe: async () => { throw new Error('not_used') },
  } as any, () => { throw new Error('not_used') })

  const { summary } = await store.listBatchWorklistV2({ classId: 12, limit: 1 })

  assert.equal(summary.targetDenominator, 3)
  assert.deepEqual(summary.targets.pending, {
    denominator: 3,
    values: { matching: 2, notMatching: 1 },
    unknown: 0,
    completeness: 'partial',
  })
  assert.deepEqual(summary.targets.followUpInProgress, {
    denominator: 3,
    values: { matching: 1, notMatching: 1 },
    unknown: 1,
    completeness: 'partial',
  })
  assert.deepEqual(summary.targets.feedbackPending, {
    denominator: 3,
    values: { matching: 1, notMatching: 2 },
    unknown: 0,
    completeness: 'partial',
  })
  assert.deepEqual(summary.targets.correctionPending, {
    denominator: 3,
    values: { matching: 1, notMatching: 2 },
    unknown: 0,
    completeness: 'partial',
  })
})

function batchPublication(id: number, createdAt: Date, updatedAt: Date) {
  return {
    id,
    teacherId: 4,
    classId: 12,
    title: '二元一次方程组复习',
    taskType: 'practice',
    guidance: { reason: '巩固', estimatedMinutes: 20, completionCriteria: '完成', nextStep: '订正' },
    scheduledFor: new Date('2026-08-29T08:00:00.000Z'),
    dueAt: null,
    correlationId: 'cycle-43',
    stateVersion: 3,
    createdAt,
    commandFingerprint: 'a'.repeat(64),
    publicationStatus: 'active',
    cancelledAt: null,
    publisherDisplayNameSnapshot: '王老师',
    targets: [{
      learnerId: 8,
      dailyTaskId: 77,
      dailyTask: { status: 'completed', updatedAt },
      knowledgeTargets: [{ knowledgePointRef: 'knowledge-point:9', knowledgePointDisplayNameSnapshot: '消元法' }],
      followUpProjections: [{ followUpStep: 'awaiting_teachback', effect: 'in_progress', updatedAt }],
    }],
    feedbacks: [{ dailyTaskId: 77, createdAt: updatedAt }],
  }
}


test('Prisma teacher task store marks only active teacher-task correction rounds as pending correction', async () => {
  const createdAt = new Date('2026-08-29T07:00:00.000Z')
  const correctionUpdatedAt = new Date('2026-08-29T10:00:00.000Z')
  const fence = { publicationCount: 1, targetCount: 3, followUpProjectionCount: 3, feedbackCount: 0, correctionRoundCount: 1, maxPublicationStateVersion: 1, updatedAt: correctionUpdatedAt }
  const publication = batchPublication(12, createdAt, createdAt)
  publication.targets = [
    { ...publication.targets[0], learnerId: 8, dailyTaskId: 101, dailyTask: { status: 'pending', updatedAt: createdAt } },
    { ...publication.targets[0], learnerId: 9, dailyTaskId: 102, dailyTask: { status: 'pending', updatedAt: createdAt } },
    { ...publication.targets[0], learnerId: 10, dailyTaskId: 103, dailyTask: { status: 'completed', updatedAt: createdAt } },
  ]
  const store = new PrismaTeacherTaskStore({
    $transaction: async (callback: any) => callback({
      $queryRawUnsafe: async (query: string) => {
        if (query.includes('SELECT DISTINCT t."daily_task_id"')) return [{ dailyTaskId: 102, updatedAt: correctionUpdatedAt }]
        if (query.includes('"publicationCount"')) return [fence]
        if (query.includes('"targetDenominator"')) return [{ active: 0, needsAction: 1, ended: 0, targetDenominator: 3, pending: 2, correctionPending: 1, followUpInProgress: 0, needsReinforcement: 0, incompleteFollowUp: 0, temporarilyUnavailable: 0, feedbackPending: 1, projectionUnknown: 0, completeness: 'complete', updatedAt: correctionUpdatedAt }]
        return [{ id: 12 }]
      },
      teacherTaskPublication: { findMany: async () => [publication] },
    }),
    teacherTaskPublication: {} as any, teacherTaskFeedback: {} as any, studyTasksDaily: {} as any, teacherTaskTarget: {} as any,
    learningEvidenceRecord: {} as any, user: {} as any, $queryRawUnsafe: async () => { throw new Error('not_used') },
  } as any, () => { throw new Error('not_used') })

  const page = await store.listBatchWorklistV2({ classId: 12, limit: 1 })
  assert.deepEqual(page.rows[0].targets.map(target => target.correctionPending), [false, true, false])
  assert.equal(page.rows[0].updatedAt.toISOString(), correctionUpdatedAt.toISOString())
  assert.deepEqual(page.summary.targets.correctionPending.values, { matching: 1, notMatching: 2 })
})

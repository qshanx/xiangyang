import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { InMemoryLearningAccessAudit } from '../src/learning-core/access/adapters/in-memory/in-memory-learning-access-audit'
import { InMemoryLearningAccessRelations } from '../src/learning-core/access/adapters/in-memory/in-memory-learning-access-relations'
import { PrismaLearningAccessRelations } from '../src/learning-core/access/adapters/prisma/prisma-learning-access-relations'
import { PrismaSystemTeachingReviewRosterEligibility } from '../src/learning-core/access/adapters/prisma/prisma-system-teaching-review-roster-eligibility'
import { TeachingReviewRosterCaptureHandler } from '../src/learning-core/access/implementation/teaching-review-roster-source'
import { InMemoryTeachingReviewSnapshotSource } from '../src/learning-core/intervention/adapters/in-memory/in-memory-teaching-review-snapshot-source'
import { PrismaTeachingReviewSnapshotSource } from '../src/learning-core/intervention/adapters/prisma/prisma-teaching-review-snapshot-source'
import { PeriodicSummaryClassTeachingReviewLearnerInputSource } from '../src/learning-core/periodic-summary/implementation/class-teaching-review-learner-input-source'

const context = { requestId: 'request:24', correlationId: 'correlation:24', occurredAt: '2026-08-29T00:00:00.000Z' }
const capturedRoster = (learnerRefs: Array<`student:${number}`>, classRef = 'class:9') => ({ classRef, learnerRefs, rosterRevision: 'a'.repeat(64), accessAuditRef: 'learning-access-audit:24' })

test('class review captures one authorized teacher roster with stable revision and matching audit', async () => {
  const audit = new InMemoryLearningAccessAudit()
  const capture = new TeachingReviewRosterCaptureHandler(new InMemoryLearningAccessRelations({
    actors: [{ actorRef: 'teacher:7', roles: ['teacher'], active: true }],
    learners: [
      { learnerRef: 'student:2', active: true },
      { learnerRef: 'student:3', active: true },
      { learnerRef: 'student:4', active: false },
    ],
    teachingClasses: [{ instructorRef: 'teacher:7', classRef: 'class:9', learnerCount: 2, assignmentRole: 'head_teacher' }],
    teachingAssignments: [
      { instructorRef: 'teacher:7', learnerRef: 'student:3', classRef: 'class:9', assignmentRole: 'head_teacher' },
      { instructorRef: 'teacher:7', learnerRef: 'student:2', classRef: 'class:9', assignmentRole: 'head_teacher' },
      { instructorRef: 'teacher:7', learnerRef: 'student:4', classRef: 'class:9', assignmentRole: 'head_teacher' },
    ],
  }), audit)

  const first = await capture.captureAuthorizedClassRoster({ actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:9', context })
  const second = await capture.captureAuthorizedClassRoster({ actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:9', context })

  assert.deepEqual(first.learnerRefs, ['student:2', 'student:3'])
  assert.equal(first.rosterRevision, second.rosterRevision)
  assert.match(first.rosterRevision, /^[a-f0-9]{64}$/)
  assert.equal(audit.entries().length, 2)
  assert.deepEqual(audit.entries()[0], {
    actorRef: 'teacher:7', actorRole: 'teacher', operation: 'capture_authorized_class_roster', capability: 'teacher_class_context.read', context,
    decision: 'allow', outcome: 'allowed', reasonCode: 'authorized', classRef: 'class:9', learnerRefs: ['student:2', 'student:3'], rosterRevision: first.rosterRevision,
  })
})

test('class review roster fails closed before exposing a non-head-teacher roster', async () => {
  const audit = new InMemoryLearningAccessAudit()
  const capture = new TeachingReviewRosterCaptureHandler({
    async captureAuthorizedClassRoster() {
      return { actorActive: true, actorRoles: ['teacher'], classActive: true, assignmentRole: null, learnerRefs: ['student:99'] }
    },
  }, audit)
  await assert.rejects(
    capture.captureAuthorizedClassRoster({ actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:9', context }),
    (error: any) => error?.code === 'forbidden',
  )
  assert.deepEqual(audit.entries()[0], {
    actorRef: 'teacher:7', actorRole: 'teacher', operation: 'capture_authorized_class_roster', capability: 'teacher_class_context.read', context,
    decision: 'deny', outcome: 'forbidden', reasonCode: 'not_head_teacher', classRef: 'class:9', learnerRefs: [],
  })
})

test('Prisma roster capture binds the requested teacher and class in one relation query', async () => {
  let received: any
  const relations = new PrismaLearningAccessRelations({
    classTeacher: {
      async findMany(input: unknown) {
        received = input
        return [{ classId: 9, role: 'head_teacher', teacher: { id: 7, status: 1 }, class: { students: [{ student: { id: 2 } }] } }]
      },
    },
  } as any)
  assert.deepEqual(await relations.captureAuthorizedClassRoster('teacher:7', 'class:9'), {
    actorActive: true, actorRoles: ['teacher'], classActive: true, assignmentRole: 'head_teacher', learnerRefs: ['student:2'],
  })
  assert.deepEqual(received.where, {
    teacherId: 7, classId: 9, role: 'head_teacher',
    teacher: { status: 1, roles: { some: { role: { name: 'teacher' } } } },
    class: { status: 1 },
  })
  assert.equal(received.select.class.select.students.orderBy.studentId, 'asc')
})

test('system class-review roster eligibility writes a payload-free receipt with no forged AuditLog user', async () => {
  const queries: any[] = []
  const receipts: any[] = []
  const source = new PrismaSystemTeachingReviewRosterEligibility({
    async $transaction(run: any) {
      return run({
        class: {
          async findUnique(input: any) {
            queries.push(input)
            return { id: 9, status: 1, teachers: [{ teacherId: 7 }], students: [{ studentId: 3 }, { studentId: 2 }] }
          },
        },
        systemClassRosterEligibilityReceipt: { async create(input: any) { receipts.push(input); return { id: 1 } } },
      })
    },
  } as any)
  const result = await source.revalidateSystemEligibleClassRoster({ classRef: 'class:9', context })
  assert.deepEqual(result.learnerRefs, ['student:2', 'student:3'])
  assert.deepEqual(result.authorizedHeadTeacherRefs, ['teacher:7'])
  assert.match(result.rosterRevision, /^[a-f0-9]{64}$/)
  assert.match(result.auditRef, /^system-roster-eligibility:/)
  assert.deepEqual(queries[0].where, { id: 9 })
  assert.deepEqual(queries[0].select.teachers.where, { role: 'head_teacher', teacher: { status: 1, roles: { some: { role: { name: 'teacher' } } } } })
  assert.deepEqual(queries[0].select.teachers.select, { teacherId: true })
  assert.deepEqual(queries[0].select.students.where, { status: 1, student: { status: 1, roles: { some: { role: { name: 'student' } } } } })
  assert.equal(receipts[0].data.actorRef, 'system:periodic-summary')
  assert.equal(receipts[0].data.decision, 'allow')
  assert.equal(JSON.stringify(receipts[0]).match(/learnerRefs|student:|teacher:/), null)
})

test('system class-review roster eligibility persists a denial before failing closed', async () => {
  const receipts: any[] = []
  const source = new PrismaSystemTeachingReviewRosterEligibility({
    async $transaction(run: any) {
      return run({
        class: { async findUnique() { return { id: 9, status: 1, teachers: [], students: [{ studentId: 2 }] } } },
        systemClassRosterEligibilityReceipt: { async create(input: any) { receipts.push(input); return { id: 2 } } },
      })
    },
  } as any)
  await assert.rejects(
    source.revalidateSystemEligibleClassRoster({ classRef: 'class:9', context }),
    (error: any) => error?.code === 'access_revoked',
  )
  assert.equal(receipts[0].data.decision, 'deny')
  assert.equal(receipts[0].data.reasonCode, 'no_active_head_teacher')
})

test('Intervention teaching-review snapshot returns only checked aggregate task facts', async () => {
  const query = {
    classRef: 'class:9', learnerRefs: ['student:2', 'student:3'] as Array<`student:${number}`>, rosterRevision: 'a'.repeat(64),
    localStart: '2026-08-01', localEnd: '2026-08-07', timezone: 'Asia/Shanghai',
    occurredFrom: '2026-08-01T00:00:00.000Z', occurredBefore: '2026-08-08T00:00:00.000Z',
  }
  const inMemory = new InMemoryTeachingReviewSnapshotSource([
    { learnerRef: 'student:2', teacherPublicationClassRef: 'class:9', localDate: '2026-08-02', timezone: 'Asia/Shanghai', status: 'completed' },
    { learnerRef: 'student:3', teacherPublicationClassRef: 'class:9', localDate: '2026-08-03', timezone: 'Asia/Shanghai', status: 'pending' },
    { learnerRef: 'student:2', teacherPublicationClassRef: 'class:8', localDate: '2026-08-03', timezone: 'Asia/Shanghai', status: 'completed' },
    { learnerRef: 'student:3', localDate: '2026-08-03', timezone: 'Asia/Shanghai', status: 'completed' },
    { learnerRef: 'student:99', teacherPublicationClassRef: 'class:9', localDate: '2026-08-03', timezone: 'Asia/Shanghai', status: 'completed' },
  ])
  const snapshot = await inMemory.read(query)
  assert.deepEqual(snapshot, {
    completedTaskCount: 1, pendingTaskCount: 1, skippedTaskCount: 0,
    cohortAtClose: { denominator: 0, completedEarly: 0, completedOnTime: 0, completedLateInPeriod: 0, pendingAtClose: 0, skipped: 0 },
    effectAtClose: { denominator: 0, notMeasurable: 0, pending: 0, inProgress: 0, needsReinforcement: 0, verifiedEffective: 0, incompleteFollowUp: 0, notApplicable: 0, temporarilyUnavailable: 0 },
    effectAtCloseByKnowledgePoint: [],
    snapshotVersion: snapshot.snapshotVersion,
  })
  assert.match(snapshot.snapshotVersion, /^[a-f0-9]{64}$/)
  assert.equal(JSON.stringify(snapshot).includes('student:'), false)

  let prismaQuery: any
  let cohortQuery: any
  const prisma = new PrismaTeachingReviewSnapshotSource({
    studyTasksDaily: {
      async groupBy(input: unknown) { prismaQuery = input; return [{ status: 'completed', _count: { _all: 2 } }, { status: 'skipped', _count: { _all: 1 } }] },
      async findMany(input: unknown) { cohortQuery = input; return [] },
    },
    teacherTaskKnowledgeTarget: { async findMany() { return [] } },
    learningEventOutbox: { async findMany() { return [] } },
  } as any)
  const prismaSnapshot = await prisma.read(query)
  assert.deepEqual(prismaSnapshot, {
    completedTaskCount: 2, pendingTaskCount: 0, skippedTaskCount: 1,
    cohortAtClose: { denominator: 0, completedEarly: 0, completedOnTime: 0, completedLateInPeriod: 0, pendingAtClose: 0, skipped: 0 },
    effectAtClose: { denominator: 0, notMeasurable: 0, pending: 0, inProgress: 0, needsReinforcement: 0, verifiedEffective: 0, incompleteFollowUp: 0, notApplicable: 0, temporarilyUnavailable: 0 },
    effectAtCloseByKnowledgePoint: [],
    snapshotVersion: prismaSnapshot.snapshotVersion,
  })
  assert.deepEqual(prismaQuery.where.teacherTaskTargets, { some: { publication: { classId: 9 } } })
  assert.deepEqual(cohortQuery.where.teacherTaskTargets.some.publication.OR, [
    { dueAt: { gte: new Date(query.occurredFrom), lt: new Date(query.occurredBefore) } },
    { dueAt: null, scheduledFor: { gte: new Date(query.occurredFrom), lt: new Date(query.occurredBefore) } },
  ])
  assert.deepEqual(cohortQuery.select, {
    status: true,
    completedAt: true,
    teacherTaskTargets: { where: { publication: { classId: 9 } }, select: { publication: { select: { dueAt: true, scheduledFor: true } } } },
  })
  await assert.rejects(
    prisma.read({ ...query, learnerRefs: ['student:2', 'student:2'] }),
    (error: any) => error?.code === 'invalid_command',
  )
})

test('Intervention effect distribution freezes the latest #23 attempt before period end', async () => {
  const snapshot = await new InMemoryTeachingReviewSnapshotSource([], [
    { learnerRef: 'student:2', teacherPublicationClassRef: 'class:9', knowledgePointRef: 'knowledge-point:1', displayNameSnapshot: '知识点1', createdAt: '2026-08-01T00:00:00.000Z' },
    { learnerRef: 'student:2', teacherPublicationClassRef: 'class:9', knowledgePointRef: 'knowledge-point:2', displayNameSnapshot: '知识点2', createdAt: '2026-08-01T00:00:00.000Z', lifecycle: [{ attemptNumber: 1, stateVersion: 1, occurredAt: '2026-08-02T00:00:00.000Z', effect: 'pending' }] },
    { learnerRef: 'student:2', teacherPublicationClassRef: 'class:9', knowledgePointRef: 'knowledge-point:3', displayNameSnapshot: '知识点3', createdAt: '2026-08-01T00:00:00.000Z', lifecycle: [{ attemptNumber: 1, stateVersion: 1, occurredAt: '2026-08-02T00:00:00.000Z', effect: 'in_progress' }] },
    { learnerRef: 'student:2', teacherPublicationClassRef: 'class:9', knowledgePointRef: 'knowledge-point:4', displayNameSnapshot: '知识点4', createdAt: '2026-08-01T00:00:00.000Z', lifecycle: [{ attemptNumber: 1, stateVersion: 2, occurredAt: '2026-08-03T00:00:00.000Z', effect: 'needs_reinforcement' }, { attemptNumber: 1, stateVersion: 3, occurredAt: '2026-08-08T00:00:00.000Z', effect: 'verified_effective' }] },
    { learnerRef: 'student:3', teacherPublicationClassRef: 'class:9', knowledgePointRef: 'knowledge-point:5', displayNameSnapshot: '知识点5', createdAt: '2026-08-01T00:00:00.000Z', lifecycle: [{ attemptNumber: 1, stateVersion: 2, occurredAt: '2026-08-03T00:00:00.000Z', effect: 'verified_effective' }] },
    { learnerRef: 'student:3', teacherPublicationClassRef: 'class:9', knowledgePointRef: 'knowledge-point:6', displayNameSnapshot: '知识点6', createdAt: '2026-08-01T00:00:00.000Z', lifecycle: [{ attemptNumber: 2, stateVersion: 3, occurredAt: '2026-08-03T00:00:00.000Z', effect: 'incomplete_follow_up' }] },
    { learnerRef: 'student:3', teacherPublicationClassRef: 'class:9', knowledgePointRef: 'knowledge-point:7', displayNameSnapshot: '知识点7', createdAt: '2026-08-01T00:00:00.000Z', baselineEffect: 'not_applicable', baselineUpdatedAt: '2026-08-03T00:00:00.000Z' },
    { learnerRef: 'student:3', teacherPublicationClassRef: 'class:9', knowledgePointRef: 'knowledge-point:8', displayNameSnapshot: '知识点8', createdAt: '2026-08-01T00:00:00.000Z', lifecycle: [{ attemptNumber: 1, stateVersion: 2, occurredAt: '2026-08-03T00:00:00.000Z', effect: 'temporarily_unavailable' }] },
    { learnerRef: 'student:3', teacherPublicationClassRef: 'class:9', knowledgePointRef: 'knowledge-point:9', displayNameSnapshot: '知识点9', createdAt: '2026-08-08T00:00:00.000Z', lifecycle: [{ attemptNumber: 1, stateVersion: 1, occurredAt: '2026-08-08T00:00:00.000Z', effect: 'verified_effective' }] },
  ]).read({
    classRef: 'class:9', learnerRefs: ['student:2', 'student:3'], rosterRevision: 'a'.repeat(64), localStart: '2026-08-01', localEnd: '2026-08-07', timezone: 'Asia/Shanghai',
    occurredFrom: '2026-08-01T00:00:00.000Z', occurredBefore: '2026-08-08T00:00:00.000Z',
  })

  assert.deepEqual(snapshot.effectAtClose, {
    denominator: 8, notMeasurable: 1, pending: 1, inProgress: 1, needsReinforcement: 1,
    verifiedEffective: 1, incompleteFollowUp: 1, notApplicable: 1, temporarilyUnavailable: 1,
  })
  assert.equal(snapshot.effectAtClose.needsReinforcement + snapshot.effectAtClose.incompleteFollowUp, 2)
  assert.equal(Object.values(snapshot.effectAtClose).slice(1).reduce((sum, count) => sum + count, 0), snapshot.effectAtClose.denominator)
})

test('Prisma Intervention Source reads only scoped #23 lifecycle facts before period end', async () => {
  let knowledgeQuery: any
  let lifecycleQuery: any
  const query = {
    classRef: 'class:9', learnerRefs: ['student:2'] as Array<`student:${number}`>, rosterRevision: 'a'.repeat(64), localStart: '2026-08-01', localEnd: '2026-08-07', timezone: 'Asia/Shanghai',
    occurredFrom: '2026-08-01T00:00:00.000Z', occurredBefore: '2026-08-08T00:00:00.000Z',
  }
  const snapshot = await new PrismaTeachingReviewSnapshotSource({
    studyTasksDaily: { async groupBy() { return [] }, async findMany() { return [] } },
    teacherTaskKnowledgeTarget: {
      async findMany(input: unknown) {
        knowledgeQuery = input
        return [{ knowledgePointRef: 'knowledge-point:7', knowledgePointDisplayNameSnapshot: '知识点7', createdAt: new Date('2026-08-01T00:00:00.000Z'), target: { targetRef: 'teacher-task-target:20', followUpProjections: [] } }]
      },
    },
    learningEventOutbox: {
      async findMany(input: unknown) {
        lifecycleQuery = input
        return [
          { eventId: 'teacher-task-follow-up-lifecycle:teacher-task-follow-up-cycle:4:2', aggregateRef: 'teacher-task-follow-up-cycle:4', stateVersion: 2, occurredAt: new Date('2026-08-03T00:00:00.000Z'), payload: { schemaVersion: 1, teacherTaskTargetRef: 'teacher-task-target:20', knowledgePointRef: 'knowledge-point:7', attemptRef: 'teacher-task-attempt:4', cycleRef: 'teacher-task-follow-up-cycle:4', attemptNumber: 1, stateVersion: 2, verdict: 'needs_reinforcement' } },
          { eventId: 'teacher-task-follow-up-lifecycle:teacher-task-follow-up-cycle:99:2', aggregateRef: 'teacher-task-follow-up-cycle:99', stateVersion: 2, occurredAt: new Date('2026-08-03T00:00:00.000Z'), payload: { schemaVersion: 1, teacherTaskTargetRef: 'teacher-task-target:99', knowledgePointRef: 'knowledge-point:7', attemptRef: 'teacher-task-attempt:99', cycleRef: 'teacher-task-follow-up-cycle:99', attemptNumber: 1, stateVersion: 2, verdict: 'verified_effective' } },
        ]
      },
    },
  } as any).read(query)

  assert.deepEqual(snapshot.effectAtClose, { denominator: 1, notMeasurable: 0, pending: 0, inProgress: 0, needsReinforcement: 1, verifiedEffective: 0, incompleteFollowUp: 0, notApplicable: 0, temporarilyUnavailable: 0 })
  assert.deepEqual(knowledgeQuery.where, { createdAt: { lt: new Date(query.occurredBefore) }, target: { learnerId: { in: [2] }, publication: { classId: 9 } } })
  assert.deepEqual(lifecycleQuery.where, {
    eventType: 'teacher-task-follow-up.lifecycle.v1',
    occurredAt: { lt: new Date(query.occurredBefore) },
    OR: [{ payload: { path: ['teacherTaskTargetRef'], equals: 'teacher-task-target:20' } }],
  })
  assert.equal(JSON.stringify(snapshot).includes('teacher-task-target:'), false)
})

test('Intervention task cohort freezes outcomes at the half-open period end', async () => {
  const snapshot = await new InMemoryTeachingReviewSnapshotSource([
    { learnerRef: 'student:2', teacherPublicationClassRef: 'class:9', localDate: '2026-08-02', timezone: 'Asia/Shanghai', status: 'completed', scheduledFor: '2026-08-02T00:00:00.000Z', completedAt: '2026-07-31T23:00:00.000Z' },
    { learnerRef: 'student:2', teacherPublicationClassRef: 'class:9', localDate: '2026-08-03', timezone: 'Asia/Shanghai', status: 'completed', dueAt: '2026-08-04T00:00:00.000Z', scheduledFor: '2026-08-02T00:00:00.000Z', completedAt: '2026-08-03T00:00:00.000Z' },
    { learnerRef: 'student:3', teacherPublicationClassRef: 'class:9', localDate: '2026-08-03', timezone: 'Asia/Shanghai', status: 'completed', scheduledFor: '2026-08-02T00:00:00.000Z', completedAt: '2026-08-04T00:00:00.000Z' },
    { learnerRef: 'student:3', teacherPublicationClassRef: 'class:9', localDate: '2026-08-04', timezone: 'Asia/Shanghai', status: 'pending', scheduledFor: '2026-08-04T00:00:00.000Z' },
    { learnerRef: 'student:3', teacherPublicationClassRef: 'class:9', localDate: '2026-08-04', timezone: 'Asia/Shanghai', status: 'completed', scheduledFor: '2026-08-04T00:00:00.000Z', completedAt: '2026-08-08T00:00:00.000Z' },
    { learnerRef: 'student:2', teacherPublicationClassRef: 'class:9', localDate: '2026-08-05', timezone: 'Asia/Shanghai', status: 'skipped', scheduledFor: '2026-08-05T00:00:00.000Z' },
    { learnerRef: 'student:2', teacherPublicationClassRef: 'class:9', localDate: '2026-08-07', timezone: 'Asia/Shanghai', status: 'completed', scheduledFor: '2026-08-08T00:00:00.000Z', completedAt: '2026-08-07T00:00:00.000Z' },
  ]).read({
    classRef: 'class:9', learnerRefs: ['student:2', 'student:3'], rosterRevision: 'a'.repeat(64), localStart: '2026-08-01', localEnd: '2026-08-07', timezone: 'Asia/Shanghai',
    occurredFrom: '2026-08-01T00:00:00.000Z', occurredBefore: '2026-08-08T00:00:00.000Z',
  })

  assert.deepEqual(snapshot.cohortAtClose, {
    denominator: 6, completedEarly: 1, completedOnTime: 1, completedLateInPeriod: 1, pendingAtClose: 2, skipped: 1,
  })
  assert.equal(
    snapshot.cohortAtClose.completedEarly + snapshot.cohortAtClose.completedOnTime + snapshot.cohortAtClose.completedLateInPeriod + snapshot.cohortAtClose.pendingAtClose + snapshot.cohortAtClose.skipped,
    snapshot.cohortAtClose.denominator,
  )
})

test('class review learner inputs bind the captured roster to stable per-learner evidence fences without exposing references', async () => {
  const calls: any[] = []
  const source = new PeriodicSummaryClassTeachingReviewLearnerInputSource({
    async querySnapshot(query: any) {
      calls.push(query)
      if (query.learnerRef === 'student:2' && !query.cursor) return {
        sourceVersion: 'evidence-stream:2:7', nextCursor: 'cursor:2', records: [{ evidenceRef: 'learning-evidence:20', learnerRef: 'student:2', behaviorType: 'lesson_completed', contentRefs: ['content:1'], knowledgePointRefs: ['knowledge-point:1'], occurredAt: '2026-08-02T00:00:00.000Z' }],
      } as any
      if (query.learnerRef === 'student:2') return {
        sourceVersion: 'evidence-stream:2:7', records: [{ evidenceRef: 'learning-evidence:21', learnerRef: 'student:2', behaviorType: 'practice_submitted', contentRefs: ['content:1'], knowledgePointRefs: ['knowledge-point:2'], occurredAt: '2026-08-03T00:00:00.000Z' }],
      } as any
      return { sourceVersion: 'evidence-stream:3:4', records: [] } as any
    },
  })

  const manifest = await source.capture({
    roster: capturedRoster(['student:2', 'student:3']),
    occurredFrom: '2026-08-01T00:00:00.000Z', occurredBefore: '2026-08-08T00:00:00.000Z',
  })

  assert.deepEqual(manifest, {
    schemaVersion: 1, rosterRevision: 'a'.repeat(64), sourceFenceVersion: manifest.sourceFenceVersion, inputSetHash: manifest.inputSetHash,
    learnerCount: 2, coveredLearnerCount: 1, insufficientDataCount: 1, activityCount: 2,
    behaviorCounts: { lesson_completed: 1, practice_submitted: 1 }, contentCoverageCount: 1, knowledgePointCoverageCount: 2,
  })
  assert.match(manifest.sourceFenceVersion, /^[a-f0-9]{64}$/)
  assert.match(manifest.inputSetHash, /^[a-f0-9]{64}$/)
  assert.deepEqual(calls[1], {
    learnerRef: 'student:2', occurredFrom: '2026-08-01T00:00:00.000Z', occurredBefore: '2026-08-08T00:00:00.000Z', throughSourceVersion: 'evidence-stream:2:7', cursor: 'cursor:2',
  })
  assert.equal(JSON.stringify(manifest).includes('student:'), false)
  assert.equal(JSON.stringify(manifest).includes('learning-evidence:'), false)
})

test('class review learner inputs fail closed when an evidence page changes its frozen source fence', async () => {
  const source = new PeriodicSummaryClassTeachingReviewLearnerInputSource({
    async querySnapshot(query: any) {
      return query.cursor
        ? { sourceVersion: 'evidence-stream:2:8', records: [] }
        : { sourceVersion: 'evidence-stream:2:7', nextCursor: 'cursor:2', records: [] }
    },
  })
  await assert.rejects(
    source.capture({ roster: capturedRoster(['student:2']), occurredFrom: '2026-08-01T00:00:00.000Z', occurredBefore: '2026-08-08T00:00:00.000Z' }),
    (error: any) => error?.code === 'dependency_unavailable',
  )
})

test('class review learner inputs reject cross-learner, cross-window, and looping Evidence pages', async () => {
  const invalid = async (record: any, nextCursor?: string) => {
    const source = new PeriodicSummaryClassTeachingReviewLearnerInputSource({
      async querySnapshot() { return { sourceVersion: 'evidence-stream:2:7', ...(nextCursor ? { nextCursor } : {}), records: record ? [record] : [] } as any },
    })
    await assert.rejects(
      source.capture({ roster: capturedRoster(['student:2']), occurredFrom: '2026-08-01T00:00:00.000Z', occurredBefore: '2026-08-08T00:00:00.000Z' }),
      (error: any) => error?.code === 'dependency_unavailable',
    )
  }
  await invalid({ evidenceRef: 'learning-evidence:20', learnerRef: 'student:3', behaviorType: 'lesson_completed', contentRefs: [], knowledgePointRefs: [], occurredAt: '2026-08-02T00:00:00.000Z' })
  await invalid({ evidenceRef: 'learning-evidence:20', learnerRef: 'student:2', behaviorType: 'lesson_completed', contentRefs: [], knowledgePointRefs: [], occurredAt: '2026-08-08T00:00:00.000Z' })
  await invalid(null, 'cursor:loop')
})

test('class review learner input hashes bind the capture class and half-open range, including an empty roster', async () => {
  const source = new PeriodicSummaryClassTeachingReviewLearnerInputSource({ async querySnapshot() { throw new Error('empty roster must not query evidence') } })
  const start = await source.capture({ roster: capturedRoster([]), occurredFrom: '2026-08-01T00:00:00.000Z', occurredBefore: '2026-08-08T00:00:00.000Z' })
  const shifted = await source.capture({ roster: capturedRoster([]), occurredFrom: '2026-08-08T00:00:00.000Z', occurredBefore: '2026-08-15T00:00:00.000Z' })
  const otherClass = await source.capture({ roster: capturedRoster([], 'class:10'), occurredFrom: '2026-08-01T00:00:00.000Z', occurredBefore: '2026-08-08T00:00:00.000Z' })
  assert.equal(start.learnerCount, 0)
  assert.equal(start.inputSetHash === shifted.inputSetHash, false)
  assert.equal(start.inputSetHash === otherClass.inputSetHash, false)
  assert.equal(start.sourceFenceVersion === shifted.sourceFenceVersion, true)
})

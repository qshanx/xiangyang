import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { InMemoryLearningAccessAudit } from '../src/learning-core/access/adapters/in-memory/in-memory-learning-access-audit'
import { InMemoryLearningAccessRelations } from '../src/learning-core/access/adapters/in-memory/in-memory-learning-access-relations'
import { PrismaLearningAccessRelations } from '../src/learning-core/access/adapters/prisma/prisma-learning-access-relations'
import { TeachingReviewRosterCaptureHandler } from '../src/learning-core/access/implementation/teaching-review-roster-source'
import { InMemoryTeachingReviewSnapshotSource } from '../src/learning-core/intervention/adapters/in-memory/in-memory-teaching-review-snapshot-source'
import { PrismaTeachingReviewSnapshotSource } from '../src/learning-core/intervention/adapters/prisma/prisma-teaching-review-snapshot-source'

const context = { requestId: 'request:24', correlationId: 'correlation:24', occurredAt: '2026-08-29T00:00:00.000Z' }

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

test('Intervention teaching-review snapshot returns only checked aggregate task facts', async () => {
  const query = {
    classRef: 'class:9', learnerRefs: ['student:2', 'student:3'] as Array<`student:${number}`>, rosterRevision: 'a'.repeat(64),
    localStart: '2026-08-01', localEnd: '2026-08-07', timezone: 'Asia/Shanghai',
  }
  const inMemory = new InMemoryTeachingReviewSnapshotSource([
    { learnerRef: 'student:2', teacherPublicationClassRef: 'class:9', localDate: '2026-08-02', timezone: 'Asia/Shanghai', status: 'completed' },
    { learnerRef: 'student:3', teacherPublicationClassRef: 'class:9', localDate: '2026-08-03', timezone: 'Asia/Shanghai', status: 'pending' },
    { learnerRef: 'student:2', teacherPublicationClassRef: 'class:8', localDate: '2026-08-03', timezone: 'Asia/Shanghai', status: 'completed' },
    { learnerRef: 'student:3', localDate: '2026-08-03', timezone: 'Asia/Shanghai', status: 'completed' },
    { learnerRef: 'student:99', teacherPublicationClassRef: 'class:9', localDate: '2026-08-03', timezone: 'Asia/Shanghai', status: 'completed' },
  ])
  const snapshot = await inMemory.read(query)
  assert.deepEqual(snapshot, { completedTaskCount: 1, pendingTaskCount: 1, skippedTaskCount: 0, snapshotVersion: snapshot.snapshotVersion })
  assert.match(snapshot.snapshotVersion, /^[a-f0-9]{64}$/)
  assert.equal(JSON.stringify(snapshot).includes('student:'), false)

  let prismaQuery: any
  const prisma = new PrismaTeachingReviewSnapshotSource({
    studyTasksDaily: {
      async groupBy(input: unknown) { prismaQuery = input; return [{ status: 'completed', _count: { _all: 2 } }, { status: 'skipped', _count: { _all: 1 } }] },
    },
  } as any)
  const prismaSnapshot = await prisma.read(query)
  assert.deepEqual(prismaSnapshot, {
    completedTaskCount: 2, pendingTaskCount: 0, skippedTaskCount: 1,
    snapshotVersion: prismaSnapshot.snapshotVersion,
  })
  assert.deepEqual(prismaQuery.where.teacherTaskTargets, { some: { publication: { classId: 9 } } })
  await assert.rejects(
    prisma.read({ ...query, learnerRefs: ['student:2', 'student:2'] }),
    (error: any) => error?.code === 'invalid_command',
  )
})

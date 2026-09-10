import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaLearningAccessAudit } from '../src/learning-core/access/adapters/prisma/prisma-learning-access-audit'
import { PrismaLearningAccessRelations } from '../src/learning-core/access/adapters/prisma/prisma-learning-access-relations'
import { LearningAccessHandler } from '../src/learning-core/access/implementation/learning-access-handler'

const UNUSED_RELATION_CHANGES = {
  change: async (): Promise<never> => {
    throw new Error('relation changes are outside this authorization test')
  },
  unbindManaged: async (): Promise<never> => {
    throw new Error('relation changes are outside this authorization test')
  },
}

const withGuardianRelationState = <T extends object>(store: T) => ({
  guardianRelationState: { findMany: async () => [] },
  ...store,
})

test('the Prisma-backed public seam authorizes an active parent-child binding and records the decision', async () => {
  const auditWrites: any[] = []
  const access = new LearningAccessHandler(
    new PrismaLearningAccessRelations(withGuardianRelationState({
      user: {
        findMany: async () => [
          { id: 12, status: 1, roles: [{ role: { name: 'parent' } }] },
          { id: 8, status: 1, roles: [{ role: { name: 'student' } }] },
        ],
      },
      parentChild: {
        findUnique: async () => ({ id: 91 }),
        findMany: async () => [],
      },
      classTeacher: {
        findMany: async () => [],
      },
    })),
    new PrismaLearningAccessAudit({
      auditLog: {
        create: async (args: any) => {
          auditWrites.push(args)
          return { id: 41 }
        },
      },
    }),
    UNUSED_RELATION_CHANGES,
  )

  const decision = await access.authorize({
    actor: { actorId: 'parent:12', role: 'parent' },
    capability: 'learner_insight.read',
    learnerRef: 'student:8',
    context: {
      requestId: 'request:prisma-parent',
      correlationId: 'correlation:prisma-parent',
      occurredAt: '2026-08-24T08:05:00.000Z',
    },
  })

  assert.equal(decision.decision, 'allow')
  assert.equal(decision.auditRef, 'learning-access-audit:41')
  assert.deepEqual(auditWrites[0].data, {
    userId: 12,
    auditType: 'learning_access',
    targetType: 'learner_insight',
    targetId: 8,
    action: 'authorize',
    afterValue: {
      decision: 'allow',
      reason: 'guardian_binding',
      capability: 'learner_insight.read',
      projectionScope: 'guardian_summary',
      accessMode: 'guardian_binding',
      actorRole: 'parent',
      requestId: 'request:prisma-parent',
      correlationId: 'correlation:prisma-parent',
      occurredAt: '2026-08-24T08:05:00.000Z',
    },
    isSuspicious: 0,
  })
})

test('shared_self authorization never queries ParentChild and exposes only the same learner id', async () => {
  let parentChildQueries = 0
  const access = new LearningAccessHandler(
    new PrismaLearningAccessRelations(withGuardianRelationState({
      user: {
        findMany: async () => [{
          id: 18,
          name: '小向',
          username: 'shared18',
          status: 1,
          roles: [{ role: { name: 'student' } }, { role: { name: 'parent' } }],
        }],
      },
      parentChild: {
        findUnique: async () => {
          parentChildQueries += 1
          throw new Error('shared_self must not inspect ParentChild')
        },
        findMany: async () => {
          parentChildQueries += 1
          throw new Error('shared_self must not list ParentChild')
        },
      },
      classTeacher: { findMany: async () => [] },
    } as any)),
    new PrismaLearningAccessAudit({
      auditLog: { create: async () => ({ id: 60 }) },
    }),
    UNUSED_RELATION_CHANGES,
  )

  const decision = await access.authorize({
    actor: { actorId: 'parent:18', role: 'parent' },
    capability: 'learner_insight.read',
    learnerRef: 'student:18',
    context: {
      requestId: 'request:prisma-shared-self',
      correlationId: 'correlation:prisma-shared-self',
      occurredAt: '2026-08-27T07:05:00.000Z',
    },
  })
  const learners = await access.listBoundLearners({
    actor: { actorId: 'parent:18', role: 'parent' },
    capability: 'learner_insight.read',
    context: {
      requestId: 'request:prisma-shared-self-list',
      correlationId: 'correlation:prisma-shared-self-list',
      occurredAt: '2026-08-27T07:06:00.000Z',
    },
  })

  assert.equal(decision.decision, 'allow')
  if (decision.decision !== 'allow' || decision.reason === 'teaching_assignment') return
  assert.equal(decision.reason, 'shared_self')
  assert.equal(decision.accessMode, 'shared_self')
  assert.deepEqual(learners.learners, [{
    learnerRef: 'student:18',
    displayName: '小向',
    accessMode: 'shared_self',
  }])
  assert.equal(parentChildQueries, 0)
})

test('the Prisma-backed public seam lists only active children of the parent and audits the refs', async () => {
  const bindingQueries: any[] = []
  const auditWrites: any[] = []
  const access = new LearningAccessHandler(
    new PrismaLearningAccessRelations(withGuardianRelationState({
      user: {
        findMany: async () => [{ id: 12, status: 1, roles: [{ role: { name: 'parent' } }] }],
      },
      parentChild: {
        findUnique: async () => null,
        findMany: async (args: any) => {
          bindingQueries.push(args)
          return [{ childId: 8, child: { id: 8, name: '小林', username: 'student8' } }]
        },
      },
      classTeacher: { findMany: async () => [] },
    })),
    new PrismaLearningAccessAudit({
      auditLog: {
        create: async (args: any) => {
          auditWrites.push(args)
          return { id: 52 }
        },
      },
    }),
    UNUSED_RELATION_CHANGES,
  )

  const result = await access.listBoundLearners({
    actor: { actorId: 'parent:12', role: 'parent' },
    capability: 'learner_insight.read',
    context: {
      requestId: 'request:prisma-parent-children',
      correlationId: 'correlation:prisma-parent-children',
      occurredAt: '2026-08-25T09:00:00.000Z',
    },
  })

  assert.deepEqual(result, {
    learners: [{
      learnerRef: 'student:8',
      displayName: '小林',
      accessMode: 'guardian_binding',
    }],
    auditRef: 'learning-access-audit:52',
  })
  assert.deepEqual(bindingQueries[0], {
    where: {
      parentId: 12,
      child: {
        status: 1,
        roles: { some: { role: { name: 'student' } } },
      },
    },
    select: {
      childId: true,
      child: { select: { id: true, name: true } },
    },
    orderBy: { childId: 'asc' },
  })
  assert.deepEqual(auditWrites[0].data, {
    userId: 12,
    auditType: 'learning_access',
    targetType: 'learner_insight_children',
    targetId: 12,
    action: 'list_bound_learners',
    afterValue: {
      decision: 'allow',
      capability: 'learner_insight.read',
      actorRole: 'parent',
      learnerRefs: ['student:8'],
      requestId: 'request:prisma-parent-children',
      correlationId: 'correlation:prisma-parent-children',
      occurredAt: '2026-08-25T09:00:00.000Z',
    },
    isSuspicious: 0,
  })
})

test('the Prisma-backed public seam returns a restricted, verifiable head-teacher class scope', async () => {
  const assignmentQueries: any[] = []
  const auditWrites: any[] = []
  const access = new LearningAccessHandler(
    new PrismaLearningAccessRelations(withGuardianRelationState({
      user: {
        findMany: async () => [
          { id: 21, status: 1, roles: [{ role: { name: 'teacher' } }] },
          { id: 8, status: 1, roles: [{ role: { name: 'student' } }] },
        ],
      },
      parentChild: { findUnique: async () => null, findMany: async () => [] },
      classTeacher: {
        findMany: async (args: any) => {
          assignmentQueries.push(args)
          return [{ classId: 5, role: 'head_teacher', subjectId: null }]
        },
      },
    })),
    new PrismaLearningAccessAudit({
      auditLog: {
        create: async (args: any) => {
          auditWrites.push(args)
          return { id: 42 }
        },
      },
    }),
    UNUSED_RELATION_CHANGES,
  )

  const decision = await access.authorize({
    actor: { actorId: 'teacher:21', role: 'teacher' },
    capability: 'learner_insight.read',
    learnerRef: 'student:8',
    context: {
      requestId: 'request:prisma-teacher',
      correlationId: 'correlation:prisma-teacher',
      occurredAt: '2026-08-24T08:08:00.000Z',
    },
  })

  assert.equal(decision.decision, 'allow')
  if (decision.decision !== 'allow') return
  assert.equal(decision.projectionScope, 'instructor_summary')
  assert.deepEqual(decision.teachingScope, {
    assignments: [{
      classRef: 'class:5',
      coverage: 'class_summary',
    }],
    fieldPolicy: 'learning_summary_without_private_content',
  })
  assert.equal(decision.teachingScope.fieldPolicy, 'learning_summary_without_private_content')
  assert.equal('privateConversation' in decision, false)
  assert.deepEqual(auditWrites[0].data.afterValue.teachingScope, decision.teachingScope)
  assert.deepEqual(assignmentQueries[0], {
    where: {
      teacherId: 21,
      class: {
        status: 1,
        students: { some: { studentId: 8, status: 1 } },
      },
    },
    select: { classId: true, role: true, subjectId: true },
  })
})

test('the Prisma-backed public seam lists authorized classes including zero-student classes', async () => {
  const actorQueries: any[] = []
  const classQueries: any[] = []
  const auditWrites: any[] = []
  const access = new LearningAccessHandler(
    new PrismaLearningAccessRelations(withGuardianRelationState({
      user: {
        findMany: async (args: any) => {
          actorQueries.push(args)
          return [{ id: 21, status: 1, roles: [{ role: { name: 'teacher' } }] }]
        },
      },
      parentChild: { findUnique: async () => null, findMany: async () => [] },
      classTeacher: {
        findMany: async (args: any) => {
          classQueries.push(args)
          return [
            { classId: 5, role: 'head_teacher', subjectId: null, teacher: { id: 21, status: 1 }, class: { name: '一班', _count: { students: 2 } } },
            { classId: 9, role: 'head_teacher', subjectId: null, teacher: { id: 21, status: 1 }, class: { name: '二班', _count: { students: 0 } } },
          ]
        },
      },
    })),
    new PrismaLearningAccessAudit({
      auditLog: { create: async (args: any) => { auditWrites.push(args); return { id: 61 } } },
    }),
    UNUSED_RELATION_CHANGES,
  )

  const result = await access.listAuthorizedClasses({
    actor: { actorId: 'teacher:21', role: 'teacher' },
    capability: 'teacher_class_context.read',
    context: {
      requestId: 'request:prisma-classes',
      correlationId: 'correlation:prisma-classes',
      occurredAt: '2026-08-28T08:00:00.000Z',
    },
  })

  assert.deepEqual(result, {
    classes: [
      { classRef: 'class:5', displayName: '一班', learnerCount: 2, accessScope: { role: 'head_teacher', coverage: 'class_summary' } },
      { classRef: 'class:9', displayName: '二班', learnerCount: 0, accessScope: { role: 'head_teacher', coverage: 'class_summary' } },
    ],
    auditRef: 'learning-access-audit:61',
  })
  assert.deepEqual(classQueries[0].where, {
    teacherId: 21,
    teacher: { status: 1, roles: { some: { role: { name: 'teacher' } } } },
    class: { status: 1 },
  })
  assert.deepEqual(classQueries[0].select.teacher, { select: { id: true, status: true } })
  assert.equal(actorQueries.length, 0)
  assert.equal(classQueries.length, 1)
  assert.deepEqual(classQueries[0].select.class.select._count.select.students.where, {
    status: 1,
    student: { status: 1, roles: { some: { role: { name: 'student' } } } },
  })
  assert.deepEqual(auditWrites[0].data.afterValue.classRefs, ['class:5', 'class:9'])
  assert.equal(auditWrites[0].data.afterValue.outcome, 'allowed')
})

test('the Prisma class source authorizes actor and classes in one bounded relation query', async () => {
  let userQueries = 0
  const classQueries: any[] = []
  const auditWrites: any[] = []
  const access = new LearningAccessHandler(new PrismaLearningAccessRelations(withGuardianRelationState({
    user: { findMany: async () => { userQueries += 1; return [] } },
    parentChild: { findUnique: async () => null, findMany: async () => [] },
    classTeacher: { findMany: async (args: any) => { classQueries.push(args); return [] } },
  })), new PrismaLearningAccessAudit({
    auditLog: { create: async (args: any) => { auditWrites.push(args); return { id: 62 } } },
  }), UNUSED_RELATION_CHANGES)
  await assert.rejects(access.listAuthorizedClasses({
    actor: { actorId: 'teacher:21', role: 'teacher' },
    capability: 'teacher_class_context.read',
    context: { requestId: 'request:prisma-deny', correlationId: 'correlation:prisma-deny', occurredAt: '2026-08-28T08:00:00.000Z' },
  }), (error: any) => error?.code === 'forbidden')
  assert.equal(userQueries, 0)
  assert.equal(classQueries.length, 1)
  assert.deepEqual(classQueries[0].where.teacher, {
    status: 1,
    roles: { some: { role: { name: 'teacher' } } },
  })
  assert.equal(auditWrites[0].data.afterValue.outcome, 'forbidden')
  assert.deepEqual(auditWrites[0].data.afterValue.classRefs, [])
})

test('the Prisma-backed roster lists active students from head-teacher classes and audits the refs', async () => {
  const actorQueries: any[] = []
  const rosterQueries: any[] = []
  const auditWrites: any[] = []
  const access = new LearningAccessHandler(
    new PrismaLearningAccessRelations(withGuardianRelationState({
      user: {
        findMany: async (args: any) => {
          actorQueries.push(args)
          return [{ id: 21, status: 1, roles: [{ role: { name: 'teacher' } }] }]
        },
      },
      parentChild: { findUnique: async () => null, findMany: async () => [] },
      classTeacher: {
        findMany: async (args: any) => {
          rosterQueries.push(args)
          return [{
            classId: 5,
            role: 'head_teacher',
            subjectId: null,
            class: {
              name: '五年级一班',
              students: [{ student: { id: 8, name: '小林', username: 'student8' } }],
            },
          }]
        },
      },
    })),
    new PrismaLearningAccessAudit({
      auditLog: {
        create: async (args: any) => {
          auditWrites.push(args)
          return { id: 51 }
        },
      },
    }),
    UNUSED_RELATION_CHANGES,
  )

  const result = await access.listAuthorizedLearners({
    actor: { actorId: 'teacher:21', role: 'teacher' },
    capability: 'learner_insight.read',
    context: {
      requestId: 'request:prisma-roster',
      correlationId: 'correlation:prisma-roster',
      occurredAt: '2026-08-25T08:08:00.000Z',
    },
  })

  assert.deepEqual(result, {
    learners: [{
      learnerRef: 'student:8',
      displayName: '小林',
      assignments: [{ classRef: 'class:5', className: '五年级一班' }],
    }],
    auditRef: 'learning-access-audit:51',
  })
  assert.deepEqual(actorQueries[0], {
    where: { id: { in: [21] } },
    select: {
      id: true,
      status: true,
      roles: { select: { role: { select: { name: true } } } },
    },
  })
  assert.deepEqual(rosterQueries[0], {
    where: {
      teacherId: 21,
      class: { status: 1 },
    },
    select: {
      classId: true,
      role: true,
      subjectId: true,
      class: {
        select: {
          name: true,
          students: {
            where: {
              status: 1,
              student: {
                status: 1,
                roles: { some: { role: { name: 'student' } } },
              },
            },
            select: {
              student: { select: { id: true, name: true, username: true } },
            },
            orderBy: { studentId: 'asc' },
          },
        },
      },
    },
    orderBy: { classId: 'asc' },
  })
  assert.deepEqual(auditWrites[0].data, {
    userId: 21,
    auditType: 'learning_access',
    targetType: 'learner_insight_roster',
    targetId: 21,
    action: 'list_authorized_learners',
    afterValue: {
      decision: 'allow',
      capability: 'learner_insight.read',
      actorRole: 'teacher',
      learnerRefs: ['student:8'],
      requestId: 'request:prisma-roster',
      correlationId: 'correlation:prisma-roster',
      occurredAt: '2026-08-25T08:08:00.000Z',
    },
    isSuspicious: 0,
  })
})

test('subject instructors and assistants are denied until a class-subject assignment exists', async () => {
  for (const assignment of [
    { classId: 5, role: 'subject', subjectId: null },
    { classId: 6, role: 'subject', subjectId: null },
    { classId: 5, role: 'assistant', subjectId: null },
  ]) {
    const auditWrites: any[] = []
    const access = new LearningAccessHandler(
      new PrismaLearningAccessRelations(withGuardianRelationState({
        user: {
          findMany: async () => [
            { id: 21, status: 1, roles: [{ role: { name: 'teacher' } }] },
            { id: 8, status: 1, roles: [{ role: { name: 'student' } }] },
          ],
        },
        parentChild: { findUnique: async () => null, findMany: async () => [] },
        classTeacher: { findMany: async () => [assignment] },
      })),
      new PrismaLearningAccessAudit({
        auditLog: {
          create: async (args: any) => {
            auditWrites.push(args)
            return { id: 44 }
          },
        },
      }),
      UNUSED_RELATION_CHANGES,
    )

    const decision = await access.authorize({
      actor: { actorId: 'teacher:21', role: 'teacher' },
      capability: 'learner_insight.read',
      learnerRef: 'student:8',
      context: {
        requestId: `request:unscoped-${assignment.role}`,
        correlationId: `correlation:unscoped-${assignment.role}`,
        occurredAt: '2026-08-24T08:08:00.000Z',
      },
    })

    assert.equal(decision.decision, 'deny')
    assert.equal(auditWrites[0].data.isSuspicious, 1)
  }
})

test('a claimed role not held by the actor is denied and marked suspicious in the audit', async () => {
  const auditWrites: any[] = []
  const access = new LearningAccessHandler(
    new PrismaLearningAccessRelations(withGuardianRelationState({
      user: {
        findMany: async () => [
          { id: 12, status: 1, roles: [{ role: { name: 'student' } }] },
          { id: 8, status: 1, roles: [{ role: { name: 'student' } }] },
        ],
      },
      parentChild: { findUnique: async () => ({ id: 91 }), findMany: async () => [] },
      classTeacher: { findMany: async () => [] },
    })),
    new PrismaLearningAccessAudit({
      auditLog: {
        create: async (args: any) => {
          auditWrites.push(args)
          return { id: 43 }
        },
      },
    }),
    UNUSED_RELATION_CHANGES,
  )

  const decision = await access.authorize({
    actor: { actorId: 'parent:12', role: 'parent' },
    capability: 'learner_insight.read',
    learnerRef: 'student:8',
    context: {
      requestId: 'request:spoofed-role',
      correlationId: 'correlation:spoofed-role',
      occurredAt: '2026-08-24T08:09:00.000Z',
    },
  })

  assert.equal(decision.decision, 'deny')
  assert.equal(auditWrites[0].data.isSuspicious, 1)
  assert.equal(auditWrites[0].data.afterValue.reason, 'not_authorized')
  assert.equal('projectionScope' in auditWrites[0].data.afterValue, false)
})

import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningAccessAudit } from '../src/learning-core/access/adapters/in-memory/in-memory-learning-access-audit'
import { InMemoryLearningAccessRelations } from '../src/learning-core/access/adapters/in-memory/in-memory-learning-access-relations'
import { LearningAccessHandler } from '../src/learning-core/access/implementation/learning-access-handler'
import {
  LearningAccessInvalidRequestError,
  LearningAccessUnavailableError,
} from '../src/learning-core/access/public/v1'

const UNUSED_RELATION_CHANGES = {
  change: async (): Promise<never> => {
    throw new Error('relation changes are outside this authorization test')
  },
  unbindManaged: async (): Promise<never> => {
    throw new Error('relation changes are outside this authorization test')
  },
}

test('a student is authorized to read their own learner insight through the public seam', async () => {
  const access = new LearningAccessHandler(
    new InMemoryLearningAccessRelations({
      actors: [{ actorRef: 'student:8', roles: ['student'], active: true }],
      learners: [{ learnerRef: 'student:8', active: true }],
    }),
    new InMemoryLearningAccessAudit(),
    UNUSED_RELATION_CHANGES,
  )

  const decision = await access.authorize({
    actor: { actorId: 'student:8', role: 'student' },
    capability: 'learner_insight.read',
    learnerRef: 'student:8',
    context: {
      requestId: 'request:self-read',
      correlationId: 'correlation:self-read',
      occurredAt: '2026-08-24T08:00:00.000Z',
    },
  })

  assert.deepEqual(decision, {
    decision: 'allow',
    reason: 'self',
    capability: 'learner_insight.read',
    learnerRef: 'student:8',
    projectionScope: 'learner_full',
    auditRef: 'learning-access-audit:1',
  })
})

test('a subject teacher receives only their assigned class and subject through the public class context seam', async () => {
  const access = new LearningAccessHandler(
    new InMemoryLearningAccessRelations({
      actors: [{ actorRef: 'teacher:21', roles: ['teacher'], active: true }],
      teachingClasses: [{
        instructorRef: 'teacher:21',
        classRef: 'class:5',
        className: '八年级一班',
        learnerCount: 50,
        assignmentRole: 'subject',
        subjectRefs: ['subject:8'],
      }],
    }),
    new InMemoryLearningAccessAudit(),
    UNUSED_RELATION_CHANGES,
  )

  const result = await access.listAuthorizedClasses({
    actor: { actorId: 'teacher:21', role: 'teacher' },
    capability: 'teacher_class_context.read',
    context: {
      requestId: 'request:subject-class',
      correlationId: 'correlation:subject-class',
      occurredAt: '2026-09-04T08:00:00.000Z',
    },
  })

  assert.deepEqual(result.classes, [{
    classRef: 'class:5',
    displayName: '八年级一班',
    learnerCount: 50,
    accessScope: { role: 'subject', coverage: 'subject_summary', subjectRefs: ['subject:8'] },
  }])
})

test('a student can read only their own task list through the public access seam', async () => {
  const access = new LearningAccessHandler(
    new InMemoryLearningAccessRelations({
      actors: [{ actorRef: 'student:8', roles: ['student'], active: true }],
      learners: [{ learnerRef: 'student:8', active: true }],
    }),
    new InMemoryLearningAccessAudit(),
    UNUSED_RELATION_CHANGES,
  )
  const context = {
    requestId: 'request:self-tasks',
    correlationId: 'correlation:self-tasks',
    occurredAt: '2026-08-25T08:00:00.000Z',
  }

  assert.equal((await access.authorize({
    actor: { actorId: 'student:8', role: 'student' },
    capability: 'learner_tasks.read',
    learnerRef: 'student:8',
    context,
  })).decision, 'allow')
  assert.equal((await access.authorize({
    actor: { actorId: 'parent:12', role: 'parent' },
    capability: 'learner_tasks.read',
    learnerRef: 'student:8',
    context,
  })).decision, 'deny')
})

test('learner attention capability permits only an active student reading their own learner', async () => {
  const access = new LearningAccessHandler(
    new InMemoryLearningAccessRelations({
      actors: [
        { actorRef: 'student:8', roles: ['student'], active: true },
        { actorRef: 'parent:12', roles: ['parent'], active: true },
        { actorRef: 'teacher:21', roles: ['teacher'], active: true },
        { actorRef: 'student:9', roles: ['student'], active: false },
      ],
      learners: [
        { learnerRef: 'student:8', active: true },
        { learnerRef: 'student:9', active: true },
      ],
      guardianBindings: [{ guardianRef: 'parent:12', learnerRef: 'student:8' }],
      teachingAssignments: [{ instructorRef: 'teacher:21', learnerRef: 'student:8', classRef: 'class:5', assignmentRole: 'head_teacher' }],
    }),
    new InMemoryLearningAccessAudit(),
    UNUSED_RELATION_CHANGES,
  )
  const context = { requestId: 'request:learner-attention', correlationId: 'correlation:learner-attention', occurredAt: '2026-08-29T08:00:00.000Z' }

  const self = await access.authorize({ actor: { actorId: 'student:8', role: 'student' }, capability: 'learner_attention.read', learnerRef: 'student:8', context })
  assert.equal(self.decision, 'allow')
  assert.equal(self.projectionScope, 'learner_full')
  for (const query of [
    { actor: { actorId: 'parent:12', role: 'parent' as const }, learnerRef: 'student:8' },
    { actor: { actorId: 'teacher:21', role: 'teacher' as const }, learnerRef: 'student:8' },
    { actor: { actorId: 'student:8', role: 'student' as const }, learnerRef: 'student:9' },
    { actor: { actorId: 'student:9', role: 'student' as const }, learnerRef: 'student:9' },
  ]) {
    assert.equal((await access.authorize({ ...query, capability: 'learner_attention.read', context })).decision, 'deny')
  }
})

test('teacher task capabilities are role-scoped at the LearningAccess public seam', async () => {
  const access = new LearningAccessHandler(
    new InMemoryLearningAccessRelations({
      actors: [
        { actorRef: 'student:8', roles: ['student'], active: true },
        { actorRef: 'parent:12', roles: ['parent'], active: true },
      ],
      learners: [{ learnerRef: 'student:8', active: true }],
      guardianBindings: [{ guardianRef: 'parent:12', learnerRef: 'student:8' }],
    }),
    new InMemoryLearningAccessAudit(),
    UNUSED_RELATION_CHANGES,
  )
  const context = { requestId: 'request:teacher-task-capabilities', correlationId: 'correlation:teacher-task-capabilities', occurredAt: '2026-08-29T08:00:00.000Z' }
  assert.equal((await access.authorize({ actor: { actorId: 'student:8', role: 'student' }, capability: 'teacher_task.follow_up.self' as any, learnerRef: 'student:8', context })).decision, 'allow')
  assert.equal((await access.authorize({ actor: { actorId: 'parent:12', role: 'parent' }, capability: 'teacher_task.follow_up.self' as any, learnerRef: 'student:8', context })).decision, 'deny')
  assert.equal((await access.authorize({ actor: { actorId: 'parent:12', role: 'parent' }, capability: 'teacher_task.history.guardian' as any, learnerRef: 'student:8', context })).decision, 'allow')
})

test('a linked guardian receives only the learner summary projection scope', async () => {
  const access = new LearningAccessHandler(
    new InMemoryLearningAccessRelations({
      actors: [{ actorRef: 'parent:12', roles: ['parent'], active: true }],
      learners: [{ learnerRef: 'student:8', active: true }],
      guardianBindings: [{ guardianRef: 'parent:12', learnerRef: 'student:8' }],
    }),
    new InMemoryLearningAccessAudit(),
    UNUSED_RELATION_CHANGES,
  )

  const decision = await access.authorize({
    actor: { actorId: 'parent:12', role: 'parent' },
    capability: 'learner_insight.read',
    learnerRef: 'student:8',
    context: {
      requestId: 'request:guardian-read',
      correlationId: 'correlation:guardian-read',
      occurredAt: '2026-08-24T08:01:00.000Z',
    },
  })

  assert.deepEqual(decision, {
    decision: 'allow',
    reason: 'guardian_binding',
    accessMode: 'guardian_binding',
    capability: 'learner_insight.read',
    parentRef: 'parent:12',
    learnerRef: 'student:8',
    projectionScope: 'guardian_summary',
    auditRef: 'learning-access-audit:1',
  })
})

test('parent task summary capability authorizes active guardian bindings and audits both allow and deny', async () => {
  const audit = new InMemoryLearningAccessAudit()
  const access = new LearningAccessHandler(
    new InMemoryLearningAccessRelations({
      actors: [
        { actorRef: 'parent:12', roles: ['parent'], active: true },
        { actorRef: 'parent:13', roles: ['parent'], active: true },
      ],
      learners: [{ learnerRef: 'student:8', active: true }],
      guardianBindings: [{ guardianRef: 'parent:12', learnerRef: 'student:8' }],
    }),
    audit,
    UNUSED_RELATION_CHANGES,
  )
  const context = { requestId: 'request:parent-task-summary', correlationId: 'correlation:parent-task-summary', occurredAt: '2026-08-28T08:00:00.000Z' }
  assert.equal((await access.authorize({ actor: { actorId: 'parent:12', role: 'parent' }, capability: 'parent_task_summary.read', learnerRef: 'student:8', context })).decision, 'allow')
  assert.equal((await access.authorize({ actor: { actorId: 'parent:13', role: 'parent' }, capability: 'parent_task_summary.read', learnerRef: 'student:8', context })).decision, 'deny')
  assert.deepEqual(audit.entries().map(record => (record as any).decision.decision), ['allow', 'deny'])
  assert.deepEqual(audit.entries().map(record => (record as any).query.capability), ['parent_task_summary.read', 'parent_task_summary.read'])
})

test('periodic summary reads require the current student, guardian, or teaching relation', async () => {
  const context = { requestId: 'request:periodic-summary', correlationId: 'correlation:periodic-summary', occurredAt: '2026-08-29T08:00:00.000Z' }
  const access = new LearningAccessHandler(new InMemoryLearningAccessRelations({
    actors: [
      { actorRef: 'student:8', roles: ['student'], active: true },
      { actorRef: 'parent:12', roles: ['parent'], active: true },
      { actorRef: 'teacher:21', roles: ['teacher'], active: true },
    ],
    learners: [{ learnerRef: 'student:8', active: true }],
    guardianBindings: [{ guardianRef: 'parent:12', learnerRef: 'student:8' }],
    teachingAssignments: [{ instructorRef: 'teacher:21', learnerRef: 'student:8', classRef: 'class:5', assignmentRole: 'head_teacher' }],
  }), new InMemoryLearningAccessAudit(), UNUSED_RELATION_CHANGES)
  for (const actor of [
    { actorId: 'student:8', role: 'student' as const },
    { actorId: 'parent:12', role: 'parent' as const },
    { actorId: 'teacher:21', role: 'teacher' as const },
  ]) assert.equal((await access.authorize({ actor, capability: 'periodic_learning_summary.read', learnerRef: 'student:8', context })).decision, 'allow')

  const revoked = new LearningAccessHandler(new InMemoryLearningAccessRelations({
    actors: [{ actorRef: 'parent:12', roles: ['parent'], active: true }],
    learners: [{ learnerRef: 'student:8', active: true }],
  }), new InMemoryLearningAccessAudit(), UNUSED_RELATION_CHANGES)
  assert.equal((await revoked.authorize({ actor: { actorId: 'parent:12', role: 'parent' }, capability: 'periodic_learning_summary.read', learnerRef: 'student:8', context })).decision, 'deny')
})

test('collaboration reminder accepts only a current head teacher, never subject or assistant coverage', async () => {
  const context = { requestId: 'request:collaboration', correlationId: 'correlation:collaboration', occurredAt: '2026-08-29T08:00:00.000Z' }
  const access = new LearningAccessHandler(new InMemoryLearningAccessRelations({
    actors: [
      { actorRef: 'teacher:21', roles: ['teacher'], active: true },
      { actorRef: 'teacher:22', roles: ['teacher'], active: true },
      { actorRef: 'teacher:23', roles: ['teacher'], active: true },
    ],
    learners: [{ learnerRef: 'student:8', active: true }],
    teachingAssignments: [
      { instructorRef: 'teacher:21', learnerRef: 'student:8', classRef: 'class:5', assignmentRole: 'head_teacher' },
      { instructorRef: 'teacher:22', learnerRef: 'student:8', classRef: 'class:5', assignmentRole: 'subject', subjectRefs: ['subject:1'] },
      { instructorRef: 'teacher:23', learnerRef: 'student:8', classRef: 'class:5', assignmentRole: 'assistant' as any },
    ],
  }), new InMemoryLearningAccessAudit(), UNUSED_RELATION_CHANGES)
  for (const capability of ['collaboration_reminder.send', 'collaboration_reminder.read'] as const) {
    assert.equal((await access.authorize({ actor: { actorId: 'teacher:21', role: 'teacher' }, capability, learnerRef: 'student:8', context })).decision, 'allow')
    assert.equal((await access.authorize({ actor: { actorId: 'teacher:22', role: 'teacher' }, capability, learnerRef: 'student:8', context })).decision, 'deny')
    assert.equal((await access.authorize({ actor: { actorId: 'teacher:23', role: 'teacher' }, capability, learnerRef: 'student:8', context })).decision, 'deny')
  }
})

test('a shared account parent role reads only its own guardian summary as shared_self', async () => {
  const access = new LearningAccessHandler(
    new InMemoryLearningAccessRelations({
      actors: [{ actorRef: 'parent:18', roles: ['student', 'parent'], active: true }],
      learners: [{ learnerRef: 'student:18', displayName: '小向', active: true }],
    }),
    new InMemoryLearningAccessAudit(),
    UNUSED_RELATION_CHANGES,
  )

  const decision = await access.authorize({
    actor: { actorId: 'parent:18', role: 'parent' },
    capability: 'learner_insight.read',
    learnerRef: 'student:18',
    context: {
      requestId: 'request:shared-self-read',
      correlationId: 'correlation:shared-self-read',
      occurredAt: '2026-08-27T07:00:00.000Z',
    },
  })

  assert.deepEqual(decision, {
    decision: 'allow',
    reason: 'shared_self',
    accessMode: 'shared_self',
    capability: 'learner_insight.read',
    parentRef: 'parent:18',
    learnerRef: 'student:18',
    projectionScope: 'guardian_summary',
    auditRef: 'learning-access-audit:1',
  })

  const learners = await access.listBoundLearners({
    actor: { actorId: 'parent:18', role: 'parent' },
    capability: 'learner_insight.read',
    context: {
      requestId: 'request:shared-self-list',
      correlationId: 'correlation:shared-self-list',
      occurredAt: '2026-08-27T07:01:00.000Z',
    },
  })
  assert.deepEqual(learners.learners, [{
    learnerRef: 'student:18',
    displayName: '小向',
    accessMode: 'shared_self',
  }])
})

test('parent support capabilities allow only a bound parent to send and the learner to reply', async () => {
  const access = new LearningAccessHandler(
    new InMemoryLearningAccessRelations({
      actors: [
        { actorRef: 'parent:12', roles: ['parent'], active: true },
        { actorRef: 'student:8', roles: ['student'], active: true },
      ],
      learners: [{ learnerRef: 'student:8', active: true }],
      guardianBindings: [{ guardianRef: 'parent:12', learnerRef: 'student:8' }],
    }),
    new InMemoryLearningAccessAudit(),
    UNUSED_RELATION_CHANGES,
  )
  const context = {
    requestId: 'request:parent-support',
    correlationId: 'correlation:parent-support',
    occurredAt: '2026-08-25T08:00:00.000Z',
  }

  assert.equal((await access.authorize({
    actor: { actorId: 'parent:12', role: 'parent' },
    capability: 'parent_support.send',
    learnerRef: 'student:8',
    context,
  })).decision, 'allow')
  assert.equal((await access.authorize({
    actor: { actorId: 'student:8', role: 'student' },
    capability: 'parent_support.reply',
    learnerRef: 'student:8',
    context,
  })).decision, 'allow')
  assert.equal((await access.authorize({
    actor: { actorId: 'parent:12', role: 'parent' },
    capability: 'parent_support.reply',
    learnerRef: 'student:8',
    context,
  })).decision, 'deny')
})

test('a parent lists only active children with an active binding through the public seam', async () => {
  const access = new LearningAccessHandler(
    new InMemoryLearningAccessRelations({
      actors: [{ actorRef: 'parent:12', roles: ['parent'], active: true }],
      learners: [
        { learnerRef: 'student:8', displayName: '小林', active: true },
        { learnerRef: 'student:9', displayName: '小周', active: false },
        { learnerRef: 'student:10', displayName: '小陈', active: true },
      ],
      guardianBindings: [
        { guardianRef: 'parent:12', learnerRef: 'student:8' },
        { guardianRef: 'parent:12', learnerRef: 'student:9' },
      ],
    }),
    new InMemoryLearningAccessAudit(),
    UNUSED_RELATION_CHANGES,
  )

  const result = await access.listBoundLearners({
    actor: { actorId: 'parent:12', role: 'parent' },
    capability: 'learner_insight.read',
    context: {
      requestId: 'request:parent-children',
      correlationId: 'correlation:parent-children',
      occurredAt: '2026-08-25T09:00:00.000Z',
    },
  })

  assert.deepEqual(result, {
    learners: [{
      learnerRef: 'student:8',
      displayName: '小林',
      accessMode: 'guardian_binding',
    }],
    auditRef: 'learning-access-audit:1',
  })
})

test('a guardian without a binding is denied with no relationship details', async () => {
  const access = new LearningAccessHandler(
    new InMemoryLearningAccessRelations({
      actors: [{ actorRef: 'parent:12', roles: ['parent'], active: true }],
      learners: [{ learnerRef: 'student:9', active: true }],
    }),
    new InMemoryLearningAccessAudit(),
    UNUSED_RELATION_CHANGES,
  )

  const decision = await access.authorize({
    actor: { actorId: 'parent:12', role: 'parent' },
    capability: 'learner_insight.read',
    learnerRef: 'student:9',
    context: {
      requestId: 'request:unlinked-read',
      correlationId: 'correlation:unlinked-read',
      occurredAt: '2026-08-24T08:02:00.000Z',
    },
  })

  assert.deepEqual(decision, {
    decision: 'deny',
    reason: 'not_authorized',
    capability: 'learner_insight.read',
    learnerRef: 'student:9',
    auditRef: 'learning-access-audit:1',
  })
})

test('an assigned instructor can read the learner insight in their teaching scope', async () => {
  const access = new LearningAccessHandler(
    new InMemoryLearningAccessRelations({
      actors: [{ actorRef: 'teacher:21', roles: ['teacher'], active: true }],
      learners: [{ learnerRef: 'student:8', active: true }],
      teachingAssignments: [{
        instructorRef: 'teacher:21',
        learnerRef: 'student:8',
        classRef: 'class:5',
        assignmentRole: 'subject',
        subjectRefs: ['subject:2'],
      }],
    }),
    new InMemoryLearningAccessAudit(),
    UNUSED_RELATION_CHANGES,
  )

  const decision = await access.authorize({
    actor: { actorId: 'teacher:21', role: 'teacher' },
    capability: 'learner_insight.read',
    learnerRef: 'student:8',
    context: {
      requestId: 'request:teacher-read',
      correlationId: 'correlation:teacher-read',
      occurredAt: '2026-08-24T08:03:00.000Z',
    },
  })

  assert.deepEqual(decision, {
    decision: 'allow',
    reason: 'teaching_assignment',
    capability: 'learner_insight.read',
    learnerRef: 'student:8',
    projectionScope: 'instructor_summary',
    teachingScope: {
      assignments: [{
        classRef: 'class:5',
        coverage: 'subject_summary',
        subjectRefs: ['subject:2'],
      }],
      fieldPolicy: 'learning_summary_without_private_content',
    },
    auditRef: 'learning-access-audit:1',
  })
})

test('a teacher lists only active learners in their provable head-teacher scope', async () => {
  const access = new LearningAccessHandler(
    new InMemoryLearningAccessRelations({
      actors: [{ actorRef: 'teacher:21', roles: ['teacher'], active: true }],
      learners: [
        { learnerRef: 'student:8', displayName: '小林', active: true },
        { learnerRef: 'student:9', displayName: '小周', active: false },
        { learnerRef: 'student:10', displayName: '小陈', active: true },
      ],
      teachingAssignments: [
        {
          instructorRef: 'teacher:21',
          learnerRef: 'student:8',
          classRef: 'class:5',
          className: '五年级一班',
          assignmentRole: 'head_teacher',
        },
        {
          instructorRef: 'teacher:21',
          learnerRef: 'student:9',
          classRef: 'class:5',
          className: '五年级一班',
          assignmentRole: 'head_teacher',
        },
        {
          instructorRef: 'teacher:21',
          learnerRef: 'student:10',
          classRef: 'class:6',
          className: '五年级二班',
          assignmentRole: 'subject',
          subjectRefs: [],
        },
      ],
    }),
    new InMemoryLearningAccessAudit(),
    UNUSED_RELATION_CHANGES,
  )

  const result = await access.listAuthorizedLearners({
    actor: { actorId: 'teacher:21', role: 'teacher' },
    capability: 'learner_insight.read',
    context: {
      requestId: 'request:teacher-roster',
      correlationId: 'correlation:teacher-roster',
      occurredAt: '2026-08-25T08:00:00.000Z',
    },
  })

  assert.deepEqual(result, {
    learners: [{
      learnerRef: 'student:8',
      displayName: '小林',
      assignments: [{ classRef: 'class:5', className: '五年级一班' }],
    }],
    auditRef: 'learning-access-audit:1',
  })
})

test('the teacher roster audits denied actors and fails closed on dependency errors', async () => {
  const deniedAudits: any[] = []
  const deniedAccess = new LearningAccessHandler(
    {
      inspect: async () => { throw new Error('not_used') },
      listAuthorizedLearners: async () => ({
        actorActive: false,
        actorRoles: ['teacher'],
        learners: [],
      }),
      listBoundLearners: async () => { throw new Error('not_used') },
      listAuthorizedClasses: async () => { throw new Error('not_used') },
      listGuardianRelationManagement: async () => { throw new Error('not_used') },
    },
    {
      record: async entry => {
        deniedAudits.push(entry)
        return 'learning-access-audit:2'
      },
    },
    UNUSED_RELATION_CHANGES,
  )
  const query = {
    actor: { actorId: 'teacher:21', role: 'teacher' as const },
    capability: 'learner_insight.read' as const,
    context: {
      requestId: 'request:teacher-roster-denied',
      correlationId: 'correlation:teacher-roster-denied',
      occurredAt: '2026-08-25T08:01:00.000Z',
    },
  }

  await assert.rejects(
    deniedAccess.listAuthorizedLearners(query),
    (error: any) => error?.code === 'forbidden',
  )
  assert.deepEqual(deniedAudits, [{
    query,
    decision: 'deny',
    learnerRefs: [],
  }])

  const dependencyFailures = [
    new LearningAccessHandler(
      {
        inspect: async () => { throw new Error('not_used') },
        listAuthorizedLearners: async () => { throw new Error('relation details') },
        listBoundLearners: async () => { throw new Error('not_used') },
        listAuthorizedClasses: async () => { throw new Error('not_used') },
        listGuardianRelationManagement: async () => { throw new Error('not_used') },
      },
      new InMemoryLearningAccessAudit(),
      UNUSED_RELATION_CHANGES,
    ),
    new LearningAccessHandler(
      {
        inspect: async () => { throw new Error('not_used') },
        listAuthorizedLearners: async () => ({
          actorActive: true,
          actorRoles: ['teacher'],
          learners: [],
        }),
        listBoundLearners: async () => { throw new Error('not_used') },
        listAuthorizedClasses: async () => { throw new Error('not_used') },
        listGuardianRelationManagement: async () => { throw new Error('not_used') },
      },
      { record: async () => { throw new Error('audit details') } },
      UNUSED_RELATION_CHANGES,
    ),
  ]
  for (const access of dependencyFailures) {
    await assert.rejects(
      access.listAuthorizedLearners(query),
      (error: unknown) => {
        assert.ok(error instanceof LearningAccessUnavailableError)
        assert.equal(error.code, 'LEARNING_ACCESS_UNAVAILABLE')
        return true
      },
    )
  }
})

test('invalid requests fail before authorization dependencies are used', async () => {
  const validQuery = {
    actor: { actorId: 'student:8', role: 'student' as const },
    capability: 'learner_insight.read' as const,
    learnerRef: 'student:8',
    context: {
      requestId: 'request:valid',
      correlationId: 'correlation:valid',
      occurredAt: '2026-08-24T08:04:00.000Z',
    },
  }
  const invalidQueries = [
    {
      actor: { actorId: 'student:8-extra', role: 'student' },
      capability: 'learner_insight.read',
      learnerRef: 'student:8-extra',
      context: validQuery.context,
    },
    { ...validQuery, capability: 'learner_insight.write' },
    { ...validQuery, context: { ...validQuery.context, requestId: '   ' } },
    { ...validQuery, context: { ...validQuery.context, correlationId: '' } },
    { ...validQuery, context: { ...validQuery.context, occurredAt: '2026-02-30T08:04:00.000Z' } },
    { ...validQuery, context: { ...validQuery.context, occurredAt: '2026-08-24T08:04:00' } },
  ]

  for (const query of invalidQueries) {
    let relationCalls = 0
    let auditCalls = 0
    const access = new LearningAccessHandler(
      {
        inspect: async () => {
          relationCalls += 1
          throw new Error('must not inspect invalid requests')
        },
        listAuthorizedLearners: async () => {
          throw new Error('must not list invalid requests')
        },
        listBoundLearners: async () => {
          throw new Error('must not list invalid requests')
        },
        listAuthorizedClasses: async () => {
          throw new Error('must not list invalid requests')
        },
        listGuardianRelationManagement: async () => { throw new Error('must not list invalid requests') },
      },
      {
        record: async () => {
          auditCalls += 1
          throw new Error('must not audit invalid requests')
        },
      },
      UNUSED_RELATION_CHANGES,
    )

    await assert.rejects(
      access.authorize(query as Parameters<LearningAccessHandler['authorize']>[0]),
      (error: unknown) => {
        assert.ok(error instanceof LearningAccessInvalidRequestError)
        assert.equal(error.code, 'LEARNING_ACCESS_INVALID_REQUEST')
        return true
      },
    )
    assert.equal(relationCalls, 0)
    assert.equal(auditCalls, 0)
  }
})

test('an instructor without a provable teaching scope is denied', async () => {
  const access = new LearningAccessHandler(
    new InMemoryLearningAccessRelations({
      actors: [{ actorRef: 'teacher:21', roles: ['teacher'], active: true }],
      learners: [{ learnerRef: 'student:8', active: true }],
      teachingAssignments: [{
        instructorRef: 'teacher:21',
        learnerRef: 'student:8',
        classRef: 'class:5',
        assignmentRole: 'subject',
        subjectRefs: [],
      }],
    }),
    new InMemoryLearningAccessAudit(),
    UNUSED_RELATION_CHANGES,
  )

  const decision = await access.authorize({
    actor: { actorId: 'teacher:21', role: 'teacher' },
    capability: 'learner_insight.read',
    learnerRef: 'student:8',
    context: {
      requestId: 'request:teacher-unscoped',
      correlationId: 'correlation:teacher-unscoped',
      occurredAt: '2026-08-24T08:05:00.000Z',
    },
  })

  assert.equal(decision.decision, 'deny')
})

test('authorization fails closed with a stable error when its audit cannot be persisted', async () => {
  const access = new LearningAccessHandler(
    new InMemoryLearningAccessRelations({
      actors: [{ actorRef: 'student:8', roles: ['student'], active: true }],
      learners: [{ learnerRef: 'student:8', active: true }],
    }),
    {
      record: async () => {
        throw new Error('database connection details')
      },
    },
    UNUSED_RELATION_CHANGES,
  )

  await assert.rejects(
    access.authorize({
      actor: { actorId: 'student:8', role: 'student' },
      capability: 'learner_insight.read',
      learnerRef: 'student:8',
      context: {
        requestId: 'request:audit-failure',
        correlationId: 'correlation:audit-failure',
        occurredAt: '2026-08-24T08:06:00.000Z',
      },
    }),
    (error: unknown) => {
      assert.ok(error instanceof LearningAccessUnavailableError)
      assert.equal(error.code, 'LEARNING_ACCESS_UNAVAILABLE')
      assert.equal(error.message, 'Learning access authorization is unavailable')
      return true
    },
  )
})

test('authorization hides relationship-store failures behind the same stable unavailable error', async () => {
  const access = new LearningAccessHandler(
    {
      inspect: async () => {
        throw new Error('relation query details')
      },
      listAuthorizedLearners: async () => {
        throw new Error('relation query details')
      },
      listBoundLearners: async () => {
        throw new Error('relation query details')
      },
      listAuthorizedClasses: async () => {
        throw new Error('relation query details')
      },
      listGuardianRelationManagement: async () => { throw new Error('relation query details') },
    },
    new InMemoryLearningAccessAudit(),
    UNUSED_RELATION_CHANGES,
  )

  await assert.rejects(
    access.authorize({
      actor: { actorId: 'parent:12', role: 'parent' },
      capability: 'learner_insight.read',
      learnerRef: 'student:8',
      context: {
        requestId: 'request:relation-failure',
        correlationId: 'correlation:relation-failure',
        occurredAt: '2026-08-24T08:07:00.000Z',
      },
    }),
    (error: unknown) => {
      assert.ok(error instanceof LearningAccessUnavailableError)
      assert.equal(error.code, 'LEARNING_ACCESS_UNAVAILABLE')
      return true
    },
  )
})

test('disabled accounts and unaudited administrator access remain denied', async () => {
  const scenarios = [
    {
      actor: { actorId: 'parent:12', role: 'parent' as const },
      seed: {
        actors: [{ actorRef: 'parent:12', roles: ['parent' as const], active: false }],
        learners: [{ learnerRef: 'student:8', active: true }],
        guardianBindings: [{ guardianRef: 'parent:12', learnerRef: 'student:8' }],
      },
    },
    {
      actor: { actorId: 'parent:12', role: 'parent' as const },
      seed: {
        actors: [{ actorRef: 'parent:12', roles: ['parent' as const], active: true }],
        learners: [{ learnerRef: 'student:8', active: false }],
        guardianBindings: [{ guardianRef: 'parent:12', learnerRef: 'student:8' }],
      },
    },
    {
      actor: { actorId: 'admin:1', role: 'admin' as const },
      seed: {
        actors: [{ actorRef: 'admin:1', roles: ['admin' as const], active: true }],
        learners: [{ learnerRef: 'student:8', active: true }],
      },
    },
  ]

  for (const [index, scenario] of scenarios.entries()) {
    const access = new LearningAccessHandler(
      new InMemoryLearningAccessRelations(scenario.seed),
      new InMemoryLearningAccessAudit(),
      UNUSED_RELATION_CHANGES,
    )
    const decision = await access.authorize({
      actor: scenario.actor,
      capability: 'learner_insight.read',
      learnerRef: 'student:8',
      context: {
        requestId: `request:denied-${index}`,
        correlationId: `correlation:denied-${index}`,
        occurredAt: '2026-08-24T08:10:00.000Z',
      },
    })
    assert.equal(decision.decision, 'deny')
  }
})

test('a head teacher lists authorized classes including an empty class through the public seam', async () => {
  const access = new LearningAccessHandler(
    new InMemoryLearningAccessRelations({
      actors: [{ actorRef: 'teacher:21', roles: ['teacher'], active: true }],
      teachingClasses: [
        { instructorRef: 'teacher:21', classRef: 'class:9', className: '二班', learnerCount: 0, assignmentRole: 'head_teacher' },
        { instructorRef: 'teacher:21', classRef: 'class:5', className: '一班', learnerCount: 2, assignmentRole: 'head_teacher' },
        { instructorRef: 'teacher:21', classRef: 'class:7', className: '无权班', learnerCount: 3, assignmentRole: 'subject' },
      ],
    }),
    new InMemoryLearningAccessAudit(),
    UNUSED_RELATION_CHANGES,
  )

  const result = await access.listAuthorizedClasses({
    actor: { actorId: 'teacher:21', role: 'teacher' },
    capability: 'teacher_class_context.read',
    context: {
      requestId: 'request:authorized-classes',
      correlationId: 'correlation:authorized-classes',
      occurredAt: '2026-08-28T08:00:00.000Z',
    },
  })

  assert.deepEqual(result, {
    classes: [
      { classRef: 'class:5', displayName: '一班', learnerCount: 2, accessScope: { role: 'head_teacher', coverage: 'class_summary' } },
      { classRef: 'class:9', displayName: '二班', learnerCount: 0, accessScope: { role: 'head_teacher', coverage: 'class_summary' } },
    ],
    auditRef: 'learning-access-audit:1',
  })
})

test('invalid authorized-class inputs fail before relation reads and audit only a canonical teacher actor', async () => {
  let relationReads = 0
  const audit = new InMemoryLearningAccessAudit()
  const relations = new InMemoryLearningAccessRelations()
  relations.listAuthorizedClasses = async () => {
    relationReads += 1
    throw new Error('must not read invalid input')
  }
  const access = new LearningAccessHandler(relations, audit, UNUSED_RELATION_CHANGES)
  const context = {
    requestId: 'request:invalid-classes',
    correlationId: 'correlation:invalid-classes',
    occurredAt: '2026-08-28T08:00:00.000Z',
  }

  await assert.rejects(access.listAuthorizedClasses({
    actor: { actorId: 'teacher:21', role: 'student' },
    capability: 'teacher_class_context.read',
    context,
  } as any), (error: any) => error?.code === 'invalid_command')
  assert.equal(relationReads, 0)
  assert.deepEqual((audit.entries()[0] as any), {
    actorRef: 'teacher:21',
    actorRole: 'teacher',
    capability: 'teacher_class_context.read',
    context,
    decision: 'deny',
    outcome: 'invalid_input',
    reasonCode: 'invalid_input',
    classRefs: [],
  })

  await assert.rejects(access.listAuthorizedClasses({
    actor: { actorId: 'not-a-teacher-ref', role: 'teacher' },
    capability: 'teacher_class_context.read',
    context,
  } as any), (error: any) => error?.code === 'invalid_command')
  assert.equal(relationReads, 0)
  assert.equal(audit.entries().length, 1)
})

test('inactive, non-teacher, and subject-only actors are denied with an empty class audit', async () => {
  const scenarios = [
    {
      actors: [{ actorRef: 'teacher:21', roles: ['teacher' as const], active: false }],
      teachingClasses: [{ instructorRef: 'teacher:21', classRef: 'class:5', learnerCount: 0, assignmentRole: 'head_teacher' as const }],
    },
    {
      actors: [{ actorRef: 'teacher:21', roles: ['student' as const], active: true }],
      teachingClasses: [{ instructorRef: 'teacher:21', classRef: 'class:5', learnerCount: 0, assignmentRole: 'head_teacher' as const }],
    },
    {
      actors: [{ actorRef: 'teacher:21', roles: ['teacher' as const], active: true }],
      teachingClasses: [{ instructorRef: 'teacher:21', classRef: 'class:5', learnerCount: 2, assignmentRole: 'subject' as const }],
    },
    {
      actors: [{ actorRef: 'teacher:21', roles: ['teacher' as const], active: true }],
      teachingClasses: [{ instructorRef: 'teacher:21', classRef: 'class:5', learnerCount: 2, assignmentRole: 'head_teacher' as const, active: false }],
    },
  ]

  for (const seed of scenarios) {
    const audit = new InMemoryLearningAccessAudit()
    const access = new LearningAccessHandler(
      new InMemoryLearningAccessRelations(seed),
      audit,
      UNUSED_RELATION_CHANGES,
    )
    await assert.rejects(access.listAuthorizedClasses({
      actor: { actorId: 'teacher:21', role: 'teacher' },
      capability: 'teacher_class_context.read',
      context: {
        requestId: 'request:denied-classes',
        correlationId: 'correlation:denied-classes',
        occurredAt: '2026-08-28T08:00:00.000Z',
      },
    }), (error: any) => error?.code === 'forbidden')
    assert.deepEqual((audit.entries()[0] as any), {
      actorRef: 'teacher:21',
      actorRole: 'teacher',
      capability: 'teacher_class_context.read',
      context: {
        requestId: 'request:denied-classes',
        correlationId: 'correlation:denied-classes',
        occurredAt: '2026-08-28T08:00:00.000Z',
      },
      decision: 'deny',
      outcome: 'forbidden',
      reasonCode: 'not_head_teacher',
      classRefs: [],
    })
  }
})

test('authorized-class relation and audit failures stay unavailable with redacted audit attempts', async () => {
  const query = {
    actor: { actorId: 'teacher:21', role: 'teacher' as const },
    capability: 'teacher_class_context.read' as const,
    context: {
      requestId: 'request:class-dependency',
      correlationId: 'correlation:class-dependency',
      occurredAt: '2026-08-28T08:00:00.000Z',
    },
  }
  const dependencyAudit = new InMemoryLearningAccessAudit()
  const failingRelations = new InMemoryLearningAccessRelations()
  failingRelations.listAuthorizedClasses = async () => { throw new Error('relation details must not escape') }
  await assert.rejects(
    new LearningAccessHandler(failingRelations, dependencyAudit, UNUSED_RELATION_CHANGES)
      .listAuthorizedClasses(query),
    (error: any) => error?.code === 'dependency_unavailable',
  )
  assert.deepEqual((dependencyAudit.entries()[0] as any), {
    actorRef: 'teacher:21',
    actorRole: 'teacher',
    capability: 'teacher_class_context.read',
    context: query.context,
    decision: 'deny',
    outcome: 'dependency_failure',
    reasonCode: 'dependency_failure',
    classRefs: [],
  })

  const auditAttempts: any[] = []
  const access = new LearningAccessHandler(
    new InMemoryLearningAccessRelations({
      actors: [{ actorRef: 'teacher:21', roles: ['teacher'], active: true }],
      teachingClasses: [{ instructorRef: 'teacher:21', classRef: 'class:5', learnerCount: 0, assignmentRole: 'head_teacher' }],
    }),
    { record: async entry => { auditAttempts.push(entry); throw new Error('audit details must not escape') } },
    UNUSED_RELATION_CHANGES,
  )
  await assert.rejects(
    access.listAuthorizedClasses(query),
    (error: any) => error?.code === 'dependency_unavailable',
  )
  assert.equal(auditAttempts.length, 1)
  assert.equal(auditAttempts[0].outcome, 'allowed')
  assert.deepEqual(auditAttempts[0].classRefs, ['class:5'])
})

test('authorized-class operational logs use fixed event codes without raw request or relation data', async () => {
  const logged: unknown[][] = []
  const originalConsoleError = console.error
  console.error = (...args: unknown[]) => { logged.push(args) }
  const context = {
    requestId: 'RAW_BODY_REQUEST_SECRET',
    correlationId: 'RAW_BODY_CORRELATION_SECRET',
    occurredAt: '2026-08-28T08:00:00.000Z',
  }
  const query = {
    actor: { actorId: 'teacher:21', role: 'teacher' as const },
    capability: 'teacher_class_context.read' as const,
    context,
    rawBody: 'RAW_BODY_SECRET',
  }
  const failingAudit = { record: async () => { throw new Error('RAW_AUDIT_SECRET') } }
  const scenarios = [
    {
      event: 'invalid_input_actor_unresolved',
      run: () => new LearningAccessHandler(
        new InMemoryLearningAccessRelations(),
        failingAudit,
        UNUSED_RELATION_CHANGES,
      ).listAuthorizedClasses({ ...query, actor: { actorId: 'RAW_ACTOR_SECRET', role: 'teacher' } } as any),
    },
    {
      event: 'invalid_input_audit_failed',
      run: () => new LearningAccessHandler(
        new InMemoryLearningAccessRelations(),
        failingAudit,
        UNUSED_RELATION_CHANGES,
      ).listAuthorizedClasses({
        ...query,
        context: { ...context, occurredAt: 'RAW_INVALID_CONTEXT_SECRET' },
      } as any),
    },
    {
      event: 'dependency_failure_audit_failed',
      run: () => {
        const relations = new InMemoryLearningAccessRelations()
        relations.listAuthorizedClasses = async () => { throw new Error('RAW_DEPENDENCY_SECRET') }
        return new LearningAccessHandler(relations, failingAudit, UNUSED_RELATION_CHANGES)
          .listAuthorizedClasses(query)
      },
    },
    {
      event: 'forbidden_audit_failed',
      run: () => new LearningAccessHandler(
        new InMemoryLearningAccessRelations({
          actors: [{ actorRef: 'teacher:21', roles: ['teacher'], active: false }],
          teachingClasses: [{ instructorRef: 'teacher:21', classRef: 'class:5', className: 'RAW_CLASSES_SECRET', learnerCount: 1, assignmentRole: 'head_teacher' }],
        }),
        failingAudit,
        UNUSED_RELATION_CHANGES,
      ).listAuthorizedClasses(query),
    },
    {
      event: 'invalid_state_audit_failed',
      run: () => new LearningAccessHandler(
        new InMemoryLearningAccessRelations({
          actors: [{ actorRef: 'teacher:21', roles: ['teacher'], active: true }],
          teachingClasses: [{ instructorRef: 'teacher:21', classRef: 'RAW_CLASSES_SECRET', className: '坏关系', learnerCount: 1, assignmentRole: 'head_teacher' }],
        }),
        failingAudit,
        UNUSED_RELATION_CHANGES,
      ).listAuthorizedClasses(query),
    },
    {
      event: 'allow_audit_failed',
      run: () => new LearningAccessHandler(
        new InMemoryLearningAccessRelations({
          actors: [{ actorRef: 'teacher:21', roles: ['teacher'], active: true }],
          teachingClasses: [{ instructorRef: 'teacher:21', classRef: 'class:5', className: 'RAW_CLASSES_SECRET', learnerCount: 1, assignmentRole: 'head_teacher' }],
        }),
        failingAudit,
        UNUSED_RELATION_CHANGES,
      ).listAuthorizedClasses(query),
    },
  ]

  try {
    for (const scenario of scenarios) {
      if (scenario.event === 'invalid_input_audit_failed') {
        await assert.rejects(
          scenario.run(),
          (error: any) => error?.code === 'dependency_unavailable',
        )
      } else {
        await assert.rejects(scenario.run())
      }
    }
  } finally {
    console.error = originalConsoleError
  }

  assert.deepEqual(logged, scenarios.map(({ event }) => [
    `[learning_access.list_authorized_classes] ${event}`,
  ]))
  const serializedLogs = JSON.stringify(logged)
  for (const secret of [
    'RAW_ACTOR_SECRET',
    'RAW_BODY_SECRET',
    'RAW_BODY_REQUEST_SECRET',
    'RAW_BODY_CORRELATION_SECRET',
    'RAW_CLASSES_SECRET',
    'RAW_DEPENDENCY_SECRET',
    'RAW_AUDIT_SECRET',
    'RAW_INVALID_CONTEXT_SECRET',
  ]) assert.equal(serializedLogs.includes(secret), false)
})

test('authorized classes reject malformed or conflicting relations and deduplicate identical class refs', async () => {
  const query = {
    actor: { actorId: 'teacher:21', role: 'teacher' as const },
    capability: 'teacher_class_context.read' as const,
    context: {
      requestId: 'request:class-integrity',
      correlationId: 'correlation:class-integrity',
      occurredAt: '2026-08-28T08:00:00.000Z',
    },
  }
  for (const teachingClasses of [
    [{ instructorRef: 'teacher:21', classRef: 'invalid-ref', className: '坏关系', learnerCount: 1, assignmentRole: 'head_teacher' as const }],
    [
      { instructorRef: 'teacher:21', classRef: 'class:5', className: '一班', learnerCount: 1, assignmentRole: 'head_teacher' as const },
      { instructorRef: 'teacher:21', classRef: 'class:5', className: '冲突班名', learnerCount: 2, assignmentRole: 'head_teacher' as const },
    ],
  ]) {
    const audit = new InMemoryLearningAccessAudit()
    const access = new LearningAccessHandler(new InMemoryLearningAccessRelations({
      actors: [{ actorRef: 'teacher:21', roles: ['teacher'], active: true }],
      teachingClasses,
    }), audit, UNUSED_RELATION_CHANGES)
    await assert.rejects(access.listAuthorizedClasses(query), (error: any) => error?.code === 'invalid_state')
    assert.equal((audit.entries()[0] as any).outcome, 'invalid_state')
    assert.deepEqual((audit.entries()[0] as any).classRefs, [])
  }

  const audit = new InMemoryLearningAccessAudit()
  const duplicate = { instructorRef: 'teacher:21', classRef: 'class:5', className: '一班', learnerCount: 1, assignmentRole: 'head_teacher' as const }
  const result = await new LearningAccessHandler(new InMemoryLearningAccessRelations({
    actors: [{ actorRef: 'teacher:21', roles: ['teacher'], active: true }],
    teachingClasses: [duplicate, { ...duplicate }],
  }), audit, UNUSED_RELATION_CHANGES).listAuthorizedClasses(query)
  assert.equal(result.classes.length, 1)
  assert.deepEqual((audit.entries()[0] as any).classRefs, ['class:5'])
})

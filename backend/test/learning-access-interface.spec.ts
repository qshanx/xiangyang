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
  assert.deepEqual(audit.entries().map(record => record.query.capability), ['parent_task_summary.read', 'parent_task_summary.read'])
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

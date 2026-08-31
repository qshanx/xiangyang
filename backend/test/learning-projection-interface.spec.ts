import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningAccessAudit } from '../src/learning-core/access/adapters/in-memory/in-memory-learning-access-audit'
import { InMemoryLearningAccessRelations } from '../src/learning-core/access/adapters/in-memory/in-memory-learning-access-relations'
import { LearningAccessHandler } from '../src/learning-core/access/implementation/learning-access-handler'
import type { LearningAccess } from '../src/learning-core/access/public/v1'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import type { LearningEvidenceRecordedEvent } from '../src/learning-core/events/public/v1'
import { InMemoryLearnerInsightStore } from '../src/learning-core/insight/adapters/in-memory/in-memory-learner-insight-store'
import { LearnerInsightHandler } from '../src/learning-core/insight/implementation/learner-insight-handler'
import { InMemoryLearningProjectionFreshness } from '../src/learning-core/projection/adapters/in-memory/in-memory-learning-projection-freshness'
import { LearningProjectionHandler } from '../src/learning-core/projection/implementation/learning-projection-handler'
import type { GuardianLearningOverviewSource } from '../src/learning-core/projection/implementation/guardian-learning-overview-source'
import { LearningCoreError } from '../src/learning-core/public/v1'

process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET = process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET || 'test-learning-evidence-source-version-secret'

test('a learner reads one full, evidence-backed insight through LearningProjection', async () => {
  const insight = await observedInsight()
  const relations = new InMemoryLearningAccessRelations({
    actors: [{ actorRef: 'student:8', roles: ['student'], active: true }],
    learners: [{ learnerRef: 'student:8', active: true }],
  })
  const projection = new LearningProjectionHandler(
    new LearningAccessHandler(relations, new InMemoryLearningAccessAudit(), relations),
    insight,
    new InMemoryLearningProjectionFreshness({ 'student:8': 1 }),
  )

  const result = await projection.read({
    view: 'learner_insight',
    actor: { actorId: 'student:8', role: 'student' },
    learnerRef: 'student:8',
    context: {
      requestId: 'request:student-insight',
      correlationId: 'correlation:student-insight-read',
      occurredAt: '2026-08-25T01:00:00.000Z',
    },
  })

  assert.deepEqual(result, {
    view: 'learner_insight',
    scope: 'learner_full',
    learnerRef: 'student:8',
    status: 'observed',
    sourceVersion: 1,
    asOf: '2026-08-24T08:00:00.000Z',
    correlationId: 'cycle-projection-1',
    freshness: 'current',
    masteryStatus: 'current',
    accessAuditRef: 'learning-access-audit:1',
    activity: {
      tutorAnswers: 0,
      assessmentSubmissions: 1,
      corrections: 0,
      teachbacks: 0,
      completedTasks: 0,
    },
    knowledgePoints: [{
      knowledgePointRef: 'knowledge-point:12',
      stage: 'needs_reinforcement',
      masteryIndex: 50,
      masteryBand: 'needs_consolidation',
      evidenceSummary: { hasCurrentAssessment: true, hasPassedTeachback: false, hasStableRetest: false },
      evidenceCount: 1,
      assessmentSubmissions: 1,
      perfectAssessments: 0,
      corrections: 0,
      resolvedCorrections: 0,
      teachbacks: 0,
      passedTeachbacks: 0,
      lastObservedAt: '2026-08-24T08:00:00.000Z',
    }],
    evidenceRefs: ['learning-evidence:1'],
  })
})

test('a bound guardian reads only the child learning summary', async () => {
  const insight = await observedInsight()
  const relations = new InMemoryLearningAccessRelations({
    actors: [
      { actorRef: 'parent:3', roles: ['parent'], active: true },
      { actorRef: 'student:8', roles: ['student'], active: true },
    ],
    learners: [{ learnerRef: 'student:8', active: true }],
    guardianBindings: [{ guardianRef: 'parent:3', learnerRef: 'student:8' }],
  })
  const projection = new LearningProjectionHandler(
    new LearningAccessHandler(relations, new InMemoryLearningAccessAudit(), relations),
    insight,
    new InMemoryLearningProjectionFreshness({ 'student:8': 1 }),
  )

  const result = await projection.read({
    view: 'learner_insight',
    actor: { actorId: 'parent:3', role: 'parent' },
    learnerRef: 'student:8',
    context: readContext('guardian-insight'),
  })

  assert.deepEqual(result, {
    view: 'learner_insight',
    scope: 'guardian_summary',
    learnerRef: 'student:8',
    status: 'observed',
    sourceVersion: 1,
    asOf: '2026-08-24T08:00:00.000Z',
    correlationId: 'cycle-projection-1',
    freshness: 'current',
    masteryStatus: 'current',
    accessAuditRef: 'learning-access-audit:1',
    activity: {
      tutorAnswers: 0,
      assessmentSubmissions: 1,
      corrections: 0,
      teachbacks: 0,
      completedTasks: 0,
    },
    knowledgePoints: [{
      knowledgePointRef: 'knowledge-point:12',
      stage: 'needs_reinforcement',
      masteryIndex: 50,
      masteryBand: 'needs_consolidation',
      evidenceSummary: { hasCurrentAssessment: true, hasPassedTeachback: false, hasStableRetest: false },
      lastObservedAt: '2026-08-24T08:00:00.000Z',
    }],
  })
  assert.equal('evidenceRefs' in result, false)
  assert.equal('evidenceCount' in result.knowledgePoints[0], false)
})

test('a bound guardian reads a privacy-safe task and knowledge-point overview through LearningProjection', async () => {
  const insight = await observedInsight()
  const relations = new InMemoryLearningAccessRelations({
    actors: [
      { actorRef: 'parent:3', roles: ['parent'], active: true },
      { actorRef: 'student:8', roles: ['student'], active: true },
    ],
    learners: [{ learnerRef: 'student:8', active: true }],
    guardianBindings: [{ guardianRef: 'parent:3', learnerRef: 'student:8' }],
  })
  const source: GuardianLearningOverviewSource = {
    read: async () => ({
      learnerRef: 'student:8',
      child: { displayName: '小明', gradeName: '八年级' },
      tasks: [{
        taskRef: 'daily-task:77',
        title: '复测：代入消元法',
        description: null,
        status: 'pending',
        scheduledFor: '2026-08-25T00:00:00.000Z',
      }],
      facts: [{
        behaviorType: 'practice_submitted',
        knowledgePointRefs: ['knowledge-point:12'],
        result: { score: 67, correct: false },
      }, {
        behaviorType: 'teachback_submitted',
        knowledgePointRefs: ['knowledge-point:12'],
        result: { correct: true },
      }],
    }),
    findKnowledgePoints: async () => [{
      knowledgePointRef: 'knowledge-point:12',
      displayName: '代入消元法',
      chapterTitle: '二元一次方程组',
    }],
  }
  const projection = new LearningProjectionHandler(
    new LearningAccessHandler(relations, new InMemoryLearningAccessAudit(), relations),
    insight,
    new InMemoryLearningProjectionFreshness({ 'student:8': 1 }),
    source,
  )

  const result = await projection.read({
    view: 'guardian_learning_overview',
    actor: { actorId: 'parent:3', role: 'parent' },
    learnerRef: 'student:8',
    context: readContext('guardian-overview'),
  })

  assert.deepEqual(result, {
    view: 'guardian_learning_overview',
    scope: 'guardian_summary',
    learnerRef: 'student:8',
    child: { displayName: '小明', gradeName: '八年级' },
    summary: {
      pendingTasks: 1,
      completedTasks: 0,
      recentMicroAssessments: 1,
      initialMasteryCount: 1,
    },
    tasks: [{
      taskRef: 'daily-task:77',
      title: '复测：代入消元法',
      description: null,
      status: 'pending',
      scheduledFor: '2026-08-25T00:00:00.000Z',
    }],
    weakKnowledgePoints: [{
      knowledgePointRef: 'knowledge-point:12',
      displayName: '代入消元法',
      chapterTitle: '二元一次方程组',
      attempts: 1,
      latestScore: 67,
      initialMastery: true,
    }],
    privacyBoundary: 'learning_summary_without_private_content',
    accessAuditRef: 'learning-access-audit:1',
  })
})

test('an assigned teacher reads aggregate insight with explicit teaching scope', async () => {
  const insight = await observedInsight()
  const relations = new InMemoryLearningAccessRelations({
    actors: [
      { actorRef: 'teacher:5', roles: ['teacher'], active: true },
      { actorRef: 'student:8', roles: ['student'], active: true },
    ],
    learners: [{ learnerRef: 'student:8', active: true }],
    teachingAssignments: [{
      instructorRef: 'teacher:5',
      learnerRef: 'student:8',
      classRef: 'class:2',
      assignmentRole: 'head_teacher',
    }],
  })
  const projection = new LearningProjectionHandler(
    new LearningAccessHandler(relations, new InMemoryLearningAccessAudit(), relations),
    insight,
    new InMemoryLearningProjectionFreshness({ 'student:8': 1 }),
  )

  const result = await projection.read({
    view: 'learner_insight',
    actor: { actorId: 'teacher:5', role: 'teacher' },
    learnerRef: 'student:8',
    context: readContext('teacher-insight'),
  })

  assert.deepEqual(result, {
    view: 'learner_insight',
    scope: 'instructor_summary',
    learnerRef: 'student:8',
    status: 'observed',
    sourceVersion: 1,
    asOf: '2026-08-24T08:00:00.000Z',
    correlationId: 'cycle-projection-1',
    freshness: 'current',
    masteryStatus: 'current',
    accessAuditRef: 'learning-access-audit:1',
    activity: {
      tutorAnswers: 0,
      assessmentSubmissions: 1,
      corrections: 0,
      teachbacks: 0,
      completedTasks: 0,
    },
    knowledgePoints: [{
      knowledgePointRef: 'knowledge-point:12',
      stage: 'needs_reinforcement',
      masteryIndex: 50,
      masteryBand: 'needs_consolidation',
      evidenceSummary: { hasCurrentAssessment: true, hasPassedTeachback: false, hasStableRetest: false },
      evidenceCount: 1,
      assessmentSubmissions: 1,
      perfectAssessments: 0,
      corrections: 0,
      resolvedCorrections: 0,
      teachbacks: 0,
      passedTeachbacks: 0,
      lastObservedAt: '2026-08-24T08:00:00.000Z',
    }],
    evidenceRefs: ['learning-evidence:1'],
    teachingScope: {
      assignments: [{ classRef: 'class:2', coverage: 'class_summary' }],
      fieldPolicy: 'learning_summary_without_private_content',
    },
  })
})

test('a subject-only teacher fails closed until insight can be cropped by subject', async () => {
  const insight = await observedInsight()
  const relations = new InMemoryLearningAccessRelations({
    actors: [{ actorRef: 'teacher:5', roles: ['teacher'], active: true }],
    learners: [{ learnerRef: 'student:8', active: true }],
    teachingAssignments: [{
      instructorRef: 'teacher:5',
      learnerRef: 'student:8',
      classRef: 'class:2',
      assignmentRole: 'subject',
      subjectRefs: ['subject:4'],
    }],
  })
  const projection = new LearningProjectionHandler(
    new LearningAccessHandler(relations, new InMemoryLearningAccessAudit(), relations),
    insight,
    new InMemoryLearningProjectionFreshness({ 'student:8': 1 }),
  )

  await assert.rejects(
    projection.read({
      view: 'learner_insight',
      actor: { actorId: 'teacher:5', role: 'teacher' },
      learnerRef: 'student:8',
      context: readContext('subject-teacher-insight'),
    }),
    error => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )
})

test('an unrelated guardian is denied instead of receiving a projection', async () => {
  const insight = await observedInsight()
  const relations = new InMemoryLearningAccessRelations({
    actors: [{ actorRef: 'parent:3', roles: ['parent'], active: true }],
    learners: [{ learnerRef: 'student:8', active: true }],
  })
  const projection = new LearningProjectionHandler(
    new LearningAccessHandler(relations, new InMemoryLearningAccessAudit(), relations),
    insight,
    new InMemoryLearningProjectionFreshness({ 'student:8': 1 }),
  )

  await assert.rejects(
    projection.read({
      view: 'learner_insight',
      actor: { actorId: 'parent:3', role: 'parent' },
      learnerRef: 'student:8',
      context: readContext('unrelated-guardian'),
    }),
    error => error instanceof LearningCoreError && error.code === 'forbidden',
  )
})

test('a projection reports insufficient_data without invented insight', async () => {
  const relations = new InMemoryLearningAccessRelations({
    actors: [{ actorRef: 'student:8', roles: ['student'], active: true }],
    learners: [{ learnerRef: 'student:8', active: true }],
  })
  const projection = new LearningProjectionHandler(
    new LearningAccessHandler(relations, new InMemoryLearningAccessAudit(), relations),
    new LearnerInsightHandler(
      new InMemoryLearnerInsightStore(),
      new InMemoryLearningEvidence(),
    ),
    new InMemoryLearningProjectionFreshness(),
  )

  const result = await projection.read({
    view: 'learner_insight',
    actor: { actorId: 'student:8', role: 'student' },
    learnerRef: 'student:8',
    context: readContext('empty-insight'),
  })

  assert.deepEqual(result, {
    view: 'learner_insight',
    scope: 'learner_full',
    learnerRef: 'student:8',
    status: 'insufficient_data',
    sourceVersion: 0,
    asOf: null,
    correlationId: null,
    freshness: 'current',
    masteryStatus: 'insufficient_data',
    accessAuditRef: 'learning-access-audit:1',
    activity: {
      tutorAnswers: 0,
      assessmentSubmissions: 0,
      corrections: 0,
      teachbacks: 0,
      completedTasks: 0,
    },
    knowledgePoints: [],
    evidenceRefs: [],
  })
})

test('a lagging projection is marked updating against the evidence version', async () => {
  const insight = await observedInsight()
  const relations = new InMemoryLearningAccessRelations({
    actors: [{ actorRef: 'student:8', roles: ['student'], active: true }],
    learners: [{ learnerRef: 'student:8', active: true }],
  })
  const projection = new LearningProjectionHandler(
    new LearningAccessHandler(relations, new InMemoryLearningAccessAudit(), relations),
    insight,
    new InMemoryLearningProjectionFreshness({ 'student:8': 2 }),
  )

  const result = await projection.read({
    view: 'learner_insight',
    actor: { actorId: 'student:8', role: 'student' },
    learnerRef: 'student:8',
    context: readContext('updating-insight'),
  })

  assert.equal(result.view, 'learner_insight')
  if (result.view !== 'learner_insight') throw new Error('expected learner insight')
  assert.equal(result.freshness, 'updating')
  assert.equal(result.masteryStatus, 'rebuild_required')
  assert.equal(result.sourceVersion, 1)
})

test('an invalid projection query fails with the stable public error', async () => {
  const relations = new InMemoryLearningAccessRelations()
  const projection = new LearningProjectionHandler(
    new LearningAccessHandler(relations, new InMemoryLearningAccessAudit(), relations),
    new LearnerInsightHandler(
      new InMemoryLearnerInsightStore(),
      new InMemoryLearningEvidence(),
    ),
    new InMemoryLearningProjectionFreshness(),
  )

  await assert.rejects(
    projection.read({
      view: 'learner_insight',
      actor: { actorId: 'student:0', role: 'student' },
      learnerRef: 'student:0',
      context: readContext('invalid-insight'),
    }),
    error => error instanceof LearningCoreError && error.code === 'invalid_command',
  )
})

test('a mismatched authorization result fails closed before projection data is returned', async () => {
  const forgedAccess: LearningAccess = {
    authorize: async () => ({
      decision: 'allow',
      reason: 'self',
      capability: 'learner_insight.read',
      learnerRef: 'student:9',
      projectionScope: 'learner_full',
      auditRef: 'learning-access-audit:1',
    }),
    listAuthorizedLearners: async () => { throw new Error('not_used') },
    listAuthorizedClasses: async () => { throw new Error('not_used') },
    listBoundLearners: async () => { throw new Error('not_used') },
    listGuardianRelationManagement: async () => { throw new Error('not_used') },
    unbindGuardianRelation: async () => { throw new Error('not_used') },
    changeRelation: async () => { throw new Error('not_used') },
  }
  const projection = new LearningProjectionHandler(
    forgedAccess,
    await observedInsight(),
    new InMemoryLearningProjectionFreshness({ 'student:8': 1 }),
  )

  await assert.rejects(
    projection.read({
      view: 'learner_insight',
      actor: { actorId: 'student:8', role: 'student' },
      learnerRef: 'student:8',
      context: readContext('mismatched-authorization'),
    }),
    error => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )
})

test('a head teacher reads one privacy-safe, priority-ordered worklist for an authorized class', async () => {
  const insight = await observedInsight()
  const relations = new InMemoryLearningAccessRelations({
    actors: [{ actorRef: 'teacher:5', roles: ['teacher'], active: true }],
    learners: [
      { learnerRef: 'student:8', displayName: '小林', active: true },
      { learnerRef: 'student:9', displayName: '小周', active: true },
      { learnerRef: 'student:10', displayName: '小陈', active: true },
    ],
    teachingAssignments: [
      {
        instructorRef: 'teacher:5',
        learnerRef: 'student:8',
        classRef: 'class:2',
        className: '五年级一班',
        assignmentRole: 'head_teacher',
      },
      {
        instructorRef: 'teacher:5',
        learnerRef: 'student:9',
        classRef: 'class:2',
        className: '五年级一班',
        assignmentRole: 'head_teacher',
      },
      {
        instructorRef: 'teacher:5',
        learnerRef: 'student:10',
        classRef: 'class:3',
        className: '五年级二班',
        assignmentRole: 'head_teacher',
      },
    ],
  })
  const projection = new LearningProjectionHandler(
    new LearningAccessHandler(relations, new InMemoryLearningAccessAudit(), relations),
    insight,
    new InMemoryLearningProjectionFreshness({ 'student:8': 1 }),
  )

  const result = await projection.read({
    view: 'teacher_worklist',
    actor: { actorId: 'teacher:5', role: 'teacher' },
    classRef: 'class:2',
    context: readContext('teacher-worklist'),
  })

  assert.deepEqual(result, {
    view: 'teacher_worklist',
    scope: 'instructor_summary',
    classRef: 'class:2',
    className: '五年级一班',
    accessAuditRef: 'learning-access-audit:1',
    learners: [
      {
        learnerRef: 'student:8',
        displayName: '小林',
        attention: 'needs_reinforcement',
        freshness: 'current',
        asOf: '2026-08-24T08:00:00.000Z',
        stages: {
          needsReinforcement: 1,
          awaitingTeachback: 0,
          initialMastery: 0,
          stableMastery: 0,
        },
      },
      {
        learnerRef: 'student:9',
        displayName: '小周',
        attention: 'insufficient_data',
        freshness: 'current',
        asOf: null,
        stages: {
          needsReinforcement: 0,
          awaitingTeachback: 0,
          initialMastery: 0,
          stableMastery: 0,
        },
      },
    ],
  })
  assert.equal(JSON.stringify(result).includes('evidenceRefs'), false)
  assert.equal(JSON.stringify(result).includes('knowledgePointRef'), false)
})

test('a teacher worklist rejects a class outside the authorized roster before reading insight', async () => {
  let snapshotCount = 0
  const access: LearningAccess = {
    authorize: async () => { throw new Error('not_used') },
    listAuthorizedLearners: async () => ({
      learners: [{
        learnerRef: 'student:8',
        displayName: '小林',
        assignments: [{ classRef: 'class:2', className: '五年级一班' }],
      }],
      auditRef: 'learning-access-audit:51',
    }),
    listAuthorizedClasses: async () => { throw new Error('not_used') },
    listBoundLearners: async () => { throw new Error('not_used') },
    listGuardianRelationManagement: async () => { throw new Error('not_used') },
    unbindGuardianRelation: async () => { throw new Error('not_used') },
    changeRelation: async () => { throw new Error('not_used') },
  }
  const projection = new LearningProjectionHandler(
    access,
    {
      snapshot: async () => {
        snapshotCount += 1
        throw new Error('must_not_read')
      },
    },
    new InMemoryLearningProjectionFreshness(),
  )

  await assert.rejects(
    projection.read({
      view: 'teacher_worklist',
      actor: { actorId: 'teacher:5', role: 'teacher' },
      classRef: 'class:3',
      context: readContext('unauthorized-worklist'),
    }),
    error => error instanceof LearningCoreError && error.code === 'forbidden',
  )
  assert.equal(snapshotCount, 0)
})

async function observedInsight(): Promise<LearnerInsightHandler> {
  const evidence = new InMemoryLearningEvidence()
  const event = assessmentEvent()
  await evidence.record([{
    idempotencyKey: event.eventId,
    learnerRef: event.payload.learnerRef,
    behaviorType: event.payload.behaviorType,
    source: event.payload.source,
    contentRefs: event.payload.contentRefs,
    knowledgePointRefs: event.payload.knowledgePointRefs,
    occurredAt: event.occurredAt,
    result: event.payload.result,
    evidence: {
      refs: ['question:1', 'question:2', 'question:3'],
      assessment: { items: [
        { questionRef: 'question:1', correct: true },
        { questionRef: 'question:2', correct: true },
        { questionRef: 'question:3', correct: false },
      ] },
    },
  } as any], { requestId: 'request:projection-observed', correlationId: event.correlationId })
  const insight = new LearnerInsightHandler(
    new InMemoryLearnerInsightStore(),
    evidence,
  )
  await insight.consume(event)
  return insight
}

function readContext(suffix: string) {
  return {
    requestId: `request:${suffix}`,
    correlationId: `correlation:${suffix}`,
    occurredAt: '2026-08-25T01:00:00.000Z',
  }
}

function assessmentEvent(): LearningEvidenceRecordedEvent {
  return {
    eventId: 'learning-evidence-recorded:1',
    eventType: 'learning-evidence.recorded.v1',
    aggregateRef: 'learning-evidence:1',
    stateVersion: 1,
    correlationId: 'cycle-projection-1',
    occurredAt: '2026-08-24T08:00:00.000Z',
    payload: {
      evidenceRef: 'learning-evidence:1',
      learnerRef: 'student:8',
      behaviorType: 'practice_submitted',
      source: { type: 'practice', ref: 'micro-assessment:41-1' },
      contentRefs: ['lesson:41'],
      knowledgePointRefs: ['knowledge-point:12'],
      result: {
        status: 'completed',
        stateVersion: 1,
        score: 67,
        correct: false,
      },
    },
  }
}

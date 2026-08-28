import type {
  AuthorizedLearnerListQuery,
  AuthorizedLearnerListResult,
  AuthorizedClassListQuery,
  AuthorizedClassListResult,
  BoundLearnerListQuery,
  BoundLearnerListResult,
  AuthorizationDecision,
  AuthorizationQuery,
  GuardianRelationChange,
  GuardianRelationChangeCommand,
  InstructorTeachingScope,
  LearningAccess,
} from '../public/v1'
import {
  LearningAccessInvalidRequestError,
  LearningRelationChangeError,
  LearningAccessUnavailableError,
} from '../public/v1'
import type {
  LearningAccessAudit,
  UnauditedAuthorizationDecision,
} from './learning-access-audit'
import type { LearningAccessRelations } from './learning-access-relations'
import type { GuardianRelationChanges } from './guardian-relation-changes'
import { LearningCoreError } from '../../public/v1/errors'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'

export class LearningAccessHandler implements LearningAccess {
  constructor(
    private readonly relations: LearningAccessRelations,
    private readonly audit: LearningAccessAudit,
    private readonly relationChanges: GuardianRelationChanges,
  ) {}

  async changeRelation(
    command: GuardianRelationChangeCommand,
  ): Promise<GuardianRelationChange> {
    this.assertValidRelationChange(command)
    try {
      return await this.relationChanges.change(command)
    } catch (error) {
      if (error instanceof LearningRelationChangeError) throw error
      throw new LearningCoreError(
        'dependency_unavailable',
        'Guardian relation change is unavailable',
      )
    }
  }

  async authorize(query: AuthorizationQuery): Promise<AuthorizationDecision> {
    this.assertValidQuery(query)
    try {
      const relation = await this.relations.inspect(query.actor.actorId, query.learnerRef)
      const decision = this.decide(query, relation)
      const auditRef = await this.audit.record({ query, decision })
      return { ...decision, auditRef } as AuthorizationDecision
    } catch {
      throw new LearningAccessUnavailableError()
    }
  }

  async listAuthorizedLearners(
    query: AuthorizedLearnerListQuery,
  ): Promise<AuthorizedLearnerListResult> {
    this.assertValidLearnerListQuery(query)
    try {
      const relation = await this.relations.listAuthorizedLearners(query.actor.actorId)
      const validActor = relation.actorActive
        && relation.actorRoles.includes('teacher')
      if (!validActor) {
        await this.audit.record({ query, decision: 'deny', learnerRefs: [] })
        throw new LearningCoreError('forbidden', 'Teacher learning roster is not authorized')
      }
      const learners = relation.learners.flatMap(learner => {
        if (!isCanonicalNumericLearningRef(learner.learnerRef, 'student')) return []
        const displayName = learner.displayName.trim()
        if (!displayName) return []
        const assignments = learner.assignments.flatMap(assignment => {
          const className = assignment.className.trim()
          if (
            assignment.assignmentRole !== 'head_teacher'
            || !isCanonicalNumericLearningRef(assignment.classRef, 'class')
            || !className
          ) return []
          return [{ classRef: assignment.classRef, className }]
        })
        if (assignments.length === 0) return []
        return [{ learnerRef: learner.learnerRef, displayName, assignments }]
      }).sort((left, right) => left.learnerRef.localeCompare(right.learnerRef))
      const auditRef = await this.audit.record({
        query,
        decision: 'allow',
        learnerRefs: learners.map(learner => learner.learnerRef),
      })
      return { learners, auditRef }
    } catch (error) {
      if (error instanceof LearningCoreError && error.code === 'forbidden') throw error
      throw new LearningAccessUnavailableError()
    }
  }

  async listAuthorizedClasses(
    query: AuthorizedClassListQuery,
  ): Promise<AuthorizedClassListResult> {
    this.assertValidClassListQuery(query)
    try {
      const relation = await this.relations.listAuthorizedClasses(query.actor.actorId)
      const validActor = relation.actorActive && relation.actorRoles.includes('teacher')
      if (!validActor) {
        await this.audit.record({ query, decision: 'deny', classRefs: [] })
        throw new LearningCoreError('forbidden', 'Teacher class context is not authorized')
      }
      const classes = relation.classes.flatMap(item => {
        const displayName = item.displayName.trim()
        if (
          item.assignmentRole !== 'head_teacher'
          || !isCanonicalNumericLearningRef(item.classRef, 'class')
          || !displayName
          || !Number.isSafeInteger(item.learnerCount)
          || item.learnerCount < 0
        ) return []
        return [{
          classRef: item.classRef,
          displayName,
          learnerCount: item.learnerCount,
          accessScope: { role: 'head_teacher' as const, coverage: 'class_summary' as const },
        }]
      }).sort((left, right) => left.classRef.localeCompare(right.classRef))
      const unique = new Set<string>()
      if (classes.some(item => unique.has(item.classRef) || !unique.add(item.classRef))) {
        throw new Error('learning_access_duplicate_authorized_class')
      }
      const auditRef = await this.audit.record({
        query,
        decision: 'allow',
        classRefs: classes.map(item => item.classRef),
      })
      return { classes, auditRef }
    } catch (error) {
      if (error instanceof LearningCoreError && error.code === 'forbidden') throw error
      throw new LearningAccessUnavailableError()
    }
  }

  async listBoundLearners(query: BoundLearnerListQuery): Promise<BoundLearnerListResult> {
    this.assertValidBoundLearnerListQuery(query)
    try {
      const relation = await this.relations.listBoundLearners(query.actor.actorId)
      const validActor = relation.actorActive
        && relation.actorRoles.includes('parent')
      if (!validActor) {
        await this.audit.record({ query, decision: 'deny', learnerRefs: [] })
        throw new LearningCoreError('forbidden', 'Parent learning children are not authorized')
      }
      const learners = relation.learners.flatMap(learner => {
        if (!isCanonicalNumericLearningRef(learner.learnerRef, 'student')) return []
        const displayName = learner.displayName.trim()
        return displayName ? [{
          learnerRef: learner.learnerRef,
          displayName,
          accessMode: learner.accessMode,
        }] : []
      }).sort((left, right) => left.learnerRef.localeCompare(right.learnerRef))
      const auditRef = await this.audit.record({
        query,
        decision: 'allow',
        learnerRefs: learners.map(learner => learner.learnerRef),
      })
      return { learners, auditRef }
    } catch (error) {
      if (error instanceof LearningCoreError && error.code === 'forbidden') throw error
      throw new LearningAccessUnavailableError()
    }
  }

  private assertValidQuery(query: AuthorizationQuery): void {
    if (
      ![
        'learner_insight.read',
        'learner_tasks.read',
        'parent_support.send',
        'parent_support.reply',
        'guardian_wrong_question_summary.read',
        'parent_task_summary.read',
        'family_agreement.read',
      ].includes(query.capability)
      || !isCanonicalNumericLearningRef(query.actor.actorId, query.actor.role)
      || !isCanonicalNumericLearningRef(query.learnerRef, 'student')
      || !query.context.requestId.trim()
      || !query.context.correlationId.trim()
      || !this.isCanonicalUtcInstant(query.context.occurredAt)
    ) {
      throw new LearningAccessInvalidRequestError()
    }
  }

  private assertValidLearnerListQuery(query: AuthorizedLearnerListQuery): void {
    if (
      query.capability !== 'learner_insight.read'
      || query.actor.role !== 'teacher'
      || !isCanonicalNumericLearningRef(query.actor.actorId, 'teacher')
      || !query.context.requestId.trim()
      || !query.context.correlationId.trim()
      || !this.isCanonicalUtcInstant(query.context.occurredAt)
    ) {
      throw new LearningAccessInvalidRequestError()
    }
  }

  private assertValidBoundLearnerListQuery(query: BoundLearnerListQuery): void {
    if (
      !['learner_insight.read', 'parent_task_summary.read'].includes(query.capability)
      || query.actor.role !== 'parent'
      || !isCanonicalNumericLearningRef(query.actor.actorId, 'parent')
      || !query.context.requestId.trim()
      || !query.context.correlationId.trim()
      || !this.isCanonicalUtcInstant(query.context.occurredAt)
    ) {
      throw new LearningAccessInvalidRequestError()
    }
  }

  private assertValidClassListQuery(query: AuthorizedClassListQuery): void {
    if (
      query.capability !== 'teacher_class_context.read'
      || query.actor.role !== 'teacher'
      || !isCanonicalNumericLearningRef(query.actor.actorId, 'teacher')
      || !query.context.requestId.trim()
      || !query.context.correlationId.trim()
      || !this.isCanonicalUtcInstant(query.context.occurredAt)
    ) {
      throw new LearningAccessInvalidRequestError()
    }
  }

  private assertValidRelationChange(command: GuardianRelationChangeCommand): void {
    const validRelationshipLabel = command.relationshipLabel === undefined
      || (
        command.action === 'request_guardian_binding'
        && ['father', 'mother', 'guardian', 'other'].includes(command.relationshipLabel)
      )
    const actorCanRequest = command.action === 'request_guardian_binding'
      && command.actor.role === 'parent'
      && command.actor.actorId === command.guardianRef
    const actorCanDecide = (
      command.action === 'confirm_guardian_binding'
      || command.action === 'reject_guardian_binding'
    )
      && (
        (command.actor.role === 'student' && command.actor.actorId === command.learnerRef)
        || command.actor.role === 'admin'
      )
    const actorCanUnbind = command.action === 'unbind_guardian_binding'
      && (
        (command.actor.role === 'parent' && command.actor.actorId === command.guardianRef)
        || (command.actor.role === 'student' && command.actor.actorId === command.learnerRef)
        || command.actor.role === 'admin'
      )
    if (
      (!actorCanRequest && !actorCanDecide && !actorCanUnbind)
      || !validRelationshipLabel
      || !isCanonicalNumericLearningRef(command.actor.actorId, command.actor.role)
      || !isCanonicalNumericLearningRef(command.guardianRef, 'parent')
      || !isCanonicalNumericLearningRef(command.learnerRef, 'student')
      || !command.context.requestId.trim()
      || !command.context.idempotencyKey.trim()
      || !command.context.correlationId.trim()
      || !this.isCanonicalUtcInstant(command.context.occurredAt)
    ) {
      throw new LearningCoreError('invalid_command', 'Guardian relation change command is invalid')
    }
  }

  private decide(
    query: AuthorizationQuery,
    relation: Awaited<ReturnType<LearningAccessRelations['inspect']>>,
  ): UnauditedAuthorizationDecision {
    const validActor = relation.actorActive
      && relation.actorRoles.includes(query.actor.role)
    if (
      validActor
      && relation.learnerActive
      && query.actor.role === 'student'
      && query.actor.actorId === query.learnerRef
      && (
        query.capability === 'learner_insight.read'
        || query.capability === 'learner_tasks.read'
        || query.capability === 'parent_support.reply'
      )
    ) {
      return {
        decision: 'allow',
        reason: 'self',
        capability: query.capability,
        learnerRef: query.learnerRef,
        projectionScope: 'learner_full',
      }
    }
    if (
      validActor
      && relation.learnerActive
      && query.actor.role === 'parent'
      && relation.guardianLinked
      && relation.guardianAccessMode
      && (
        query.capability === 'learner_insight.read'
        || query.capability === 'parent_support.send'
        || query.capability === 'guardian_wrong_question_summary.read'
        || query.capability === 'parent_task_summary.read'
        || query.capability === 'family_agreement.read'
      )
    ) {
      return {
        decision: 'allow',
        reason: relation.guardianAccessMode,
        accessMode: relation.guardianAccessMode,
        capability: query.capability,
        parentRef: query.actor.actorId,
        learnerRef: query.learnerRef,
        projectionScope: 'guardian_summary',
      }
    }
    const teachingAssignments: InstructorTeachingScope['assignments'] = []
    for (const assignment of relation.instructorAssignments) {
      if (!isCanonicalNumericLearningRef(assignment.classRef, 'class')) continue
      if (assignment.assignmentRole === 'head_teacher') {
        teachingAssignments.push({
          classRef: assignment.classRef,
          coverage: 'class_summary',
        })
        continue
      }
      const subjectRefs = [...new Set(assignment.subjectRefs)]
        .filter(subjectRef => isCanonicalNumericLearningRef(subjectRef, 'subject'))
        .sort()
      if (subjectRefs.length === 0) continue
      teachingAssignments.push({
        classRef: assignment.classRef,
        coverage: 'subject_summary',
        subjectRefs,
      })
    }
    if (
      validActor
      && relation.learnerActive
      && query.actor.role === 'teacher'
      && query.capability === 'learner_insight.read'
      && teachingAssignments.length > 0
    ) {
      return {
        decision: 'allow',
        reason: 'teaching_assignment',
        capability: query.capability,
        learnerRef: query.learnerRef,
        projectionScope: 'instructor_summary',
        teachingScope: {
          assignments: teachingAssignments,
          fieldPolicy: 'learning_summary_without_private_content',
        },
      }
    }
    return {
      decision: 'deny',
      reason: 'not_authorized',
      capability: query.capability,
      learnerRef: query.learnerRef,
    }
  }

  private isCanonicalUtcInstant(value: string): boolean {
    const timestamp = Date.parse(value)
    return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value
  }
}

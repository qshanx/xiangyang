import type {
  AuthorizedLearnerListQuery,
  AuthorizedLearnerListResult,
  AuthorizedClassListQuery,
  AuthorizedClassListResult,
  BoundLearnerListQuery,
  BoundLearnerListResult,
  GuardianRelationManagementQuery,
  GuardianRelationManagementResult,
  AuthorizationDecision,
  AuthorizationQuery,
  GuardianRelationChange,
  GuardianRelationChangeCommand,
  InstructorTeachingScope,
  LearningAccess,
  UnbindGuardianRelationCommand,
  UnbindGuardianRelationResult,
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

  async listGuardianRelationManagement(query: GuardianRelationManagementQuery): Promise<GuardianRelationManagementResult> {
    this.assertValidManagementQuery(query)
    let state
    try { state = await this.relations.listGuardianRelationManagement(query.actor.actorId) } catch { throw new LearningAccessUnavailableError() }
    if (!state.actorActive || !state.actorRoles.includes('parent')) {
      await this.recordManagementAudit({ actorRef: query.actor.actorId, actorRole: 'parent', operation: 'list_guardian_relation_management', context: query.context, decision: 'deny', outcome: 'forbidden' })
      throw new LearningCoreError('forbidden', 'Guardian relation management is not authorized')
    }
    const auditRef = await this.recordManagementAudit({ actorRef: query.actor.actorId, actorRole: 'parent', operation: 'list_guardian_relation_management', context: query.context, decision: 'allow', outcome: 'allowed' })
    if (state.sharedSelf) return { mode: 'shared_self', auditRef }
    const relations = state.relations.flatMap(item => {
      if (!isCanonicalNumericLearningRef(item.relationRef, 'guardian-relation') || !item.displayName.trim()) return []
      return [{ relationRef: item.relationRef, displayName: item.displayName.trim(), ...(item.relationshipLabel ? { relationshipLabel: item.relationshipLabel } : {}) }]
    }).sort((a, b) => Number(a.relationRef.slice(18)) - Number(b.relationRef.slice(18)))
    return { mode: 'guardian_binding', relations, auditRef }
  }

  async unbindGuardianRelation(command: UnbindGuardianRelationCommand): Promise<UnbindGuardianRelationResult> {
    this.assertValidManagedUnbind(command)
    let result
    try { result = await this.relationChanges.unbindManaged(command) } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningAccessUnavailableError()
    }
    if (result.outcome === 'unbound') return result
    const auditRef = await this.recordManagementAudit({ actorRef: command.actor.actorId, actorRole: 'parent', operation: 'unbind_guardian_relation', context: command.context, decision: 'deny', outcome: 'access_revoked', relationRef: command.relationRef })
    return { outcome: 'access_revoked', auditRef }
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
            !isCanonicalNumericLearningRef(assignment.classRef, 'class')
            || !className
          ) return []
          if (
            assignment.assignmentRole === 'subject'
            && !assignment.subjectRefs.some(subjectRef => isCanonicalNumericLearningRef(subjectRef, 'subject'))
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
    if (!this.isValidClassListQuery(query)) {
      const actorRef = this.canonicalTeacherAuditRef(query)
      if (actorRef) {
        try {
          await this.audit.record({
            actorRef,
            actorRole: 'teacher',
            capability: 'teacher_class_context.read',
            context: this.safeClassAuditContext(query),
            decision: 'deny',
            outcome: 'invalid_input',
            reasonCode: 'invalid_input',
            classRefs: [],
          })
        } catch {
          this.reportClassListOperationalFailure('invalid_input_audit_failed')
          throw new LearningCoreError(
            'dependency_unavailable',
            'Teacher class context is unavailable',
          )
        }
      } else {
        this.reportClassListOperationalFailure('invalid_input_actor_unresolved')
      }
      throw new LearningCoreError(
        'invalid_command',
        'Teacher class context query is invalid',
      )
    }
    let relation
    try {
      relation = await this.relations.listAuthorizedClasses(query.actor.actorId)
    } catch {
      await this.recordClassListAudit({
        actorRef: query.actor.actorId,
        actorRole: 'teacher',
        capability: query.capability,
        context: query.context,
        decision: 'deny',
        outcome: 'dependency_failure',
        reasonCode: 'dependency_failure',
        classRefs: [],
      }, 'dependency_failure_audit_failed')
      throw new LearningCoreError(
        'dependency_unavailable',
        'Teacher class context is unavailable',
      )
    }
    const validActor = relation.actorActive
      && relation.actorRoles.includes('teacher')
      && relation.classes.length > 0
    if (!validActor) {
      await this.recordClassListAudit({
        actorRef: query.actor.actorId,
        actorRole: 'teacher',
        capability: query.capability,
        context: query.context,
        decision: 'deny',
        outcome: 'forbidden',
        reasonCode: 'not_head_teacher',
        classRefs: [],
      }, 'forbidden_audit_failed')
      throw new LearningCoreError('forbidden', 'Teacher class context is not authorized')
    }
    const classesByRef = new Map<string, AuthorizedClassListResult['classes'][number]>()
    let invalidRelation = false
    for (const item of relation.classes) {
      const displayName = typeof item.displayName === 'string' ? item.displayName.trim() : ''
      if (
        !isCanonicalNumericLearningRef(item.classRef, 'class')
        || !displayName
        || !Number.isSafeInteger(item.learnerCount)
        || item.learnerCount < 0
      ) {
        invalidRelation = true
        break
      }
      const accessScope = item.assignmentRole === 'head_teacher'
        ? { role: 'head_teacher' as const, coverage: 'class_summary' as const }
        : (() => {
            const subjectRefs = [...new Set(item.subjectRefs)]
              .filter(subjectRef => isCanonicalNumericLearningRef(subjectRef, 'subject'))
              .sort()
            return subjectRefs.length > 0
              ? { role: 'subject' as const, coverage: 'subject_summary' as const, subjectRefs }
              : null
          })()
      if (!accessScope) {
        continue
      }
      const next = { classRef: item.classRef, displayName, learnerCount: item.learnerCount, accessScope }
      const existing = classesByRef.get(item.classRef)
      if (existing && JSON.stringify(existing) !== JSON.stringify(next)) {
        invalidRelation = true
        break
      }
      classesByRef.set(item.classRef, next)
    }
    if (invalidRelation) {
      await this.recordClassListAudit({
        actorRef: query.actor.actorId,
        actorRole: 'teacher',
        capability: query.capability,
        context: query.context,
        decision: 'deny',
        outcome: 'invalid_state',
        reasonCode: 'invalid_relation',
        classRefs: [],
      }, 'invalid_state_audit_failed')
      throw new LearningCoreError('invalid_state', 'Teacher class relation is invalid')
    }
    if (classesByRef.size === 0) {
      await this.recordClassListAudit({
        actorRef: query.actor.actorId,
        actorRole: 'teacher',
        capability: query.capability,
        context: query.context,
        decision: 'deny',
        outcome: 'forbidden',
        reasonCode: 'not_head_teacher',
        classRefs: [],
      }, 'forbidden_audit_failed')
      throw new LearningCoreError('forbidden', 'Teacher class context is not authorized')
    }
    const classes = [...classesByRef.values()]
      .sort((left, right) => left.classRef.localeCompare(right.classRef))
    const auditRef = await this.recordClassListAudit({
        actorRef: query.actor.actorId,
        actorRole: 'teacher',
        capability: query.capability,
        context: query.context,
        decision: 'allow',
        outcome: 'allowed',
        reasonCode: 'authorized',
        classRefs: classes.map(item => item.classRef),
      }, 'allow_audit_failed')
    return { classes, auditRef }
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
        'learning_report.read',
        'learner_insight.read',
        'learner_tasks.read',
        'learner_attention.read',
        'learner_activity.read',
        'parent_support.send',
        'parent_support.reply',
        'guardian_wrong_question_summary.read',
        'parent_task_summary.read',
        'family_agreement.read',
        'periodic_learning_summary.read',
        'collaboration_reminder.send',
        'collaboration_reminder.read',
        'teacher_task.cancel',
        'teacher_task.feedback.write',
        'teacher_task.note.write',
        'teacher_task.recovery.read',
        'teacher_task.follow_up.self',
        'teacher_task.history.self',
        'teacher_task.history.guardian',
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
      ![
        'learner_insight.read',
        'teacher_task.assign',
        'teacher_task.cancel',
        'teacher_task.feedback.write',
        'teacher_task.note.write',
        'teacher_task.recovery.read',
      ].includes(query.capability)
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
      ![
        'learner_insight.read',
        'parent_task_summary.read',
        'teacher_task.history.guardian',
      ].includes(query.capability)
      || query.actor.role !== 'parent'
      || !isCanonicalNumericLearningRef(query.actor.actorId, 'parent')
      || !query.context.requestId.trim()
      || !query.context.correlationId.trim()
      || !this.isCanonicalUtcInstant(query.context.occurredAt)
    ) {
      throw new LearningAccessInvalidRequestError()
    }
  }

  private isValidClassListQuery(query: AuthorizedClassListQuery): boolean {
    return query?.capability === 'teacher_class_context.read'
      && query?.actor?.role === 'teacher'
      && isCanonicalNumericLearningRef(query.actor.actorId, 'teacher')
      && typeof query?.context?.requestId === 'string'
      && query.context.requestId.trim().length > 0
      && typeof query.context.correlationId === 'string'
      && query.context.correlationId.trim().length > 0
      && this.isCanonicalUtcInstant(query.context.occurredAt)
  }

  private canonicalTeacherAuditRef(query: AuthorizedClassListQuery): string | null {
    const actorRef = (query as any)?.actor?.actorId
    return typeof actorRef === 'string' && isCanonicalNumericLearningRef(actorRef, 'teacher')
      ? actorRef
      : null
  }

  private safeClassAuditContext(query: AuthorizedClassListQuery) {
    const context = (query as any)?.context
    return {
      requestId: typeof context?.requestId === 'string' && context.requestId.trim() ? context.requestId.trim() : 'unresolved',
      correlationId: typeof context?.correlationId === 'string' && context.correlationId.trim() ? context.correlationId.trim() : 'unresolved',
      occurredAt: typeof context?.occurredAt === 'string' && this.isCanonicalUtcInstant(context.occurredAt) ? context.occurredAt : 'unresolved',
    }
  }

  private async recordClassListAudit(
    entry: Parameters<LearningAccessAudit['record']>[0],
    failureEvent: 'dependency_failure_audit_failed' | 'forbidden_audit_failed' | 'invalid_state_audit_failed' | 'allow_audit_failed',
  ): Promise<string> {
    try {
      return await this.audit.record(entry)
    } catch {
      this.reportClassListOperationalFailure(failureEvent)
      throw new LearningCoreError(
        'dependency_unavailable',
        'Teacher class context is unavailable',
      )
    }
  }

  private reportClassListOperationalFailure(event:
    | 'invalid_input_actor_unresolved'
    | 'invalid_input_audit_failed'
    | 'dependency_failure_audit_failed'
    | 'forbidden_audit_failed'
    | 'invalid_state_audit_failed'
    | 'allow_audit_failed') {
    console.error(`[learning_access.list_authorized_classes] ${event}`)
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

  private assertValidManagementQuery(query: GuardianRelationManagementQuery): void {
    if (query?.actor?.role !== 'parent' || !isCanonicalNumericLearningRef(query.actor.actorId, 'parent') || typeof query?.context?.requestId !== 'string' || !query.context.requestId.trim() || typeof query.context.correlationId !== 'string' || !query.context.correlationId.trim() || !this.isCanonicalUtcInstant(query.context.occurredAt)) throw new LearningAccessInvalidRequestError()
  }

  private assertValidManagedUnbind(command: UnbindGuardianRelationCommand): void {
    this.assertValidManagementQuery(command)
    if (!isCanonicalNumericLearningRef(command.relationRef, 'guardian-relation') || typeof command.context.idempotencyKey !== 'string' || !command.context.idempotencyKey.trim() || command.context.idempotencyKey.length > 100) throw new LearningAccessInvalidRequestError()
  }

  private async recordManagementAudit(entry: Extract<Parameters<LearningAccessAudit['record']>[0], { operation: string }>): Promise<string> {
    try { return await this.audit.record(entry) } catch { throw new LearningAccessUnavailableError() }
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
        || query.capability === 'learner_attention.read'
        || query.capability === 'learner_activity.read'
        || query.capability === 'parent_support.reply'
        || query.capability === 'teacher_task.follow_up.self'
        || query.capability === 'teacher_task.history.self'
        || query.capability === 'periodic_learning_summary.read'
        || query.capability === 'collaboration_reminder.read'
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
        || query.capability === 'learning_report.read'
        || query.capability === 'parent_support.send'
        || query.capability === 'guardian_wrong_question_summary.read'
        || query.capability === 'parent_task_summary.read'
        || query.capability === 'family_agreement.read'
        || query.capability === 'teacher_task.history.guardian'
        || query.capability === 'periodic_learning_summary.read'
        || query.capability === 'collaboration_reminder.send'
        || query.capability === 'collaboration_reminder.read'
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
      && (
        query.capability === 'learner_insight.read'
        || query.capability === 'teacher_task.cancel'
        || query.capability === 'teacher_task.feedback.write'
        || query.capability === 'teacher_task.note.write'
        || query.capability === 'teacher_task.recovery.read'
        || query.capability === 'periodic_learning_summary.read'
        || query.capability === 'collaboration_reminder.send'
        || query.capability === 'collaboration_reminder.read'
      )
      && teachingAssignments.length > 0
      && (
        (query.capability !== 'collaboration_reminder.send' && query.capability !== 'collaboration_reminder.read')
        || teachingAssignments.some(assignment => assignment.coverage === 'class_summary')
      )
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

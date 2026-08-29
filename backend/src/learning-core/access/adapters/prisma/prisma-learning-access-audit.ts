import type {
  LearningAccessAudit,
  LearningAccessAuditRecord,
} from '../../implementation/learning-access-audit'
import { readCanonicalNumericLearningRef } from '../../../implementation/canonical-learning-ref'

type LearningAccessAuditStore = {
  auditLog: {
    create(args: unknown): Promise<{ id: number }>
  }
}

export class PrismaLearningAccessAudit implements LearningAccessAudit {
  constructor(private readonly store: LearningAccessAuditStore) {}

  async record(entry: LearningAccessAuditRecord): Promise<string> {
    if ('operation' in entry && entry.operation === 'capture_authorized_class_roster') {
      const actorId = this.readId(entry.actorRef, 'teacher')
      if (!actorId) throw new Error('learning_access_invalid_audit_reference')
      const audit = await this.store.auditLog.create({
        data: {
          userId: actorId,
          auditType: 'learning_access',
          targetType: 'teacher_class_roster',
          targetId: actorId,
          action: entry.operation,
          afterValue: {
            decision: entry.decision,
            outcome: entry.outcome,
            reasonCode: entry.reasonCode,
            capability: entry.capability,
            actorRole: entry.actorRole,
            classRef: entry.classRef,
            learnerRefs: entry.learnerRefs,
            ...(entry.rosterRevision ? { rosterRevision: entry.rosterRevision } : {}),
            requestId: entry.context.requestId,
            correlationId: entry.context.correlationId,
            occurredAt: entry.context.occurredAt,
          },
          isSuspicious: entry.decision === 'deny' ? 1 : 0,
        },
      })
      return `learning-access-audit:${audit.id}`
    }
    if ('operation' in entry) {
      const actorId = this.readId(entry.actorRef, 'parent')
      if (!actorId) throw new Error('learning_access_invalid_audit_reference')
      const audit = await this.store.auditLog.create({
        data: {
          userId: actorId,
          auditType: 'learning_access',
          targetType: 'guardian_relation_management',
          targetId: actorId,
          action: entry.operation,
          afterValue: {
            decision: entry.decision,
            outcome: entry.outcome,
            actorRole: entry.actorRole,
            ...(entry.relationRef ? { relationRef: entry.relationRef } : {}),
            requestId: entry.context.requestId,
            correlationId: entry.context.correlationId,
            occurredAt: entry.context.occurredAt,
          },
          isSuspicious: entry.decision === 'deny' ? 1 : 0,
        },
      })
      return `learning-access-audit:${audit.id}`
    }
    if ('classRefs' in entry) {
      const actorId = this.readId(entry.actorRef, 'teacher')
      if (!actorId) throw new Error('learning_access_invalid_audit_reference')
      const audit = await this.store.auditLog.create({
        data: {
          userId: actorId,
          auditType: 'learning_access',
          targetType: 'teacher_class_context',
          targetId: actorId,
          action: 'list_authorized_classes',
          afterValue: {
            decision: entry.decision,
            outcome: entry.outcome,
            reasonCode: entry.reasonCode,
            capability: entry.capability,
            actorRole: entry.actorRole,
            classRefs: entry.classRefs,
            requestId: entry.context.requestId,
            correlationId: entry.context.correlationId,
            occurredAt: entry.context.occurredAt,
          },
          isSuspicious: entry.decision === 'deny' ? 1 : 0,
        },
      })
      return `learning-access-audit:${audit.id}`
    }
    if ('learnerRefs' in entry) {
      const parentList = entry.query.actor.role === 'parent'
      const actorId = this.readId(entry.query.actor.actorId, parentList ? 'parent' : 'teacher')
      if (!actorId) throw new Error('learning_access_invalid_audit_reference')
      const audit = await this.store.auditLog.create({
        data: {
          userId: actorId,
          auditType: 'learning_access',
          targetType: parentList ? 'learner_insight_children' : 'learner_insight_roster',
          targetId: actorId,
          action: parentList ? 'list_bound_learners' : 'list_authorized_learners',
          afterValue: {
            decision: entry.decision,
            capability: entry.query.capability,
            actorRole: entry.query.actor.role,
            learnerRefs: entry.learnerRefs,
            requestId: entry.query.context.requestId,
            correlationId: entry.query.context.correlationId,
            occurredAt: entry.query.context.occurredAt,
          },
          isSuspicious: entry.decision === 'deny' ? 1 : 0,
        },
      })
      return `learning-access-audit:${audit.id}`
    }
    const actorId = this.readId(entry.query.actor.actorId)
    const learnerId = this.readId(entry.query.learnerRef, 'student')
    if (!actorId || !learnerId) throw new Error('learning_access_invalid_audit_reference')

    const projectionScope = entry.decision.decision === 'allow'
      ? entry.decision.projectionScope
      : undefined
    const teachingScope = entry.decision.decision === 'allow'
      && entry.decision.reason === 'teaching_assignment'
      ? entry.decision.teachingScope
      : undefined
    const accessMode = entry.decision.decision === 'allow'
      && (entry.decision.reason === 'shared_self' || entry.decision.reason === 'guardian_binding')
      ? entry.decision.accessMode
      : undefined
    const audit = await this.store.auditLog.create({
      data: {
        userId: actorId,
        auditType: 'learning_access',
        targetType: 'learner_insight',
        targetId: learnerId,
        action: 'authorize',
        afterValue: {
          decision: entry.decision.decision,
          reason: entry.decision.reason,
          capability: entry.decision.capability,
          ...(projectionScope ? { projectionScope } : {}),
          ...(accessMode ? { accessMode } : {}),
          ...(teachingScope ? { teachingScope } : {}),
          actorRole: entry.query.actor.role,
          requestId: entry.query.context.requestId,
          correlationId: entry.query.context.correlationId,
          occurredAt: entry.query.context.occurredAt,
        },
        isSuspicious: entry.decision.decision === 'deny' ? 1 : 0,
      },
    })
    return `learning-access-audit:${audit.id}`
  }

  private readId(ref: string, expectedPrefix?: string): number | null {
    const prefixes = expectedPrefix
      ? [expectedPrefix]
      : ['student', 'parent', 'teacher', 'admin']
    for (const prefix of prefixes) {
      const id = readCanonicalNumericLearningRef(ref, prefix)
      if (id !== null) return id
    }
    return null
  }
}

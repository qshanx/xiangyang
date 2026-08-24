import type {
  LearningAccessAudit,
  LearningAccessAuditRecord,
} from '../../implementation/learning-access-audit'

type LearningAccessAuditStore = {
  auditLog: {
    create(args: unknown): Promise<{ id: number }>
  }
}

export class PrismaLearningAccessAudit implements LearningAccessAudit {
  constructor(private readonly store: LearningAccessAuditStore) {}

  async record(entry: LearningAccessAuditRecord): Promise<string> {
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
    const match = /^(student|parent|teacher|admin):([1-9]\d*)$/.exec(ref)
    if (!match || (expectedPrefix && match[1] !== expectedPrefix)) return null
    return Number(match[2])
  }
}

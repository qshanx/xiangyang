import { guardianRelationFingerprint, managedGuardianRelationUnbindFingerprint } from '../../implementation/guardian-relation-fingerprint'
import { nextGuardianRelationStatus } from '../../implementation/guardian-relation-state-machine'
import type { GuardianRelationChanges, ManagedGuardianRelationUnbind } from '../../implementation/guardian-relation-changes'
import type {
  GuardianRelationChange,
  GuardianRelationChangeCommand,
  GuardianRelationshipLabel,
  UnbindGuardianRelationCommand,
} from '../../public/v1'
import { LearningRelationChangeError } from '../../public/v1'
import { readCanonicalNumericLearningRef } from '../../../implementation/canonical-learning-ref'

type UserRow = {
  id: number
  status: number
  roles: Array<{ role: { name: string } }>
}

type RelationStateRow = {
  id: number
  parentId: number
  childId: number
  relationshipLabel: string | null
  status: GuardianRelationChange['status']
  version: number
}

type RelationEventRow = {
  id: number
  relationStateId: number
  parentId: number
  childId: number
  relationshipLabel: string | null
  toStatus: GuardianRelationChange['status']
  stateVersion: number
  inputHash: string
  correlationId: string
  changedAt: Date | string
}

type GuardianRelationTransaction = {
  user: {
    findMany(args: unknown): Promise<UserRow[]>
  }
  guardianRelationEvent: {
    findUnique(args: unknown): Promise<RelationEventRow | null>
    create(args: unknown): Promise<RelationEventRow>
  }
  guardianRelationState: {
    findUnique(args: unknown): Promise<RelationStateRow | null>
    create(args: unknown): Promise<RelationStateRow>
    updateMany(args: unknown): Promise<{ count: number }>
  }
  parentChild: {
    upsert(args: unknown): Promise<unknown>
    deleteMany(args: unknown): Promise<{ count: number }>
  }
  auditLog: {
    create(args: unknown): Promise<{ id: number }>
  }
}

type GuardianRelationStore = GuardianRelationTransaction & {
  $transaction<T>(work: (transaction: GuardianRelationTransaction) => Promise<T>): Promise<T>
}

export class PrismaGuardianRelationChanges implements GuardianRelationChanges {
  constructor(private readonly store: GuardianRelationStore) {}

  async change(command: GuardianRelationChangeCommand): Promise<GuardianRelationChange> {
    const parentId = this.readId(command.guardianRef, 'parent')
    const childId = this.readId(command.learnerRef, 'student')
    const actorId = this.readId(command.actor.actorId, command.actor.role)
    if (!parentId || !childId || !actorId) {
      throw new LearningRelationChangeError('forbidden')
    }
    const fingerprint = guardianRelationFingerprint(command)
    try {
      return await this.store.$transaction(async transaction => {
        const replay = await transaction.guardianRelationEvent.findUnique({
          where: {
            actorRef_idempotencyKey: {
              actorRef: command.actor.actorId,
              idempotencyKey: command.context.idempotencyKey,
            },
          },
        })
        if (replay) {
          if (replay.inputHash !== fingerprint) {
            throw new LearningRelationChangeError('idempotency_conflict')
          }
          return this.resultFromEvent(replay, true)
        }

        await this.assertActors(transaction, command, actorId, parentId, childId)
        const current = await transaction.guardianRelationState.findUnique({
          where: { parentId_childId: { parentId, childId } },
        })
        const changedAt = new Date(command.context.occurredAt)
        const next = await this.transition(
          transaction,
          command,
          current,
          parentId,
          childId,
          changedAt,
        )
        await this.syncActiveProjection(transaction, command, next)
        const event = await transaction.guardianRelationEvent.create({
          data: {
            relationStateId: next.id,
            parentId,
            childId,
            actorRef: command.actor.actorId,
            action: command.action,
            fromStatus: current?.status ?? null,
            toStatus: next.status,
            relationshipLabel: next.relationshipLabel,
            stateVersion: next.version,
            idempotencyKey: command.context.idempotencyKey,
            inputHash: fingerprint,
            requestId: command.context.requestId,
            correlationId: command.context.correlationId,
            changedAt,
          },
        })
        return this.resultFromEvent(event, false)
      })
    } catch (error) {
      if (error instanceof LearningRelationChangeError) {
        await this.recordRejectedAttempt(command, actorId, childId, error.code)
        throw error
      }
      const replay = await this.store.guardianRelationEvent.findUnique({
        where: {
          actorRef_idempotencyKey: {
            actorRef: command.actor.actorId,
            idempotencyKey: command.context.idempotencyKey,
          },
        },
      })
      if (!replay) throw error
      if (replay.inputHash !== fingerprint) {
        throw new LearningRelationChangeError('idempotency_conflict')
      }
      return this.resultFromEvent(replay, true)
    }
  }

  async unbindManaged(command: UnbindGuardianRelationCommand): Promise<ManagedGuardianRelationUnbind> {
    const parentId = this.readId(command.actor.actorId, 'parent')
    const relationId = this.readId(command.relationRef, 'guardian-relation')
    if (!parentId || !relationId) return { outcome: 'access_revoked' }
    const fingerprint = managedGuardianRelationUnbindFingerprint(command)
    try {
      return await this.store.$transaction(async transaction => {
        const replay = await transaction.guardianRelationEvent.findUnique({ where: { actorRef_idempotencyKey: { actorRef: command.actor.actorId, idempotencyKey: command.context.idempotencyKey } } })
        if (replay) {
          if (replay.inputHash !== fingerprint) throw new LearningRelationChangeError('idempotency_conflict')
          return replay.toStatus === 'unbound'
            ? { outcome: 'unbound' as const, relationRef: `guardian-relation:${replay.relationStateId}`, auditRef: `guardian-relation-event:${replay.id}`, replayed: true }
            : { outcome: 'access_revoked' as const }
        }
        const users = await transaction.user.findMany({ where: { id: parentId }, select: { id: true, status: true, roles: { select: { role: { select: { name: true } } } } } })
        const parent = users[0]
        if (parent?.status !== 1 || !parent.roles.some(item => item.role.name === 'parent')) return { outcome: 'access_revoked' as const }
        const current = await transaction.guardianRelationState.findUnique({ where: { id: relationId } })
        if (!current || current.parentId !== parentId || current.status !== 'active') return { outcome: 'access_revoked' as const }
        const changedAt = new Date(command.context.occurredAt)
        const update = await transaction.guardianRelationState.updateMany({ where: { id: current.id, status: 'active', version: current.version }, data: { status: 'unbound', version: { increment: 1 }, unboundAt: changedAt } })
        if (update.count !== 1) return { outcome: 'access_revoked' as const }
        const next = await transaction.guardianRelationState.findUnique({ where: { id: relationId } })
        if (!next) throw new Error('guardian_relation_state_missing_after_unbind')
        await transaction.parentChild.deleteMany({ where: { parentId, childId: current.childId } })
        const event = await transaction.guardianRelationEvent.create({ data: { relationStateId: next.id, parentId, childId: next.childId, actorRef: command.actor.actorId, action: 'unbind_guardian_binding', fromStatus: 'active', toStatus: 'unbound', relationshipLabel: next.relationshipLabel, stateVersion: next.version, idempotencyKey: command.context.idempotencyKey, inputHash: fingerprint, requestId: command.context.requestId, correlationId: command.context.correlationId, changedAt } })
        return { outcome: 'unbound' as const, relationRef: command.relationRef, auditRef: `guardian-relation-event:${event.id}`, replayed: false }
      })
    } catch (error) {
      if (error instanceof LearningRelationChangeError) throw error
      throw error
    }
  }

  private async assertActors(
    transaction: GuardianRelationTransaction,
    command: GuardianRelationChangeCommand,
    actorId: number,
    parentId: number,
    childId: number,
  ): Promise<void> {
    const users = await transaction.user.findMany({
      where: { id: { in: [...new Set([actorId, parentId, childId])] } },
      select: {
        id: true,
        status: true,
        roles: { select: { role: { select: { name: true } } } },
      },
    })
    const actor = users.find(user => user.id === actorId)
    const parent = users.find(user => user.id === parentId)
    const learner = users.find(user => user.id === childId)
    const hasRole = (user: UserRow | undefined, role: string) => (
      user?.roles.some(item => item.role.name === role) === true
    )
    const activeTargetsRequired = command.action !== 'unbind_guardian_binding'
    if (
      actor?.status !== 1
      || !hasRole(actor, command.actor.role)
      || !hasRole(parent, 'parent')
      || !hasRole(learner, 'student')
      || (activeTargetsRequired && (parent?.status !== 1 || learner?.status !== 1))
    ) {
      throw new LearningRelationChangeError('forbidden')
    }
  }

  private async transition(
    transaction: GuardianRelationTransaction,
    command: GuardianRelationChangeCommand,
    current: RelationStateRow | null,
    parentId: number,
    childId: number,
    changedAt: Date,
  ): Promise<RelationStateRow> {
    const nextStatus = nextGuardianRelationStatus(command.action, current?.status ?? null)
    if (!current) {
      return transaction.guardianRelationState.create({
        data: {
          parentId,
          childId,
          relationshipLabel: command.relationshipLabel ?? null,
          status: nextStatus,
          version: 1,
          requestedAt: changedAt,
        },
      })
    }
    const data: Record<string, unknown> = {
      status: nextStatus,
      version: { increment: 1 },
    }
    if (command.action === 'request_guardian_binding') {
      data.relationshipLabel = command.relationshipLabel ?? current.relationshipLabel
      data.requestedAt = changedAt
      data.confirmedAt = null
      data.rejectedAt = null
      data.unboundAt = null
    } else if (command.action === 'confirm_guardian_binding') {
      data.confirmedAt = changedAt
    } else if (command.action === 'reject_guardian_binding') {
      data.rejectedAt = changedAt
    } else {
      data.unboundAt = changedAt
    }
    const update = await transaction.guardianRelationState.updateMany({
      where: { id: current.id, status: current.status, version: current.version },
      data,
    })
    if (update.count !== 1) {
      throw new LearningRelationChangeError('invalid_state')
    }
    const next = await transaction.guardianRelationState.findUnique({
      where: { parentId_childId: { parentId, childId } },
    })
    if (!next) throw new Error('guardian_relation_state_missing_after_update')
    return next
  }

  private async syncActiveProjection(
    transaction: GuardianRelationTransaction,
    command: GuardianRelationChangeCommand,
    state: RelationStateRow,
  ): Promise<void> {
    if (state.status === 'active') {
      await transaction.parentChild.upsert({
        where: { parentId_childId: { parentId: state.parentId, childId: state.childId } },
        create: {
          parentId: state.parentId,
          childId: state.childId,
          relation: state.relationshipLabel,
        },
        update: { relation: state.relationshipLabel },
      })
      return
    }
    if (command.action === 'reject_guardian_binding' || command.action === 'unbind_guardian_binding') {
      await transaction.parentChild.deleteMany({
        where: { parentId: state.parentId, childId: state.childId },
      })
    }
  }

  private resultFromEvent(event: RelationEventRow, replayed: boolean): GuardianRelationChange {
    const relationshipLabel = this.readRelationshipLabel(event.relationshipLabel)
    return {
      relationRef: `guardian-relation:${event.relationStateId}`,
      guardianRef: `parent:${event.parentId}`,
      learnerRef: `student:${event.childId}`,
      ...(relationshipLabel ? { relationshipLabel } : {}),
      status: event.toStatus,
      stateVersion: event.stateVersion,
      correlationId: event.correlationId,
      changedAt: new Date(event.changedAt).toISOString(),
      auditRef: `guardian-relation-event:${event.id}`,
      replayed,
    }
  }

  private readId(ref: string, expectedPrefix: string): number | null {
    return readCanonicalNumericLearningRef(ref, expectedPrefix)
  }

  private readRelationshipLabel(value: string | null): GuardianRelationshipLabel | undefined {
    if (value === 'father' || value === 'mother' || value === 'guardian' || value === 'other') {
      return value
    }
    return undefined
  }

  private async recordRejectedAttempt(
    command: GuardianRelationChangeCommand,
    actorId: number,
    childId: number,
    code: LearningRelationChangeError['code'],
  ): Promise<void> {
    await this.store.auditLog.create({
      data: {
        userId: actorId,
        auditType: 'guardian_relation',
        targetType: 'guardian_relation',
        targetId: childId,
        action: command.action,
        afterValue: {
          result: 'rejected',
          errorCode: code,
          guardianRef: command.guardianRef,
          learnerRef: command.learnerRef,
          requestId: command.context.requestId,
          correlationId: command.context.correlationId,
          occurredAt: command.context.occurredAt,
        },
        isSuspicious: code === 'forbidden' ? 1 : 0,
      },
    })
  }
}

import type { ActorContext } from '../../../public/v1/learning-unit.interface'
import type {
  LearningAccessBoundLearnerListState,
  LearningAccessClassListState,
  LearningAccessGuardianRelationManagementState,
  LearningAccessLearnerListState,
  LearningAccessRelations,
  LearningAccessRelationState,
  LearningAccessTeachingReviewRosterState,
} from '../../implementation/learning-access-relations'
import type { TeachingReviewRosterRelations } from '../../implementation/teaching-review-roster-source'
import type { GuardianRelationChanges, ManagedGuardianRelationUnbind } from '../../implementation/guardian-relation-changes'
import { guardianRelationFingerprint, managedGuardianRelationUnbindFingerprint } from '../../implementation/guardian-relation-fingerprint'
import { nextGuardianRelationStatus } from '../../implementation/guardian-relation-state-machine'
import type {
  GuardianRelationChange,
  GuardianRelationChangeCommand,
  GuardianRelationshipLabel,
  UnbindGuardianRelationCommand,
} from '../../public/v1'
import { LearningRelationChangeError } from '../../public/v1'
import { readCanonicalNumericLearningRef } from '../../../implementation/canonical-learning-ref'

type InMemoryLearningAccessSeed = {
  actors?: Array<{
    actorRef: string
    roles: ActorContext['role'][]
    active: boolean
  }>
  learners?: Array<{ learnerRef: string; displayName?: string; active: boolean }>
  guardianBindings?: Array<{ guardianRef: string; learnerRef: string }>
  teachingAssignments?: Array<{
    instructorRef: string
    learnerRef: string
    classRef: string
    className?: string
    assignmentRole: 'head_teacher' | 'subject'
    subjectRefs?: string[]
  }>
  teachingClasses?: Array<{
    instructorRef: string
    classRef: string
    className?: string
    learnerCount: number
    assignmentRole: 'head_teacher' | 'subject'
    subjectRefs?: string[]
    active?: boolean
  }>
}

type GuardianRelationState = {
  id: number
  guardianRef: string
  learnerRef: string
  relationshipLabel?: GuardianRelationshipLabel
  status: GuardianRelationChange['status']
  stateVersion: number
}

export class InMemoryLearningAccessRelations implements LearningAccessRelations, GuardianRelationChanges, TeachingReviewRosterRelations {
  private readonly guardianRelations: GuardianRelationState[]
  private readonly relationEvents = new Map<string, {
    fingerprint: string
    result: GuardianRelationChange
  }>()

  constructor(private readonly seed: InMemoryLearningAccessSeed = {}) {
    this.guardianRelations = (seed.guardianBindings ?? []).map((binding, index) => ({
      id: index + 1,
      guardianRef: binding.guardianRef,
      learnerRef: binding.learnerRef,
      status: 'active',
      stateVersion: 1,
    }))
  }

  async change(command: GuardianRelationChangeCommand): Promise<GuardianRelationChange> {
    const eventKey = `${command.actor.actorId}:${command.context.idempotencyKey}`
    const replay = this.relationEvents.get(eventKey)
    const fingerprint = guardianRelationFingerprint(command)
    if (replay) {
      if (replay.fingerprint !== fingerprint) {
        throw new LearningRelationChangeError('idempotency_conflict')
      }
      return { ...replay.result, replayed: true }
    }

    const actor = this.seed.actors?.find(item => item.actorRef === command.actor.actorId)
    const guardian = this.seed.actors?.find(item => item.actorRef === command.guardianRef)
    const learnerActor = this.seed.actors?.find(item => item.actorRef === command.learnerRef)
    const learner = this.seed.learners?.find(item => item.learnerRef === command.learnerRef)
    const activeTargetsRequired = command.action !== 'unbind_guardian_binding'
    if (
      actor?.active !== true
      || !actor.roles.includes(command.actor.role)
      || !guardian?.roles.includes('parent')
      || !learnerActor?.roles.includes('student')
      || !learner
      || (activeTargetsRequired && (
        guardian.active !== true
        || learnerActor.active !== true
        || learner.active !== true
      ))
    ) {
      throw new LearningRelationChangeError('forbidden')
    }
    const existing = this.guardianRelations.find(
      item => item.guardianRef === command.guardianRef && item.learnerRef === command.learnerRef,
    )
    const nextStatus = nextGuardianRelationStatus(command.action, existing?.status ?? null)
    if (existing) {
      existing.status = nextStatus
      existing.stateVersion += 1
      if (command.action === 'request_guardian_binding' && command.relationshipLabel) {
        existing.relationshipLabel = command.relationshipLabel
      }
      const change = this.changeResult(existing, command)
      this.relationEvents.set(eventKey, { fingerprint, result: change })
      return change
    }
    const relation: GuardianRelationState = {
      id: this.guardianRelations.length + 1,
      guardianRef: command.guardianRef,
      learnerRef: command.learnerRef,
      relationshipLabel: command.relationshipLabel,
      status: nextStatus,
      stateVersion: 1,
    }
    this.guardianRelations.push(relation)
    const change = this.changeResult(relation, command)
    this.relationEvents.set(eventKey, { fingerprint, result: change })
    return change
  }

  async unbindManaged(command: UnbindGuardianRelationCommand): Promise<ManagedGuardianRelationUnbind> {
    const eventKey = `${command.actor.actorId}:${command.context.idempotencyKey}`
    const fingerprint = managedGuardianRelationUnbindFingerprint(command)
    const replay = this.relationEvents.get(eventKey)
    if (replay) {
      if (replay.fingerprint !== fingerprint) throw new LearningRelationChangeError('idempotency_conflict')
      return replay.result.status === 'unbound'
        ? { outcome: 'unbound', relationRef: replay.result.relationRef, auditRef: replay.result.auditRef, replayed: true }
        : { outcome: 'access_revoked' }
    }
    const relationId = readCanonicalNumericLearningRef(command.relationRef, 'guardian-relation')
    const actor = this.seed.actors?.find(item => item.actorRef === command.actor.actorId)
    const relation = relationId === null ? undefined : this.guardianRelations.find(item => item.id === relationId)
    if (actor?.active !== true || !actor.roles.includes('parent') || !relation || relation.guardianRef !== command.actor.actorId || relation.status !== 'active') return { outcome: 'access_revoked' }
    relation.status = nextGuardianRelationStatus('unbind_guardian_binding', relation.status)
    relation.stateVersion += 1
    const result: GuardianRelationChange = { relationRef: command.relationRef, guardianRef: relation.guardianRef, learnerRef: relation.learnerRef, ...(relation.relationshipLabel ? { relationshipLabel: relation.relationshipLabel } : {}), status: relation.status, stateVersion: relation.stateVersion, correlationId: command.context.correlationId, changedAt: command.context.occurredAt, auditRef: `guardian-relation-event:${this.relationEvents.size + 1}`, replayed: false }
    this.relationEvents.set(eventKey, { fingerprint, result })
    return { outcome: 'unbound', relationRef: command.relationRef, auditRef: result.auditRef, replayed: false }
  }

  private changeResult(
    relation: GuardianRelationState,
    command: GuardianRelationChangeCommand,
  ): GuardianRelationChange {
    return {
      relationRef: `guardian-relation:${relation.id}`,
      guardianRef: relation.guardianRef,
      learnerRef: relation.learnerRef,
      ...(relation.relationshipLabel ? { relationshipLabel: relation.relationshipLabel } : {}),
      status: relation.status,
      stateVersion: relation.stateVersion,
      correlationId: command.context.correlationId,
      changedAt: command.context.occurredAt,
      auditRef: `guardian-relation-event:${this.relationEvents.size + 1}`,
      replayed: false,
    }
  }

  async inspect(actorRef: string, learnerRef: string): Promise<LearningAccessRelationState> {
    const actor = this.seed.actors?.find(item => item.actorRef === actorRef)
    const learner = this.seed.learners?.find(item => item.learnerRef === learnerRef)
    const sharedSelf = actor?.roles.includes('student') === true
      && actor.roles.includes('parent')
      && readCanonicalNumericLearningRef(actorRef, 'parent') === readCanonicalNumericLearningRef(learnerRef, 'student')
    const guardianBinding = this.guardianRelations.some(
      item => item.guardianRef === actorRef
        && item.learnerRef === learnerRef
        && item.status === 'active',
    )
    return {
      actorActive: actor?.active === true,
      actorRoles: actor?.roles ?? [],
      learnerActive: learner?.active === true,
      guardianLinked: sharedSelf || guardianBinding,
      guardianAccessMode: sharedSelf ? 'shared_self' : guardianBinding ? 'guardian_binding' : null,
      instructorAssignments: (this.seed.teachingAssignments ?? [])
        .filter(item => item.instructorRef === actorRef && item.learnerRef === learnerRef)
        .map(item => item.assignmentRole === 'head_teacher'
          ? {
              classRef: item.classRef,
              assignmentRole: item.assignmentRole,
            }
          : {
              classRef: item.classRef,
              assignmentRole: item.assignmentRole,
              subjectRefs: item.subjectRefs ?? [],
            }),
    }
  }

  async listAuthorizedLearners(actorRef: string): Promise<LearningAccessLearnerListState> {
    const actor = this.seed.actors?.find(item => item.actorRef === actorRef)
    const learners = (this.seed.learners ?? []).flatMap(learner => {
      if (!learner.active) return []
      const assignments = (this.seed.teachingAssignments ?? [])
        .filter(item => item.instructorRef === actorRef && item.learnerRef === learner.learnerRef)
        .map(item => item.assignmentRole === 'head_teacher'
          ? { classRef: item.classRef, className: item.className ?? item.classRef, assignmentRole: 'head_teacher' as const }
          : { classRef: item.classRef, className: item.className ?? item.classRef, assignmentRole: 'subject' as const, subjectRefs: item.subjectRefs ?? [] })
      if (assignments.length === 0) return []
      return [{
        learnerRef: learner.learnerRef,
        displayName: learner.displayName ?? learner.learnerRef,
        assignments,
      }]
    })
    return {
      actorActive: actor?.active === true,
      actorRoles: actor?.roles ?? [],
      learners,
    }
  }

  async listAuthorizedClasses(actorRef: string): Promise<LearningAccessClassListState> {
    const actor = this.seed.actors?.find(item => item.actorRef === actorRef)
    const classes: LearningAccessClassListState['classes'] = []
    for (const item of this.seed.teachingClasses ?? []) {
      if (item.instructorRef !== actorRef || item.active === false) continue
      if (item.assignmentRole === 'head_teacher') {
        classes.push({
        classRef: item.classRef,
        displayName: item.className ?? item.classRef,
        learnerCount: item.learnerCount,
        assignmentRole: 'head_teacher' as const,
        })
      } else {
        classes.push({
          classRef: item.classRef,
          displayName: item.className ?? item.classRef,
          learnerCount: item.learnerCount,
          assignmentRole: 'subject' as const,
          subjectRefs: item.subjectRefs ?? [],
        })
      }
    }
    return {
      actorActive: actor?.active === true,
      actorRoles: actor?.roles ?? [],
      classes,
    }
  }

  async captureAuthorizedClassRoster(actorRef: string, classRef: string): Promise<LearningAccessTeachingReviewRosterState> {
    const actor = this.seed.actors?.find(item => item.actorRef === actorRef)
    const teachingClass = (this.seed.teachingClasses ?? []).find(item => item.instructorRef === actorRef && item.classRef === classRef && item.assignmentRole === 'head_teacher' && item.active !== false)
    if (actor?.active !== true || !actor.roles.includes('teacher') || !teachingClass) {
      return { actorActive: false, actorRoles: actor?.roles ?? [], classActive: false, assignmentRole: null, learnerRefs: [] }
    }
    const learnerRefs = (this.seed.teachingAssignments ?? [])
      .filter(item => item.instructorRef === actorRef && item.classRef === classRef && item.assignmentRole === 'head_teacher')
      .map(item => item.learnerRef)
      .filter(learnerRef => this.seed.learners?.some(learner => learner.learnerRef === learnerRef && learner.active) === true)
    return { actorActive: true, actorRoles: actor.roles, classActive: true, assignmentRole: 'head_teacher', learnerRefs }
  }

  async listBoundLearners(actorRef: string): Promise<LearningAccessBoundLearnerListState> {
    const actor = this.seed.actors?.find(item => item.actorRef === actorRef)
    const actorId = readCanonicalNumericLearningRef(actorRef, 'parent')
    const sharedLearner = actor?.roles.includes('student') === true && actorId !== null
      ? this.seed.learners?.find(item => readCanonicalNumericLearningRef(item.learnerRef, 'student') === actorId)
      : undefined
    if (actor?.active === true && actor.roles.includes('parent') && sharedLearner?.active) {
      const displayName = sharedLearner.displayName?.trim()
      return {
        actorActive: true,
        actorRoles: actor.roles,
        learners: displayName ? [{
          learnerRef: sharedLearner.learnerRef,
          displayName,
          accessMode: 'shared_self',
        }] : [],
      }
    }
    const learners = this.guardianRelations
      .filter(relation => relation.guardianRef === actorRef && relation.status === 'active')
      .flatMap(relation => {
        const learner = this.seed.learners?.find(item => item.learnerRef === relation.learnerRef)
        const displayName = learner?.displayName?.trim()
        if (!learner?.active || !displayName) return []
        return [{ learnerRef: learner.learnerRef, displayName, accessMode: 'guardian_binding' as const }]
      })
      .sort((left, right) => left.learnerRef.localeCompare(right.learnerRef))
    return {
      actorActive: actor?.active === true,
      actorRoles: actor?.roles ?? [],
      learners,
    }
  }

  async listGuardianRelationManagement(actorRef: string): Promise<LearningAccessGuardianRelationManagementState> {
    const actor = this.seed.actors?.find(item => item.actorRef === actorRef)
    const actorId = readCanonicalNumericLearningRef(actorRef, 'parent')
    const sharedSelf = actor?.active === true && actor.roles.includes('parent') && actor.roles.includes('student') && actorId !== null
    if (sharedSelf) return { actorActive: true, actorRoles: actor.roles, sharedSelf: true, relations: [] }
    const relations = this.guardianRelations.flatMap(relation => {
      if (relation.guardianRef !== actorRef || relation.status !== 'active') return []
      const learner = this.seed.learners?.find(item => item.learnerRef === relation.learnerRef)
      const learnerActor = this.seed.actors?.find(item => item.actorRef === relation.learnerRef)
      const displayName = learner?.displayName?.trim()
      if (!learner?.active || !learnerActor?.active || !learnerActor.roles.includes('student') || !displayName) return []
      return [{ relationRef: `guardian-relation:${relation.id}`, displayName, ...(relation.relationshipLabel ? { relationshipLabel: relation.relationshipLabel } : {}) }]
    })
    return { actorActive: actor?.active === true, actorRoles: actor?.roles ?? [], sharedSelf: false, relations }
  }
}

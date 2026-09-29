import type { ActorContext } from '../../../public/v1/learning-unit.interface'

export type LearningAccessCapability =
  | 'learning_report.read'
  | 'learner_insight.read'
  | 'learner_tasks.read'
  | 'learner_attention.read'
  | 'learner_activity.read'
  | 'parent_support.send'
  | 'parent_support.reply'
  | 'guardian_wrong_question_summary.read'
  | 'parent_task_summary.read'
  | 'family_agreement.read'
  | 'periodic_learning_summary.read'
  | 'collaboration_reminder.send'
  | 'collaboration_reminder.read'
  | 'teacher_class_context.read'
  | 'teacher_task.assign'
  | 'teacher_task.cancel'
  | 'teacher_task.feedback.write'
  | 'teacher_task.note.write'
  | 'teacher_task.recovery.read'
  | 'teacher_task.follow_up.self'
  | 'teacher_task.history.self'
  | 'teacher_task.history.guardian'

export type LearningAccessContext = {
  requestId: string
  correlationId: string
  occurredAt: string
}

export type AuthorizationQuery = {
  actor: ActorContext
  capability: LearningAccessCapability
  learnerRef: string
  context: LearningAccessContext
}

export type AuthorizedLearnerListQuery = {
  actor: ActorContext
  capability: LearningAccessCapability
  context: LearningAccessContext
}

export type AuthorizedLearnerListResult = {
  learners: Array<{
    learnerRef: string
    displayName: string
    assignments: Array<{
      classRef: string
      className: string
    }>
  }>
  auditRef: string
}

export type AuthorizedClassListQuery = {
  actor: { actorId: string; role: 'teacher' }
  capability: 'teacher_class_context.read'
  context: LearningAccessContext
}

export type AuthorizedTeachingClass = {
  classRef: string
  displayName: string
  learnerCount: number
  accessScope:
    | { role: 'head_teacher'; coverage: 'class_summary' }
    | { role: 'subject'; coverage: 'subject_summary'; subjectRefs: string[] }
}

export type AuthorizedClassListResult = {
  classes: AuthorizedTeachingClass[]
  auditRef: string
}

export type BoundLearnerListQuery = {
  actor: ActorContext
  capability: LearningAccessCapability
  context: LearningAccessContext
}

export type LearningAccessMode = 'shared_self' | 'guardian_binding'

export type BoundLearnerListResult = {
  learners: Array<{
    learnerRef: string
    displayName: string
    accessMode: LearningAccessMode
  }>
  auditRef: string
}

export type LearningProjectionScope =
  | 'learner_full'
  | 'guardian_summary'
  | 'instructor_summary'

export type InstructorTeachingScope = {
  assignments: Array<
    | {
        classRef: string
        coverage: 'class_summary'
      }
    | {
        classRef: string
        coverage: 'subject_summary'
        subjectRefs: string[]
      }
  >
  fieldPolicy: 'learning_summary_without_private_content'
}

export type AuthorizationDecision =
  | {
      decision: 'allow'
      reason: 'self'
      capability: LearningAccessCapability
      learnerRef: string
      projectionScope: 'learner_full'
      auditRef: string
    }
  | {
      decision: 'allow'
      reason: LearningAccessMode
      accessMode: LearningAccessMode
      capability: LearningAccessCapability
      /** 授权关系中确认的稳定身份；受信任调用方不得回用请求里的身份。 */
      parentRef: string
      learnerRef: string
      projectionScope: 'guardian_summary'
      auditRef: string
    }
  | {
      decision: 'allow'
      reason: 'teaching_assignment'
      capability: LearningAccessCapability
      learnerRef: string
      projectionScope: 'instructor_summary'
      teachingScope: InstructorTeachingScope
      auditRef: string
    }
  | {
      decision: 'deny'
      reason: 'not_authorized'
      capability: LearningAccessCapability
      learnerRef: string
      auditRef: string
    }

export type GuardianRelationshipLabel = 'father' | 'mother' | 'guardian' | 'other'

export type GuardianRelationManagementQuery = { actor: { actorId: string; role: 'parent' }; context: LearningAccessContext }
export type GuardianRelationManagementResult =
  | { mode: 'shared_self'; auditRef: string }
  | { mode: 'guardian_binding'; relations: Array<{ relationRef: string; displayName: string; relationshipLabel?: GuardianRelationshipLabel }>; auditRef: string }
export type UnbindGuardianRelationCommand = { actor: { actorId: string; role: 'parent' }; relationRef: string; context: LearningAccessContext & { idempotencyKey: string } }
export type UnbindGuardianRelationResult =
  | { outcome: 'unbound'; relationRef: string; auditRef: string; replayed: boolean }
  | { outcome: 'access_revoked'; auditRef: string }

export type GuardianRelationChangeCommand = {
  action:
    | 'request_guardian_binding'
    | 'confirm_guardian_binding'
    | 'reject_guardian_binding'
    | 'unbind_guardian_binding'
  actor: ActorContext
  guardianRef: string
  learnerRef: string
  relationshipLabel?: GuardianRelationshipLabel
  context: LearningAccessContext & { idempotencyKey: string }
}

export type GuardianRelationChange = {
  relationRef: string
  guardianRef: string
  learnerRef: string
  relationshipLabel?: GuardianRelationshipLabel
  status: 'pending' | 'active' | 'rejected' | 'unbound'
  stateVersion: number
  correlationId: string
  changedAt: string
  auditRef: string
  replayed: boolean
}

export interface LearningAccess {
  authorize(query: AuthorizationQuery): Promise<AuthorizationDecision>
  listAuthorizedLearners(query: AuthorizedLearnerListQuery): Promise<AuthorizedLearnerListResult>
  listAuthorizedClasses(query: AuthorizedClassListQuery): Promise<AuthorizedClassListResult>
  listBoundLearners(query: BoundLearnerListQuery): Promise<BoundLearnerListResult>
  listGuardianRelationManagement(query: GuardianRelationManagementQuery): Promise<GuardianRelationManagementResult>
  unbindGuardianRelation(command: UnbindGuardianRelationCommand): Promise<UnbindGuardianRelationResult>
  changeRelation(command: GuardianRelationChangeCommand): Promise<GuardianRelationChange>
}

import type { ActorContext } from '../../public/v1/learning-unit.interface'
import type { LearningAccessMode } from '../public/v1'

export type LearningAccessRelationState = {
  actorActive: boolean
  actorRoles: ActorContext['role'][]
  learnerActive: boolean
  guardianLinked: boolean
  guardianAccessMode: LearningAccessMode | null
  instructorAssignments: Array<
    | {
        classRef: string
        assignmentRole: 'head_teacher'
      }
    | {
        classRef: string
        assignmentRole: 'subject'
        subjectRefs: string[]
      }
  >
}

export type LearningAccessLearnerListState = {
  actorActive: boolean
  actorRoles: ActorContext['role'][]
  learners: Array<{
    learnerRef: string
    displayName: string
    assignments: Array<{
      classRef: string
      className: string
    } & (
      | { assignmentRole: 'head_teacher' }
      | { assignmentRole: 'subject'; subjectRefs: string[] }
    )>
  }>
}

export type LearningAccessClassListState = {
  actorActive: boolean
  actorRoles: ActorContext['role'][]
  classes: Array<{
    classRef: string
    displayName: string
    learnerCount: number
  } & (
    | { assignmentRole: 'head_teacher' }
    | { assignmentRole: 'subject'; subjectRefs: string[] }
  )>
}

export type LearningAccessTeachingReviewRosterState = {
  actorActive: boolean
  actorRoles: ActorContext['role'][]
  classActive: boolean
  assignmentRole: 'head_teacher' | null
  learnerRefs: string[]
}

export type LearningAccessBoundLearnerListState = {
  actorActive: boolean
  actorRoles: ActorContext['role'][]
  learners: Array<{
    learnerRef: string
    displayName: string
    accessMode: LearningAccessMode
  }>
}
export type LearningAccessGuardianRelationManagementState = {
  actorActive: boolean; actorRoles: ActorContext['role'][]; sharedSelf: boolean
  relations: Array<{ relationRef: string; displayName: string; relationshipLabel?: 'father' | 'mother' | 'guardian' | 'other' }>
}

export interface LearningAccessRelations {
  inspect(actorRef: string, learnerRef: string): Promise<LearningAccessRelationState>
  listAuthorizedLearners(actorRef: string): Promise<LearningAccessLearnerListState>
  listAuthorizedClasses(actorRef: string): Promise<LearningAccessClassListState>
  listBoundLearners(actorRef: string): Promise<LearningAccessBoundLearnerListState>
  listGuardianRelationManagement(actorRef: string): Promise<LearningAccessGuardianRelationManagementState>
}

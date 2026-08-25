import type { ActorContext } from '../../public/v1/learning-unit.interface'

export type LearningAccessRelationState = {
  actorActive: boolean
  actorRoles: ActorContext['role'][]
  learnerActive: boolean
  guardianLinked: boolean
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
      assignmentRole: 'head_teacher'
    }>
  }>
}

export type LearningAccessBoundLearnerListState = {
  actorActive: boolean
  actorRoles: ActorContext['role'][]
  learners: Array<{
    learnerRef: string
    displayName: string
  }>
}

export interface LearningAccessRelations {
  inspect(actorRef: string, learnerRef: string): Promise<LearningAccessRelationState>
  listAuthorizedLearners(actorRef: string): Promise<LearningAccessLearnerListState>
  listBoundLearners(actorRef: string): Promise<LearningAccessBoundLearnerListState>
}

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

export interface LearningAccessRelations {
  inspect(actorRef: string, learnerRef: string): Promise<LearningAccessRelationState>
}

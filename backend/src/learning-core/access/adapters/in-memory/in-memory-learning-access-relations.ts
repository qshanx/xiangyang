import type { ActorContext } from '../../../public/v1/learning-unit.interface'
import type {
  LearningAccessRelations,
  LearningAccessRelationState,
} from '../../implementation/learning-access-relations'

type InMemoryLearningAccessSeed = {
  actors?: Array<{
    actorRef: string
    roles: ActorContext['role'][]
    active: boolean
  }>
  learners?: Array<{ learnerRef: string; active: boolean }>
  guardianBindings?: Array<{ guardianRef: string; learnerRef: string }>
  teachingAssignments?: Array<{
    instructorRef: string
    learnerRef: string
    classRef: string
    assignmentRole: 'head_teacher' | 'subject'
    subjectRefs?: string[]
  }>
}

export class InMemoryLearningAccessRelations implements LearningAccessRelations {
  constructor(private readonly seed: InMemoryLearningAccessSeed = {}) {}

  async inspect(actorRef: string, learnerRef: string): Promise<LearningAccessRelationState> {
    const actor = this.seed.actors?.find(item => item.actorRef === actorRef)
    const learner = this.seed.learners?.find(item => item.learnerRef === learnerRef)
    return {
      actorActive: actor?.active === true,
      actorRoles: actor?.roles ?? [],
      learnerActive: learner?.active === true,
      guardianLinked: this.seed.guardianBindings?.some(
        item => item.guardianRef === actorRef && item.learnerRef === learnerRef,
      ) ?? false,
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
}

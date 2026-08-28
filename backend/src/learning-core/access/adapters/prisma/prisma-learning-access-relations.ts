import type { ActorContext } from '../../../public/v1/learning-unit.interface'
import { readCanonicalNumericLearningRef } from '../../../implementation/canonical-learning-ref'
import type {
  LearningAccessBoundLearnerListState,
  LearningAccessClassListState,
  LearningAccessLearnerListState,
  LearningAccessRelations,
  LearningAccessRelationState,
} from '../../implementation/learning-access-relations'

type UserAccessRow = {
  id: number
  name?: string | null
  username?: string
  status: number
  roles: Array<{ role: { name: string } }>
}

type InstructorAssignmentRow = {
  classId: number
  role: string
  class?: {
    name: string
    students: Array<{
      student: { id: number; name: string | null; username: string }
    }>
  }
}

type AuthorizedClassRow = {
  classId: number
  role: string
  class?: { name: string; _count: { students: number } }
}

type LearningAccessStore = {
  user: {
    findMany(args: unknown): Promise<UserAccessRow[]>
  }
  parentChild: {
    findUnique(args: unknown): Promise<{ id: number } | null>
    findMany(args: unknown): Promise<Array<{
      childId: number
      child: { id: number; name: string | null; username: string }
    }>>
  }
  classTeacher: {
    findMany(args: unknown): Promise<InstructorAssignmentRow[] | AuthorizedClassRow[]>
  }
}

const actorRoles = new Set<ActorContext['role']>(['student', 'parent', 'teacher', 'admin'])

export class PrismaLearningAccessRelations implements LearningAccessRelations {
  constructor(private readonly store: LearningAccessStore) {}

  async inspect(actorRef: string, learnerRef: string): Promise<LearningAccessRelationState> {
    const actor = this.readRef(actorRef)
    const learner = this.readRef(learnerRef, 'student')
    if (!actor || !learner) return this.emptyState()

    const users = await this.store.user.findMany({
      where: { id: { in: [...new Set([actor.id, learner.id])] } },
      select: {
        id: true,
        status: true,
        roles: { select: { role: { select: { name: true } } } },
      },
    })
    const actorUser = users.find(user => user.id === actor.id)
    const learnerUser = users.find(user => user.id === learner.id)
    const roles = (actorUser?.roles ?? [])
      .map(item => item.role.name)
      .filter((role): role is ActorContext['role'] => actorRoles.has(role as ActorContext['role']))
    const learnerIsActiveStudent = learnerUser?.status === 1
      && learnerUser.roles.some(item => item.role.name === 'student')

    const sharedSelf = actor.prefix === 'parent'
      && actor.id === learner.id
      && actorUser?.status === 1
      && roles.includes('parent')
      && roles.includes('student')

    const guardian = actor.prefix === 'parent' && !sharedSelf
      ? await this.store.parentChild.findUnique({
          where: { parentId_childId: { parentId: actor.id, childId: learner.id } },
          select: { id: true },
        })
      : null
    const instructorRows = actor.prefix === 'teacher'
      ? await this.store.classTeacher.findMany({
          where: {
            teacherId: actor.id,
            class: {
              status: 1,
              students: { some: { studentId: learner.id, status: 1 } },
            },
          },
          select: { classId: true, role: true },
        })
      : []
    const instructorAssignments: LearningAccessRelationState['instructorAssignments'] = []
    for (const row of instructorRows) {
      const classRef = `class:${row.classId}`
      if (row.role === 'head_teacher') {
        instructorAssignments.push({ classRef, assignmentRole: 'head_teacher' })
        continue
      }
    }

    return {
      actorActive: actorUser?.status === 1,
      actorRoles: roles,
      learnerActive: learnerIsActiveStudent,
      guardianLinked: sharedSelf || guardian !== null,
      guardianAccessMode: sharedSelf ? 'shared_self' : guardian ? 'guardian_binding' : null,
      instructorAssignments,
    }
  }

  async listAuthorizedLearners(actorRef: string): Promise<LearningAccessLearnerListState> {
    const actor = this.readRef(actorRef, 'teacher')
    if (!actor) return { actorActive: false, actorRoles: [], learners: [] }
    const users = await this.store.user.findMany({
      where: { id: { in: [actor.id] } },
      select: {
        id: true,
        status: true,
        roles: { select: { role: { select: { name: true } } } },
      },
    })
    const actorUser = users[0]
    const roles = (actorUser?.roles ?? [])
      .map(item => item.role.name)
      .filter((role): role is ActorContext['role'] => actorRoles.has(role as ActorContext['role']))
    const rows = await this.store.classTeacher.findMany({
      where: {
        teacherId: actor.id,
        role: 'head_teacher',
        class: { status: 1 },
      },
      select: {
        classId: true,
        role: true,
        class: {
          select: {
            name: true,
            students: {
              where: {
                status: 1,
                student: {
                  status: 1,
                  roles: { some: { role: { name: 'student' } } },
                },
              },
              select: {
                student: { select: { id: true, name: true, username: true } },
              },
              orderBy: { studentId: 'asc' },
            },
          },
        },
      },
      orderBy: { classId: 'asc' },
    }) as InstructorAssignmentRow[]
    const learners = new Map<string, LearningAccessLearnerListState['learners'][number]>()
    for (const row of rows) {
      if (row.role !== 'head_teacher' || !row.class) continue
      for (const membership of row.class.students) {
        const learnerRef = `student:${membership.student.id}`
        const learner = learners.get(learnerRef) ?? {
          learnerRef,
          displayName: membership.student.name?.trim() || membership.student.username,
          assignments: [],
        }
        learner.assignments.push({
          classRef: `class:${row.classId}`,
          className: row.class.name,
          assignmentRole: 'head_teacher',
        })
        learners.set(learnerRef, learner)
      }
    }
    return {
      actorActive: actorUser?.status === 1,
      actorRoles: roles,
      learners: [...learners.values()],
    }
  }

  async listAuthorizedClasses(actorRef: string): Promise<LearningAccessClassListState> {
    const actor = this.readRef(actorRef, 'teacher')
    if (!actor) return { actorActive: false, actorRoles: [], classes: [] }
    const users = await this.store.user.findMany({
      where: { id: { in: [actor.id] } },
      select: { id: true, status: true, roles: { select: { role: { select: { name: true } } } } },
    })
    const actorUser = users[0]
    const roles = (actorUser?.roles ?? [])
      .map(item => item.role.name)
      .filter((role): role is ActorContext['role'] => actorRoles.has(role as ActorContext['role']))
    const rows = await this.store.classTeacher.findMany({
      where: { teacherId: actor.id, role: 'head_teacher', class: { status: 1 } },
      select: {
        classId: true,
        role: true,
        class: {
          select: {
            name: true,
            _count: {
              select: {
                students: {
                  where: {
                    status: 1,
                    student: { status: 1, roles: { some: { role: { name: 'student' } } } },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { classId: 'asc' },
    }) as AuthorizedClassRow[]
    return {
      actorActive: actorUser?.status === 1,
      actorRoles: roles,
      classes: rows.flatMap(row => row.role === 'head_teacher' && row.class ? [{
        classRef: `class:${row.classId}`,
        displayName: row.class.name,
        learnerCount: row.class._count.students,
        assignmentRole: 'head_teacher' as const,
      }] : []),
    }
  }

  async listBoundLearners(actorRef: string): Promise<LearningAccessBoundLearnerListState> {
    const actor = this.readRef(actorRef, 'parent')
    if (!actor) return { actorActive: false, actorRoles: [], learners: [] }
    const users = await this.store.user.findMany({
      where: { id: { in: [actor.id] } },
      select: {
        id: true,
        name: true,
        status: true,
        roles: { select: { role: { select: { name: true } } } },
      },
    })
    const actorUser = users[0]
    const roles = (actorUser?.roles ?? [])
      .map(item => item.role.name)
      .filter((role): role is ActorContext['role'] => actorRoles.has(role as ActorContext['role']))
    if (
      actorUser?.status === 1
      && roles.includes('parent')
      && roles.includes('student')
    ) {
      const displayName = actorUser.name?.trim() || ''
      return {
        actorActive: true,
        actorRoles: roles,
        learners: displayName ? [{
          learnerRef: `student:${actor.id}`,
          displayName,
          accessMode: 'shared_self',
        }] : [],
      }
    }
    const bindings = await this.store.parentChild.findMany({
      where: {
        parentId: actor.id,
        child: {
          status: 1,
          roles: { some: { role: { name: 'student' } } },
        },
      },
      select: {
        childId: true,
        child: { select: { id: true, name: true } },
      },
      orderBy: { childId: 'asc' },
    })
    const learners: LearningAccessBoundLearnerListState['learners'] = []
    for (const binding of bindings) {
      if (binding.child.id !== binding.childId) {
        throw new Error('learning_access_inconsistent_bound_child')
      }
      const displayName = binding.child.name?.trim() || ''
      if (displayName) learners.push({
        learnerRef: `student:${binding.childId}`,
        displayName,
        accessMode: 'guardian_binding',
      })
    }
    return {
      actorActive: actorUser?.status === 1,
      actorRoles: roles,
      learners,
    }
  }

  private readRef(ref: string, expectedPrefix?: ActorContext['role']): {
    prefix: ActorContext['role']
    id: number
  } | null {
    const prefixes: ActorContext['role'][] = expectedPrefix
      ? [expectedPrefix]
      : ['student', 'parent', 'teacher', 'admin']
    for (const prefix of prefixes) {
      const id = readCanonicalNumericLearningRef(ref, prefix)
      if (id !== null) return { prefix, id }
    }
    return null
  }

  private emptyState(): LearningAccessRelationState {
    return {
      actorActive: false,
      actorRoles: [],
      learnerActive: false,
      guardianLinked: false,
      guardianAccessMode: null,
      instructorAssignments: [],
    }
  }
}

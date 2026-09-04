import type { ActorContext } from '../../../public/v1/learning-unit.interface'
import { readCanonicalNumericLearningRef } from '../../../implementation/canonical-learning-ref'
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
  subjectId: number | null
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
  subjectId: number | null
  teacher: { id: number; status: number }
  class?: { name: string; _count: { students: number } }
}

type TeachingReviewRosterRow = {
  classId: number
  role: string
  teacher: { id: number; status: number }
  class?: {
    students: Array<{ student: { id: number } }>
  }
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
  guardianRelationState: {
    findMany(args: unknown): Promise<Array<{ id: number; relationshipLabel: string | null; childId: number; child: { id: number; name: string | null; username: string; status: number; roles: Array<{ role: { name: string } }> } }>>
  }
  classTeacher: {
    findMany(args: unknown): Promise<InstructorAssignmentRow[] | AuthorizedClassRow[]>
  }
}

const actorRoles = new Set<ActorContext['role']>(['student', 'parent', 'teacher', 'admin'])

export class PrismaLearningAccessRelations implements LearningAccessRelations, TeachingReviewRosterRelations {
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
          select: { classId: true, role: true, subjectId: true },
        })
      : []
    const instructorAssignments: LearningAccessRelationState['instructorAssignments'] = []
    for (const row of instructorRows) {
      const classRef = `class:${row.classId}`
      if (row.role === 'head_teacher') {
        instructorAssignments.push({ classRef, assignmentRole: 'head_teacher' })
        continue
      }
      if (row.role === 'subject' && Number.isSafeInteger(row.subjectId) && row.subjectId! > 0) {
        instructorAssignments.push({ classRef, assignmentRole: 'subject', subjectRefs: [`subject:${row.subjectId}`] })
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
        class: { status: 1 },
      },
      select: {
        classId: true, role: true, subjectId: true,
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
      if ((row.role !== 'head_teacher' && row.role !== 'subject') || !row.class) continue
      if (row.role === 'subject' && (!Number.isSafeInteger(row.subjectId) || row.subjectId! <= 0)) continue
      for (const membership of row.class.students) {
        const learnerRef = `student:${membership.student.id}`
        const learner = learners.get(learnerRef) ?? {
          learnerRef,
          displayName: membership.student.name?.trim() || membership.student.username,
          assignments: [],
        }
        learner.assignments.push(row.role === 'head_teacher'
          ? { classRef: `class:${row.classId}`, className: row.class.name, assignmentRole: 'head_teacher' }
          : { classRef: `class:${row.classId}`, className: row.class.name, assignmentRole: 'subject', subjectRefs: [`subject:${row.subjectId}`] })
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
    const rows = await this.store.classTeacher.findMany({
      where: {
        teacherId: actor.id,
        teacher: { status: 1, roles: { some: { role: { name: 'teacher' } } } },
        class: { status: 1 },
      },
      select: {
        classId: true, role: true, subjectId: true,
        teacher: { select: { id: true, status: true } },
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
    const actorAuthorized = rows.some(row => row.teacher.id === actor.id && row.teacher.status === 1)
    const classes: LearningAccessClassListState['classes'] = []
    for (const row of rows) {
      if (!row.class) continue
      if (row.role === 'head_teacher') {
        classes.push({ classRef: `class:${row.classId}`, displayName: row.class.name, learnerCount: row.class._count.students, assignmentRole: 'head_teacher' })
      } else if (row.role === 'subject' && Number.isSafeInteger(row.subjectId) && row.subjectId! > 0) {
        classes.push({ classRef: `class:${row.classId}`, displayName: row.class.name, learnerCount: row.class._count.students, assignmentRole: 'subject', subjectRefs: [`subject:${row.subjectId}`] })
      }
    }
    return {
      actorActive: actorAuthorized,
      actorRoles: actorAuthorized ? ['teacher'] : [],
      classes,
    }
  }

  async captureAuthorizedClassRoster(actorRef: string, classRef: string): Promise<LearningAccessTeachingReviewRosterState> {
    const actor = this.readRef(actorRef, 'teacher')
    const classId = readCanonicalNumericLearningRef(classRef, 'class')
    if (!actor || classId === null) return { actorActive: false, actorRoles: [], classActive: false, assignmentRole: null, learnerRefs: [] }
    const rows = await this.store.classTeacher.findMany({
      where: {
        teacherId: actor.id,
        classId,
        role: 'head_teacher',
        teacher: { status: 1, roles: { some: { role: { name: 'teacher' } } } },
        class: { status: 1 },
      },
      select: {
        classId: true,
        role: true,
        teacher: { select: { id: true, status: true } },
        class: {
          select: {
            students: {
              where: { status: 1, student: { status: 1, roles: { some: { role: { name: 'student' } } } } },
              select: { student: { select: { id: true } } },
              orderBy: { studentId: 'asc' },
            },
          },
        },
      },
    }) as TeachingReviewRosterRow[]
    const row = rows[0]
    if (!row || row.role !== 'head_teacher' || row.teacher.id !== actor.id || row.teacher.status !== 1 || !row.class) {
      return { actorActive: false, actorRoles: [], classActive: false, assignmentRole: null, learnerRefs: [] }
    }
    return {
      actorActive: true,
      actorRoles: ['teacher'],
      classActive: true,
      assignmentRole: 'head_teacher',
      learnerRefs: row.class.students.map(item => `student:${item.student.id}`),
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

  async listGuardianRelationManagement(actorRef: string): Promise<LearningAccessGuardianRelationManagementState> {
    const actor = this.readRef(actorRef, 'parent')
    if (!actor) return { actorActive: false, actorRoles: [], sharedSelf: false, relations: [] }
    const users = await this.store.user.findMany({ where: { id: actor.id }, select: { id: true, status: true, roles: { select: { role: { select: { name: true } } } } } })
    const user = users[0]
    const roles = (user?.roles ?? []).map(item => item.role.name).filter((role): role is ActorContext['role'] => actorRoles.has(role as ActorContext['role']))
    if (user?.status !== 1 || !roles.includes('parent')) return { actorActive: user?.status === 1, actorRoles: roles, sharedSelf: false, relations: [] }
    if (roles.includes('student')) return { actorActive: true, actorRoles: roles, sharedSelf: true, relations: [] }
    const rows = await this.store.guardianRelationState.findMany({
      where: { parentId: actor.id, status: 'active', child: { status: 1, roles: { some: { role: { name: 'student' } } } } },
      select: { id: true, relationshipLabel: true, childId: true, child: { select: { id: true, name: true, username: true, status: true, roles: { select: { role: { select: { name: true } } } } } } },
      orderBy: { id: 'asc' },
    })
    const relations = rows.flatMap(row => {
      if (row.child.id !== row.childId || row.child.status !== 1 || !row.child.roles.some(item => item.role.name === 'student')) return []
      const displayName = row.child.name?.trim() || row.child.username.trim()
      if (!displayName) return []
      const relationshipLabel: 'father' | 'mother' | 'guardian' | 'other' | undefined = row.relationshipLabel === 'father' || row.relationshipLabel === 'mother' || row.relationshipLabel === 'guardian' || row.relationshipLabel === 'other' ? row.relationshipLabel : undefined
      return [{ relationRef: `guardian-relation:${row.id}`, displayName, ...(relationshipLabel ? { relationshipLabel } : {}) }]
    })
    return { actorActive: true, actorRoles: roles, sharedSelf: false, relations }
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

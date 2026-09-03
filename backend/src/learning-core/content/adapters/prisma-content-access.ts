import type { ContentAccess } from '../implementation/content-access'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'

type ContentAccessStore = {
  userRole: { findMany(args: unknown): Promise<any[]> }
  knowledgeBase: { findMany(args: unknown): Promise<Array<{ id: number }>> }
  knowledgeBasePermission: { findMany(args: unknown): Promise<Array<{ knowledgeBaseId: number }>> }
  projectStudent: { findMany(args: unknown): Promise<Array<{ projectId: number }>> }
  classStudent: { findMany(args: unknown): Promise<Array<{ classId: number }>> }
  projectClass: { findMany(args: unknown): Promise<Array<{ projectId: number }>> }
  projectKnowledgeBase: { findMany(args: unknown): Promise<Array<{ knowledgeBaseId: number }>> }
  projectCourse?: { findFirst(args: unknown): Promise<{ id: number } | null> }
}

const administrativeRoles = new Set(['admin_super', 'admin_authorized', 'admin_regular'])
const contentActorKinds = ['student', 'parent', 'teacher', 'admin'] as const

type ContentActor = {
  kind: typeof contentActorKinds[number]
  id: number
}

export class PrismaContentAccessAdapter implements ContentAccess {
  constructor(private readonly store: ContentAccessStore) {}

  async canAccess(request: Parameters<ContentAccess['canAccess']>[0]): Promise<boolean> {
    if (request.action !== 'content.read') return false
    const actor = this.readActor(request.actorRef)
    const contentId = readCanonicalNumericLearningRef(request.targetRef, 'knowledge-base')
    if (!actor || !contentId) return false

    const userRoles = await this.store.userRole.findMany({
      where: { userId: actor.id },
      include: { role: { select: { name: true } } },
    })
    if (actor.kind === 'admin') {
      if (!userRoles.some(userRole => administrativeRoles.has(userRole.role.name))) return false
      const content = await this.store.knowledgeBase.findMany({
        where: { id: contentId, isActive: 1 },
        select: { id: true },
      })
      return content.length > 0
    }

    const roleIds = userRoles.map(userRole => userRole.roleId)
    const grants: any[] = [{ grantType: 'user', grantId: actor.id }]
    if (roleIds.length > 0) grants.push({ grantType: 'role', grantId: { in: roleIds } })
    const directPermissions = await this.store.knowledgeBasePermission.findMany({
      where: {
        knowledgeBaseId: contentId,
        OR: grants,
        permissionLevel: { in: ['view', 'edit', 'manage'] },
      },
      select: { knowledgeBaseId: true },
    })
    if (directPermissions.length > 0) return true
    if (actor.kind !== 'student') return false

    const [projectMemberships, classMemberships] = await Promise.all([
      this.store.projectStudent.findMany({
        where: { studentId: actor.id, status: 1 },
        select: { projectId: true },
      }),
      this.store.classStudent.findMany({
        where: { studentId: actor.id, status: 1 },
        select: { classId: true },
      }),
    ])

    const projectIds = projectMemberships.map(item => item.projectId)
    if (classMemberships.length > 0) {
      const projectClasses = await this.store.projectClass.findMany({
        where: { classId: { in: classMemberships.map(item => item.classId) }, status: 1 },
        select: { projectId: true },
      })
      projectIds.push(...projectClasses.map(item => item.projectId))
    }
    if (projectIds.length === 0) return false

    const bindings = await this.store.projectKnowledgeBase.findMany({
      where: {
        projectId: { in: [...new Set(projectIds)] },
        knowledgeBaseId: contentId,
      },
      select: { knowledgeBaseId: true },
    })
    if (bindings.length > 0) return true

    // Course assignment grants read access to that course's explicit default
    // textbook. This covers legacy projects created before the inherited
    // ProjectKnowledgeBase row existed; it never performs a name-based or
    // global knowledge-base lookup.
    const defaultTextbookAssignment = await this.store.projectCourse?.findFirst({
      where: {
        projectId: { in: [...new Set(projectIds)] },
        course: { status: 1, defaultKnowledgeBaseId: contentId },
      },
      select: { id: true },
    })
    return defaultTextbookAssignment !== null && defaultTextbookAssignment !== undefined
  }

  private readActor(ref: string): ContentActor | null {
    for (const kind of contentActorKinds) {
      const id = readCanonicalNumericLearningRef(ref, kind)
      if (id !== null) return { kind, id }
    }
    return null
  }

}

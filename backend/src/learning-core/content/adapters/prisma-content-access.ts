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
}

const administrativeRoles = new Set(['admin_super', 'admin_authorized', 'admin_regular'])

export class PrismaContentAccessAdapter implements ContentAccess {
  constructor(private readonly store: ContentAccessStore) {}

  async canAccess(request: Parameters<ContentAccess['canAccess']>[0]): Promise<boolean> {
    if (request.action !== 'content.read') return false
    const actorId = this.readOpaqueId(request.actorRef)
    const contentId = this.readOpaqueId(request.targetRef, 'knowledge-base')
    if (!actorId || !contentId) return false

    const userRoles = await this.store.userRole.findMany({
      where: { userId: actorId },
      include: { role: { select: { name: true } } },
    })
    if (userRoles.some(userRole => administrativeRoles.has(userRole.role.name))) {
      const content = await this.store.knowledgeBase.findMany({
        where: { id: contentId, isActive: 1 },
        select: { id: true },
      })
      return content.length > 0
    }

    const roleIds = userRoles.map(userRole => userRole.roleId)
    const grants: any[] = [{ grantType: 'user', grantId: actorId }]
    if (roleIds.length > 0) grants.push({ grantType: 'role', grantId: { in: roleIds } })
    const [directPermissions, projectMemberships, classMemberships] = await Promise.all([
      this.store.knowledgeBasePermission.findMany({
        where: {
          knowledgeBaseId: contentId,
          OR: grants,
          permissionLevel: { in: ['view', 'edit', 'manage'] },
        },
        select: { knowledgeBaseId: true },
      }),
      this.store.projectStudent.findMany({
        where: { studentId: actorId, status: 1 },
        select: { projectId: true },
      }),
      this.store.classStudent.findMany({
        where: { studentId: actorId, status: 1 },
        select: { classId: true },
      }),
    ])
    if (directPermissions.length > 0) return true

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
    return bindings.length > 0
  }

  private readOpaqueId(ref: string, expectedPrefix?: string): number | null {
    const prefixes = expectedPrefix
      ? [expectedPrefix]
      : ['student', 'parent', 'teacher', 'admin']
    for (const prefix of prefixes) {
      const id = readCanonicalNumericLearningRef(ref, prefix)
      if (id !== null) return id
    }
    return null
  }
}

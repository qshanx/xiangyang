import type { ContentAccess } from '../implementation/content-access'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'

type ContentAccessStore = {
  userRole: { findMany(args: unknown): Promise<any[]> }
  knowledgeBase: { findMany(args: unknown): Promise<Array<{ id: number }>> }
  knowledgeBasePermission: { findMany(args: unknown): Promise<Array<{ knowledgeBaseId: number }>> }
  // Retain the legacy fixture surface while student access no longer reads these relations.
  projectStudent?: { findMany(args: unknown): Promise<unknown[]> }
  classStudent?: { findMany(args: unknown): Promise<unknown[]> }
  projectClass?: { findMany(args: unknown): Promise<unknown[]> }
  projectKnowledgeBase?: { findMany(args: unknown): Promise<unknown[]> }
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

    if (actor.kind === 'student') {
      const content = await this.store.knowledgeBase.findMany({
        where: { id: contentId, isActive: 1 },
        select: { id: true },
      })
      return content.length > 0
    }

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
    return false
  }

  private readActor(ref: string): ContentActor | null {
    for (const kind of contentActorKinds) {
      const id = readCanonicalNumericLearningRef(ref, kind)
      if (id !== null) return { kind, id }
    }
    return null
  }

}

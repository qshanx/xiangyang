import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { TutorConversationKnowledgeBaseAccess } from '../../implementation/tutor-conversation-knowledge-base-access'

type Store = {
  userRole: { findMany(args: unknown): Promise<Array<{ roleId: number; role: { name: string } }>> }
  knowledgeBase: { findMany(args: unknown): Promise<Array<{ id: number }>> }
  knowledgeBasePermission: { findMany(args: unknown): Promise<Array<{ knowledgeBaseId: number }>> }
  projectStudent: { findMany(args: unknown): Promise<Array<{ projectId: number }>> }
  classStudent: { findMany(args: unknown): Promise<Array<{ classId: number }>> }
  projectClass: { findMany(args: unknown): Promise<Array<{ projectId: number }>> }
  projectKnowledgeBase: { findMany(args: unknown): Promise<Array<{ knowledgeBaseId: number }>> }
}

const administrativeRoles = new Set(['admin_super', 'admin_authorized', 'admin_regular'])

/** Private Prisma implementation of the legacy V1 creation-time KB policy. */
export class PrismaTutorConversationKnowledgeBaseAccess implements TutorConversationKnowledgeBaseAccess {
  constructor(private readonly store: Store) {}

  async filterActiveAccessible(input: Parameters<TutorConversationKnowledgeBaseAccess['filterActiveAccessible']>[0]) {
    const learnerId = readCanonicalNumericLearningRef(input.actorRef, 'student')
    const requested = uniqueRefs(input.knowledgeBaseRefs)
    if (learnerId === null || requested.length === 0) return []
    const requestedIds = requested.map(ref => readCanonicalNumericLearningRef(ref, 'knowledge-base')!)
    const userRoles = await this.store.userRole.findMany({
      where: { userId: learnerId },
      include: { role: { select: { name: true } } },
    })
    const active = await this.store.knowledgeBase.findMany({
      where: { id: { in: requestedIds }, isActive: 1 },
      select: { id: true },
    })
    const activeIds = new Set(active.map(item => item.id))
    if (userRoles.some(item => administrativeRoles.has(item.role.name))) {
      return requested.filter(ref => activeIds.has(readCanonicalNumericLearningRef(ref, 'knowledge-base')!))
    }

    const roleIds = userRoles.map(item => item.roleId)
    const grants: any[] = [{ grantType: 'user', grantId: learnerId }]
    if (roleIds.length > 0) grants.push({ grantType: 'role', grantId: { in: roleIds } })
    const [directPermissions, projectMemberships, classMemberships] = await Promise.all([
      this.store.knowledgeBasePermission.findMany({
        where: { knowledgeBaseId: { in: requestedIds }, OR: grants, permissionLevel: { in: ['view', 'edit', 'manage'] } },
        select: { knowledgeBaseId: true },
      }),
      this.store.projectStudent.findMany({ where: { studentId: learnerId, status: 1 }, select: { projectId: true } }),
      this.store.classStudent.findMany({ where: { studentId: learnerId, status: 1 }, select: { classId: true } }),
    ])
    const projectIds = projectMemberships.map(item => item.projectId)
    if (classMemberships.length > 0) {
      const projectClasses = await this.store.projectClass.findMany({
        where: { classId: { in: classMemberships.map(item => item.classId) }, status: 1 },
        select: { projectId: true },
      })
      projectIds.push(...projectClasses.map(item => item.projectId))
    }
    const projectBindings = projectIds.length > 0
      ? await this.store.projectKnowledgeBase.findMany({
        where: { projectId: { in: [...new Set(projectIds)] }, knowledgeBaseId: { in: requestedIds } },
        select: { knowledgeBaseId: true },
      })
      : []
    const accessibleIds = new Set([...directPermissions, ...projectBindings].map(item => item.knowledgeBaseId))
    return requested.filter(ref => {
      const id = readCanonicalNumericLearningRef(ref, 'knowledge-base')!
      return activeIds.has(id) && accessibleIds.has(id)
    })
  }
}

function uniqueRefs(refs: Array<`knowledge-base:${number}`>) {
  return [...new Set(refs.filter(ref => readCanonicalNumericLearningRef(ref, 'knowledge-base') !== null))]
}

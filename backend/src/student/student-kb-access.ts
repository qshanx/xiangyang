import { PrismaClient } from '@prisma/client'

export async function getStudentAccessibleKbIds(prisma: PrismaClient, userId: number): Promise<Set<number>> {
  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    include: { role: { select: { name: true } } },
  })
  if (userRoles.some(userRole => ['admin_super', 'admin_authorized', 'admin_regular'].includes(userRole.role.name))) {
    const allKbs = await prisma.knowledgeBase.findMany({ where: { isActive: 1 }, select: { id: true } })
    return new Set(allKbs.map(kb => kb.id))
  }

  const roleIds = userRoles.map(userRole => userRole.roleId)
  const permissionGrants: any[] = [{ grantType: 'user', grantId: userId }]
  if (roleIds.length > 0) permissionGrants.push({ grantType: 'role', grantId: { in: roleIds } })

  const [directPerms, projectStudents, classStudents] = await Promise.all([
    prisma.knowledgeBasePermission.findMany({
      where: {
        OR: permissionGrants,
        permissionLevel: { in: ['view', 'edit', 'manage'] },
      },
      select: { knowledgeBaseId: true },
    }),
    prisma.projectStudent.findMany({
      where: { studentId: userId, status: 1 },
      select: { projectId: true },
    }),
    prisma.classStudent.findMany({
      where: { studentId: userId, status: 1 },
      select: { classId: true },
    }),
  ])

  const projectIds = projectStudents.map(item => item.projectId)
  if (classStudents.length > 0) {
    const projectClasses = await prisma.projectClass.findMany({
      where: { classId: { in: classStudents.map(item => item.classId) }, status: 1 },
      select: { projectId: true },
    })
    projectIds.push(...projectClasses.map(item => item.projectId))
  }

  const projectKbs = projectIds.length > 0
    ? await prisma.projectKnowledgeBase.findMany({
      where: { projectId: { in: [...new Set(projectIds)] } },
      select: { knowledgeBaseId: true },
    })
    : []

  return new Set([
    ...directPerms.map(permission => permission.knowledgeBaseId),
    ...projectKbs.map(binding => binding.knowledgeBaseId),
  ])
}

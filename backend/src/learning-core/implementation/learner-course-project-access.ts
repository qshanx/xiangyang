import type { PrismaClient } from '@prisma/client'

type LearnerCourseProjectAccessStore = Pick<
  PrismaClient,
  'projectStudent' | 'classStudent' | 'projectClass'
>

export type LearnerCourseProjectAccess = {
  projectId: number
  receivedAt?: Date
}

export async function readLearnerCourseProjectAccess(
  store: LearnerCourseProjectAccessStore,
  userId: number,
): Promise<LearnerCourseProjectAccess[]> {
  const directProjects = await store.projectStudent.findMany({
    where: { studentId: userId, status: 1, project: { status: 1 } },
    select: { projectId: true, assignedAt: true },
  })
  const classes = await store.classStudent.findMany({
    where: { studentId: userId, status: 1, class: { status: 1 } },
    select: { classId: true },
  })
  const classProjects = classes.length === 0
    ? []
    : await store.projectClass.findMany({
        where: {
          classId: { in: classes.map(item => item.classId) },
          status: 1,
          class: { status: 1 },
          project: { status: 1 },
        },
        select: { projectId: true, createdAt: true },
      })
  const projects = new Map<number, LearnerCourseProjectAccess>()
  for (const project of directProjects) {
    projects.set(project.projectId, {
      projectId: project.projectId,
      receivedAt: project.assignedAt,
    })
  }
  for (const project of classProjects) {
    if (!projects.has(project.projectId)) {
      projects.set(project.projectId, {
        projectId: project.projectId,
        receivedAt: project.createdAt,
      })
    }
  }
  return [...projects.values()]
}

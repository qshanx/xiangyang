import { PrismaClient } from '@prisma/client'

export async function getStudentAccessibleKbIds(prisma: PrismaClient, _userId: number): Promise<Set<number>> {
  const allKbs = await prisma.knowledgeBase.findMany({ where: { isActive: 1 }, select: { id: true } })
  return new Set(allKbs.map(kb => kb.id))
}

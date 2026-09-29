import type { PrismaClient } from '@prisma/client'

/** One eligibility rule for ordinary student chat, report intent and report generation. */
export const studentModelAvailability = { isActive: 1, allowStudentSelect: 1, connectionStatus: 1 } as const
export const studentModelPreference = [{ isDefault: 'desc' }, { sortOrder: 'asc' }] as const

export async function selectStudentSessionModel(prisma: Pick<PrismaClient, 'aiModel' | 'chatSession'>,
  session: { id: number; userId: number; selectedModelId: number | null }) {
  const selected = session.selectedModelId ? await prisma.aiModel.findFirst({ where: { id: session.selectedModelId, ...studentModelAvailability } }) : null
  const model = selected || await prisma.aiModel.findFirst({ where: studentModelAvailability, orderBy: [...studentModelPreference] })
  if (model && model.id !== session.selectedModelId) {
    const changed = await prisma.chatSession.updateMany({ where: { id: session.id, userId: session.userId, status: 1, selectedModelId: session.selectedModelId }, data: { selectedModelId: model.id } })
    if (changed.count !== 1) throw new Error('student_model_context_changed')
  }
  return model
}

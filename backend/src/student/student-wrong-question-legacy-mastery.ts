import type { Prisma, PrismaClient } from '@prisma/client'

const legacyMasterySelect = {
  id: true,
  isMastered: true,
} satisfies Prisma.WrongQuestionSelect

type LegacyMasteryRow = Prisma.WrongQuestionGetPayload<{
  select: typeof legacyMasterySelect
}>

type LegacyMasteryStore = {
  wrongQuestion: {
    findMany(args: {
      where: { userId: number }
      select: typeof legacyMasterySelect
    }): Promise<LegacyMasteryRow[]>
  }
}

export const STUDENT_WRONG_QUESTION_LEGACY_MASTERY = Symbol(
  'STUDENT_WRONG_QUESTION_LEGACY_MASTERY',
)

export interface StudentWrongQuestionLegacyMasteryReader {
  list(userId: number): Promise<Map<number, number>>
}

export function createPrismaLegacyMasteryStore(prisma: PrismaClient): LegacyMasteryStore {
  return {
    wrongQuestion: {
      findMany: args => prisma.wrongQuestion.findMany(args),
    },
  }
}

export class PrismaStudentWrongQuestionLegacyMasteryReader
implements StudentWrongQuestionLegacyMasteryReader {
  constructor(private readonly store: LegacyMasteryStore) {}

  async list(userId: number): Promise<Map<number, number>> {
    const rows = await this.store.wrongQuestion.findMany({
      where: { userId },
      select: legacyMasterySelect,
    })
    return new Map(rows.map(row => [row.id, row.isMastered]))
  }
}

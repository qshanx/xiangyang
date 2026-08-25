import type { Prisma, PrismaClient } from '@prisma/client'

const legacyMasterySelect = {
  id: true,
  isMastered: true,
} satisfies Prisma.WrongQuestionSelect

const legacyMasteryOwnershipSelect = {
  id: true,
} satisfies Prisma.WrongQuestionSelect

const legacyMasteryUpdateSelect = {
  id: true,
  isMastered: true,
  wrongCount: true,
} satisfies Prisma.WrongQuestionSelect

type LegacyMasteryRow = Prisma.WrongQuestionGetPayload<{
  select: typeof legacyMasterySelect
}>

type LegacyMasteryOwnershipRow = Prisma.WrongQuestionGetPayload<{
  select: typeof legacyMasteryOwnershipSelect
}>

type LegacyMasteryUpdateRow = Prisma.WrongQuestionGetPayload<{
  select: typeof legacyMasteryUpdateSelect
}>

type LegacyMasteryStore = {
  wrongQuestion: {
    findMany(args: {
      where: { userId: number }
      select: typeof legacyMasterySelect
    }): Promise<LegacyMasteryRow[]>
    findFirst(args: {
      where: { id: number; userId: number }
      select: typeof legacyMasteryOwnershipSelect
    }): Promise<LegacyMasteryOwnershipRow | null>
    update(args: {
      where: { id: number }
      data: { isMastered: number; masteredAt: Date | null }
      select: typeof legacyMasteryUpdateSelect
    }): Promise<LegacyMasteryUpdateRow>
  }
}

export const STUDENT_WRONG_QUESTION_LEGACY_MASTERY = Symbol(
  'STUDENT_WRONG_QUESTION_LEGACY_MASTERY',
)

export type SetStudentWrongQuestionLegacyMastery = {
  userId: number
  wrongQuestionId: number
  isMastered: boolean
}

export type StudentWrongQuestionLegacyMasteryOutcome = {
  wrongQuestionId: number
  isMastered: boolean
  wrongCount: number
}

export interface StudentWrongQuestionLegacyMasteryReader {
  list(userId: number): Promise<Map<number, number>>
}

export interface StudentWrongQuestionLegacyMasteryWriter {
  set(input: SetStudentWrongQuestionLegacyMastery): Promise<StudentWrongQuestionLegacyMasteryOutcome | null>
}

export type StudentWrongQuestionLegacyMastery = StudentWrongQuestionLegacyMasteryReader
  & StudentWrongQuestionLegacyMasteryWriter

export function createPrismaLegacyMasteryStore(prisma: PrismaClient): LegacyMasteryStore {
  return {
    wrongQuestion: {
      findMany: args => prisma.wrongQuestion.findMany(args),
      findFirst: args => prisma.wrongQuestion.findFirst(args),
      update: args => prisma.wrongQuestion.update(args),
    },
  }
}

export class PrismaStudentWrongQuestionLegacyMastery
implements StudentWrongQuestionLegacyMastery {
  constructor(private readonly store: LegacyMasteryStore) {}

  async list(userId: number): Promise<Map<number, number>> {
    const rows = await this.store.wrongQuestion.findMany({
      where: { userId },
      select: legacyMasterySelect,
    })
    return new Map(rows.map(row => [row.id, row.isMastered]))
  }

  async set(input: SetStudentWrongQuestionLegacyMastery): Promise<StudentWrongQuestionLegacyMasteryOutcome | null> {
    const existing = await this.store.wrongQuestion.findFirst({
      where: { id: input.wrongQuestionId, userId: input.userId },
      select: legacyMasteryOwnershipSelect,
    })
    if (!existing) return null

    const updated = await this.store.wrongQuestion.update({
      where: { id: existing.id },
      data: {
        isMastered: input.isMastered ? 1 : 0,
        masteredAt: input.isMastered ? new Date() : null,
      },
      select: legacyMasteryUpdateSelect,
    })

    return {
      wrongQuestionId: updated.id,
      isMastered: updated.isMastered === 1,
      wrongCount: updated.wrongCount,
    }
  }
}

import type { PrismaClient } from '@prisma/client'
import type { TeacherTaskStore, TeacherTaskTransaction } from '../implementation/teacher-task-assignment-handler'

type PrismaPublication = {
  id: number
  teacherId: number
  classId: number
  title: string
  taskType: string
  guidance: unknown
  scheduledFor: Date
  dueAt: Date | null
  correlationId: string
  stateVersion: number
  createdAt: Date
  commandFingerprint: string
}

type PrismaStore = {
  $transaction<T>(callback: (transaction: PrismaStore) => Promise<T>): Promise<T>
  teacherTaskPublication: {
    findUnique(args: unknown): Promise<PrismaPublication | null>
    create(args: unknown): Promise<PrismaPublication>
    findMany(args: unknown): Promise<PrismaPublication[]>
  }
  studyTasksDaily: {
    createMany(args: unknown): Promise<unknown>
    findMany(args: unknown): Promise<Array<{ sourceId: number | null; status: string }>>
  }
}

export class PrismaTeacherTaskStore implements TeacherTaskStore {
  constructor(private readonly prisma: PrismaStore) {}

  transaction<T>(callback: (transaction: TeacherTaskTransaction) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(transaction => callback(this.transactionStore(transaction)))
  }

  async listPublications(input: { teacherId: number; classId: number }): Promise<PrismaPublication[]> {
    return this.prisma.teacherTaskPublication.findMany({
      where: { teacherId: input.teacherId, classId: input.classId },
      select: {
        id: true,
        teacherId: true,
        classId: true,
        title: true,
        taskType: true,
        guidance: true,
        scheduledFor: true,
        dueAt: true,
        correlationId: true,
        stateVersion: true,
        createdAt: true,
        commandFingerprint: true,
      },
      orderBy: [{ scheduledFor: 'desc' }, { id: 'desc' }],
    })
  }

  async listTasks(input: { publicationIds: number[]; learnerIds: number[] }) {
    if (input.publicationIds.length === 0 || input.learnerIds.length === 0) return []
    return this.prisma.studyTasksDaily.findMany({
      where: {
        userId: { in: input.learnerIds },
        sourceType: 'teacher_assignment',
        sourceId: { in: input.publicationIds },
      },
      select: { sourceId: true, status: true },
    })
  }

  private transactionStore(transaction: PrismaStore): TeacherTaskTransaction {
    return {
      findPublicationByIdempotency: key => transaction.teacherTaskPublication.findUnique({
        where: { idempotencyKey: key },
        select: {
          id: true,
          teacherId: true,
          classId: true,
          title: true,
          taskType: true,
          guidance: true,
          scheduledFor: true,
          dueAt: true,
          correlationId: true,
          stateVersion: true,
          createdAt: true,
          commandFingerprint: true,
        },
      }),
      createPublication: input => transaction.teacherTaskPublication.create({
        data: input,
        select: {
          id: true,
          teacherId: true,
          classId: true,
          title: true,
          taskType: true,
          guidance: true,
          scheduledFor: true,
          dueAt: true,
          correlationId: true,
          stateVersion: true,
          createdAt: true,
          commandFingerprint: true,
        },
      }),
      createDailyTasks: input => transaction.studyTasksDaily.createMany({ data: input, skipDuplicates: true }).then(() => undefined),
    }
  }
}

export function createPrismaTeacherTaskStore(prisma: PrismaClient): PrismaTeacherTaskStore {
  return new PrismaTeacherTaskStore(prisma as unknown as PrismaStore)
}

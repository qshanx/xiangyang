import type { PrismaClient } from '@prisma/client'
import type { TeacherTaskStore, TeacherTaskTransaction } from '../implementation/teacher-task-assignment-handler'
import type {
  LearningEvidence,
  LearningEvidenceFact,
  LearningEvidenceRecordContext,
} from '../../evidence/public/v1'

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

type PrismaFeedback = {
  id: number
  teacherId: number
  learnerId: number
  dailyTaskId: number
  message: string
  correlationId: string
  stateVersion: number
  createdAt: Date
  commandFingerprint: string
}

type PrismaFeedbackTask = {
  id: number
  learnerId: number
  status: string
  sourceType: string | null
  sourceId: number | null
  publication: PrismaPublication | null
}

type PrismaDailyTaskForFeedback = Omit<PrismaFeedbackTask, 'learnerId' | 'publication'> & {
  userId: number
}

type PrismaStore = {
  $transaction<T>(callback: (transaction: PrismaStore) => Promise<T>): Promise<T>
  teacherTaskPublication: {
    findUnique(args: unknown): Promise<PrismaPublication | null>
    create(args: unknown): Promise<PrismaPublication>
    findMany(args: unknown): Promise<PrismaPublication[]>
  }
  teacherTaskFeedback: {
    findUnique(args: unknown): Promise<PrismaFeedback | null>
    create(args: unknown): Promise<PrismaFeedback>
  }
  studyTasksDaily: {
    createMany(args: unknown): Promise<unknown>
    findMany(args: unknown): Promise<Array<{ sourceId: number | null; status: string }>>
    findUnique(args: unknown): Promise<PrismaDailyTaskForFeedback | null>
  }
}

export class PrismaTeacherTaskStore implements TeacherTaskStore {
  constructor(
    private readonly prisma: PrismaStore,
    private readonly evidenceInTransaction: (transaction: unknown) => LearningEvidence,
  ) {}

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

  async findFeedbackTask(input: { dailyTaskId: number }): Promise<PrismaFeedbackTask | null> {
    const task = await this.prisma.studyTasksDaily.findUnique({
      where: { id: input.dailyTaskId },
      select: {
        id: true,
        userId: true,
        status: true,
        sourceType: true,
        sourceId: true,
      },
    })
    if (!task || task.sourceType !== 'teacher_assignment' || !task.sourceId) {
      return task ? {
        id: task.id,
        learnerId: task.userId,
        status: task.status,
        sourceType: task.sourceType,
        sourceId: task.sourceId,
        publication: null,
      } : null
    }
    const publication = await this.prisma.teacherTaskPublication.findUnique({
      where: { id: task.sourceId },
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
    })
    return {
      id: task.id,
      learnerId: task.userId,
      status: task.status,
      sourceType: task.sourceType,
      sourceId: task.sourceId,
      publication,
    }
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
      recordEvidence: (
        facts: LearningEvidenceFact[],
        context: LearningEvidenceRecordContext,
      ) => this.evidenceInTransaction(transaction).record(facts, context),
      findFeedbackByIdempotency: key => transaction.teacherTaskFeedback.findUnique({
        where: { idempotencyKey: key },
        select: {
          id: true,
          teacherId: true,
          learnerId: true,
          dailyTaskId: true,
          message: true,
          correlationId: true,
          stateVersion: true,
          createdAt: true,
          commandFingerprint: true,
        },
      }),
      createFeedback: input => transaction.teacherTaskFeedback.create({
        data: input,
        select: {
          id: true,
          teacherId: true,
          learnerId: true,
          dailyTaskId: true,
          message: true,
          correlationId: true,
          stateVersion: true,
          createdAt: true,
          commandFingerprint: true,
        },
      }),
    }
  }
}

export function createPrismaTeacherTaskStore(
  prisma: PrismaClient,
  evidence: LearningEvidence & { inTransaction(transaction: unknown): LearningEvidence },
): PrismaTeacherTaskStore {
  return new PrismaTeacherTaskStore(
    prisma as unknown as PrismaStore,
    transaction => evidence.inTransaction(transaction),
  )
}

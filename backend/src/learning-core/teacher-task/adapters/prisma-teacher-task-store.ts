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
    createMany(args: unknown): Promise<{ count: number }>
    findMany(args: unknown): Promise<Array<{
      id: number
      userId: number
      sourceId: number | null
      status: string
    }>>
    findUnique(args: unknown): Promise<PrismaDailyTaskForFeedback | null>
  }
  teacherTaskTarget: {
    create(args: unknown): Promise<unknown>
  }
  learningEvidenceRecord: {
    findMany(args: unknown): Promise<Array<{ id: number; sourceRef: string }>>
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

  async findPublicationByIdempotency(key: string): Promise<PrismaPublication | null> {
    return this.prisma.teacherTaskPublication.findUnique({
      where: { idempotencyKey: key },
      select: {
        id: true, teacherId: true, classId: true, title: true, taskType: true, guidance: true,
        scheduledFor: true, dueAt: true, correlationId: true, stateVersion: true, createdAt: true,
        commandFingerprint: true,
      },
    })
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
      select: { id: true, userId: true, sourceId: true, status: true },
    }).then(tasks => tasks.flatMap(task => task.sourceId === null ? [] : [{
      taskRef: `daily-task:${task.id}`,
      learnerRef: `student:${task.userId}`,
      publicationId: task.sourceId,
      status: task.status,
    }]))
  }

  async listTaskCompletionEvidence(input: { taskRefs: string[] }) {
    if (input.taskRefs.length === 0) return []
    return this.prisma.learningEvidenceRecord.findMany({
      where: {
        behaviorType: 'task_completed',
        sourceType: 'task',
        sourceRef: { in: input.taskRefs },
      },
      select: { id: true, sourceRef: true },
      orderBy: { id: 'asc' },
    }).then(records => records.map(record => ({
      taskRef: record.sourceRef,
      evidenceRef: `learning-evidence:${record.id}`,
    })))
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
      createDailyTasks: input => transaction.studyTasksDaily.createMany({ data: input, skipDuplicates: true }).then(result => result.count),
      findDailyTasksForPublication: input => transaction.studyTasksDaily.findMany({
        where: { userId: { in: input.learnerIds }, sourceType: 'teacher_assignment', sourceId: input.publicationId },
        select: { id: true, userId: true },
      }).then(tasks => tasks.map(task => ({ id: task.id, learnerId: task.userId }))),
      createV2Targets: async input => {
        await Promise.all(input.map(target => transaction.teacherTaskTarget.create({ data: {
          publicationId: target.publicationId,
          learnerId: target.learnerId,
          dailyTaskId: target.dailyTaskId,
          targetRef: target.targetRef,
          knowledgeTargets: { create: target.targets.map(knowledge => ({
            knowledgePointRef: knowledge.knowledgePointRef,
            knowledgePointDisplayNameSnapshot: knowledge.knowledgePointDisplayNameSnapshot,
            lessonRef: knowledge.lessonRef,
            lessonDisplayNameSnapshot: knowledge.lessonDisplayNameSnapshot,
            bindingRef: knowledge.bindingRef,
            bindingVersion: knowledge.bindingVersion,
            documentVersionRef: target.contentSnapshot.documentVersionRef,
            resolutionRef: target.resolutionRef,
            contentHash: target.contentHash,
          })) },
        } })))
      },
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

import { createHash } from 'node:crypto'
import type { PrismaClient } from '@prisma/client'
import type {
  LearningEvidence,
  LearningEvidenceRecord,
} from '../../evidence/public/v1'
import { readLearnerCourseProjectAccess } from '../../implementation/learner-course-project-access'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'
import { createLessonProgressVersion, createLessonSourceVersion } from '../../implementation/lesson-source-version'
import { LearningCoreError } from '../../public/v1'
import type {
  LearnerCourseProgressProcessor,
  LearnerLessonCompletionRequest,
  LearnerLessonCompletionResult,
} from '../implementation/learner-course-progress-processor'

type LessonCompletion = {
  id: number
  durationMinutes: number
  completedAt: Date
}

type ProgressTransaction = {
  lockLesson(userId: number, lessonId: number): Promise<void>
  findLesson(lessonId: number): Promise<{
    id: number
    courseId: number
    type: string
    courseStatus: number | null
    parentId?: number | null
    sortOrder?: number | null
    title?: string | null
    content?: string | null
    lessonContent?: unknown
    durationMinutes?: number | null
    updatedAt?: Date | null
  } | null>
  isCourseAuthorized(userId: number, courseId: number): Promise<boolean>
  listLessonIds(courseId: number): Promise<number[]>
  findCompletion(userId: number, lessonId: number): Promise<LessonCompletion | null>
  listCompletedLessonIds(userId: number, lessonIds: number[]): Promise<number[]>
  createCompletion(input: {
    userId: number
    lessonId: number
    durationMinutes: number
    completedAt: Date
  }): Promise<void>
  updateCompletion(input: {
    recordId: number
    durationMinutes: number
    completedAt: Date
  }): Promise<void>
}

type LearnerCourseProgressStore = {
  $transaction<T>(
    work: (transaction: ProgressTransaction, rawTransaction: unknown) => Promise<T>,
  ): Promise<T>
}

type BindEvidenceTransaction = (transaction: unknown) => LearningEvidence

type ProgressPrisma = Pick<
  PrismaClient,
  | '$executeRawUnsafe'
  | 'chapter'
  | 'projectStudent'
  | 'classStudent'
  | 'projectClass'
  | 'projectCourse'
  | 'studyRecord'
>

export function createPrismaLearnerCourseProgressStore(
  prisma: PrismaClient,
): LearnerCourseProgressStore {
  const bind = (transaction: ProgressPrisma): ProgressTransaction => ({
    lockLesson: async (userId, lessonId) => {
      await transaction.$executeRawUnsafe(
        'SELECT pg_advisory_xact_lock($1, $2)',
        userId,
        lessonId,
      )
    },
    findLesson: async lessonId => {
      const lesson = await transaction.chapter.findUnique({
        where: { id: lessonId },
        select: {
          id: true,
          courseId: true,
          type: true,
          parentId: true,
          sortOrder: true,
          title: true,
          content: true,
          lessonContent: true,
          durationMinutes: true,
          updatedAt: true,
          course: { select: { status: true } },
        },
      })
      return lesson ? {
        id: lesson.id,
        courseId: lesson.courseId,
        type: lesson.type,
        courseStatus: lesson.course?.status ?? null,
        parentId: lesson.parentId,
        sortOrder: lesson.sortOrder,
        title: lesson.title,
        content: lesson.content,
        lessonContent: lesson.lessonContent,
        durationMinutes: lesson.durationMinutes,
        updatedAt: lesson.updatedAt,
      } : null
    },
    isCourseAuthorized: async (userId, courseId) => {
      const projectIds = (await readLearnerCourseProjectAccess(transaction, userId))
        .map(project => project.projectId)
      if (projectIds.length === 0) return false
      const assignment = await transaction.projectCourse.findFirst({
        where: { projectId: { in: projectIds }, courseId },
        select: { courseId: true },
      })
      return Boolean(assignment)
    },
    listLessonIds: async courseId => (
      await transaction.chapter.findMany({
        where: { courseId, type: 'lesson' },
        orderBy: [{ parentId: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
        select: { id: true },
      })
    ).map(lesson => lesson.id),
    findCompletion: async (userId, lessonId) => {
      const record = await transaction.studyRecord.findFirst({
        where: {
          userId,
          contentType: 'lesson',
          contentId: lessonId,
          activityType: 'lesson_complete',
        },
        select: { id: true, durationMinutes: true, recordDate: true },
      })
      return record && record.recordDate ? {
        id: record.id,
        durationMinutes: record.durationMinutes,
        completedAt: record.recordDate,
      } : null
    },
    listCompletedLessonIds: async (userId, lessonIds) => (
      await transaction.studyRecord.findMany({
        where: {
          userId,
          contentType: 'lesson',
          contentId: { in: lessonIds },
          activityType: 'lesson_complete',
        },
        select: { contentId: true },
      })
    ).flatMap(record => record.contentId === null ? [] : [record.contentId]),
    createCompletion: async input => {
      await transaction.studyRecord.create({
        data: {
          userId: input.userId,
          activityType: 'lesson_complete',
          contentType: 'lesson',
          contentId: input.lessonId,
          durationMinutes: input.durationMinutes,
          recordDate: input.completedAt,
        },
      })
    },
    updateCompletion: async input => {
      await transaction.studyRecord.update({
        where: { id: input.recordId },
        data: {
          durationMinutes: input.durationMinutes,
          recordDate: input.completedAt,
        },
      })
    },
  })

  return {
    $transaction: work => prisma.$transaction(transaction => (
      work(bind(transaction), transaction)
    )),
  }
}

export class PrismaLearnerCourseProgressProcessor implements LearnerCourseProgressProcessor {
  constructor(
    private readonly store: LearnerCourseProgressStore,
    private readonly evidence: LearningEvidence,
    private readonly bindEvidenceTransaction: BindEvidenceTransaction,
  ) {}

  async complete(request: LearnerLessonCompletionRequest): Promise<LearnerLessonCompletionResult> {
    const inputHash = this.inputHash(request)

    try {
      return await this.store.$transaction(async (transaction, rawTransaction) => {
        const userId = requireCanonicalNumericLearningRef(request.learnerRef, 'student')
        const lessonId = requireCanonicalNumericLearningRef(request.lessonRef, 'lesson')
        await transaction.lockLesson(userId, lessonId)

        const lesson = await transaction.findLesson(lessonId)
        if (!lesson
          || lesson.type !== 'lesson'
          || lesson.courseStatus !== 1
          || !(await transaction.isCourseAuthorized(userId, lesson.courseId))) {
          throw new LearningCoreError('not_found', '课时不存在')
        }

        const transactionEvidence = this.bindEvidenceTransaction(rawTransaction)
        const transactionReplay = await this.findByIdempotencyKey(transactionEvidence, request)
        if (transactionReplay) return this.replay(request, inputHash, transactionReplay)

        const lessonIds = await transaction.listLessonIds(lesson.courseId)
        const currentIndex = lessonIds.indexOf(lessonId)
        if (currentIndex < 0) throw new LearningCoreError('not_found', '课时不存在')
        const current = await transaction.findCompletion(userId, lessonId)
        const completedIds = new Set(
          await transaction.listCompletedLessonIds(userId, lessonIds),
        )
        const courseRef = `course:${lesson.courseId}`
        const lessonSourceVersion = createLessonSourceVersion({
          courseId: lesson.courseId,
          courseStatus: lesson.courseStatus,
          lessonId: lesson.id,
          lessonCourseId: lesson.courseId,
          parentId: lesson.parentId ?? null,
          sortOrder: lesson.sortOrder ?? null,
          type: lesson.type,
          title: lesson.title ?? null,
          content: lesson.content ?? null,
          lessonContent: lesson.lessonContent,
          durationMinutes: lesson.durationMinutes ?? null,
          updatedAt: lesson.updatedAt ?? null,
        })
        const currentProgressVersion = createLessonProgressVersion({
          learnerRef: request.learnerRef,
          courseRef,
          lessonRefs: lessonIds.map(id => `lesson:${id}`),
          completedLessonRefs: [...completedIds].map(id => `lesson:${id}`),
        })
        if (request.expectedLessonSourceVersion !== undefined
          && request.expectedLessonSourceVersion !== lessonSourceVersion) {
          throw new LearningCoreError('invalid_state', '课时内容已更新，请刷新后重试')
        }
        if (request.expectedProgressVersion !== undefined
          && request.expectedProgressVersion !== currentProgressVersion) {
          throw new LearningCoreError('invalid_state', '学习进度已更新，请刷新后重试')
        }

        const nextLessonRef = currentIndex < lessonIds.length - 1
          ? `lesson:${lessonIds[currentIndex + 1]}`
          : undefined
        if (current && request.expectedProgressVersion !== undefined) {
          return {
            learnerRef: request.learnerRef,
            courseRef,
            lessonRef: request.lessonRef,
            correlationId: request.context.correlationId,
            stateVersion: 1,
            completion: 'already_completed' as const,
            completedAt: current.completedAt.toISOString(),
            durationMinutes: current.durationMinutes,
            lessonSourceVersion,
            progressVersion: currentProgressVersion,
            completedLessons: completedIds.size,
            totalLessons: lessonIds.length,
            ...(nextLessonRef ? { nextLessonRef } : {}),
            evidenceRefs: [],
          }
        }

        const completion = current ? 'updated' as const : 'created' as const
        completedIds.add(lessonId)
        const completedAt = new Date(request.context.occurredAt)
        const durationMinutes = request.durationMinutes ?? this.creditedDurationMinutes(lesson.durationMinutes)
        if (current) {
          await transaction.updateCompletion({
            recordId: current.id,
            durationMinutes,
            completedAt,
          })
        } else {
          await transaction.createCompletion({
            userId,
            lessonId,
            durationMinutes,
            completedAt,
          })
        }

        const progressVersion = createLessonProgressVersion({
          learnerRef: request.learnerRef,
          courseRef,
          lessonRefs: lessonIds.map(id => `lesson:${id}`),
          completedLessonRefs: [...completedIds].map(id => `lesson:${id}`),
        })
        const receipt = await transactionEvidence.record([{
          idempotencyKey: request.context.idempotencyKey,
          learnerRef: request.learnerRef,
          behaviorType: 'lesson_completed',
          source: { type: 'lesson', ref: request.lessonRef },
          contentRefs: [courseRef, request.lessonRef],
          knowledgePointRefs: [],
          occurredAt: request.context.occurredAt,
          result: {
            status: 'completed',
            stateVersion: 1,
            completion,
            durationMinutes,
            lessonSourceVersion,
            progressVersion,
            completedLessons: completedIds.size,
            totalLessons: lessonIds.length,
            ...(nextLessonRef ? { nextLessonRef } : {}),
          },
          evidence: { inputHash },
        }], {
          requestId: request.context.requestId,
          correlationId: request.context.correlationId,
          ...(request.context.causationId
            ? { causationId: request.context.causationId }
            : {}),
        })
        const evidenceResult = receipt.results[0]
        if (evidenceResult.status === 'conflict') {
          throw new LearningCoreError(
            'idempotency_conflict',
            '课时完成幂等键与已有记录冲突',
          )
        }
        if (evidenceResult.status === 'duplicate') {
          const replay = await this.findByIdempotencyKey(transactionEvidence, request)
          if (replay) return this.replay(request, inputHash, replay)
          throw new Error('lesson_completion_replay_not_found')
        }
        return {
          learnerRef: request.learnerRef,
          courseRef,
          lessonRef: request.lessonRef,
          correlationId: request.context.correlationId,
          stateVersion: 1,
          completion,
          completedAt: request.context.occurredAt,
          durationMinutes,
          lessonSourceVersion,
          progressVersion,
          completedLessons: completedIds.size,
          totalLessons: lessonIds.length,
          ...(nextLessonRef ? { nextLessonRef } : {}),
          evidenceRefs: [evidenceResult.evidenceRef],
        }
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '课时完成结果暂时无法保存')
    }
  }

  private async findByIdempotencyKey(
    evidence: LearningEvidence,
    request: LearnerLessonCompletionRequest,
  ) {
    const result = await evidence.query({
      learnerRef: request.learnerRef,
      idempotencyKey: request.context.idempotencyKey,
      limit: 1,
    })
    return result.records[0]
  }

  private replay(
    request: LearnerLessonCompletionRequest,
    inputHash: string,
    existing: LearningEvidenceRecord,
  ): LearnerLessonCompletionResult {
    if (existing.behaviorType !== 'lesson_completed'
      || existing.source.type !== 'lesson'
      || existing.source.ref !== request.lessonRef
      || existing.evidence?.inputHash !== inputHash
      || existing.result.status !== 'completed') {
      throw new LearningCoreError(
        'idempotency_conflict',
        '课时完成幂等键与已有记录冲突',
      )
    }
    return {
      learnerRef: request.learnerRef,
      courseRef: this.readContentRef(existing.contentRefs, 'course'),
      lessonRef: request.lessonRef,
      correlationId: existing.correlationId,
      stateVersion: existing.result.stateVersion || 1,
      completion: existing.result.completion,
      completedAt: existing.occurredAt,
      durationMinutes: existing.result.durationMinutes,
      lessonSourceVersion: existing.result.lessonSourceVersion || this.legacyLessonSourceVersion(request),
      progressVersion: existing.result.progressVersion || this.legacyProgressVersion(request),
      completedLessons: existing.result.completedLessons,
      totalLessons: existing.result.totalLessons,
      ...(existing.result.nextLessonRef
        ? { nextLessonRef: existing.result.nextLessonRef }
        : {}),
      evidenceRefs: [existing.evidenceRef],
    }
  }

  private readContentRef(refs: string[], prefix: string): string {
    const ref = refs.find(item => item.startsWith(`${prefix}:`))
    if (!ref || !isCanonicalNumericLearningRef(ref, prefix)) {
      throw new LearningCoreError('invalid_state', '课时完成证据引用无效')
    }
    return ref
  }

  private inputHash(request: LearnerLessonCompletionRequest): string {
    return createHash('sha256').update(JSON.stringify({
      learnerRef: request.learnerRef,
      lessonRef: request.lessonRef,
      durationMinutes: request.durationMinutes,
      expectedLessonSourceVersion: request.expectedLessonSourceVersion,
      expectedProgressVersion: request.expectedProgressVersion,
    })).digest('hex')
  }

  private creditedDurationMinutes(durationMinutes: number | null | undefined): number {
    return typeof durationMinutes === 'number' && Number.isSafeInteger(durationMinutes) && durationMinutes > 0
      ? durationMinutes
      : 15
  }

  private legacyLessonSourceVersion(request: LearnerLessonCompletionRequest): string {
    return createHash('sha256').update(`legacy:${request.lessonRef}`).digest('hex')
  }

  private legacyProgressVersion(request: LearnerLessonCompletionRequest): string {
    return createHash('sha256').update(`legacy:${request.learnerRef}:${request.lessonRef}`).digest('hex')
  }

}

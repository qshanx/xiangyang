import type { PrismaClient } from '@prisma/client'
import { LearningCoreError } from '../../public/v1/errors'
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

type PrismaBatchPublication = PrismaPublication & {
  publicationStatus: string | null
  cancelledAt: Date | null
  publisherDisplayNameSnapshot: string | null
  targets: Array<{
    learnerId: number
    dailyTaskId: number
    dailyTask: { status: string; updatedAt: Date }
    correctionPending?: boolean
    knowledgeTargets: Array<{
      knowledgePointRef: string
      knowledgePointDisplayNameSnapshot: string
    }>
    followUpProjections: Array<{
      followUpStep: string
      effect: string
      updatedAt: Date
    }>
  }>
  feedbacks: Array<{ dailyTaskId: number; createdAt: Date }>
}

export type TeacherTaskBatchWorklistSourceFence = {
  publicationCount: number
  targetCount: number
  followUpProjectionCount: number
  feedbackCount: number
  correctionRoundCount: number
  maxPublicationStateVersion: number
  updatedAt: Date | null
}

export type TeacherTaskBatchWorklistKeyset = {
  scheduledFor: Date
  id: number
}

export type TeacherTaskBatchWorklistSummary = {
  batches: { active: number; needsAction: number; ended: number }
  targetDenominator: number | null
  targets: Record<'pending' | 'correctionPending' | 'followUpInProgress' | 'needsReinforcement' | 'incompleteFollowUp' | 'temporarilyUnavailable' | 'feedbackPending', { denominator: number | null; values: { matching: number; notMatching: number }; unknown: number | null; completeness: 'complete' | 'partial' | 'unavailable' }>
  completeness: 'complete' | 'partial' | 'unavailable'
  updatedAt: Date | null
}

export type TeacherTaskBatchWorklistPage = {
  asOf: Date
  sourceFence: TeacherTaskBatchWorklistSourceFence
  summary: TeacherTaskBatchWorklistSummary
  rows: Array<PrismaBatchPublication & { updatedAt: Date }>
  hasMore: boolean
}

export class WorklistViewChangedError extends Error {
  constructor() {
    super('教师任务批次清单来源已变化')
    this.name = 'WorklistViewChangedError'
  }
}

type PrismaStore = {
  $transaction<T>(callback: (transaction: PrismaStore) => Promise<T>, options?: { isolationLevel: 'RepeatableRead' }): Promise<T>
  $queryRawUnsafe<T>(query: string, ...values: unknown[]): Promise<T>
  teacherTaskPublication: {
    findUnique(args: unknown): Promise<PrismaPublication | null>
    create(args: unknown): Promise<PrismaPublication>
    findMany(args: unknown): Promise<PrismaPublication[]>
    updateMany(args: unknown): Promise<{ count: number }>
  }
  teacherTaskFeedback: {
    findUnique(args: unknown): Promise<PrismaFeedback | null>
    create(args: unknown): Promise<PrismaFeedback>
  }
  user: {
    findUnique(args: unknown): Promise<{ name: string } | null>
  }
  studyTasksDaily: {
    count(args: unknown): Promise<number>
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
  teacherTaskQuestionPreview: {
    findUnique(args: unknown): Promise<{
      previewRef: string
      teacherId: number
      classId: number
      lessonRef: string
      knowledgePointRef: string
      questionSelectionRef: string
      claimedPublicationId: number | null
    } | null>
    updateMany(args: unknown): Promise<{ count: number }>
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

  countPublicationRecipients(publicationId: number): Promise<number> {
    return this.prisma.studyTasksDaily.count({ where: { sourceType: 'teacher_assignment', sourceId: publicationId } })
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

  async listBatchWorklistV2(input: {
    classId: number
    bucket?: 'active' | 'needs_action' | 'ended'
    limit: number
    keyset?: TeacherTaskBatchWorklistKeyset
    sourceFence?: TeacherTaskBatchWorklistSourceFence
  }): Promise<TeacherTaskBatchWorklistPage> {
    return this.prisma.$transaction(async transaction => {
      const [{ asOf }] = await transaction.$queryRawUnsafe<Array<{ asOf: Date }>>('SELECT transaction_timestamp() AS "asOf"')
      const sourceFence = await readSourceFence(transaction, input.classId)
      if (input.sourceFence && !sameSourceFence(input.sourceFence, sourceFence)) {
        throw new WorklistViewChangedError()
      }
      const [summary] = await transaction.$queryRawUnsafe<SqlSummaryRow[]>(BATCH_WORKLIST_SUMMARY_SQL, input.classId)
      const ids = await transaction.$queryRawUnsafe<Array<{ id: number }>>(
        BATCH_WORKLIST_PAGE_IDS_SQL,
        input.classId,
        input.bucket || null,
        input.keyset?.scheduledFor || null,
        input.keyset?.id || null,
        input.limit + 1,
      )
      const pageIds = ids.slice(0, input.limit).map(item => item.id)
      const publications = pageIds.length === 0 ? [] : await transaction.teacherTaskPublication.findMany({
        where: { id: { in: pageIds } },
        select: batchPublicationSelect(),
      }) as unknown as PrismaBatchPublication[]
      const correctionRows = pageIds.length === 0 ? [] : await transaction.$queryRawUnsafe<Array<{ dailyTaskId: number; updatedAt: Date }>>(ACTIVE_CORRECTION_TASKS_SQL, input.classId, pageIds)
      const corrections = new Map(correctionRows.map(row => [Number(row.dailyTaskId), row.updatedAt]))
      const rowsById = new Map(publications.map(row => {
        const correctionUpdatedAt = row.targets.reduce<Date | null>((latest, target) => {
          const candidate = corrections.get(target.dailyTaskId)
          return candidate && (!latest || candidate.getTime() > latest.getTime()) ? candidate : latest
        }, null)
        const updatedAt = [batchUpdatedAt(row), correctionUpdatedAt].reduce<Date>((latest, candidate) => (
          candidate instanceof Date && candidate.getTime() > latest.getTime() ? candidate : latest
        ), row.createdAt)
        return [row.id, { ...row, updatedAt, targets: row.targets.map(target => ({ ...target, correctionPending: corrections.has(target.dailyTaskId) })) }]
      }))
      const after = await readSourceFence(transaction, input.classId)
      if (!sameSourceFence(sourceFence, after)) throw new WorklistViewChangedError()
      return {
        asOf: asOf || new Date(),
        sourceFence,
        summary: readBatchSummary(summary),
        rows: pageIds.flatMap(id => {
          const row = rowsById.get(id)
          return row ? [row] : []
        }),
        hasMore: ids.length > input.limit,
      }
    }, { isolationLevel: 'RepeatableRead' })
  }

  private async captureTeachingClassRoster(transaction: PrismaStore, teacherId: number, classId: number): Promise<number[] | null> {
    // Member commands lock the same class FOR SHARE. Hold the publication lock
    // until the recipient rows and evidence have committed together.
    const [classroom] = await transaction.$queryRawUnsafe<Array<{ ownerId: number | null; status: number }>>(
      'SELECT teaching_owner_id AS "ownerId", status FROM public.classes WHERE id = $1 FOR NO KEY UPDATE', classId,
    )
    if (!classroom || classroom.status !== 1) throw new LearningCoreError('access_revoked', '发布前班级已不可用')
    if (classroom.ownerId === null) return null

    const [authority] = await transaction.$queryRawUnsafe<Array<{ active: boolean }>>(
      `SELECT EXISTS (
        SELECT 1 FROM public.class_teachers ct
        JOIN public.users u ON u.id = ct.teacher_id AND u.status = 1
        JOIN public.user_roles ur ON ur.user_id = u.id
        JOIN public.roles r ON r.id = ur.role_id AND r.name = 'teacher'
        WHERE ct.class_id = $1 AND ct.teacher_id = $2 AND ct.role = 'head_teacher'
      ) AS active`, classId, teacherId,
    )
    if (classroom.ownerId !== teacherId || !authority?.active) {
      throw new LearningCoreError('access_revoked', '发布前班级授权已变化')
    }
    const rows = await transaction.$queryRawUnsafe<Array<{ id: number }>>(
      `SELECT cs.student_id AS id FROM public.class_students cs
      JOIN public.users u ON u.id = cs.student_id AND u.status = 1
      WHERE cs.class_id = $1 AND cs.status = 1 AND EXISTS (
        SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id = ur.role_id
        WHERE ur.user_id = u.id AND r.name = 'student'
      )
      ORDER BY cs.student_id`, classId,
    )
    return rows.map(row => row.id)
  }

  private transactionStore(transaction: PrismaStore): TeacherTaskTransaction {
    return {
      captureTeachingClassRoster: (teacherId, classId) => this.captureTeachingClassRoster(transaction, teacherId, classId),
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
      createPublication: async input => {
        const publisher = await transaction.user.findUnique({
          where: { id: input.teacherId },
          select: { name: true },
        })
        return transaction.teacherTaskPublication.create({
        data: {
          ...input,
          publisherDisplayNameSnapshot: publisher?.name.trim() || '教师',
        },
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
      },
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
      claimQuestionPreview: async input => {
        const preview = await transaction.teacherTaskQuestionPreview.findUnique({
          where: { previewRef: input.previewRef },
          select: {
            previewRef: true, teacherId: true, classId: true, lessonRef: true,
            knowledgePointRef: true, questionSelectionRef: true, claimedPublicationId: true,
          },
        })
        if (!preview || preview.teacherId !== input.teacherId || preview.classId !== input.classId
          || preview.lessonRef !== input.lessonRef || preview.knowledgePointRef !== input.knowledgePointRef
          || preview.claimedPublicationId !== null) {
          throw new LearningCoreError('invalid_state', '教师题组预览不可认领')
        }
        const claimed = await transaction.teacherTaskQuestionPreview.updateMany({
          where: { previewRef: input.previewRef, claimedPublicationId: null },
          data: { claimedPublicationId: input.publicationId, claimedAt: new Date() },
        })
        if (claimed.count !== 1) {
          throw new LearningCoreError('invalid_state', '教师题组预览已被认领')
        }
        const publication = await transaction.teacherTaskPublication.updateMany({
          where: { id: input.publicationId, questionSelectionRef: null },
          data: { questionSelectionRef: preview.questionSelectionRef },
        })
        if (publication.count !== 1) {
          throw new LearningCoreError('dependency_unavailable', '教师任务题组暂时无法保存')
        }
        return { questionSelectionRef: preview.questionSelectionRef }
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

function batchUpdatedAt(row: PrismaBatchPublication): Date {
  return [
    row.createdAt,
    row.cancelledAt,
    ...row.targets.map(target => target.dailyTask.updatedAt),
    ...row.targets.flatMap(target => target.followUpProjections.map(projection => projection.updatedAt)),
    ...row.feedbacks.map(feedback => feedback.createdAt),
  ].reduce<Date>((latest, candidate) => (
    candidate instanceof Date && candidate.getTime() > latest.getTime() ? candidate : latest
  ), row.createdAt)
}

function batchPublicationSelect() {
  return {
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
    publicationStatus: true,
    cancelledAt: true,
    publisherDisplayNameSnapshot: true,
    targets: {
      select: {
        learnerId: true,
        dailyTaskId: true,
        dailyTask: { select: { status: true, updatedAt: true } },
        knowledgeTargets: { select: { knowledgePointRef: true, knowledgePointDisplayNameSnapshot: true } },
        followUpProjections: {
          select: { followUpStep: true, effect: true, updatedAt: true },
          orderBy: { updatedAt: 'desc' as const },
        },
      },
    },
    feedbacks: { select: { dailyTaskId: true, createdAt: true } },
  }
}

type SqlSourceFence = {
  publicationCount: number
  targetCount: number
  followUpProjectionCount: number
  feedbackCount: number
  correctionRoundCount: number
  maxPublicationStateVersion: number
  updatedAt: Date | null
}

type SqlSummaryRow = {
  active: number
  needsAction: number
  ended: number
  targetDenominator: number | null
  pending: number
  followUpInProgress: number
  needsReinforcement: number
  incompleteFollowUp: number
  temporarilyUnavailable: number
  feedbackPending: number
  correctionPending: number
  projectionUnknown: number
  completeness: 'complete' | 'partial' | 'unavailable'
  updatedAt: Date | null
}

async function readSourceFence(store: PrismaStore, classId: number): Promise<TeacherTaskBatchWorklistSourceFence> {
  const [row] = await store.$queryRawUnsafe<SqlSourceFence[]>(BATCH_WORKLIST_SOURCE_FENCE_SQL, classId)
  return {
    publicationCount: Number(row?.publicationCount || 0),
    targetCount: Number(row?.targetCount || 0),
    followUpProjectionCount: Number(row?.followUpProjectionCount || 0),
    feedbackCount: Number(row?.feedbackCount || 0),
    correctionRoundCount: Number(row?.correctionRoundCount || 0),
    maxPublicationStateVersion: Number(row?.maxPublicationStateVersion || 0),
    updatedAt: row?.updatedAt || null,
  }
}

function sameSourceFence(left: TeacherTaskBatchWorklistSourceFence, right: TeacherTaskBatchWorklistSourceFence): boolean {
  return left.publicationCount === right.publicationCount
    && left.targetCount === right.targetCount
    && left.followUpProjectionCount === right.followUpProjectionCount
    && left.feedbackCount === right.feedbackCount
    && left.correctionRoundCount === right.correctionRoundCount
    && left.maxPublicationStateVersion === right.maxPublicationStateVersion
    && left.updatedAt?.getTime() === right.updatedAt?.getTime()
}

function readBatchSummary(row: SqlSummaryRow | undefined): TeacherTaskBatchWorklistSummary {
  const denominator = row?.targetDenominator === null || row?.targetDenominator === undefined ? null : Number(row.targetDenominator)
  const completeness = row?.completeness || 'unavailable'
  const metric = (value: number, unknown = 0) => {
    const matching = Number(value || 0)
    const knownUnknown = denominator === null ? 0 : Math.min(Math.max(0, Number(unknown || 0)), Math.max(0, denominator - matching))
    return {
      denominator,
      values: { matching, notMatching: denominator === null ? 0 : Math.max(0, denominator - matching - knownUnknown) },
      unknown: denominator === null ? null : knownUnknown,
      completeness: denominator === null ? 'unavailable' : completeness,
    }
  }
  const projectionUnknown = Number(row?.projectionUnknown || 0)
  return {
    batches: { active: Number(row?.active || 0), needsAction: Number(row?.needsAction || 0), ended: Number(row?.ended || 0) },
    targetDenominator: denominator,
    targets: {
      pending: metric(row?.pending || 0), followUpInProgress: metric(row?.followUpInProgress || 0, projectionUnknown),
      needsReinforcement: metric(row?.needsReinforcement || 0, projectionUnknown), incompleteFollowUp: metric(row?.incompleteFollowUp || 0, projectionUnknown),
      temporarilyUnavailable: metric(row?.temporarilyUnavailable || 0, projectionUnknown), feedbackPending: metric(row?.feedbackPending || 0),
      correctionPending: metric(row?.correctionPending || 0),
    },
    completeness,
    updatedAt: row?.updatedAt || null,
  }
}

const BATCH_WORKLIST_STATE_CTE = `
WITH target_metrics AS (
  SELECT t."publication_id",
    COUNT(DISTINCT t."id")::int AS target_count,
    COUNT(DISTINCT t."id") FILTER (WHERE d."status" = 'pending')::int AS pending_count,
    COUNT(DISTINCT t."id") FILTER (WHERE d."status" = 'completed')::int AS completed_count,
    COUNT(DISTINCT t."id") FILTER (WHERE d."status" = 'skipped')::int AS skipped_count,
    COUNT(DISTINCT t."id") FILTER (WHERE NOT EXISTS (
      SELECT 1 FROM "teacher_task_follow_up_projections" f WHERE f."target_id" = t."id"
    ))::int AS missing_projection_count,
    COUNT(DISTINCT t."id") FILTER (WHERE EXISTS (
      SELECT 1 FROM "teacher_task_follow_up_projections" f
      WHERE f."target_id" = t."id" AND f."effect" = 'needs_reinforcement'
    ))::int AS needs_reinforcement_count,
    COUNT(DISTINCT t."id") FILTER (WHERE EXISTS (
      SELECT 1 FROM "teacher_task_follow_up_projections" f
      WHERE f."target_id" = t."id" AND f."effect" = 'incomplete_follow_up'
    ))::int AS incomplete_follow_up_count,
    COUNT(DISTINCT t."id") FILTER (WHERE EXISTS (
      SELECT 1 FROM "teacher_task_follow_up_projections" f
      WHERE f."target_id" = t."id" AND f."effect" = 'in_progress'
    ))::int AS in_progress_count,
    COUNT(DISTINCT t."id") FILTER (WHERE EXISTS (
      SELECT 1 FROM "teacher_task_follow_up_projections" f
      WHERE f."target_id" = t."id" AND f."effect" = 'temporarily_unavailable'
    ))::int AS temporarily_unavailable_count,
    COUNT(DISTINCT t."id") FILTER (WHERE d."status" = 'pending' AND EXISTS (
      SELECT 1 FROM "learning_rounds" r
      WHERE r."task_ref" = ('daily-task:' || t."daily_task_id"::text)
        AND r."source" = 'teacher_task' AND r."state" = 'active'
        AND r."phase" IN ('correction', 'variant_practice')
    ))::int AS correction_pending_count,
    COUNT(DISTINCT t."id") FILTER (WHERE d."status" = 'completed' AND NOT EXISTS (
      SELECT 1 FROM "teacher_task_feedbacks" fb WHERE fb."daily_task_id" = t."daily_task_id"
    ))::int AS feedback_pending_count,
    MAX(d."updated_at") AS daily_task_updated_at,
    MAX(f."updated_at") AS follow_up_updated_at,
    MAX(fb."created_at") AS feedback_updated_at,
    MAX((SELECT MAX(r."updated_at") FROM "learning_rounds" r
      WHERE r."task_ref" = ('daily-task:' || t."daily_task_id"::text)
        AND r."source" = 'teacher_task' AND r."state" = 'active'
        AND r."phase" IN ('correction', 'variant_practice')
    )) AS correction_round_updated_at
  FROM "teacher_task_targets" t
  JOIN "study_tasks_daily" d ON d."id" = t."daily_task_id" AND d."user_id" = t."learner_id"
  LEFT JOIN "teacher_task_follow_up_projections" f ON f."target_id" = t."id"
  LEFT JOIN "teacher_task_feedbacks" fb ON fb."daily_task_id" = t."daily_task_id"
  GROUP BY t."publication_id"
), batch_state AS (
  SELECT p."id", p."scheduled_for", p."created_at", p."cancelled_at", p."state_version", p."publication_status",
    COALESCE(m.target_count, 0)::int AS target_count,
    COALESCE(m.pending_count, 0)::int AS pending_count,
    COALESCE(m.completed_count, 0)::int AS completed_count,
    COALESCE(m.skipped_count, 0)::int AS skipped_count,
    COALESCE(m.missing_projection_count, 0)::int AS missing_projection_count,
    COALESCE(m.needs_reinforcement_count, 0)::int AS needs_reinforcement_count,
    COALESCE(m.incomplete_follow_up_count, 0)::int AS incomplete_follow_up_count,
    COALESCE(m.in_progress_count, 0)::int AS in_progress_count,
    COALESCE(m.temporarily_unavailable_count, 0)::int AS temporarily_unavailable_count,
    COALESCE(m.feedback_pending_count, 0)::int AS feedback_pending_count,
    COALESCE(m.correction_pending_count, 0)::int AS correction_pending_count,
    GREATEST(p."created_at", COALESCE(p."cancelled_at", p."created_at"), COALESCE(m.daily_task_updated_at, p."created_at"), COALESCE(m.follow_up_updated_at, p."created_at"), COALESCE(m.feedback_updated_at, p."created_at"), COALESCE(m.correction_round_updated_at, p."created_at")) AS updated_at
  FROM "teacher_task_publications" p
  LEFT JOIN target_metrics m ON m."publication_id" = p."id"
  WHERE p."class_id" = $1
), classified AS (
  SELECT *, CASE
    WHEN "publication_status" = 'cancelled' THEN 'ended'
    WHEN target_count = 0 OR missing_projection_count > 0 OR needs_reinforcement_count > 0 OR incomplete_follow_up_count > 0 OR feedback_pending_count > 0 OR correction_pending_count > 0 THEN 'needs_action'
    WHEN pending_count > 0 OR in_progress_count > 0 OR temporarily_unavailable_count > 0 THEN 'active'
    ELSE 'ended'
  END AS bucket,
  CASE WHEN target_count = 0 THEN 'unavailable' WHEN missing_projection_count > 0 THEN 'partial' ELSE 'complete' END AS completeness
  FROM batch_state
)`

const BATCH_WORKLIST_PAGE_IDS_SQL = `${BATCH_WORKLIST_STATE_CTE}
SELECT "id" FROM classified
WHERE ($2::text IS NULL OR bucket = $2)
  AND ($3::timestamp IS NULL OR ("scheduled_for", "id") < ($3::timestamp, $4::integer))
ORDER BY "scheduled_for" DESC, "id" DESC
LIMIT $5`

const BATCH_WORKLIST_SUMMARY_SQL = `${BATCH_WORKLIST_STATE_CTE}
SELECT
  COUNT(*) FILTER (WHERE bucket = 'active')::int AS "active",
  COUNT(*) FILTER (WHERE bucket = 'needs_action')::int AS "needsAction",
  COUNT(*) FILTER (WHERE bucket = 'ended')::int AS "ended",
  CASE WHEN COUNT(*) FILTER (WHERE target_count = 0) = 0 THEN COALESCE(SUM(target_count), 0)::int ELSE NULL END AS "targetDenominator",
  COALESCE(SUM(pending_count), 0)::int AS "pending",
  COALESCE(SUM(in_progress_count), 0)::int AS "followUpInProgress",
  COALESCE(SUM(needs_reinforcement_count), 0)::int AS "needsReinforcement",
  COALESCE(SUM(incomplete_follow_up_count), 0)::int AS "incompleteFollowUp",
  COALESCE(SUM(temporarily_unavailable_count), 0)::int AS "temporarilyUnavailable",
  COALESCE(SUM(feedback_pending_count), 0)::int AS "feedbackPending",
  COALESCE(SUM(correction_pending_count), 0)::int AS "correctionPending",
  COALESCE(SUM(missing_projection_count), 0)::int AS "projectionUnknown",
  CASE WHEN COUNT(*) = 0 THEN 'complete' WHEN BOOL_AND(completeness = 'complete') THEN 'complete' WHEN BOOL_OR(completeness = 'partial') THEN 'partial' ELSE 'unavailable' END AS "completeness",
  MAX(updated_at) AS "updatedAt"
FROM classified`

const BATCH_WORKLIST_SOURCE_FENCE_SQL = `
SELECT
  COUNT(DISTINCT p."id")::int AS "publicationCount",
  COUNT(DISTINCT t."id")::int AS "targetCount",
  COUNT(DISTINCT f."id")::int AS "followUpProjectionCount",
  COUNT(DISTINCT fb."id")::int AS "feedbackCount",
  COUNT(DISTINCT r."id") FILTER (WHERE r."source" = 'teacher_task' AND r."state" = 'active' AND r."phase" IN ('correction', 'variant_practice'))::int AS "correctionRoundCount",
  COALESCE(MAX(p."state_version"), 0)::int AS "maxPublicationStateVersion",
  GREATEST(
    MAX(p."created_at"),
    MAX(p."cancelled_at"),
    MAX(d."updated_at"),
    MAX(f."updated_at"),
    MAX(fb."created_at"),
    MAX(r."updated_at") FILTER (WHERE r."source" = 'teacher_task' AND r."state" = 'active' AND r."phase" IN ('correction', 'variant_practice'))
  ) AS "updatedAt"
FROM "teacher_task_publications" p
LEFT JOIN "teacher_task_targets" t ON t."publication_id" = p."id"
LEFT JOIN "study_tasks_daily" d ON d."id" = t."daily_task_id" AND d."user_id" = t."learner_id"
LEFT JOIN "teacher_task_follow_up_projections" f ON f."target_id" = t."id"
LEFT JOIN "teacher_task_feedbacks" fb ON fb."publication_id" = p."id"
LEFT JOIN "learning_rounds" r ON r."task_ref" = ('daily-task:' || t."daily_task_id"::text)
WHERE p."class_id" = $1`

const ACTIVE_CORRECTION_TASKS_SQL = `
SELECT DISTINCT t."daily_task_id" AS "dailyTaskId", r."updated_at" AS "updatedAt"
FROM "teacher_task_targets" t
JOIN "teacher_task_publications" p ON p."id" = t."publication_id"
JOIN "learning_rounds" r ON r."task_ref" = ('daily-task:' || t."daily_task_id"::text)
WHERE p."class_id" = $1 AND p."id" = ANY($2::int[])
  AND r."source" = 'teacher_task' AND r."state" = 'active'
  AND r."phase" IN ('correction', 'variant_practice')
`

export function createPrismaTeacherTaskStore(
  prisma: PrismaClient,
  evidence: LearningEvidence & { inTransaction(transaction: unknown): LearningEvidence },
): PrismaTeacherTaskStore {
  return new PrismaTeacherTaskStore(
    prisma as unknown as PrismaStore,
    transaction => evidence.inTransaction(transaction),
  )
}

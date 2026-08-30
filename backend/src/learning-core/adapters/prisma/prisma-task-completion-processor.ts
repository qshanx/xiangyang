import { createHash } from 'node:crypto'
import type { LearningEvidence, LearningEvidenceRecord } from '../../evidence/public/v1'
import type { LearningTaskType } from '../../public/v1'
import { LearningCoreError } from '../../public/v1'
import type {
  TaskCompletionProcessor,
  TaskCompletionRequest,
  TaskCompletionResult,
} from '../../implementation/intervention-ports'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'
import { readTeacherTaskPublicationContext } from '../../teacher-task/implementation/teacher-task-publication-context'

type DailyTask = {
  id: number
  userId: number
  taskType: string
  sourceType: string | null
  sourceId: number | null
  status: string
  completedAt: Date | string | null
}

type TeacherTaskPublicationRow = {
  id: number
  classId: number
  correlationId: string
  contentScope: unknown
  guidance: unknown
}

type TeacherTaskKnowledgeTargetRow = {
  knowledgePointRef: string
  lessonRef: string
  bindingRef: string
  bindingVersion: number
  documentVersionRef: string
  resolutionRef: string
  contentHash: string
}

type TeacherTaskTargetRow = {
  publicationId: number
  learnerId: number
  dailyTaskId: number
  targetRef: string
  knowledgeTargets: TeacherTaskKnowledgeTargetRow[]
}

type TaskTransaction = {
  studyTasksDaily: {
    findFirst(args: {
      where: { id: number; userId: number }
    }): Promise<DailyTask | null>
    updateMany(args: {
      where: {
        id: number
        userId: number
        status: string
        completedAt: Date | string | null
      }
      data: { status: string; completedAt: Date }
    }): Promise<{ count: number }>
  }
  teacherTaskPublication: {
    findUnique(args: {
      where: { id: number }
      select: { id: true; classId: true; correlationId: true; contentScope: true; guidance: true }
    }): Promise<TeacherTaskPublicationRow | null>
  }
  teacherTaskTarget?: {
    findFirst(args: {
      where: { publicationId: number; learnerId: number; dailyTaskId: number }
      include: { knowledgeTargets: true }
    }): Promise<TeacherTaskTargetRow | null>
  }
  learningEventOutbox: {
    createMany(args: { data: Array<Record<string, unknown>>; skipDuplicates: boolean }): Promise<{ count: number }>
  }
}

type TaskStore = TaskTransaction & {
  $transaction<T>(
    work: (transaction: TaskTransaction, rawTransaction: unknown) => Promise<T>,
  ): Promise<T>
}

type BindEvidenceTransaction = (transaction: unknown) => LearningEvidence

export function createPrismaTaskCompletionStore(prisma: any): TaskStore {
  // Schema generation can lag a migration in isolated worktrees; keep the
  // transaction boundary typed locally rather than coupling this adapter to a
  // stale generated delegate surface.
  const bindTransaction = (transaction: any): TaskTransaction => ({
    studyTasksDaily: {
      findFirst: args => transaction.studyTasksDaily.findFirst(args),
      updateMany: args => transaction.studyTasksDaily.updateMany(args),
    },
    teacherTaskPublication: {
      findUnique: args => transaction.teacherTaskPublication.findUnique(args),
    },
    ...(transaction.teacherTaskTarget ? {
      teacherTaskTarget: {
        findFirst: (args: { where: { publicationId: number; learnerId: number; dailyTaskId: number }; include: { knowledgeTargets: true } }) => transaction.teacherTaskTarget.findFirst(args),
      },
    } : {}),
    learningEventOutbox: {
      createMany: args => transaction.learningEventOutbox.createMany(args),
    },
  })
  return {
    ...bindTransaction(prisma),
    $transaction: work => prisma.$transaction(transaction => (
      work(bindTransaction(transaction), transaction)
    )),
  }
}

export class PrismaTaskCompletionProcessor implements TaskCompletionProcessor {
  constructor(
    private readonly store: TaskStore,
    private readonly evidence: LearningEvidence,
    private readonly bindEvidenceTransaction: BindEvidenceTransaction,
  ) {}

  async complete(request: TaskCompletionRequest): Promise<TaskCompletionResult> {
    const inputHash = this.inputHash(request)
    // This read runs before idempotency replay too: the legacy route may not
    // reveal or replay a managed task completion merely by reusing its key.
    const preflight = await this.loadTask(this.store, request)
    if ((preflight.sourceType === 'teacher_assignment' || preflight.sourceType === 'spaced_retest') && !request.managedCompletion) {
      throw new LearningCoreError('forbidden', '受管理任务必须通过学习轮次完成')
    }
    const existing = await this.findByIdempotencyKey(this.evidence, request)
    if (existing) return this.replay(request, inputHash, existing)

    try {
      return await this.store.$transaction(async (transaction, rawTransaction) => {
        const transactionEvidence = this.bindEvidenceTransaction(rawTransaction)
        const task = await this.loadTask(transaction, request)
        if ((task.sourceType === 'teacher_assignment' || task.sourceType === 'spaced_retest') && !request.managedCompletion) {
          throw new LearningCoreError('forbidden', '受管理任务必须通过学习轮次完成')
        }
        const teacherPublication = await this.readTeacherPublication(transaction, task)
        const retestSchedule = await this.assertRetestCompletionAuthority(
          transactionEvidence,
          request,
          task,
        )
        if (task.status !== 'pending' && task.status !== 'completed') {
          throw new LearningCoreError('invalid_state', '当前任务状态不允许完成')
        }

        const completedAt = task.status === 'completed' && task.completedAt
          ? new Date(task.completedAt)
          : new Date(request.context.occurredAt)
        const locked = await transaction.studyTasksDaily.updateMany({
          where: {
            id: task.id,
            userId: task.userId,
            status: task.status,
            completedAt: task.completedAt,
          },
          data: { status: 'completed', completedAt },
        })
        const currentTask = locked.count === 1
          ? { ...task, status: 'completed', completedAt }
          : await this.loadTask(transaction, request)
        if (currentTask.status !== 'completed') {
          throw new LearningCoreError('invalid_state', '当前任务状态不允许完成')
        }
        const taskType = this.readTaskType(currentTask.taskType)
        const teacherTaskTarget = await this.readTeacherTaskTarget(transaction, currentTask)
        const sourceRecord = await this.findByTaskRef(transactionEvidence, request)
        if (sourceRecord) {
          await this.appendTeacherTaskTargetCompleted(
            transaction,
            teacherTaskTarget,
            teacherPublication?.correlationId || request.context.correlationId,
            completedAt,
          )
          await this.appendTeachingReviewInputChanged(
            transaction,
            teacherTaskTarget,
            teacherPublication,
            completedAt,
          )
          return this.replay(request, inputHash, sourceRecord)
        }

        const contentRefs = this.contentRefs(
          currentTask,
          request.taskRef,
          retestSchedule,
          teacherPublication?.contentScope,
        )
        const receipt = await transactionEvidence.record([{
          idempotencyKey: request.context.idempotencyKey,
          learnerRef: request.learnerRef,
          behaviorType: 'task_completed',
          source: { type: 'task', ref: request.taskRef },
          contentRefs,
          knowledgePointRefs: [],
          occurredAt: completedAt.toISOString(),
          result: {
            status: 'completed',
            stateVersion: 1,
            taskType,
            ...(request.completionProof ? { completionProof: request.completionProof } : {}),
          },
          evidence: {
            refs: contentRefs.slice(1),
            inputHash,
          },
        }], {
          requestId: request.context.requestId,
          correlationId: teacherPublication?.correlationId || request.context.correlationId,
          ...(teacherPublication
            ? { causationId: teacherPublication.publicationRef }
            : request.context.causationId
            ? { causationId: request.context.causationId }
            : {}),
        })
        if (receipt.results[0].status === 'conflict') {
          throw new LearningCoreError('idempotency_conflict', '任务完成幂等键与已有记录冲突')
        }
        await this.appendTeacherTaskTargetCompleted(
          transaction,
          teacherTaskTarget,
          teacherPublication?.correlationId || request.context.correlationId,
          completedAt,
        )
        await this.appendTeachingReviewInputChanged(
          transaction,
          teacherTaskTarget,
          teacherPublication,
          completedAt,
        )
        if (receipt.results[0].status === 'duplicate') {
          const replay = await this.findByIdempotencyKey(transactionEvidence, request)
          if (replay) return this.replay(request, inputHash, replay)
        }
        return {
          stateVersion: 1,
          completedAt: completedAt.toISOString(),
          taskType,
          evidenceRefs: [receipt.results[0].evidenceRef],
          correlationId: teacherPublication?.correlationId || request.context.correlationId,
        }
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '任务完成结果暂时无法保存')
    }
  }

  private async loadTask(store: TaskTransaction, request: TaskCompletionRequest): Promise<DailyTask> {
    const id = requireCanonicalNumericLearningRef(request.taskRef, 'daily-task')
    const userId = requireCanonicalNumericLearningRef(request.learnerRef, 'student')
    const task = await store.studyTasksDaily.findFirst({ where: { id, userId } })
    if (!task) throw new LearningCoreError('not_found', '学习任务不存在')
    return task
  }

  private async findByIdempotencyKey(evidence: LearningEvidence, request: TaskCompletionRequest) {
    const result = await evidence.query({
      learnerRef: request.learnerRef,
      idempotencyKey: request.context.idempotencyKey,
      limit: 1,
    })
    return result.records[0]
  }

  private async readTeacherPublication(transaction: TaskTransaction, task: DailyTask) {
    if (task.sourceType !== 'teacher_assignment') return undefined
    if (!task.sourceId) {
      throw new LearningCoreError('invalid_state', '教师任务缺少发布批次关联')
    }
    const publication = await transaction.teacherTaskPublication.findUnique({
      where: { id: task.sourceId },
      select: { id: true, classId: true, correlationId: true, contentScope: true, guidance: true },
    })
    if (!publication) {
      throw new LearningCoreError('invalid_state', '教师任务发布批次不存在')
    }
    return { ...readTeacherTaskPublicationContext(publication), id: publication.id, classId: publication.classId }
  }

  private async readTeacherTaskTarget(transaction: TaskTransaction, task: DailyTask) {
    if (task.sourceType !== 'teacher_assignment' || !task.sourceId || !transaction.teacherTaskTarget) return undefined
    return transaction.teacherTaskTarget.findFirst({
      where: { publicationId: task.sourceId, learnerId: task.userId, dailyTaskId: task.id },
      include: { knowledgeTargets: true },
    })
  }

  private async appendTeacherTaskTargetCompleted(
    transaction: TaskTransaction,
    target: TeacherTaskTargetRow | null | undefined,
    correlationId: string,
    completedAt: Date,
  ) {
    if (!target || target.knowledgeTargets.length === 0) return
    const publicationRef = `teacher-task-publication:${target.publicationId}`
    await transaction.learningEventOutbox.createMany({
      data: [{
        eventId: `teacher-task-target.completed.v1:${target.targetRef}:1`,
        eventType: 'teacher-task-target.completed.v1',
        aggregateRef: target.targetRef,
        stateVersion: 1,
        correlationId,
        causationId: publicationRef,
        occurredAt: completedAt,
        payload: {
          schemaVersion: 1,
          teacherTaskTargetRef: target.targetRef,
          dailyTaskRef: `daily-task:${target.dailyTaskId}`,
          publicationRef,
          knowledgePointTargets: target.knowledgeTargets.map(item => ({
            knowledgePointRef: item.knowledgePointRef,
            lessonRef: item.lessonRef,
            bindingRef: item.bindingRef,
            bindingVersion: item.bindingVersion,
            documentVersionRef: item.documentVersionRef,
            resolutionRef: item.resolutionRef,
            contentHash: item.contentHash,
          })),
        },
      }],
      skipDuplicates: true,
    })
  }

  private async appendTeachingReviewInputChanged(
    transaction: TaskTransaction,
    target: TeacherTaskTargetRow | null | undefined,
    publication: { id: number; classId: number; correlationId: string } | undefined,
    completedAt: Date,
  ) {
    if (!target || !publication || !Number.isSafeInteger(publication.classId) || publication.classId < 1) return
    const eventId = `teaching-review-input.changed.v1:${target.targetRef}:task_completed:1`
    const changedAt = completedAt.toISOString()
    await transaction.learningEventOutbox.createMany({
      data: [{
        eventId,
        eventType: 'teaching-review-input.changed.v1',
        aggregateRef: target.targetRef,
        stateVersion: 1,
        correlationId: publication.correlationId,
        causationId: `teacher-task-publication:${publication.id}`,
        occurredAt: completedAt,
        payload: {
          schemaVersion: 1,
          eventRef: eventId,
          classRef: `class:${publication.classId}`,
          changedAt,
          changeKind: 'task_completed',
          affectedAt: [changedAt],
        },
      }],
      skipDuplicates: true,
    })
  }

  private async findByTaskRef(evidence: LearningEvidence, request: TaskCompletionRequest) {
    const result = await evidence.query({
      learnerRef: request.learnerRef,
      behaviorTypes: ['task_completed'],
      sourceRef: request.taskRef,
      limit: 1,
    })
    return result.records[0]
  }

  private async assertRetestCompletionAuthority(
    evidence: LearningEvidence,
    request: TaskCompletionRequest,
    task: DailyTask,
  ): Promise<LearningEvidenceRecord | undefined> {
    const schedules = await evidence.query({
      learnerRef: request.learnerRef,
      behaviorTypes: ['retest_scheduled'],
      sourceRef: request.taskRef,
      limit: 2,
    })
    if (schedules.records.length === 0) {
      if (task.sourceType === 'reinforcement_practice') {
        if (!request.context.causationId) throw new LearningCoreError('invalid_state', '强化任务缺少三题复测因果引用')
        const rechecks = await evidence.query({ learnerRef: request.learnerRef, evidenceRefs: [request.context.causationId], behaviorTypes: ['reinforcement_recheck_submitted'], limit: 1 })
        const recheck = rechecks.records.find(record => record.behaviorType === 'reinforcement_recheck_submitted' && record.evidenceRef === request.context.causationId && record.correlationId === request.context.correlationId && (record.evidence?.refs || []).includes(request.taskRef))
        const schedules = recheck ? await evidence.query({ learnerRef: request.learnerRef, behaviorTypes: ['retest_scheduled'], sourceRef: recheck.source.ref, limit: 2 }) : { records: [] }
        if (!recheck || schedules.records.length !== 1 || !(schedules.records[0].evidence?.refs || []).includes(request.taskRef) || (schedules.records[0].evidence?.refs || [])[1] !== recheck.evidence?.refs?.[0]) throw new LearningCoreError('invalid_state', '强化任务必须由同一周期三题复测事实完成')
      }
      if (task.sourceType === 'spaced_retest') {
        throw new LearningCoreError('invalid_state', '复测任务尚未完成可信周期绑定')
      }
      return undefined
    }
    const schedule = schedules.records[0]
    if (schedules.records.length !== 1
      || schedule.behaviorType !== 'retest_scheduled') {
      throw new LearningCoreError('invalid_state', '复测任务绑定状态异常')
    }
    const expectedInitialMasteryRef = task.sourceType === 'spaced_retest' && task.sourceId
      ? `learning-evidence:${task.sourceId}`
      : undefined
    if (task.sourceType === 'spaced_retest'
      && (!expectedInitialMasteryRef
        || schedule.causationId !== expectedInitialMasteryRef
        || !(schedule.evidence?.refs || []).includes(expectedInitialMasteryRef))) {
      throw new LearningCoreError('invalid_state', '复测任务与初步掌握周期不一致')
    }
    if (task.sourceType === 'reinforcement_retest') {
      if (!request.context.causationId) throw new LearningCoreError('invalid_state', '强化复测任务缺少提交因果引用')
      const rechecks = await evidence.query({ learnerRef: request.learnerRef, evidenceRefs: [request.context.causationId], behaviorTypes: ['reinforcement_recheck_submitted'], sourceRef: request.taskRef, limit: 1 })
      const recheck = rechecks.records.find(record => record.behaviorType === 'reinforcement_recheck_submitted'
        && record.evidenceRef === request.context.causationId
        && record.correlationId === request.context.correlationId)
      if (!recheck) throw new LearningCoreError('invalid_state', '强化复测任务必须由三题复测事实完成')
      if ((schedule.evidence?.refs || [])[1] !== recheck.evidence?.refs?.[0] || (schedule.evidence?.refs || [])[2] !== recheck.evidence?.refs?.[1]) throw new LearningCoreError('invalid_state', '强化复测与题目周期不一致')
      return schedule
    }
    const submissions = await evidence.query({
      learnerRef: request.learnerRef,
      behaviorTypes: ['retest_submitted'],
      sourceRef: request.taskRef,
      limit: 2,
    })
    const submission = submissions.records.find(record => (
      record.behaviorType === 'retest_submitted'
      && record.evidenceRef === request.context.causationId
      && record.causationId === schedule.evidenceRef
      && record.correlationId === schedule.correlationId
      && record.correlationId === request.context.correlationId
    ))
    if (!submission) {
      throw new LearningCoreError('invalid_state', '间隔复测任务必须由已提交的复测结果完成')
    }
    return schedule
  }

  private replay(
    request: TaskCompletionRequest,
    inputHash: string,
    existing: LearningEvidenceRecord,
  ): TaskCompletionResult {
    if (existing.behaviorType !== 'task_completed'
      || existing.source.ref !== request.taskRef
      || existing.evidence?.inputHash !== inputHash
      || existing.result.status !== 'completed') {
      throw new LearningCoreError('idempotency_conflict', '任务完成幂等键与已有记录冲突')
    }
    return {
      stateVersion: existing.result.stateVersion || 1,
      completedAt: existing.occurredAt,
      taskType: existing.result.taskType,
      evidenceRefs: [existing.evidenceRef],
      correlationId: existing.correlationId,
    }
  }

  private contentRefs(
    task: DailyTask,
    taskRef: string,
    retestSchedule?: LearningEvidenceRecord,
    contentScope?: { documentRef: string; chapterRef?: string; sectionRef?: string },
  ): string[] {
    return [
      taskRef,
      ...(contentScope
        ? [contentScope.documentRef, contentScope.chapterRef, contentScope.sectionRef]
          .filter((ref): ref is string => Boolean(ref))
        : []),
      ...(retestSchedule
        ? retestSchedule.contentRefs
        : task.sourceType === 'auto_generate' && task.sourceId
        ? [`lesson:${task.sourceId}`]
        : []),
    ]
  }

  private inputHash(request: TaskCompletionRequest): string {
    return createHash('sha256')
      .update(JSON.stringify({ learnerRef: request.learnerRef, taskRef: request.taskRef }))
      .digest('hex')
  }

  private readTaskType(value: string): LearningTaskType {
    if (value === 'practice' || value === 'review' || value === 'lesson' || value === 'daily') {
      return value
    }
    throw new LearningCoreError('invalid_state', '学习任务类型不受支持')
  }
}

import { createHash } from 'node:crypto'
import type { LearningAccess } from '../../access/public/v1'
import { LearningCoreError } from '../../public/v1/errors'
import type {
  AssignTaskCommand,
  SendTeacherTaskFeedbackCommand,
  TaskGuidance,
  TeacherTaskFeedback,
  TeacherTaskFeedbackOutcome,
  TeacherTaskPublication,
  TeacherTaskWorklistProgress,
  TeacherTaskWorklistQuery,
} from '../../public/v1'
import type { TeacherTaskProcessor } from '../../implementation/intervention-ports'
import { isCanonicalNumericLearningRef, readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { ContentScope } from '../../content/public/v1'
import type {
  LearningEvidenceFact,
  LearningEvidenceReceipt,
  LearningEvidenceRecordContext,
} from '../../evidence/public/v1'
import type { LearningCalendarPolicy } from '../../plan/public/v1'

type PublicationRow = {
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

type FeedbackTaskRow = {
  id: number
  learnerId: number
  status: string
  sourceType: string | null
  sourceId: number | null
  publication: PublicationRow | null
}

type FeedbackRow = {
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

export type TeacherTaskStore = {
  transaction<T>(callback: (transaction: TeacherTaskTransaction) => Promise<T>): Promise<T>
  listPublications(input: { teacherId: number; classId: number }): Promise<PublicationRow[]>
  findFeedbackTask(input: { dailyTaskId: number }): Promise<FeedbackTaskRow | null>
  listTasks(input: { publicationIds: number[]; learnerIds: number[] }): Promise<Array<{
    taskRef: string
    learnerRef: string
    publicationId: number
    status: string
  }>>
  listTaskCompletionEvidence(input: { taskRefs: string[] }): Promise<Array<{
    taskRef: string
    evidenceRef: string
  }>>
}

export type TeacherTaskTransaction = {
  findPublicationByIdempotency(key: string): Promise<PublicationRow | null>
  createPublication(input: {
    teacherId: number
    classId: number
    title: string
    description: string | null
    taskType: string
    guidance: unknown
    scheduledFor: Date
    dueAt: Date | null
    contentScope: unknown
    idempotencyKey: string
    commandFingerprint: string
    correlationId: string
  }): Promise<PublicationRow>
  createDailyTasks(input: Array<{
    userId: number
    taskType: string
    title: string
    description: string | null
    taskDate: Date
    sourceType: string
    sourceId: number
    learningLocalDate: string
    learningTimezone: string
  }>): Promise<number | void>
  recordEvidence(
    facts: LearningEvidenceFact[],
    context: LearningEvidenceRecordContext,
  ): Promise<LearningEvidenceReceipt>
  findFeedbackByIdempotency(key: string): Promise<FeedbackRow | null>
  createFeedback(input: {
    teacherId: number
    learnerId: number
    dailyTaskId: number
    publicationId: number
    message: string
    idempotencyKey: string
    commandFingerprint: string
    correlationId: string
  }): Promise<FeedbackRow>
}

export interface TeacherTaskContentScopeValidator {
  validate(input: { teacherRef: string; contentScope: ContentScope }): Promise<void>
}

export class TeacherTaskAssignmentHandler implements TeacherTaskProcessor {
  constructor(
    private readonly access: LearningAccess,
    private readonly store: TeacherTaskStore,
    private readonly contentScopeValidator?: TeacherTaskContentScopeValidator,
    private readonly calendarPolicy?: LearningCalendarPolicy,
  ) {}

  async assign(command: AssignTaskCommand): Promise<TeacherTaskPublication> {
    this.assertPublishCommand(command)
    if (command.contentScope) {
      await this.requireContentScopeValidator().validate({
        teacherRef: command.actor.actorId,
        contentScope: command.contentScope,
      })
    }
    const classId = this.readClassId(command.classRef)
    const teacherId = this.readTeacherId(command.actor.actorId)
    const classRoster = await this.readClassRoster(command.actor, command.classRef, command.context)
    if (classRoster.length === 0) throw new LearningCoreError('forbidden', '教师无权向该班级发布学习任务')
    const learnerRefs = this.normalizeLearnerRefs(command.learnerRefs)
    const roster = this.selectLearners(learnerRefs, classRoster)
    const fingerprint = this.fingerprint({ ...command, learnerRefs })
    try {
      const result = await this.store.transaction(async transaction => {
        const existing = await transaction.findPublicationByIdempotency(command.context.idempotencyKey)
        if (existing) {
          if (existing.commandFingerprint !== fingerprint) {
            throw new LearningCoreError('idempotency_conflict', '任务发布幂等键与已有任务不一致')
          }
          return { row: existing, replayed: true }
        }
        const row = await transaction.createPublication({
          teacherId,
          classId,
          title: command.title.trim(),
          description: command.description?.trim() || null,
          taskType: command.taskType,
          guidance: command.guidance,
          scheduledFor: new Date(command.scheduledFor),
          dueAt: command.dueAt ? new Date(command.dueAt) : null,
          contentScope: command.contentScope || null,
          idempotencyKey: command.context.idempotencyKey,
          commandFingerprint: fingerprint,
          correlationId: command.context.correlationId,
        })
        const scheduledFor = new Date(command.scheduledFor)
        const calendarDates = await Promise.all(roster.map(learnerId => this.requireCalendarPolicy().localDate({ learnerRef: `student:${learnerId}`, occurredAt: scheduledFor.toISOString() })))
        const created = await transaction.createDailyTasks(roster.map((learnerId, index) => ({
          userId: learnerId,
          taskType: command.taskType,
          title: command.title.trim(),
          description: command.description?.trim() || null,
          taskDate: scheduledFor,
          learningLocalDate: calendarDates[index].localDate,
          learningTimezone: calendarDates[index].timezone,
          sourceType: 'teacher_assignment',
          sourceId: row.id,
        })))
        if (created !== undefined && created !== roster.length) throw new LearningCoreError('dependency_unavailable', '教师任务日历事实未完整创建')
        this.assertEvidenceRecorded(await transaction.recordEvidence(
          roster.map(learnerId => this.assignmentEvidence(row, learnerId, command)),
          command.context,
        ))
        return { row, replayed: false }
      })
      return this.toPublication(result.row, command.classRef, roster.length, result.replayed)
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '教师任务暂时无法发布')
    }
  }

  async sendFeedback(command: SendTeacherTaskFeedbackCommand): Promise<TeacherTaskFeedbackOutcome> {
    const teacherId = this.readTeacherId(command.actor.actorId)
    const dailyTaskId = this.readDailyTaskId(command.taskRef)
    const task = await this.readFeedbackTask(dailyTaskId)
    if (task.sourceType !== 'teacher_assignment' || !task.sourceId || !task.publication) {
      throw new LearningCoreError('invalid_state', '当前任务不支持教师反馈')
    }
    const publication = task.publication
    if (task.status !== 'completed') {
      throw new LearningCoreError('invalid_state', '学生完成任务后才能给出教师反馈')
    }
    if (publication.teacherId !== teacherId) {
      throw new LearningCoreError('forbidden', '只有任务发布教师可以给出反馈')
    }
    const roster = await this.readClassRoster(command.actor, `class:${publication.classId}`, command.context)
    if (!roster.includes(task.learnerId)) {
      throw new LearningCoreError('forbidden', '教师无权向该学生反馈学习任务')
    }
    const fingerprint = this.feedbackFingerprint(command)
    try {
      const result = await this.store.transaction(async transaction => {
        const existing = await transaction.findFeedbackByIdempotency(command.context.idempotencyKey)
        if (existing) {
          if (existing.commandFingerprint !== fingerprint) {
            throw new LearningCoreError('idempotency_conflict', '任务反馈幂等键与已有反馈不一致')
          }
          return { row: existing, replayed: true }
        }
        const row = await transaction.createFeedback({
          teacherId,
          learnerId: task.learnerId,
          dailyTaskId,
          publicationId: publication.id,
          message: command.message.trim(),
          idempotencyKey: command.context.idempotencyKey,
          commandFingerprint: fingerprint,
          correlationId: publication.correlationId,
        })
        this.assertEvidenceRecorded(await transaction.recordEvidence([
          this.feedbackEvidence(row, publication.id, command),
        ], {
          requestId: command.context.requestId,
          correlationId: publication.correlationId,
          causationId: `teacher-task-publication:${publication.id}`,
        }))
        return { row, replayed: false }
      })
      return {
        kind: 'teacher_task_feedback',
        ...this.toFeedback(result.row),
        learnerRef: `student:${task.learnerId}`,
        replayed: result.replayed,
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '教师任务反馈暂时无法保存')
    }
  }

  private requireCalendarPolicy(): LearningCalendarPolicy {
    if (!this.calendarPolicy) throw new LearningCoreError('dependency_unavailable', '学习日历策略暂时不可用')
    return this.calendarPolicy
  }

  async worklist(query: TeacherTaskWorklistQuery): Promise<TeacherTaskWorklistProgress> {
    this.assertWorklistQuery(query)
    const classId = this.readClassId(query.classRef)
    const teacherId = this.readTeacherId(query.actor.actorId)
    const roster = await this.readClassRoster(query.actor, query.classRef, query.context)
    if (roster.length === 0) throw new LearningCoreError('forbidden', '教师无权读取该班级任务清单')
    try {
      const publications = await this.store.listPublications({ teacherId, classId })
      const tasks = (await this.store.listTasks({
        publicationIds: publications.map(item => item.id),
        learnerIds: roster,
      })).map(task => this.validateWorklistTask(task))
      const taskCounts = new Map<number, { pending: number; completed: number; skipped: number }>()
      const tasksByPublication = new Map<number, typeof tasks>()
      for (const task of tasks) {
        const counts = taskCounts.get(task.publicationId) || { pending: 0, completed: 0, skipped: 0 }
        if (task.status === 'completed') counts.completed++
        else if (task.status === 'skipped') counts.skipped++
        else counts.pending++
        taskCounts.set(task.publicationId, counts)
        const publicationTasks = tasksByPublication.get(task.publicationId) || []
        publicationTasks.push(task)
        tasksByPublication.set(task.publicationId, publicationTasks)
      }
      const completionEvidence = (await this.store.listTaskCompletionEvidence({
        taskRefs: tasks.filter(task => task.status === 'completed').map(task => task.taskRef),
      })).map(evidence => this.validateCompletionEvidence(evidence))
      const evidenceByTaskRef = new Map<string, string[]>()
      for (const evidence of completionEvidence) {
        const refs = evidenceByTaskRef.get(evidence.taskRef) || []
        refs.push(evidence.evidenceRef)
        evidenceByTaskRef.set(evidence.taskRef, refs)
      }
      return {
        view: 'teacher_task_worklist',
        classRef: query.classRef,
        publications: publications.map(row => {
          const counts = taskCounts.get(row.id) || { pending: 0, completed: 0, skipped: 0 }
          const publicationTasks = tasksByPublication.get(row.id) || []
          const learnerCount = counts.pending + counts.completed + counts.skipped
          return {
            ...this.toPublication(row, query.classRef, learnerCount, false),
            pendingCount: counts.pending,
            completedCount: counts.completed,
            skippedCount: counts.skipped,
            completionRate: learnerCount === 0 ? 0 : counts.completed / learnerCount,
            incompleteLearnerRefs: publicationTasks
              .filter(task => task.status === 'pending' || task.status === 'skipped')
              .map(task => task.learnerRef)
              .sort(this.compareNumericRefs),
            effectEvidenceRefs: publicationTasks
              .filter(task => task.status === 'completed')
              .flatMap(task => evidenceByTaskRef.get(task.taskRef) || [])
              .sort(this.compareNumericRefs),
          }
        }),
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '教师任务清单暂时无法读取')
    }
  }

  private async readClassRoster(
    actor: AssignTaskCommand['actor'],
    classRef: string,
    context: Omit<AssignTaskCommand['context'], 'idempotencyKey'>,
  ): Promise<number[]> {
    const result = await this.access.listAuthorizedLearners({
      actor,
      capability: 'learner_insight.read',
      context,
    })
    return result.learners
      .filter(learner => learner.assignments.some(assignment => assignment.classRef === classRef))
      .map(learner => readCanonicalNumericLearningRef(learner.learnerRef, 'student'))
      .filter((id): id is number => id !== null)
  }

  private async readFeedbackTask(dailyTaskId: number): Promise<FeedbackTaskRow> {
    try {
      const task = await this.store.findFeedbackTask({ dailyTaskId })
      if (!task) throw new LearningCoreError('not_found', '学习任务不存在')
      return task
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '教师任务反馈暂时无法读取')
    }
  }

  private assignmentEvidence(
    publication: PublicationRow,
    learnerId: number,
    command: AssignTaskCommand,
  ): LearningEvidenceFact {
    return {
      idempotencyKey: `teacher-task-publication:${publication.id}:student:${learnerId}`,
      learnerRef: `student:${learnerId}`,
      behaviorType: 'teacher_task_assigned',
      source: { type: 'teacher_task', ref: `teacher-task-publication:${publication.id}` },
      contentRefs: this.contentScopeRefs(command.contentScope),
      knowledgePointRefs: [],
      occurredAt: command.context.occurredAt,
      result: {
        status: 'observed',
        stateVersion: publication.stateVersion,
        taskType: command.taskType,
        ...(publication.dueAt ? { dueAt: publication.dueAt.toISOString() } : {}),
      },
    }
  }

  private feedbackEvidence(
    feedback: FeedbackRow,
    publicationId: number,
    command: SendTeacherTaskFeedbackCommand,
  ): LearningEvidenceFact {
    return {
      idempotencyKey: `teacher-task-feedback:${feedback.id}`,
      learnerRef: `student:${feedback.learnerId}`,
      behaviorType: 'teacher_task_feedback_received',
      source: { type: 'teacher_task', ref: `teacher-task-feedback:${feedback.id}` },
      contentRefs: [],
      knowledgePointRefs: [],
      occurredAt: command.context.occurredAt,
      result: {
        status: 'observed',
        stateVersion: feedback.stateVersion,
        taskRef: `daily-task:${feedback.dailyTaskId}`,
      },
      evidence: { refs: [`teacher-task-publication:${publicationId}`] },
    }
  }

  private contentScopeRefs(scope: ContentScope | undefined): string[] {
    if (!scope) return []
    return [scope.documentRef, scope.chapterRef, scope.sectionRef].filter(
      (ref): ref is string => Boolean(ref),
    )
  }

  private assertEvidenceRecorded(receipt: LearningEvidenceReceipt): void {
    if (receipt.results.some(result => result.status === 'conflict')) {
      throw new LearningCoreError('idempotency_conflict', '教师任务证据与已有事实不一致')
    }
  }

  private toPublication(
    row: PublicationRow,
    classRef: string,
    learnerCount: number,
    replayed: boolean,
  ): TeacherTaskPublication {
    if (!['practice', 'review', 'lesson', 'daily'].includes(row.taskType)) {
      throw new LearningCoreError('invalid_state', '教师任务类型数据无效')
    }
    return {
      publicationRef: `teacher-task-publication:${row.id}`,
      classRef,
      title: row.title,
      taskType: row.taskType as TeacherTaskPublication['taskType'],
      guidance: this.readGuidance(row.guidance),
      scheduledFor: row.scheduledFor.toISOString(),
      dueAt: row.dueAt?.toISOString() || null,
      learnerCount,
      correlationId: row.correlationId,
      stateVersion: row.stateVersion,
      createdAt: row.createdAt.toISOString(),
      replayed,
    }
  }

  private toFeedback(row: FeedbackRow): TeacherTaskFeedback {
    if (!Number.isSafeInteger(row.id) || row.id <= 0
      || !isCanonicalNumericLearningRef(`teacher:${row.teacherId}`, 'teacher')
      || !isCanonicalNumericLearningRef(`daily-task:${row.dailyTaskId}`, 'daily-task')
      || !row.message.trim() || row.message.trim().length > 1000
      || !row.correlationId.trim()
      || !Number.isSafeInteger(row.stateVersion) || row.stateVersion <= 0
      || !Number.isFinite(row.createdAt.getTime())) {
      throw new LearningCoreError('invalid_state', '教师任务反馈数据无效')
    }
    return {
      feedbackRef: `teacher-task-feedback:${row.id}`,
      teacherRef: `teacher:${row.teacherId}`,
      taskRef: `daily-task:${row.dailyTaskId}`,
      message: row.message.trim(),
      correlationId: row.correlationId,
      stateVersion: row.stateVersion,
      createdAt: row.createdAt.toISOString(),
    }
  }

  private assertPublishCommand(command: AssignTaskCommand): void {
    const validScope = command.contentScope === undefined || (
      isCanonicalNumericLearningRef(command.contentScope.documentRef, 'document')
      && (command.contentScope.chapterRef === undefined
        || isCanonicalNumericLearningRef(command.contentScope.chapterRef, 'document-outline'))
      && (command.contentScope.sectionRef === undefined
        || isCanonicalNumericLearningRef(command.contentScope.sectionRef, 'document-section'))
    )
    if (
      command.type !== 'assign'
      || command.actor.role !== 'teacher'
      || !isCanonicalNumericLearningRef(command.actor.actorId, 'teacher')
      || !isCanonicalNumericLearningRef(command.classRef, 'class')
      || (command.learnerRefs !== undefined && (!Array.isArray(command.learnerRefs)
        || command.learnerRefs.length === 0
        || command.learnerRefs.some(ref => !isCanonicalNumericLearningRef(ref, 'student'))))
      || !command.title.trim() || command.title.trim().length > 200
      || (command.description !== undefined && command.description.trim().length > 2000)
      || !['practice', 'review', 'lesson', 'daily'].includes(command.taskType)
      || !this.isGuidance(command.guidance)
      || !this.isInstant(command.scheduledFor)
      || (command.dueAt !== undefined && (!this.isInstant(command.dueAt)
        || Date.parse(command.dueAt) < Date.parse(command.scheduledFor)))
      || !validScope
      || !command.context.requestId.trim()
      || !command.context.idempotencyKey.trim()
      || !command.context.correlationId.trim()
      || !this.isInstant(command.context.occurredAt)
    ) throw new LearningCoreError('invalid_command', '教师任务发布命令无效')
  }

  private assertWorklistQuery(query: TeacherTaskWorklistQuery): void {
    if (
      query.actor.role !== 'teacher'
      || !isCanonicalNumericLearningRef(query.actor.actorId, 'teacher')
      || !isCanonicalNumericLearningRef(query.classRef, 'class')
      || !query.context.requestId.trim()
      || !query.context.correlationId.trim()
      || !this.isInstant(query.context.occurredAt)
    ) throw new LearningCoreError('invalid_command', '教师任务清单查询无效')
  }

  private fingerprint(command: AssignTaskCommand): string {
    return createHash('sha256').update(JSON.stringify({
      actor: command.actor.actorId,
      classRef: command.classRef,
      learnerRefs: command.learnerRefs || null,
      title: command.title.trim(),
      description: command.description?.trim() || null,
      taskType: command.taskType,
      guidance: command.guidance,
      scheduledFor: command.scheduledFor,
      dueAt: command.dueAt || null,
      contentScope: command.contentScope || null,
    })).digest('hex')
  }

  private readTeacherId(ref: string): number {
    const id = readCanonicalNumericLearningRef(ref, 'teacher')
    if (id === null) throw new LearningCoreError('invalid_command', '教师引用无效')
    return id
  }

  private readClassId(ref: string): number {
    const id = readCanonicalNumericLearningRef(ref, 'class')
    if (id === null) throw new LearningCoreError('invalid_command', '班级引用无效')
    return id
  }

  private readDailyTaskId(ref: string): number {
    const id = readCanonicalNumericLearningRef(ref, 'daily-task')
    if (id === null) throw new LearningCoreError('invalid_command', '每日任务引用无效')
    return id
  }

  private selectLearners(learnerRefs: string[] | undefined, classRoster: number[]): number[] {
    if (learnerRefs === undefined) return classRoster
    const learnerIds = [...new Set(learnerRefs.map(ref => readCanonicalNumericLearningRef(ref, 'student')))]
    if (learnerIds.some(id => id === null)) {
      throw new LearningCoreError('invalid_command', '筛选学生引用无效')
    }
    const selected = learnerIds as number[]
    if (selected.some(id => !classRoster.includes(id))) {
      throw new LearningCoreError('forbidden', '教师无权向班级外学生发布学习任务')
    }
    return selected
  }

  private normalizeLearnerRefs(learnerRefs: string[] | undefined): string[] | undefined {
    if (learnerRefs === undefined) return undefined
    return [...new Set(learnerRefs.map(ref => readCanonicalNumericLearningRef(ref, 'student')))]
      .sort((left, right) => (left as number) - (right as number))
      .map(id => `student:${id}`)
  }

  private compareNumericRefs(left: string, right: string): number {
    const leftId = Number(left.slice(left.indexOf(':') + 1))
    const rightId = Number(right.slice(right.indexOf(':') + 1))
    return leftId - rightId || left.localeCompare(right)
  }

  private validateWorklistTask(task: {
    taskRef: string
    learnerRef: string
    publicationId: number
    status: string
  }) {
    if (
      !isCanonicalNumericLearningRef(task.taskRef, 'daily-task')
      || !isCanonicalNumericLearningRef(task.learnerRef, 'student')
      || !Number.isSafeInteger(task.publicationId) || task.publicationId <= 0
      || !['pending', 'completed', 'skipped'].includes(task.status)
    ) throw new LearningCoreError('invalid_state', '教师任务清单数据无效')
    return task
  }

  private validateCompletionEvidence(evidence: { taskRef: string; evidenceRef: string }) {
    if (
      !isCanonicalNumericLearningRef(evidence.taskRef, 'daily-task')
      || !isCanonicalNumericLearningRef(evidence.evidenceRef, 'learning-evidence')
    ) throw new LearningCoreError('invalid_state', '教师任务效果证据数据无效')
    return evidence
  }

  private isInstant(value: string): boolean {
    return Number.isFinite(Date.parse(value))
  }

  private isGuidance(value: unknown): value is TaskGuidance {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    const guidance = value as Record<string, unknown>
    return typeof guidance.reason === 'string'
      && Boolean(guidance.reason.trim())
      && guidance.reason.trim().length <= 500
      && typeof guidance.estimatedMinutes === 'number'
      && Number.isInteger(guidance.estimatedMinutes)
      && guidance.estimatedMinutes >= 1
      && guidance.estimatedMinutes <= 240
      && typeof guidance.completionCriteria === 'string'
      && Boolean(guidance.completionCriteria.trim())
      && guidance.completionCriteria.trim().length <= 500
      && typeof guidance.nextStep === 'string'
      && Boolean(guidance.nextStep.trim())
      && guidance.nextStep.trim().length <= 500
  }

  private readGuidance(value: unknown): TeacherTaskPublication['guidance'] {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new LearningCoreError('invalid_state', '教师任务指引数据无效')
    }
    const guidance = value as Record<string, unknown>
    if (!this.isGuidance(guidance)) {
      throw new LearningCoreError('invalid_state', '教师任务指引数据无效')
    }
    return {
      reason: String(guidance.reason).trim(),
      estimatedMinutes: Number(guidance.estimatedMinutes),
      completionCriteria: String(guidance.completionCriteria).trim(),
      nextStep: String(guidance.nextStep).trim(),
    }
  }

  private feedbackFingerprint(command: SendTeacherTaskFeedbackCommand): string {
    return createHash('sha256').update(JSON.stringify({
      actor: command.actor.actorId,
      taskRef: command.taskRef,
      message: command.message.trim(),
    })).digest('hex')
  }

  private requireContentScopeValidator(): TeacherTaskContentScopeValidator {
    if (!this.contentScopeValidator) {
      throw new LearningCoreError('dependency_unavailable', '教师任务教材范围校验模块暂时不可用')
    }
    return this.contentScopeValidator
  }
}

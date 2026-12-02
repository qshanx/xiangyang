import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { requireTeacherInterventionV2Mode, requireTeacherTaskBatchWorklistV2Mode, shouldShadowTeacherTaskBatchWorklist } from './teacher-intervention-v2-mode'
import { evaluateTeacherTaskCapabilities } from './teacher-task-capability-policy'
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
  TeacherTaskWorklistProgressV2,
  TeacherTaskBatchCardV2,
  CountProjection,
  ProjectionCompleteness,
} from '../../public/v1'
import type { TeacherTaskProcessor } from '../../implementation/intervention-ports'
import { isCanonicalNumericLearningRef, readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { ContentCatalog, ContentScope, ResolvedTeacherTaskScope } from '../../content/public/v1'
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

function sameRoster(left: number[], right: number[]): boolean {
  if (left.length !== right.length) return false
  const expected = [...left].sort((a, b) => a - b)
  const actual = [...right].sort((a, b) => a - b)
  return expected.every((id, index) => id === actual[index])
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

type BatchTargetRow = {
  learnerId: number
  dailyTaskId: number
  dailyTask: { status: string }
  correctionPending?: boolean
  knowledgeTargets: Array<{ knowledgePointRef: string; knowledgePointDisplayNameSnapshot: string }>
  followUpProjections: Array<{ followUpStep: string; effect: string; updatedAt: Date }>
}

type BatchPublicationRow = PublicationRow & {
  publicationStatus: string | null
  cancelledAt: Date | null
  publisherDisplayNameSnapshot: string | null
  updatedAt: Date
  targets: BatchTargetRow[]
  feedbacks: Array<{ dailyTaskId: number }>
}

type WorklistFence = { publicationCount: number; targetCount: number; followUpProjectionCount: number; feedbackCount: number; correctionRoundCount: number; maxPublicationStateVersion: number; updatedAt: Date | null }
type WorklistPage = { asOf: Date; sourceFence: WorklistFence; summary: { batches: { active: number; needsAction: number; ended: number }; targetDenominator: number | null; targets: TeacherTaskWorklistProgressV2['summary']['targets']; completeness: ProjectionCompleteness; updatedAt: Date | null }; rows: BatchPublicationRow[]; hasMore: boolean }

export function resolveTeacherTaskWorklistCursorKeys(
  configuredValue = process.env.TEACHER_TASK_BATCH_WORKLIST_CURSOR_KEYS,
  jwtSecret = process.env.JWT_SECRET,
): { kid: string; key: Buffer }[] {
  const value = configuredValue?.trim() || ''
  if (!value) {
    const secret = jwtSecret?.trim()
    if (!secret) throw new LearningCoreError('dependency_unavailable', '教师任务批次游标密钥不可用')
    return [{ kid: 'derived', key: createHash('sha256').update(`teacher-task-worklist:v2:${secret}`).digest() }]
  }
  const entries = value.split(',').map(item => item.trim()).filter(Boolean).map(item => {
    const parts = item.split(':')
    const [kid, encoded] = parts
    const key = parts.length === 2 && encoded ? Buffer.from(encoded, 'base64') : Buffer.alloc(0)
    return { kid, key, valid: parts.length === 2 && /^[A-Za-z0-9_-]{1,64}$/.test(kid) && key.length >= 32 }
  })
  if (entries.length > 2 || entries.some(item => !item.valid) || new Set(entries.map(item => item.kid)).size !== entries.length) {
    throw new LearningCoreError('dependency_unavailable', '教师任务批次游标密钥不可用')
  }
  return entries
}

export type TeacherTaskStore = {
  transaction<T>(callback: (transaction: TeacherTaskTransaction) => Promise<T>): Promise<T>
  findPublicationByIdempotency(key: string): Promise<PublicationRow | null>
  countPublicationRecipients?(publicationId: number): Promise<number>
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
  listBatchWorklist?(input: { classId: number }): Promise<BatchPublicationRow[]>
  listBatchWorklistV2?(input: { classId: number; bucket?: 'active' | 'needs_action' | 'ended'; limit: number; keyset?: { scheduledFor: Date; id: number }; sourceFence?: WorklistFence }): Promise<WorklistPage>
}

export type TeacherTaskTransaction = {
  findPublicationByIdempotency(key: string): Promise<PublicationRow | null>
  captureTeachingClassRoster?(teacherId: number, classId: number): Promise<number[] | null>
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
    commandFingerprintVersion?: number
    publicationStatus?: 'active'
    resolutionRef?: string
    targetKind?: 'content_only' | 'knowledge_targets'
    contentSnapshot?: unknown
    contentHash?: string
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
  findDailyTasksForPublication(input: { publicationId: number; learnerIds: number[] }): Promise<Array<{ id: number; learnerId: number }>>
  createV2Targets(input: Array<{
    publicationId: number
    learnerId: number
    dailyTaskId: number
    targetRef: string
    resolutionRef: string
    contentHash: string
    contentSnapshot: ResolvedTeacherTaskScope['contentSnapshot']
    targets: ResolvedTeacherTaskScope['targets']
  }>): Promise<void>
  claimQuestionPreview(input: {
    previewRef: string
    publicationId: number
    teacherId: number
    classId: number
    lessonRef: string
    knowledgePointRef: string
  }): Promise<{ questionSelectionRef: string }>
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
    private readonly contentCatalog?: ContentCatalog,
  ) {}

  async assign(command: AssignTaskCommand): Promise<TeacherTaskPublication> {
    this.assertPublishCommand(command)
    if (this.isV2(command)) requireTeacherInterventionV2Mode(command.actor.actorId)
    const classId = this.readClassId(command.classRef)
    const teacherId = this.readTeacherId(command.actor.actorId)
    const classRoster = await this.readClassRoster(command.actor, command.classRef, command.context, 'teacher_task.assign')
    if (classRoster.length === 0) throw new LearningCoreError('forbidden', '教师无权向该班级发布学习任务')
    const learnerRefs = this.normalizeLearnerRefs(command.learnerRefs)
    const roster = this.selectLearners(learnerRefs, classRoster)
    const fingerprint = this.fingerprint({ ...command, learnerRefs })
    const published = await this.store.findPublicationByIdempotency(command.context.idempotencyKey)
    if (published) {
      if (published.commandFingerprint !== fingerprint) throw new LearningCoreError('idempotency_conflict', '任务发布幂等键与已有任务不一致')
      return this.toPublication(published, command.classRef, await this.publicationRecipientCount(published.id, roster.length), true)
    }
    const resolution = await this.resolveTeacherTaskScope(command)
    if (resolution) {
      const reauthorized = this.selectLearners(learnerRefs, await this.readClassRoster(command.actor, command.classRef, command.context, 'teacher_task.assign'))
      if (!sameRoster(roster, reauthorized)) throw new LearningCoreError('access_revoked', '教师任务范围授权已变化')
    }
    if (command.contentScope) {
      await this.requireContentScopeValidator().validate({
        teacherRef: command.actor.actorId,
        contentScope: command.contentScope,
      })
    }
    try {
      const result = await this.store.transaction(async transaction => {
        const existing = await transaction.findPublicationByIdempotency(command.context.idempotencyKey)
        if (existing) {
          if (existing.commandFingerprint !== fingerprint) {
            throw new LearningCoreError('idempotency_conflict', '任务发布幂等键与已有任务不一致')
          }
          return { row: existing, replayed: true }
        }
        const currentRoster = await transaction.captureTeachingClassRoster?.(teacherId, classId)
        if (currentRoster && !sameRoster(roster, this.selectLearners(learnerRefs, currentRoster))) {
          throw new LearningCoreError('access_revoked', '发布前班级成员已变化，请刷新后重新发布')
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
          ...(resolution ? {
            commandFingerprintVersion: 2,
            publicationStatus: 'active' as const,
            resolutionRef: resolution.resolutionRef,
            targetKind: resolution.kind,
            contentSnapshot: resolution.contentSnapshot,
            contentHash: resolution.contentHash,
          } : {}),
        })
        if (command.questionPreviewRef) {
          if (!resolution || resolution.kind !== 'knowledge_targets' || resolution.targets.length !== 1) {
            throw new LearningCoreError('invalid_command', '固定题组只能用于单一知识点任务')
          }
          await transaction.claimQuestionPreview({
            previewRef: command.questionPreviewRef,
            publicationId: row.id,
            teacherId,
            classId,
            lessonRef: resolution.targets[0].lessonRef,
            knowledgePointRef: resolution.targets[0].knowledgePointRef,
          })
        }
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
        if (resolution) {
          const tasks = await transaction.findDailyTasksForPublication({ publicationId: row.id, learnerIds: roster })
          if (tasks.length !== roster.length) throw new LearningCoreError('dependency_unavailable', '教师任务目标未完整创建')
          await transaction.createV2Targets(tasks.map(task => ({
            publicationId: row.id, learnerId: task.learnerId, dailyTaskId: task.id,
            targetRef: `teacher-task-target:${task.id}`,
            resolutionRef: resolution.resolutionRef, contentHash: resolution.contentHash,
            contentSnapshot: resolution.contentSnapshot, targets: resolution.targets,
          })))
        }
        this.assertEvidenceRecorded(await transaction.recordEvidence(
          roster.map(learnerId => this.assignmentEvidence(row, learnerId, command, resolution)),
          command.context,
        ))
        return { row, replayed: false }
      })
      const recipientCount = result.replayed ? await this.publicationRecipientCount(result.row.id, roster.length) : roster.length
      return this.toPublication(result.row, command.classRef, recipientCount, result.replayed)
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      try {
        const raced = await this.store.findPublicationByIdempotency(command.context.idempotencyKey)
        if (raced) {
          if (raced.commandFingerprint !== fingerprint) throw new LearningCoreError('idempotency_conflict', '任务发布幂等键与已有任务不一致')
          return this.toPublication(raced, command.classRef, await this.publicationRecipientCount(raced.id, roster.length), true)
        }
      } catch (raceError) {
        if (raceError instanceof LearningCoreError) throw raceError
      }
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
    const capabilities = evaluateTeacherTaskCapabilities({
      authorized: true, publisher: publication.teacherId === teacherId, publicationStatus: 'active', completeness: 'complete', pendingTargets: 0, completedWithoutFeedback: 1,
    })
    if (!capabilities.sendFeedback) {
      throw new LearningCoreError('forbidden', '只有任务发布教师可以给出反馈')
    }
    const roster = await this.readClassRoster(command.actor, `class:${publication.classId}`, command.context, 'teacher_task.feedback.write')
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

  private async publicationRecipientCount(publicationId: number, fallback: number): Promise<number> {
    return (await this.store.countPublicationRecipients?.(publicationId)) ?? fallback
  }

  private requireCalendarPolicy(): LearningCalendarPolicy {
    if (!this.calendarPolicy) throw new LearningCoreError('dependency_unavailable', '学习日历策略暂时不可用')
    return this.calendarPolicy
  }

  async worklist(query: TeacherTaskWorklistQuery): Promise<TeacherTaskWorklistProgress> {
    this.assertWorklistQuery(query)
    if (query.contractVersion === 2) return this.worklistV2(query)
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
      const response: TeacherTaskWorklistProgress = {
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
      await this.shadowWorklistV2(query, classId, response)
      return response
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '教师任务清单暂时无法读取')
    }
  }

  private async worklistV2(query: Extract<TeacherTaskWorklistQuery, { contractVersion: 2 }>): Promise<TeacherTaskWorklistProgressV2> {
    requireTeacherTaskBatchWorklistV2Mode()
    this.worklistCursorKeys()
    const classId = this.readClassId(query.classRef)
    const classes = await this.access.listAuthorizedClasses({
      actor: { actorId: query.actor.actorId, role: 'teacher' },
      capability: 'teacher_class_context.read',
      context: query.context,
    })
    if (!classes.classes.some(item => item.classRef === query.classRef)) {
      throw new LearningCoreError('forbidden', '教师无权读取该班级任务清单')
    }
    if (!this.store.listBatchWorklistV2) throw new LearningCoreError('dependency_unavailable', '教师任务批次读取暂不可用')
    try {
      const cursor = query.cursor ? this.readWorklistCursor(query.cursor, query.classRef, query.bucket) : undefined
      const page = await this.store.listBatchWorklistV2({ classId, bucket: query.bucket, limit: query.limit || 20, ...(cursor ? { keyset: { scheduledFor: new Date(cursor.scheduledFor), id: cursor.id }, sourceFence: cursor.fence } : {}) })
      const revision = this.worklistRevision(page.sourceFence)
      const cards = page.rows.map(row => this.toBatchCard(row, query.actor.actorId))
      const last = page.rows.at(-1)
      return {
        view: 'teacher_task_worklist', contractVersion: 2, classRef: query.classRef,
        asOf: page.asOf.toISOString(), viewRevision: revision,
        summary: {
          batches: page.summary.batches, targetDenominator: page.summary.targetDenominator, targets: page.summary.targets, completeness: page.summary.completeness,
          updatedAt: page.summary.updatedAt?.toISOString() || null,
        },
        publications: cards,
        nextCursor: page.hasMore && last ? this.writeWorklistCursor({ classRef: query.classRef, bucket: query.bucket, fence: page.sourceFence, viewRevision: revision, scheduledFor: last.scheduledFor.toISOString(), id: last.id }) : null,
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      if (error instanceof Error && error.name === 'WorklistViewChangedError') {
        throw new LearningCoreError('invalid_state', 'worklist_view_changed')
      }
      throw new LearningCoreError('dependency_unavailable', '教师任务批次清单暂时无法读取')
    }
  }

  private worklistRevision(fence: WorklistFence): string {
    return createHash('sha256').update(JSON.stringify({ ...fence, updatedAt: fence.updatedAt?.toISOString() || null })).digest('hex')
  }

  private worklistCursorKeys(): { kid: string; key: Buffer }[] {
    return resolveTeacherTaskWorklistCursorKeys()
  }

  private writeWorklistCursor(input: { classRef: string; bucket?: string; fence: WorklistFence; viewRevision: string; scheduledFor: string; id: number }): string {
    const [{ kid, key }] = this.worklistCursorKeys()
    const issuedAt = Date.now()
    const payload = { v: 1, kid, issuedAt, expiresAt: issuedAt + 15 * 60_000, contractVersion: 2, classRef: input.classRef, bucket: input.bucket || null, viewRevision: input.viewRevision, fence: input.fence, scheduledFor: input.scheduledFor, id: input.id }
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url')
    const signature = createHmac('sha256', key).update(encoded).digest('base64url')
    return `${encoded}.${signature}`
  }

  private readWorklistCursor(cursor: string, classRef: string, bucket?: string): { fence: WorklistFence; scheduledFor: string; id: number } {
    const parts = cursor.split('.')
    const [encoded, signature] = parts
    if (parts.length !== 2 || !encoded || !signature) throw new LearningCoreError('invalid_command', '教师任务批次游标无效')
    let payload: any
    try { payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) } catch { throw new LearningCoreError('invalid_command', '教师任务批次游标无效') }
    const key = this.worklistCursorKeys().find(item => item.kid === payload?.kid)
    const expected = key ? createHmac('sha256', key.key).update(encoded).digest('base64url') : ''
    const validSignature = Boolean(key) && Buffer.byteLength(signature) === Buffer.byteLength(expected) && timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
    const expectedFields = ['bucket', 'classRef', 'contractVersion', 'expiresAt', 'fence', 'id', 'issuedAt', 'kid', 'scheduledFor', 'v', 'viewRevision']
    const exactPayload = typeof payload === 'object' && payload !== null && !Array.isArray(payload)
      && Object.keys(payload).sort().join(',') === expectedFields.join(',')
    const now = Date.now()
    const scheduledFor = this.readCursorDate(payload?.scheduledFor)
    const fence = this.readCursorFence(payload?.fence)
    if (!validSignature || !exactPayload || payload.v !== 1 || payload.contractVersion !== 2 || !Number.isSafeInteger(payload.issuedAt) || !Number.isSafeInteger(payload.expiresAt)
      || payload.expiresAt - payload.issuedAt !== 15 * 60_000 || payload.issuedAt > now || payload.expiresAt < now || payload.classRef !== classRef || payload.bucket !== (bucket || null)
      || typeof payload.viewRevision !== 'string' || !/^[a-f0-9]{64}$/.test(payload.viewRevision) || payload.viewRevision !== this.worklistRevision(fence)
      || !Number.isSafeInteger(payload.id) || payload.id < 1 || !scheduledFor) {
      throw new LearningCoreError('invalid_command', '教师任务批次游标无效')
    }
    return { fence, scheduledFor, id: payload.id }
  }

  private readCursorDate(value: unknown): string | null {
    if (typeof value !== 'string') return null
    const parsed = new Date(value)
    return Number.isFinite(parsed.getTime()) && parsed.toISOString() === value ? value : null
  }

  private readCursorFence(value: unknown): WorklistFence {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new LearningCoreError('invalid_command', '教师任务批次游标无效')
    const fence = value as Record<string, unknown>
    const fields = ['correctionRoundCount', 'feedbackCount', 'followUpProjectionCount', 'maxPublicationStateVersion', 'publicationCount', 'targetCount', 'updatedAt']
    if (Object.keys(fence).sort().join(',') !== fields.join(',') || !['publicationCount', 'targetCount', 'followUpProjectionCount', 'feedbackCount', 'correctionRoundCount', 'maxPublicationStateVersion'].every(key => Number.isSafeInteger(fence[key]) && (fence[key] as number) >= 0)
      || (fence.updatedAt !== null && this.readCursorDate(fence.updatedAt) === null)) throw new LearningCoreError('invalid_command', '教师任务批次游标无效')
    return {
      publicationCount: fence.publicationCount as number, targetCount: fence.targetCount as number,
      followUpProjectionCount: fence.followUpProjectionCount as number, feedbackCount: fence.feedbackCount as number, correctionRoundCount: fence.correctionRoundCount as number,
      maxPublicationStateVersion: fence.maxPublicationStateVersion as number,
      updatedAt: fence.updatedAt === null ? null : new Date(fence.updatedAt as string),
    }
  }

  private toBatchCard(row: BatchPublicationRow, actorRef: string): TeacherTaskBatchCardV2 {
    const status = row.publicationStatus === 'cancelled' ? 'cancelled' : 'active'
    const denominator = row.targets.length || null
    const execution = { pending: 0, completed: 0, skipped: 0 }
    const followUp = { awaitingCompletion: 0, awaitingAssessment: 0, awaitingTeachback: 0, awaitingRetest: 0, finished: 0 }
    const closure = { unsubmitted: 0, correctionPending: 0, completed: 0, skipped: 0 }
    const effect = { notMeasurable: 0, pending: 0, inProgress: 0, needsReinforcement: 0, verifiedEffective: 0, incompleteFollowUp: 0, notApplicable: 0, temporarilyUnavailable: 0 }
    const knowledge = new Map<string, string>()
    let missingProjectionCount = 0
    let feedbackPending = 0
    const feedbackTaskIds = new Set(row.feedbacks.map(item => item.dailyTaskId))
    for (const target of row.targets) {
      const executionKey = target.dailyTask.status === 'completed' ? 'completed' : target.dailyTask.status === 'skipped' ? 'skipped' : 'pending'
      execution[executionKey]++
      if (executionKey === 'pending' && target.correctionPending) closure.correctionPending++
      else if (executionKey === 'pending') closure.unsubmitted++
      else closure[executionKey]++
      target.knowledgeTargets.forEach(item => knowledge.set(item.knowledgePointRef, item.knowledgePointDisplayNameSnapshot))
      if (target.dailyTask.status === 'completed' && !feedbackTaskIds.has(target.dailyTaskId)) feedbackPending++
      const projection = target.followUpProjections[0]
      if (!projection) { missingProjectionCount++; continue }
      const stepMap: Record<string, keyof typeof followUp> = { awaiting_completion: 'awaitingCompletion', awaiting_assessment: 'awaitingAssessment', awaiting_teachback: 'awaitingTeachback', awaiting_retest: 'awaitingRetest', finished: 'finished' }
      const effectMap: Record<string, keyof typeof effect> = { not_measurable: 'notMeasurable', pending: 'pending', in_progress: 'inProgress', needs_reinforcement: 'needsReinforcement', verified_effective: 'verifiedEffective', incomplete_follow_up: 'incompleteFollowUp', not_applicable: 'notApplicable', temporarily_unavailable: 'temporarilyUnavailable' }
      if (stepMap[projection.followUpStep]) followUp[stepMap[projection.followUpStep]]++
      else missingProjectionCount++
      if (effectMap[projection.effect]) effect[effectMap[projection.effect]]++
      else missingProjectionCount++
    }
    const completeness: ProjectionCompleteness = denominator === null ? 'unavailable' : missingProjectionCount ? 'partial' : 'complete'
    const exact = <T>(values: T): CountProjection<T> => ({ denominator, values, unknown: denominator === null ? null : 0, completeness: denominator === null ? 'unavailable' : 'complete' })
    const projected = <T>(values: T): CountProjection<T> => ({ denominator, values, unknown: denominator === null ? null : missingProjectionCount, completeness })
    const feedback = { matching: feedbackPending, notMatching: denominator === null ? 0 : Math.max(0, denominator - feedbackPending) }
    const bucket = status === 'cancelled' ? 'ended' as const
      : completeness !== 'complete' || effect.needsReinforcement || effect.incompleteFollowUp || feedbackPending ? 'needs_action' as const
        : execution.pending || effect.inProgress || effect.temporarilyUnavailable ? 'active' as const : 'ended' as const
    const items = [...knowledge.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(0, 20).map(([knowledgePointRef, displayName]) => ({ knowledgePointRef, displayName }))
    const policy = evaluateTeacherTaskCapabilities({ authorized: true, publisher: actorRef === `teacher:${row.teacherId}`, publicationStatus: status, completeness, pendingTargets: execution.pending, completedWithoutFeedback: feedbackPending })
    const allowedActions = { ...policy, cancel: policy.cancel && execution.pending > 0 }
    return {
      publicationRef: `teacher-task-publication:${row.id}`, classRef: `class:${row.classId}`, title: row.title,
      taskType: row.taskType as TeacherTaskBatchCardV2['taskType'], guidance: this.readGuidance(row.guidance), scheduledFor: row.scheduledFor.toISOString(), dueAt: row.dueAt?.toISOString() || null,
      stateVersion: row.stateVersion, createdAt: row.createdAt.toISOString(), publisher: { displayName: row.publisherDisplayNameSnapshot || '教师' },
      targetSummary: { kind: denominator === null ? 'legacy' : 'learners', learnerCount: denominator, provenance: denominator === null ? 'unavailable' : 'fixed_target' },
      knowledgePointSummary: { total: knowledge.size, items, truncated: knowledge.size > items.length }, publicationStatus: status, bucket,
      execution: exact(execution), closure: exact(closure), followUp: projected(followUp), effect: projected(effect), feedbackPending: exact(feedback), completeness,
      updatedAt: row.updatedAt.toISOString(), allowedActions,
    }
  }

  private async shadowWorklistV2(query: Exclude<TeacherTaskWorklistQuery, { contractVersion: 2 }>, classId: number, v1: TeacherTaskWorklistProgress): Promise<void> {
    if (!shouldShadowTeacherTaskBatchWorklist(query.actor.actorId) || !this.store.listBatchWorklistV2) return
    const startedAt = Date.now()
    try {
      const classes = await this.access.listAuthorizedClasses({
        actor: { actorId: query.actor.actorId, role: 'teacher' }, capability: 'teacher_class_context.read', context: query.context,
      })
      if (!classes.classes.some(item => item.classRef === query.classRef)) return
      const page = await this.store.listBatchWorklistV2({ classId, limit: 20 })
      this.writeShadowAudit({
        outcome: 'compared', v1PublicationCount: v1.publications.length, v2BatchCount: page.summary.batches.active + page.summary.batches.needsAction + page.summary.batches.ended,
        completeness: page.summary.completeness, latencyMs: Date.now() - startedAt, requestId: query.context.requestId, correlationId: query.context.correlationId,
      })
    } catch {
      this.writeShadowAudit({ outcome: 'unavailable', latencyMs: Date.now() - startedAt, requestId: query.context.requestId, correlationId: query.context.correlationId })
    }
  }

  private writeShadowAudit(entry: Record<string, string | number>): void {
    console.info(JSON.stringify({ event: 'teacher_task_batch_worklist_shadow', ...entry }))
  }

  private async readClassRoster(
    actor: AssignTaskCommand['actor'],
    classRef: string,
    context: Omit<AssignTaskCommand['context'], 'idempotencyKey'>,
    capability: 'teacher_task.assign' | 'teacher_task.feedback.write' | 'learner_insight.read' = 'learner_insight.read',
  ): Promise<number[]> {
    const result = await this.access.listAuthorizedLearners({
      actor,
      capability,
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
    resolution?: ResolvedTeacherTaskScope,
  ): LearningEvidenceFact {
    return {
      idempotencyKey: `teacher-task-publication:${publication.id}:student:${learnerId}`,
      learnerRef: `student:${learnerId}`,
      behaviorType: 'teacher_task_assigned',
      source: { type: 'teacher_task', ref: `teacher-task-publication:${publication.id}` },
      contentRefs: resolution
        ? [
            resolution.contentSnapshot.documentRef,
            resolution.contentSnapshot.outlineVersionRef,
            resolution.contentSnapshot.sectionVersionRef,
          ].filter((ref): ref is string => Boolean(ref))
        : this.contentScopeRefs(command.contentScope),
      knowledgePointRefs: resolution?.targets.map(target => target.knowledgePointRef) || [],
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

  private async resolveTeacherTaskScope(command: AssignTaskCommand): Promise<ResolvedTeacherTaskScope | undefined> {
    if (!this.isV2(command)) return undefined
    if (
      command.contractVersion !== 2
      || !command.kind
      || command.contentScope !== undefined
      || !command.contentSelection
      || !Array.isArray(command.knowledgePointTargets)
      || (command.kind === 'knowledge_targets' && command.knowledgePointTargets.length === 0)
      || (command.kind === 'content_only' && command.knowledgePointTargets.length !== 0)
    ) {
      throw new LearningCoreError('invalid_command', '教师任务 V2 内容范围命令无效')
    }
    const targets = [...command.knowledgePointTargets]
      .map(target => ({ knowledgePointRef: target.knowledgePointRef, bindingRef: target.bindingRef }))
      .sort((left, right) => left.knowledgePointRef.localeCompare(right.knowledgePointRef) || left.bindingRef.localeCompare(right.bindingRef))
    if (new Set(targets.map(target => target.knowledgePointRef)).size !== targets.length) {
      throw new LearningCoreError('invalid_command', '教师任务知识点目标重复')
    }
    const requestFingerprintV2 = createHash('sha256').update(this.canonicalJson({
      contract: 'teacher_task_scope_resolution.v2',
      actor: { actorId: command.actor.actorId, role: 'teacher' },
      classRef: command.classRef,
      contentSelection: command.contentSelection,
      targets,
    })).digest('hex')
    const resolved = await this.requireContentCatalog().resolveTeacherTaskScope({
      actor: { actorId: command.actor.actorId, role: 'teacher' },
      classRef: command.classRef,
      contentSelection: command.contentSelection,
      targets,
      idempotencyKey: command.context.idempotencyKey,
      requestFingerprintV2,
      context: command.context,
    })
    return this.requireContentCatalog().claimTeacherTaskScopeResolution({
      resolutionRef: resolved.resolutionRef,
      idempotencyKey: command.context.idempotencyKey,
      requestFingerprintV2,
    })
  }

  private isV2(command: AssignTaskCommand): boolean {
    return command.contractVersion === 2 || command.kind !== undefined || command.contentSelection !== undefined || command.knowledgePointTargets !== undefined
  }

  private requireContentCatalog(): ContentCatalog {
    if (!this.contentCatalog) {
      throw new LearningCoreError('dependency_unavailable', '教师任务内容范围模块暂时不可用')
    }
    return this.contentCatalog
  }

  private canonicalJson(value: unknown): string {
    if (Array.isArray(value)) return `[${value.map(item => this.canonicalJson(item)).join(',')}]`
    if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>
      return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${this.canonicalJson(record[key])}`).join(',')}}`
    }
    return JSON.stringify(value)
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
      || (command.questionPreviewRef !== undefined && !/^teacher-task-question-preview:[a-f0-9-]{36}$/.test(command.questionPreviewRef))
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
    if (query.contractVersion !== undefined && query.contractVersion !== 1 && query.contractVersion !== 2) {
      throw new LearningCoreError('invalid_command', '教师任务清单版本无效')
    }
    if (query.contractVersion !== 2 && ('bucket' in query || 'cursor' in query || 'limit' in query)) {
      throw new LearningCoreError('invalid_command', '教师任务清单版本参数混用')
    }
    if (query.contractVersion === 2 && (
      (query.bucket !== undefined && !['active', 'needs_action', 'ended'].includes(query.bucket))
      || (query.cursor !== undefined && (typeof query.cursor !== 'string' || !query.cursor.trim()))
      || (query.limit !== undefined && (!Number.isSafeInteger(query.limit) || query.limit < 1 || query.limit > 50))
    )) throw new LearningCoreError('invalid_command', '教师任务批次清单查询参数无效')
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
      contractVersion: command.contractVersion || 1,
      kind: command.kind || null,
      contentSelection: command.contentSelection || null,
      knowledgePointTargets: command.knowledgePointTargets
        ? [...command.knowledgePointTargets].sort((left, right) => left.knowledgePointRef.localeCompare(right.knowledgePointRef) || left.bindingRef.localeCompare(right.bindingRef))
        : null,
      questionPreviewRef: command.questionPreviewRef || null,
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

import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'
import type {
  AddTeacherTaskPrivateNoteCommand,
  AdvanceTeacherTaskFollowUpCommand,
  AuthorizedTeacherTaskHistoryDetailProgress,
  AuthorizedTeacherTaskHistoryDetailQuery,
  AuthorizedTeacherTaskHistoryProgress,
  AuthorizedTeacherTaskHistoryQuery,
  CancelTeacherTaskPublicationCommand,
  ParentSharedFeedbackDeliveriesProgress,
  ParentSharedFeedbackDeliveriesQuery,
  TeacherTaskFollowUpItem,
  TeacherTaskFollowUpProgress,
  TeacherTaskFollowUpQuery,
  TeacherTaskRecoveryProgress,
  TeacherTaskRecoveryQuery,
  TeacherTaskV2Command,
  TeacherTaskV2Outcome,
} from '../../public/v1'
import type { TeacherTaskV2Processor } from '../../implementation/intervention-ports'
import type { LearningAccess, LearningAccessCapability } from '../../access/public/v1'
import { evaluateTeacherTaskCapabilities } from '../implementation/teacher-task-capability-policy'

/**
 * Private Prisma adapter for #23.  It owns V2 publication mutation and only
 * returns role-safe projections through Intervention's narrow public port.
 */
export class PrismaTeacherTaskV2Processor implements TeacherTaskV2Processor {
  constructor(
    private readonly prisma: any,
    private readonly now: () => Date = () => new Date(),
    private readonly followUpCommands?: { advance(command: AdvanceTeacherTaskFollowUpCommand): Promise<TeacherTaskFollowUpItem> },
    private readonly access?: LearningAccess,
  ) {}

  async dispatch(command: TeacherTaskV2Command): Promise<TeacherTaskV2Outcome> {
    if (command.type === 'cancel_teacher_task_publication') return this.cancel(command)
    if (command.type === 'add_teacher_task_private_note') return this.addPrivateNote(command)
    return this.advanceFollowUp(command)
  }

  async recovery(query: TeacherTaskRecoveryQuery): Promise<TeacherTaskRecoveryProgress> {
    const publicationId = idFromRef(query.publicationRef, 'teacher-task-publication')
    const teacherId = idFromRef(query.actor.actorId, 'teacher')
    const publication = await this.prisma.teacherTaskPublication.findUnique({ where: { id: publicationId } })
    if (!publication) throw new LearningCoreError('not_found', '教师任务发布不存在')
    if (!evaluateTeacherTaskCapabilities({ authorized: true, publisher: publication.teacherId === teacherId, publicationStatus: publication.publicationStatus === 'cancelled' ? 'cancelled' : 'active', completeness: 'complete', pendingTargets: 0, completedWithoutFeedback: 0 }).readRecovery) {
      throw new LearningCoreError('forbidden', '仅发布教师可读取恢复视图')
    }
    await this.authorizeTeacher(query.actor, publication.classId, 'teacher_task.recovery.read', query.context)
    const targets = await this.prisma.teacherTaskTarget.findMany({
      where: { publicationId },
      include: { dailyTask: true, followUpProjections: true },
      orderBy: { id: 'asc' },
    })
    const notes = await this.prisma.teacherTaskPrivateNote.findMany({ where: { publicationId }, orderBy: { id: 'asc' } })
    const feedbacks = await this.prisma.teacherTaskFeedback.findMany({ where: { publicationId }, orderBy: { id: 'asc' } })
    return {
      view: 'teacher_task_recovery', publicationRef: query.publicationRef,
      targets: targets.map((target: any) => ({
        targetRef: target.targetRef, learnerRef: `student:${target.learnerId}`,
        execution: taskStatus(target.dailyTask?.status),
        ...aggregateFollowUp(target.followUpProjections || []),
        feedback: feedbacks.filter((item: any) => item.dailyTaskId === target.dailyTaskId).map(toFeedback),
        privateNotes: notes.filter((item: any) => item.learnerId === null || item.learnerId === target.learnerId).map(toNote),
      })),
    }
  }

  async history(query: AuthorizedTeacherTaskHistoryQuery): Promise<AuthorizedTeacherTaskHistoryProgress> {
    return this.historyRows(query, 'authorized_teacher_task_history')
  }

  async historyDetail(query: AuthorizedTeacherTaskHistoryDetailQuery): Promise<AuthorizedTeacherTaskHistoryDetailProgress> {
    const learnerId = idFromRef(query.learnerRef, 'student')
    const taskId = idFromRef(query.taskRef, 'daily-task')
    const target = await this.prisma.teacherTaskTarget.findFirst({
      where: { learnerId, dailyTaskId: taskId },
      include: { publication: true, dailyTask: true, followUpProjections: true },
    })
    if (!target) throw new LearningCoreError('not_found', '该教师任务不属于当前学生')
    const feedback = await this.prisma.teacherTaskFeedback.findFirst({
      where: { learnerId, dailyTaskId: taskId, deliveredAt: { not: null } },
      orderBy: [{ deliveredAt: 'desc' }, { id: 'desc' }],
    })
    return {
      view: 'authorized_teacher_task_history_detail', contractVersion: 1,
      learnerRef: query.learnerRef, taskRef: query.taskRef, title: target.publication.title,
      execution: taskStatus(target.dailyTask?.status), effect: aggregateFollowUp(target.followUpProjections || []).effect,
      ...(feedback ? { sharedFeedback: { feedbackRef: feedback.feedbackRef || `teacher-task-feedback:${feedback.id}`, message: feedback.message, deliveredAt: iso(feedback.deliveredAt) } } : {}),
    }
  }

  async followUp(query: TeacherTaskFollowUpQuery): Promise<TeacherTaskFollowUpProgress> {
    const target = await this.prisma.teacherTaskTarget.findUnique({
      where: { targetRef: query.targetRef }, include: { followUpProjections: true },
    })
    if (!target) throw new LearningCoreError('not_found', '教师任务目标不存在')
    if (query.actor.role === 'student' && query.actor.actorId !== `student:${target.learnerId}`) {
      throw new LearningCoreError('forbidden', '学生只能读取自己的教师任务跟进')
    }
    return { view: 'teacher_task_follow_up', targetRef: query.targetRef, items: (target.followUpProjections || []).map(toFollowUp) }
  }

  async parentSharedFeedbackDeliveries(query: ParentSharedFeedbackDeliveriesQuery): Promise<ParentSharedFeedbackDeliveriesProgress> {
    const learnerId = idFromRef(query.learnerRef, 'student')
    const cursor = pageCursor(query.cursor, query.actor.actorId, query.learnerRef, query.view)
    const rows = await this.prisma.teacherTaskFeedback.findMany({
      where: { learnerId, deliveredAt: { not: null }, ...(cursor ? { id: { lt: cursor } } : {}) }, orderBy: [{ deliveredAt: 'desc' }, { id: 'desc' }],
      take: pageLimit(query.limit) + 1,
    })
    const page = rows.slice(0, pageLimit(query.limit))
    return {
      view: 'parent_shared_feedback_deliveries', contractVersion: 1, learnerRef: query.learnerRef,
      items: page.map((row: any) => ({
        feedbackRef: row.feedbackRef || `teacher-task-feedback:${row.id}`,
        taskRef: `daily-task:${row.dailyTaskId}`,
        deliveredAt: iso(row.deliveredAt),
        parentDestination: { kind: 'teacher_task_feedback_detail', learnerRef: query.learnerRef, taskRef: `daily-task:${row.dailyTaskId}` },
      })),
      nextCursor: rows.length > page.length ? pageCursorToken(page[page.length - 1].id, query.actor.actorId, query.learnerRef, query.view) : null,
    }
  }

  private async cancel(command: CancelTeacherTaskPublicationCommand): Promise<Extract<TeacherTaskV2Outcome, { kind: 'teacher_task_publication_cancelled' }>> {
    const publicationId = idFromRef(command.publicationRef, 'teacher-task-publication')
    const teacherId = idFromRef(command.actor.actorId, 'teacher')
    const reason = command.reason.trim()
    const preflight = await this.prisma.teacherTaskPublication.findUnique({ where: { id: publicationId } })
    if (!preflight) throw new LearningCoreError('not_found', '教师任务发布不存在')
    if (!evaluateTeacherTaskCapabilities({ authorized: true, publisher: preflight.teacherId === teacherId, publicationStatus: 'active', completeness: 'complete', pendingTargets: 0, completedWithoutFeedback: 0 }).cancel) {
      throw new LearningCoreError('forbidden', '仅发布教师可以取消任务')
    }
    await this.authorizeTeacher(command.actor, preflight.classId, 'teacher_task.cancel', command.context)
    return this.prisma.$transaction(async (tx: any) => {
      await lockPublication(tx, publicationId)
      const publication = await tx.teacherTaskPublication.findUnique({ where: { id: publicationId } })
      if (!publication) throw new LearningCoreError('not_found', '教师任务发布不存在')
      if (!evaluateTeacherTaskCapabilities({ authorized: true, publisher: publication.teacherId === teacherId, publicationStatus: 'active', completeness: 'complete', pendingTargets: 0, completedWithoutFeedback: 0 }).cancel) {
        throw new LearningCoreError('forbidden', '仅发布教师可以取消任务')
      }
      if (publication.publicationStatus === 'cancelled') {
        if (publication.cancelledById === teacherId && publication.cancellationReason === reason) {
          return { kind: 'teacher_task_publication_cancelled', publicationRef: command.publicationRef, cancelledAt: iso(publication.cancelledAt), replayed: true }
        }
        throw new LearningCoreError('invalid_state', '教师任务已经取消')
      }
      if (publication.publicationStatus && publication.publicationStatus !== 'active') throw new LearningCoreError('invalid_state', '教师任务不能取消')
      const targets = await tx.teacherTaskTarget.findMany({ where: { publicationId }, select: { id: true, dailyTaskId: true } })
      await lockTargets(tx, targets.map((target: any) => target.id))
      await lockDailyTasks(tx, targets.map((target: any) => target.dailyTaskId))
      const cancelledAt = this.now()
      await tx.teacherTaskPublication.update({ where: { id: publicationId }, data: {
        publicationStatus: 'cancelled', cancelledAt, cancelledById: teacherId, cancellationReason: reason,
      } })
      if (targets.length > 0) await tx.studyTasksDaily.updateMany({
        where: { id: { in: targets.map((target: any) => target.dailyTaskId) }, status: 'pending' },
        data: { status: 'skipped' },
      })
      return { kind: 'teacher_task_publication_cancelled', publicationRef: command.publicationRef, cancelledAt: cancelledAt.toISOString(), replayed: false }
    })
  }

  private async addPrivateNote(command: AddTeacherTaskPrivateNoteCommand): Promise<Extract<TeacherTaskV2Outcome, { kind: 'teacher_task_private_note_added' }>> {
    const publicationId = idFromRef(command.publicationRef, 'teacher-task-publication')
    const teacherId = idFromRef(command.actor.actorId, 'teacher')
    const learnerId = command.learnerRef ? idFromRef(command.learnerRef, 'student') : null
    const fingerprint = hash({ publicationRef: command.publicationRef, learnerRef: command.learnerRef || null, message: command.message.trim(), supersedesNoteRef: command.supersedesNoteRef || null })
    const preflight = await this.prisma.teacherTaskPublication.findUnique({ where: { id: publicationId } })
    if (!preflight) throw new LearningCoreError('not_found', '教师任务发布不存在')
    if (preflight.teacherId !== teacherId) throw new LearningCoreError('forbidden', '仅发布教师可以记录私密备注')
    await this.authorizeTeacher(command.actor, preflight.classId, 'teacher_task.note.write', command.context)
    return this.prisma.$transaction(async (tx: any) => {
      await lockPublication(tx, publicationId)
      const publication = await tx.teacherTaskPublication.findUnique({ where: { id: publicationId } })
      if (!publication) throw new LearningCoreError('not_found', '教师任务发布不存在')
      if (!evaluateTeacherTaskCapabilities({ authorized: true, publisher: publication.teacherId === teacherId, publicationStatus: publication.publicationStatus === 'cancelled' ? 'cancelled' : 'active', completeness: 'complete', pendingTargets: 0, completedWithoutFeedback: 0 }).addPrivateNote) {
        throw new LearningCoreError('forbidden', '当前教师任务不可记录私密备注')
      }
      const existing = await tx.teacherTaskPrivateNote.findUnique({ where: { idempotencyKey: command.context.idempotencyKey } })
      if (existing) {
        if (existing.commandFingerprint !== fingerprint) throw new LearningCoreError('idempotency_conflict', '私密备注幂等键不一致')
        return { kind: 'teacher_task_private_note_added', publicationRef: command.publicationRef, note: toNote(existing), replayed: true }
      }
      if (learnerId !== null) {
        const target = await tx.teacherTaskTarget.findUnique({ where: { publicationId_learnerId: { publicationId, learnerId } } })
        if (!target) throw new LearningCoreError('forbidden', '该学生不属于教师任务发布')
      }
      const supersedes = command.supersedesNoteRef ? await tx.teacherTaskPrivateNote.findUnique({ where: { noteRef: command.supersedesNoteRef } }) : null
      if (command.supersedesNoteRef && (!supersedes || supersedes.publicationId !== publicationId)) throw new LearningCoreError('not_found', '被替代的私密备注不存在')
      const row = await tx.teacherTaskPrivateNote.create({ data: {
        noteRef: `teacher-task-private-note:${hash({ key: command.context.idempotencyKey }).slice(0, 32)}`,
        publicationId, learnerId, authorTeacherId: teacherId, message: command.message.trim(), supersedesNoteId: supersedes?.id || null,
        idempotencyKey: command.context.idempotencyKey, commandFingerprint: fingerprint,
        correlationId: command.context.correlationId,
      } })
      return { kind: 'teacher_task_private_note_added', publicationRef: command.publicationRef, note: toNote(row), replayed: false }
    })
  }

  private async advanceFollowUp(command: AdvanceTeacherTaskFollowUpCommand): Promise<Extract<TeacherTaskV2Outcome, { kind: 'teacher_task_follow_up_advanced' }>> {
    const target = await this.prisma.teacherTaskTarget.findUnique({ where: { targetRef: command.targetRef } })
    if (!target) throw new LearningCoreError('not_found', '教师任务目标不存在')
    if (command.actor.actorId !== `student:${target.learnerId}`) throw new LearningCoreError('forbidden', '学生只能推进自己的教师任务跟进')
    if (!this.followUpCommands) throw new LearningCoreError('dependency_unavailable', '教师任务跟进验证暂不可用')
    const followUp = await this.followUpCommands.advance(command)
    return { kind: 'teacher_task_follow_up_advanced', targetRef: command.targetRef, followUp, replayed: false }
  }

  private async historyRows(query: AuthorizedTeacherTaskHistoryQuery, view: 'authorized_teacher_task_history'): Promise<AuthorizedTeacherTaskHistoryProgress> {
    const learnerId = idFromRef(query.learnerRef, 'student')
    const cursor = pageCursor(query.cursor, query.actor.actorId, query.learnerRef, view)
    const scheduledFor = dateRange(query.from, query.until)
    const rows = await this.prisma.teacherTaskTarget.findMany({
      where: { learnerId, ...(cursor ? { id: { lt: cursor } } : {}), ...(scheduledFor ? { publication: { scheduledFor } } : {}) },
      include: { publication: true, dailyTask: true, followUpProjections: true },
      orderBy: [{ id: 'desc' }], take: pageLimit(query.limit) + 1,
    })
    const page = rows.slice(0, pageLimit(query.limit))
    return {
      view, learnerRef: query.learnerRef,
      items: page.map((row: any) => ({
        targetRef: row.targetRef, publicationRef: `teacher-task-publication:${row.publicationId}`,
        title: row.publication.title, execution: taskStatus(row.dailyTask?.status), ...aggregateFollowUp(row.followUpProjections || []),
      })),
      nextCursor: rows.length > page.length ? pageCursorToken(page[page.length - 1].id, query.actor.actorId, query.learnerRef, view) : null,
    }
  }

  private async authorizeTeacher(actor: { actorId: string; role: 'student' | 'parent' | 'teacher' | 'admin' }, classId: number, capability: 'teacher_task.cancel' | 'teacher_task.note.write' | 'teacher_task.recovery.read', context: { requestId: string; correlationId: string; occurredAt: string }) {
    if (actor.role !== 'teacher') throw new LearningCoreError('forbidden', '仅教师可访问教师任务发布')
    if (!this.access) throw new LearningCoreError('dependency_unavailable', '教师任务授权模块暂时不可用')
    const result = await this.access.listAuthorizedLearners({ actor, capability, context })
    if (!result.learners.some(learner => learner.assignments.some(assignment => assignment.classRef === `class:${classId}`))) {
      throw new LearningCoreError('forbidden', '当前教师无权访问该发布')
    }
  }
}

function taskStatus(value: unknown): 'pending' | 'completed' | 'skipped' { return value === 'completed' || value === 'skipped' ? value : 'pending' }
function aggregateFollowUp(rows: any[]) { const item = rows[0]; return item ? { followUpStep: item.followUpStep, effect: item.effect } : { followUpStep: 'awaiting_completion' as const, effect: 'not_measurable' as const } }
function toFeedback(row: any) { return { feedbackRef: row.feedbackRef || `teacher-task-feedback:${row.id}`, teacherRef: `teacher:${row.teacherId}`, taskRef: `daily-task:${row.dailyTaskId}`, message: row.message, correlationId: row.correlationId, stateVersion: row.stateVersion, createdAt: iso(row.createdAt) } }
function toNote(row: any) { return { noteRef: row.noteRef, learnerRef: row.learnerId === null ? null : `student:${row.learnerId}`, message: row.message, createdAt: iso(row.createdAt), supersedesNoteRef: row.supersedesNote?.noteRef || null } }
function toFollowUp(row: any): TeacherTaskFollowUpItem { return { knowledgePointRef: row.knowledgePointRef, attemptRef: row.sourceAttemptRef || null, cycleRef: row.sourceCycleRef || null, stateVersion: row.sourceStateVersion || null, step: row.followUpStep, effect: row.effect, allowedCommands: [], retestWindow: null } }
function idFromRef(value: string, prefix: string): number { const id = value.startsWith(`${prefix}:`) ? Number(value.slice(prefix.length + 1)) : NaN; if (!Number.isSafeInteger(id) || id < 1) throw new LearningCoreError('invalid_command', '教师任务引用无效'); return id }
function iso(value: Date | string | null | undefined): string { if (!value) throw new LearningCoreError('invalid_state', '教师任务时间无效'); const date = new Date(value); if (Number.isNaN(date.getTime())) throw new LearningCoreError('invalid_state', '教师任务时间无效'); return date.toISOString() }
function pageLimit(value: number | undefined): number { return Number.isSafeInteger(value) && value! > 0 ? Math.min(value!, 100) : 20 }
function hash(value: unknown): string { return createHash('sha256').update(JSON.stringify(value)).digest('hex') }
async function lockPublication(tx: any, publicationId: number) { if (typeof tx.$queryRawUnsafe === 'function') await tx.$queryRawUnsafe('SELECT id FROM teacher_task_publications WHERE id = $1 FOR UPDATE', publicationId) }
async function lockTargets(tx: any, ids: number[]) { if (ids.length && typeof tx.$queryRawUnsafe === 'function') await tx.$queryRawUnsafe('SELECT id FROM teacher_task_targets WHERE id = ANY($1) ORDER BY id FOR UPDATE', ids) }
async function lockDailyTasks(tx: any, ids: number[]) { if (ids.length && typeof tx.$queryRawUnsafe === 'function') await tx.$queryRawUnsafe('SELECT id FROM study_tasks_daily WHERE id = ANY($1) ORDER BY id FOR UPDATE', ids) }

function pageCursor(value: string | undefined, actorRef: string, learnerRef: string, view: string): number | undefined {
  const secret = cursorSecret()
  if (!value) return undefined
  const [body, signature] = value.split('.')
  if (!body || !signature) throw new LearningCoreError('invalid_command', '教师任务历史游标无效')
  const expected = createHmac('sha256', secret).update(body).digest('base64url')
  if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) throw new LearningCoreError('invalid_command', '教师任务历史游标无效')
  try {
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
    if (decoded.actorRef !== actorRef || decoded.learnerRef !== learnerRef || decoded.view !== view || !Number.isSafeInteger(decoded.id) || decoded.id < 1) throw new Error()
    return decoded.id
  } catch { throw new LearningCoreError('invalid_command', '教师任务历史游标无效') }
}

function pageCursorToken(id: number, actorRef: string, learnerRef: string, view: string): string {
  const secret = cursorSecret()
  const body = Buffer.from(JSON.stringify({ id, actorRef, learnerRef, view })).toString('base64url')
  return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`
}

function cursorSecret(): string {
  const value = process.env.TEACHER_TASK_V2_CURSOR_SECRET
  if (typeof value !== 'string' || Buffer.byteLength(value, 'utf8') < 32) throw new LearningCoreError('dependency_unavailable', '教师任务历史游标密钥未配置')
  return value
}

function dateRange(from: string | undefined, until: string | undefined): { gte?: Date; lte?: Date } | undefined {
  if (!from && !until) return undefined
  const start = from ? new Date(from) : undefined; const end = until ? new Date(until) : undefined
  if ((start && Number.isNaN(start.getTime())) || (end && Number.isNaN(end.getTime())) || (start && end && start > end)) throw new LearningCoreError('invalid_command', '教师任务历史时间范围无效')
  return { ...(start ? { gte: start } : {}), ...(end ? { lte: end } : {}) }
}

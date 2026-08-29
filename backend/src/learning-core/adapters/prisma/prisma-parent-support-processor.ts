import { createHash } from 'node:crypto'
import type { PrismaClient } from '@prisma/client'
import type { ParentSupportReminder, ParentSupportReply } from '../../public/v1'
import { LearningCoreError } from '../../public/v1'
import type {
  ParentSupportProcessor,
  ParentSupportReplyRequest,
  ParentSupportRequest,
  ParentSupportResult,
} from '../../implementation/intervention-ports'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'

type DailyTask = {
  id: number
  userId: number
  title: string
  status: string
}

type StoredReminder = {
  id: number
  parentId: number
  childId: number
  dailyTaskId: number
  shortcut: string
  message: string | null
  status: string
  reply: string | null
  idempotencyKey: string
  commandFingerprint: string
  correlationId: string
  stateVersion: number
  replyIdempotencyKey: string | null
  replyCommandFingerprint: string | null
  sentAt: Date | string
  readAt?: Date | string | null
  repliedAt: Date | string | null
  dailyTask?: { id: number; title: string }
}

type ReminderWhere = {
  id?: number
  dailyTaskId?: number
  idempotencyKey?: string
  replyIdempotencyKey?: string
  childId?: number
  status?: string
  stateVersion?: number
}

type ParentSupportTransaction = {
  studyTasksDaily: {
    findFirst(args: { where: { id: number; userId: number } }): Promise<DailyTask | null>
  }
  learningReminder: {
    findUnique(args: { where: ReminderWhere }): Promise<StoredReminder | null>
    findFirst(args: { where: ReminderWhere }): Promise<StoredReminder | null>
    create(args: { data: Record<string, unknown> }): Promise<StoredReminder>
    updateMany(args: {
      where: ReminderWhere
      data: Record<string, unknown>
    }): Promise<{ count: number }>
    findMany(args: unknown): Promise<StoredReminder[]>
    count(args: unknown): Promise<number>
  }
}

type ParentSupportStore = ParentSupportTransaction & {
  $transaction<T>(work: (transaction: ParentSupportTransaction) => Promise<T>): Promise<T>
}

export function createPrismaParentSupportStore(prisma: PrismaClient): ParentSupportStore {
  return prisma as unknown as ParentSupportStore
}

export class PrismaParentSupportProcessor implements ParentSupportProcessor {
  constructor(private readonly store: ParentSupportStore) {}

  async send(request: ParentSupportRequest): Promise<ParentSupportResult> {
    const fingerprint = this.sendFingerprint(request)
    const existing = await this.findBySendIdempotencyKey(request.context.idempotencyKey)
    if (existing) return this.replaySend(existing, fingerprint)
    try {
      return await this.store.$transaction(async transaction => {
        const replay = await transaction.learningReminder.findUnique({
          where: { idempotencyKey: request.context.idempotencyKey },
        })
        if (replay) return this.replaySend(replay, fingerprint)
        const parentId = requireCanonicalNumericLearningRef(request.parentRef, 'parent')
        const childId = requireCanonicalNumericLearningRef(request.learnerRef, 'student')
        const taskId = requireCanonicalNumericLearningRef(request.taskRef, 'daily-task')
        const task = await transaction.studyTasksDaily.findFirst({
          where: { id: taskId, userId: childId },
        })
        if (!task) throw new LearningCoreError('not_found', '学习任务不存在')
        if (task.status !== 'pending') {
          throw new LearningCoreError('invalid_state', '当前任务状态不允许发送家庭支持提醒')
        }
        const taskReminder = await transaction.learningReminder.findUnique({
          where: { dailyTaskId: taskId },
        })
        if (taskReminder) {
          throw new LearningCoreError('invalid_state', '该学习任务已经收到过家庭支持提醒')
        }
        const sentAt = new Date(request.context.occurredAt)
        const reminder = await transaction.learningReminder.create({
          data: {
            parentId,
            childId,
            dailyTaskId: taskId,
            shortcut: request.shortcut,
            message: request.message,
            status: 'sent',
            idempotencyKey: request.context.idempotencyKey,
            commandFingerprint: fingerprint,
            correlationId: request.context.correlationId,
            stateVersion: 1,
            sentAt,
          },
        })
        return this.sentResult(reminder)
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      const replay = await this.findBySendIdempotencyKey(request.context.idempotencyKey)
      if (replay) return this.replaySend(replay, fingerprint)
      throw new LearningCoreError('dependency_unavailable', '家庭支持提醒暂时无法保存')
    }
  }

  async reply(request: ParentSupportReplyRequest): Promise<ParentSupportResult> {
    const fingerprint = this.replyFingerprint(request)
    const existing = await this.findByReplyIdempotencyKey(request.context.idempotencyKey)
    if (existing) return this.replayReply(existing, fingerprint)
    try {
      return await this.store.$transaction(async transaction => {
        const replay = await transaction.learningReminder.findUnique({
          where: { replyIdempotencyKey: request.context.idempotencyKey },
        })
        if (replay) return this.replayReply(replay, fingerprint)
        const childId = requireCanonicalNumericLearningRef(request.learnerRef, 'student')
        const reminderId = requireCanonicalNumericLearningRef(request.supportRef, 'learning-reminder')
        const reminder = await transaction.learningReminder.findFirst({
          where: { id: reminderId, childId },
        })
        if (!reminder) throw new LearningCoreError('not_found', '家庭支持提醒不存在')
        if (reminder.status !== 'sent') {
          throw new LearningCoreError('invalid_state', '该家庭支持提醒已经回复')
        }
        if (request.expectedStateVersion !== undefined && reminder.stateVersion !== request.expectedStateVersion) throw new LearningCoreError('invalid_state', '家庭支持提醒版本已变化')
        const repliedAt = new Date(request.context.occurredAt)
        const nextStateVersion = reminder.stateVersion + 1
        const updated = await transaction.learningReminder.updateMany({
          where: { id: reminder.id, childId, status: 'sent', stateVersion: request.expectedStateVersion ?? reminder.stateVersion },
          data: {
            status: 'replied',
            reply: request.reply,
            readAt: reminder.readAt || repliedAt,
            repliedAt,
            replyIdempotencyKey: request.context.idempotencyKey,
            replyCommandFingerprint: fingerprint,
            stateVersion: { increment: 1 },
          },
        })
        if (updated.count !== 1) {
          const current = await transaction.learningReminder.findFirst({
            where: { id: reminderId, childId },
          })
          if (current?.replyIdempotencyKey === request.context.idempotencyKey) {
            return this.replayReply(current, fingerprint)
          }
          throw new LearningCoreError('invalid_state', '该家庭支持提醒已经回复')
        }
        return {
          supportRef: request.supportRef,
          learnerRef: request.learnerRef,
          taskRef: `daily-task:${reminder.dailyTaskId}`,
          status: 'replied',
          correlationId: reminder.correlationId,
          stateVersion: nextStateVersion,
          repliedAt: repliedAt.toISOString(),
          reply: request.reply,
        }
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      const replay = await this.findByReplyIdempotencyKey(request.context.idempotencyKey)
      if (replay) return this.replayReply(replay, fingerprint)
      throw new LearningCoreError('dependency_unavailable', '家庭支持回复暂时无法保存')
    }
  }

  async listForLearner(learnerRef: string): Promise<ParentSupportReminder[]> {
    const childId = requireCanonicalNumericLearningRef(learnerRef, 'student')
    return this.list({ childId })
  }

  async listForLearnerPage(input: { learnerRef: string; after?: { sentAt: string; supportId: number }; take: number; status?: 'requires_response' | 'resolved' }): Promise<ParentSupportReminder[]> {
    const childId = requireCanonicalNumericLearningRef(input.learnerRef, 'student')
    try {
      const rows = await this.store.learningReminder.findMany({
        where: {
          childId,
          ...(input.status ? { status: input.status === 'requires_response' ? 'sent' : 'replied' } : {}),
          ...(input.after ? { OR: [
            { sentAt: { lt: new Date(input.after.sentAt) } },
            { sentAt: new Date(input.after.sentAt), id: { gt: input.after.supportId } },
          ] } : {}),
        },
        include: { dailyTask: { select: { id: true, title: true } } },
        orderBy: [{ sentAt: 'desc' }, { id: 'asc' }], take: input.take,
      })
      return rows.map(row => this.toReminder(row))
    } catch {
      throw new LearningCoreError('dependency_unavailable', '家庭支持记录暂时无法读取')
    }
  }

  async countForLearner(learnerRef: string): Promise<{ requiresResponse: number; resolved: number }> {
    const childId = requireCanonicalNumericLearningRef(learnerRef, 'student')
    try {
      const [requiresResponse, resolved] = await Promise.all([
        this.store.learningReminder.count({ where: { childId, status: 'sent' } }),
        this.store.learningReminder.count({ where: { childId, status: 'replied' } }),
      ])
      return { requiresResponse, resolved }
    } catch {
      throw new LearningCoreError('dependency_unavailable', '家庭支持记录暂时无法读取')
    }
  }

  async listForParent(parentRef: string, learnerRefs: string[]): Promise<ParentSupportReminder[]> {
    const parentId = requireCanonicalNumericLearningRef(parentRef, 'parent')
    const childIds = learnerRefs.map(ref => requireCanonicalNumericLearningRef(ref, 'student'))
    if (childIds.length === 0) return []
    return this.list({ parentId, childId: { in: childIds } } as any)
  }

  private async list(where: unknown): Promise<ParentSupportReminder[]> {
    try {
      const rows = await this.store.learningReminder.findMany({
        where,
        include: { dailyTask: { select: { id: true, title: true } } },
        orderBy: [{ sentAt: 'desc' }, { id: 'asc' }],
        take: 100,
      })
      return rows.map(row => this.toReminder(row))
    } catch {
      throw new LearningCoreError('dependency_unavailable', '家庭支持记录暂时无法读取')
    }
  }

  private async findBySendIdempotencyKey(key: string): Promise<StoredReminder | null> {
    try {
      return await this.store.learningReminder.findUnique({ where: { idempotencyKey: key } })
    } catch {
      throw new LearningCoreError('dependency_unavailable', '家庭支持提醒暂时无法读取')
    }
  }

  private async findByReplyIdempotencyKey(key: string): Promise<StoredReminder | null> {
    try {
      return await this.store.learningReminder.findUnique({ where: { replyIdempotencyKey: key } })
    } catch {
      throw new LearningCoreError('dependency_unavailable', '家庭支持回复暂时无法读取')
    }
  }

  private replaySend(reminder: StoredReminder, fingerprint: string): ParentSupportResult {
    if (reminder.commandFingerprint !== fingerprint) {
      throw new LearningCoreError('idempotency_conflict', '家庭支持提醒幂等键与已有记录冲突')
    }
    return reminder.status === 'sent' ? this.sentResult(reminder) : this.repliedResult(reminder)
  }

  private replayReply(reminder: StoredReminder, fingerprint: string): ParentSupportResult {
    if (reminder.replyCommandFingerprint !== fingerprint || reminder.status !== 'replied') {
      throw new LearningCoreError('idempotency_conflict', '家庭支持回复幂等键与已有记录冲突')
    }
    return this.repliedResult(reminder)
  }

  private sentResult(reminder: StoredReminder): ParentSupportResult {
    return {
      supportRef: `learning-reminder:${reminder.id}`,
      learnerRef: `student:${reminder.childId}`,
      taskRef: `daily-task:${reminder.dailyTaskId}`,
      status: 'sent',
      correlationId: reminder.correlationId,
      stateVersion: reminder.stateVersion,
      sentAt: new Date(reminder.sentAt).toISOString(),
    }
  }

  private repliedResult(reminder: StoredReminder): ParentSupportResult {
    const reply = reminder.reply as ParentSupportReply | null
    if (!reminder.repliedAt || !reply) {
      throw new LearningCoreError('dependency_unavailable', '家庭支持回复状态不一致')
    }
    return {
      supportRef: `learning-reminder:${reminder.id}`,
      learnerRef: `student:${reminder.childId}`,
      taskRef: `daily-task:${reminder.dailyTaskId}`,
      status: 'replied',
      correlationId: reminder.correlationId,
      stateVersion: reminder.stateVersion,
      repliedAt: new Date(reminder.repliedAt).toISOString(),
      reply,
    }
  }

  private toReminder(row: StoredReminder): ParentSupportReminder {
    if (!row.dailyTask?.title) {
      throw new LearningCoreError('dependency_unavailable', '家庭支持任务信息不完整')
    }
    if (!['start_now', 'need_help', 'talk_tonight'].includes(row.shortcut)
      || !['sent', 'replied'].includes(row.status)
      || (row.reply !== null && !['知道了', '马上开始', '需要帮助'].includes(row.reply))) {
      throw new LearningCoreError('dependency_unavailable', '家庭支持记录状态不一致')
    }
    return {
      supportRef: `learning-reminder:${row.id}`,
      parentRef: `parent:${row.parentId}`,
      learnerRef: `student:${row.childId}`,
      taskRef: `daily-task:${row.dailyTaskId}`,
      taskTitle: row.dailyTask.title,
      correlationId: row.correlationId,
      shortcut: row.shortcut as ParentSupportReminder['shortcut'],
      message: row.message,
      status: row.status as ParentSupportReminder['status'],
      sentAt: new Date(row.sentAt).toISOString(),
      repliedAt: row.repliedAt ? new Date(row.repliedAt).toISOString() : null,
      reply: row.reply as ParentSupportReply | null,
    }
  }

  private sendFingerprint(request: ParentSupportRequest): string {
    return this.fingerprint({
      parentRef: request.parentRef,
      learnerRef: request.learnerRef,
      taskRef: request.taskRef,
      shortcut: request.shortcut,
      message: request.message,
    })
  }

  private replyFingerprint(request: ParentSupportReplyRequest): string {
    return this.fingerprint({
      learnerRef: request.learnerRef,
      supportRef: request.supportRef,
      reply: request.reply,
      ...(request.expectedStateVersion === undefined ? {} : { expectedStateVersion: request.expectedStateVersion }),
    })
  }

  private fingerprint(value: unknown): string {
    return createHash('sha256').update(JSON.stringify(value)).digest('hex')
  }
}
